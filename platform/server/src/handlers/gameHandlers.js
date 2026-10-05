// ─────────────────────────────────────────────────────────────────────────
// In-game handlers — start/restart/end game, game actions, chat, reactions.
// ─────────────────────────────────────────────────────────────────────────

import { CLIENT_EVENTS, SERVER_EVENTS } from '../../../../shared/events.js';
import { getGameViewer } from '../../../../shared/game-viewer.js';
import { createSocketBinder } from './context.js';

const REACTION_KEY_MAX = 24;         // short token only — not a chat bypass
const ACTION_TYPE_MAX = 64;
const ERROR_CODE_MAX = 64;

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

export function registerGameHandlers(ctx, socket, playerId) {
    const {
        io, roomManager, gameDispatcher,
        emitPerPlayer, sendSystemChat, clearTurnTimer, armTurnTimer, reactionLimiter, chatSessionLimiter,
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
            if (callback) callback({ success: false, error: '❌ 房间不存在' });
            return;
        }
        if (room.hostId !== playerId) {
            socket.data.log.info({
                event: 'game.started', result: 'rejected',
                gameType: session.gameType, roomId: session.roomId,
                reason: 'not_host', durationMs: Math.round(performance.now() - startedAt),
            });
            if (callback) callback({ success: false, error: '❌ 只有房主可以开始游戏' });
            return;
        }
        if (room.status !== 'lobby') {
            socket.data.log.info({
                event: 'game.started', result: 'rejected',
                gameType: session.gameType, roomId: session.roomId,
                reason: 'already_playing', durationMs: Math.round(performance.now() - startedAt),
            });
            if (callback) callback({ success: false, error: '❌ 游戏已经在进行中' });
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
            if (callback) callback({ success: false, error: '❌ 服务器处理请求时出错' });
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
            socket.emit(SERVER_EVENTS.GAME_ERROR, '❌ 无效的操作请求');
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
            socket.emit(SERVER_EVENTS.GAME_ERROR, '❌ 观战者不能执行游戏操作');
            return;
        }
        const hadWinner = Boolean(room.gameState?.winner);

        // H4: trap engine exceptions so a malformed payload (or an engine
        // bug) returns a GAME_ERROR to the offending client instead of
        // killing the socket / crashing the process.
        try {
            const res = gameDispatcher.processGameAction(
                room.gameType,
                room.gameState,
                playerId,
                actionData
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
            if (res && Array.isArray(res.privateMessages)) {
                for (const pm of res.privateMessages) {
                    const targets = new Set(pm.playerIds || []);
                    if (targets.size === 0 || !pm.text) continue;
                    for (const player of room.players) {
                        if (player.socketId && targets.has(player.playerId)) {
                            io.to(player.socketId).emit(SERVER_EVENTS.NEW_CHAT_MESSAGE, {
                                sender: '系统',
                                text: pm.text,
                                time: Date.now(),
                                isSystem: true,
                                isPrivate: true,
                            });
                        }
                    }
                }
            }
            // Recompute the deadline FIRST so the broadcast below carries the
            // fresh turnDeadline (clients sync their countdown from it); then
            // re-arm the server-side timer.
            gameDispatcher.refreshTurnDeadline(room.gameType, room.gameState);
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
            if (!hadWinner && room.gameState?.winner) {
                socket.data.log.info({
                    event: 'game.completed', result: 'success',
                    gameType: session.gameType, roomId: session.roomId,
                    reason: 'winner_declared', completionSource: 'game_action',
                });
            }
        } catch (err) {
            ctx.counters.gameActions.failed++;
            socket.data.log.error({
                event: 'game.action', result: 'failed',
                gameType: session.gameType, roomId: session.roomId, actionType,
                reason: 'engine_exception', durationMs: Math.round(performance.now() - startedAt), err,
            });
            socket.emit(SERVER_EVENTS.GAME_ERROR, '❌ 操作失败：服务端处理时出错');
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
            emitPerPlayer(room, SERVER_EVENTS.GAME_STARTED, view => ({
                room: view,
                gameState: view.gameState,
                roomId: session.roomId,
            }));
            armTurnTimer(room);
            sendSystemChat(`${session.gameType}:${session.roomId}`, '房主重开了游戏');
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
            sendSystemChat(`${session.gameType}:${session.roomId}`, `${player.name} 已重新进入游戏`);
        }
    }, { silent: true });

    onWithSession(CLIENT_EVENTS.CHAT_MESSAGE, (session, text) => {
        if (!chatSessionLimiter.allow(playerId)) {
            ctx.counters.rateLimitDrops.chat++;
            if (!socket.data.chatLimitLogged) {
                socket.data.chatLimitLogged = true;
                socket.data.log.warn({
                    event: 'security.rate_limited', result: 'rejected', scope: 'chat_session',
                    limit: 10, windowMs: 10_000,
                });
            }
            return;
        }
        if (typeof text !== 'string' || !text.trim()) {
            socket.data.log.debug({
                event: 'chat.message', result: 'rejected', reason: 'invalid_or_empty',
                gameType: session.gameType, roomId: session.roomId,
            });
            return;
        }
        const room = roomManager.getRoom(session.gameType, session.roomId);

        if (room) {
            const p = room.players.find(p => p.playerId === playerId);
            if (p) {
                const compositeRoomId = `${session.gameType}:${session.roomId}`;
                const emittedText = text.substring(0, 100);
                io.to(compositeRoomId).emit(SERVER_EVENTS.NEW_CHAT_MESSAGE, {
                    sender: p.name,
                    text: emittedText,
                    time: Date.now()
                });
                socket.data.log.info({
                    event: 'chat.message', result: 'success',
                    gameType: session.gameType, roomId: session.roomId,
                    characterCount: emittedText.length,
                });
            }
        }
    }, { silent: true });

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
