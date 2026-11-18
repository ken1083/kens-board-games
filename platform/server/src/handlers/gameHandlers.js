// ─────────────────────────────────────────────────────────────────────────
// In-game handlers — start/restart/end game, game actions, chat, reactions.
// ─────────────────────────────────────────────────────────────────────────

import { CLIENT_EVENTS, SERVER_EVENTS } from '../../../../shared/events.js';
import { GAME_ERROR_CODES } from '../../../../shared/game-error-codes.js';
import { SYSTEM_CHAT_CODES } from '../../../../shared/system-chat-message.js';
import { getGameViewer } from '../../../../shared/game-viewer.js';
import { CHAT_MAX_CHARACTERS } from '../../../../shared/constants.js';
import { getPlayerColor } from '../../../../shared/player-colors.js';
import { createSocketBinder } from './context.js';
import { getGameCompletionReason } from '../core/gameCompletion.js';

const REACTION_KEY_MAX = 24;         // short token only — not a chat bypass
const ACTION_TYPE_MAX = 64;
const ERROR_CODE_MAX = 64;
// One last acknowledged send per player/room. Weak keys release receipts with
// the room; this is retry protection, not persisted chat history.
const chatReceipts = new WeakMap();

function safeActionType(actionData) {
    return typeof actionData?.type === 'string' && actionData.type
        ? actionData.type.slice(0, ACTION_TYPE_MAX)
        : 'unknown';
}

function safeErrorCode(code) {
    return typeof code === 'string' && code ? code.slice(0, ERROR_CODE_MAX) : null;
}

// Generic reaction key: a short opaque token the game interprets. Drop control
// chars (code < 32 or DEL) by code point — avoids a control-char regex — then
// trim and cap length; reject anything that empties out.
function sanitizeReactionKey(raw) {
    if (typeof raw !== 'string') return null;
    const cleaned = Array.from(raw)
        .filter((ch) => { const c = ch.charCodeAt(0); return c >= 32 && c !== 127; })
        .join('')
        .trim();
    if (!cleaned) return null;
    return cleaned.slice(0, REACTION_KEY_MAX);
}

/** Register authenticated game actions, room lifecycle and in-game communication. */
export function registerGameHandlers(ctx, socket, playerId) {
    const {
        io, roomManager, gameDispatcher,
        emitPerPlayer, sendSystemChat, sendChatMessage, sendPrivateSystemMessages, clearTurnTimer, armTurnTimer, reactionLimiter, chatSessionLimiter,
    } = ctx;
    const { onWithSession } = createSocketBinder(ctx, socket, playerId);

    onWithSession(CLIENT_EVENTS.START_GAME, (session, _payload, callback) => {
        const startedAt = performance.now();
        const room = roomManager.getRoom(session.gameType, session.roomId);
        if (!room) {
            socket.data.log.info({
                event: 'game.started', result: 'rejected',
                gameType: session.gameType, roomId: session.roomId,
                reason: 'room_not_found', durationMs: Math.round(performance.now() - startedAt),
            });
            if (callback) callback({ success: false, code: 'room_not_found', error: '❌ 房间不存在' });
            return;
        }
        if (room.hostId !== playerId) {
            socket.data.log.info({
                event: 'game.started', result: 'rejected',
                gameType: session.gameType, roomId: session.roomId,
                reason: 'not_host', durationMs: Math.round(performance.now() - startedAt),
            });
            if (callback) callback({ success: false, code: 'host_only_start', error: '❌ 只有房主可以开始游戏' });
            return;
        }
        if (room.status !== 'lobby') {
            socket.data.log.info({
                event: 'game.started', result: 'rejected',
                gameType: session.gameType, roomId: session.roomId,
                reason: 'already_playing', durationMs: Math.round(performance.now() - startedAt),
            });
            if (callback) callback({ success: false, code: 'game_already_playing', error: '❌ 游戏已经在进行中' });
            return;
        }

        // 仅以已入座的玩家作为游戏参与者
        const seatedPlayers = roomManager.getSeatedPlayers(room);
        if (seatedPlayers.length !== room.settings.maxPlayers) {
            socket.data.log.info({
                event: 'game.started', result: 'rejected',
                gameType: session.gameType, roomId: session.roomId,
                reason: 'incorrect_seated_player_count',
                durationMs: Math.round(performance.now() - startedAt),
            });
            if (callback) callback({
                success: false,
                code: 'seats_required',
                params: { required: room.settings.maxPlayers, count: seatedPlayers.length },
                error: `❌ 需要 ${room.settings.maxPlayers} 人就座 (当前 ${seatedPlayers.length} 人)`
            });
            return;
        }

        let gameState;
        try {
            gameState = gameDispatcher.initializeGame(room.gameType, seatedPlayers, room);
        } catch (err) {
            socket.data.log.error({
                event: 'game.started', result: 'failed',
                gameType: session.gameType, roomId: session.roomId,
                reason: 'engine_exception', durationMs: Math.round(performance.now() - startedAt), err,
            });
            if (callback) callback({ success: false, code: 'server_request_failed', error: '❌ 服务器处理请求时出错' });
            return;
        }
        room.gameState = gameState;
        room.status = 'playing';
        // Per-player redaction: each player gets a view of room.gameState
        // tailored to what they're allowed to see.
        emitPerPlayer(room, SERVER_EVENTS.GAME_STARTED, view => ({
            room: view,
            gameState: view.gameState,
            roomId: session.roomId,
        }));
        armTurnTimer(room);   // engine seeded turnDeadline in initializeGame
        socket.data.log.info({
            event: 'game.started', result: 'success',
            gameType: session.gameType, roomId: session.roomId,
            playerCount: seatedPlayers.length,
            durationMs: Math.round(performance.now() - startedAt),
        });
        if (callback) callback({ success: true });
    });

    /** Validate player input and settle elapsed budgets before applying an action. */
    onWithSession(CLIENT_EVENTS.GAME_ACTION, (session, actionData) => {
        const actionType = safeActionType(actionData);
        const startedAt = performance.now();
        if (!actionData || typeof actionData !== 'object' || Array.isArray(actionData)) {
            ctx.counters.gameActions.rejected++;
            socket.data.log.debug({
                event: 'game.action', result: 'rejected',
                gameType: session.gameType, roomId: session.roomId, actionType,
                reason: 'invalid_payload',
                durationMs: Math.round(performance.now() - startedAt),
            });
            socket.emit(SERVER_EVENTS.GAME_ERROR, '❌ 无效的操作请求', GAME_ERROR_CODES.INVALID_ACTION);
            return;
        }
        const room = roomManager.getRoom(session.gameType, session.roomId);
        if (!room || room.status !== 'playing') {
            ctx.counters.gameActions.rejected++;
            socket.data.log.debug({
                event: 'game.action', result: 'rejected',
                gameType: session.gameType, roomId: session.roomId, actionType,
                reason: 'game_not_playing',
                durationMs: Math.round(performance.now() - startedAt),
            });
            return;
        }
        if (getGameViewer(room.gameState, playerId).role !== 'participant') {
            ctx.counters.gameActions.rejected++;
            socket.data.log.info({
                event: 'game.action', result: 'rejected',
                gameType: session.gameType, roomId: session.roomId, actionType,
                reason: 'not_game_participant',
                durationMs: Math.round(performance.now() - startedAt),
            });
            socket.emit(SERVER_EVENTS.GAME_ERROR, '❌ 观战者不能执行游戏操作', GAME_ERROR_CODES.SPECTATOR_ACTION);
            return;
        }
        const actionNowMs = Date.now();
        if (ctx.settleExpiredTimer(room, actionNowMs)) {
            ctx.counters.gameActions.rejected++;
            socket.emit(SERVER_EVENTS.GAME_ERROR, '操作计时已结束，请重试', GAME_ERROR_CODES.ACTION_EXPIRED);
            return;
        }
        const wasComplete = Boolean(getGameCompletionReason(room.gameState));

        // H4: trap engine exceptions so a malformed payload (or an engine
        // bug) returns a GAME_ERROR to the offending client instead of
        // killing the socket / crashing the process.
        try {
            const res = gameDispatcher.processGameAction(
                room.gameType,
                room.gameState,
                playerId,
                actionData,
                { nowMs: actionNowMs }
            );
            if (res?.error) {
                const errorCode = safeErrorCode(res.code);
                ctx.counters.gameActions.rejected++;
                socket.data.log.info({
                    event: 'game.action', result: 'rejected',
                    gameType: session.gameType, roomId: session.roomId, actionType,
                    reason: 'rule_rejected', ...(errorCode && { errorCode }),
                    durationMs: Math.round(performance.now() - startedAt),
                });
                socket.emit(SERVER_EVENTS.GAME_ERROR, res.error);
                return;
            }
            // Engine-emitted system chat messages: for each string in
            // res.chatMessages, broadcast a system NEW_CHAT_MESSAGE alongside
            // the state update.
            if (res && Array.isArray(res.chatMessages)) {
                const compositeRoomId = `${session.gameType}:${session.roomId}`;
                for (const text of res.chatMessages) {
                    sendSystemChat(compositeRoomId, text, { isSystem: true });
                }
            }
            // Private system messages (e.g. robber steal reveal): each entry is
            // delivered only to the sockets of its `playerIds`, so opponents never
            // see which specific card moved.
            sendPrivateSystemMessages(room, res?.privateMessages);
            // Recompute the deadline FIRST so the broadcast below carries the
            // fresh turnDeadline (clients sync their countdown from it); then
            // re-arm the server-side timer.
            gameDispatcher.refreshTurnDeadline(room.gameType, room.gameState, { nowMs: actionNowMs });
            // Per-player redaction at the broadcast.
            emitPerPlayer(room, SERVER_EVENTS.GAME_STATE_UPDATED, view => ({
                ...view.gameState,
                roomId: session.roomId,
            }));
            armTurnTimer(room);
            ctx.counters.gameActions.success++;
            socket.data.log.info({
                event: 'game.action', result: 'success',
                gameType: session.gameType, roomId: session.roomId, actionType,
                durationMs: Math.round(performance.now() - startedAt),
            });
            const completionReason = getGameCompletionReason(room.gameState);
            if (!wasComplete && completionReason) {
                socket.data.log.info({
                    event: 'game.completed', result: 'success',
                    gameType: session.gameType, roomId: session.roomId,
                    reason: completionReason, completionSource: 'game_action',
                });
            }
        } catch (err) {
            ctx.counters.gameActions.failed++;
            socket.data.log.error({
                event: 'game.action', result: 'failed',
                gameType: session.gameType, roomId: session.roomId, actionType,
                reason: 'engine_exception', durationMs: Math.round(performance.now() - startedAt), err,
            });
            socket.emit(SERVER_EVENTS.GAME_ERROR, '❌ 操作失败：服务端处理时出错', GAME_ERROR_CODES.ACTION_FAILED);
        }
    }, { silent: true });

    onWithSession(CLIENT_EVENTS.RESTART_GAME, (session) => {
        const startedAt = performance.now();
        const room = roomManager.getRoom(session.gameType, session.roomId);

        if (room && room.hostId === playerId && room.status === 'playing') {
            const seatedPlayers = roomManager.getSeatedPlayers(room);
            try {
                room.gameState = gameDispatcher.initializeGame(room.gameType, seatedPlayers, room);
            } catch (err) {
                socket.data.log.error({
                    event: 'game.restarted', result: 'failed',
                    gameType: session.gameType, roomId: session.roomId,
                    reason: 'engine_exception', durationMs: Math.round(performance.now() - startedAt), err,
                });
                return;
            }
            sendSystemChat(`${session.gameType}:${session.roomId}`, '房主重开了游戏。', {
                systemType: 'restart',
                message: { code: SYSTEM_CHAT_CODES.RESTART },
            });
            emitPerPlayer(room, SERVER_EVENTS.GAME_STARTED, view => ({
                room: view,
                gameState: view.gameState,
                roomId: session.roomId,
            }));
            armTurnTimer(room);
            socket.data.log.info({
                event: 'game.restarted', result: 'success',
                gameType: session.gameType, roomId: session.roomId,
                playerCount: seatedPlayers.length,
                durationMs: Math.round(performance.now() - startedAt),
            });
        } else {
            socket.data.log.info({
                event: 'game.restarted', result: 'rejected',
                gameType: session.gameType, roomId: session.roomId,
                reason: 'not_host_or_not_playing',
                durationMs: Math.round(performance.now() - startedAt),
            });
        }
    }, { silent: true });

    onWithSession(CLIENT_EVENTS.END_GAME, (session) => {
        const room = roomManager.getRoom(session.gameType, session.roomId);

        if (room && room.hostId === playerId) {
            clearTurnTimer(`${session.gameType}:${session.roomId}`);
            room.status = 'lobby';
            room.gameState = null;
            // 终止游戏时让所有玩家回到观战状态，需要重新入座
            for (const p of room.players) {
                p.seated = false;
                p.seatIndex = null;
            }
            emitPerPlayer(room, SERVER_EVENTS.ROOM_UPDATED, v => v);
            emitPerPlayer(room, SERVER_EVENTS.FORCE_BACK_TO_ROOM, v => v);
            socket.data.log.info({
                event: 'game.ended', result: 'success',
                gameType: session.gameType, roomId: session.roomId, reason: 'host_request',
            });
        } else {
            socket.data.log.info({
                event: 'game.ended', result: 'rejected',
                gameType: session.gameType, roomId: session.roomId,
                reason: room ? 'not_host' : 'room_not_found',
            });
        }
    }, { silent: true });

    onWithSession(CLIENT_EVENTS.PLAYER_REJOINED, (session) => {
        const room = roomManager.getRoom(session.gameType, session.roomId);
        if (!room) return;

        const player = room.players.find(p => p.playerId === playerId);
        if (player) {
            sendSystemChat(`${session.gameType}:${session.roomId}`, `${player.name} 已重新进入游戏。`, {
                message: { code: SYSTEM_CHAT_CODES.PLAYER_REENTERED, params: { playerName: player.name } },
            });
        }
    }, { silent: true });

    onWithSession(CLIENT_EVENTS.CHAT_MESSAGE, (session, payload, callback) => {
        const reply = response => { if (typeof callback === 'function') callback(response); };
        // Strings remain supported for existing clients, with the same limit.
        const text = typeof payload === 'string' ? payload : payload?.text;
        const requestId = typeof payload === 'string' ? null : payload?.requestId;
        if (typeof payload !== 'string' && (typeof requestId !== 'string' || !requestId || requestId.length > 80)) {
            reply({ success: false, code: 'invalid_request', error: '消息格式无效，请重新发送' });
            return;
        }
        if (typeof text !== 'string' || !text.trim()) {
            socket.data.log.debug({
                event: 'chat.message', result: 'rejected', reason: 'invalid_or_empty',
                gameType: session.gameType, roomId: session.roomId,
            });
            reply({ success: false, code: 'empty_message', error: '请输入消息内容' });
            return;
        }
        if (text.length > CHAT_MAX_CHARACTERS * 2 || Array.from(text).length > CHAT_MAX_CHARACTERS) {
            reply({ success: false, code: 'message_too_long', error: `消息最多 ${CHAT_MAX_CHARACTERS} 字符，请缩短后发送` });
            return;
        }
        const room = roomManager.getRoom(session.gameType, session.roomId);
        const p = room?.players.find(player => player.playerId === playerId);
        if (!p) {
            reply({ success: false, code: 'not_connected_to_room', error: '未连接到房间，请重新加入后发送' });
            return;
        }
        const previous = chatReceipts.get(room)?.get(playerId);
        if (requestId && previous?.requestId === requestId) {
            reply(previous.text === text ? { success: true } : { success: false, code: 'request_id_reused', error: '消息标识已使用，请重新发送' });
            return;
        }
        if (!chatSessionLimiter.allow(playerId)) {
            ctx.counters.rateLimitDrops.chat++;
            if (!socket.data.chatLimitLogged) {
                socket.data.chatLimitLogged = true;
                socket.data.log.warn({
                    event: 'security.rate_limited', result: 'rejected', scope: 'chat_session',
                    limit: 10, windowMs: 10_000,
                });
            }
            reply({ success: false, code: 'rate_limited', error: '发送太频繁，请稍后重试' });
            return;
        }
        const senderSeat = roomManager.getSeatedPlayers(room).findIndex(player => player.playerId === playerId);
        const gamePlayer = Object.values(room.gameState?.players || {}).find(player => player.id === playerId);
        sendChatMessage(room, {
            sender: p.name, senderId: playerId,
            senderSeat: senderSeat < 0 ? null : senderSeat,
            senderColor: getPlayerColor(session.gameType, gamePlayer?.color, senderSeat),
            text, time: Date.now(),
        });
        if (requestId) {
            if (!chatReceipts.has(room)) chatReceipts.set(room, new Map());
            const receipts = chatReceipts.get(room);
            for (const id of receipts.keys()) {
                if (!room.players.some(player => player.playerId === id)) receipts.delete(id);
            }
            receipts.set(playerId, { requestId, text });
        }
        reply({ success: true });
        socket.data.log.info({
            event: 'chat.message', result: 'success', gameType: session.gameType,
            roomId: session.roomId, characterCount: Array.from(text).length,
        });
    });

    // Generic player reaction (e.g. No Thanks 起哄). Game-agnostic: the server
    // only rate-limits and relays a short token to the room; the game decides
    // what it means and how to render it. Ephemeral — never touches gameState
    // or the chat log.
    onWithSession(CLIENT_EVENTS.SEND_REACTION, (session, payload) => {
        const key = sanitizeReactionKey(payload?.key);
        if (!key) {
            ctx.counters.reactions.invalid++;
            return;
        }
        const room = roomManager.getRoom(session.gameType, session.roomId);
        if (!room || room.status !== 'playing') return;
        if (!room.players.some(p => p.playerId === playerId)) return;

        if (!reactionLimiter.allow(playerId)) {
            ctx.counters.reactions.dropped++;
            ctx.counters.rateLimitDrops.reaction++;
            return;
        }
        ctx.counters.reactions.accepted++;
        const now = Date.now();

        io.to(`${session.gameType}:${session.roomId}`)
            .emit(SERVER_EVENTS.PLAYER_REACTION, { playerId, key, at: now });
    }, { silent: true });
}
