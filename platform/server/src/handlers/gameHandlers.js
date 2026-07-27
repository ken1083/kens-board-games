// ─────────────────────────────────────────────────────────────────────────
// In-game handlers — start/restart/end game, game actions, chat, reactions.
// ─────────────────────────────────────────────────────────────────────────

import logger from '../utils/logger.js';
import { CLIENT_EVENTS, SERVER_EVENTS } from '../../../../shared/events.js';
import { createSocketBinder } from './context.js';
import { clientAddress, createFixedWindowLimiter } from '../middlewares/security.js';

const REACTION_COOLDOWN_MS = 1500;   // per-player anti-spam window
const REACTION_KEY_MAX = 24;         // short token only — not a chat bypass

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
        emitPerPlayer, sendSystemChat, clearTurnTimer, armTurnTimer, reactionTimes,
    } = ctx;
    const { onWithSession } = createSocketBinder(ctx, socket, playerId);
    const chatLimiter = createFixedWindowLimiter({ limit: 10, windowMs: 10_000 });

    onWithSession(CLIENT_EVENTS.START_GAME, (session, _payload, callback) => {
        const room = roomManager.getRoom(session.gameType, session.roomId);
        if (!room) {
            if (callback) callback({ success: false, error: '❌ 房间不存在' });
            return;
        }
        if (room.hostId !== playerId) {
            if (callback) callback({ success: false, error: '❌ 只有房主可以开始游戏' });
            return;
        }
        if (room.status !== 'lobby') {
            if (callback) callback({ success: false, error: '❌ 游戏已经在进行中' });
            return;
        }

        // 仅以已入座的玩家作为游戏参与者
        const seatedPlayers = roomManager.getSeatedPlayers(room);
        if (seatedPlayers.length !== room.settings.maxPlayers) {
            if (callback) callback({
                success: false,
                error: `❌ 需要 ${room.settings.maxPlayers} 人就座 (当前 ${seatedPlayers.length} 人)`
            });
            return;
        }

        room.status = 'playing';
        room.gameState = gameDispatcher.initializeGame(room.gameType, seatedPlayers, room);
        // Per-player redaction: each player gets a view of room.gameState
        // tailored to what they're allowed to see.
        emitPerPlayer(room, SERVER_EVENTS.GAME_STARTED, view => ({
            room: view,
            gameState: view.gameState,
            roomId: session.roomId,
        }));
        armTurnTimer(room);   // engine seeded turnDeadline in initializeGame
        if (callback) callback({ success: true });
    });

    onWithSession(CLIENT_EVENTS.GAME_ACTION, (session, actionData) => {
        const room = roomManager.getRoom(session.gameType, session.roomId);
        if (!room || room.status !== 'playing') return;

        // H4: trap engine exceptions so a malformed payload (or an engine
        // bug) returns a GAME_ERROR to the offending client instead of
        // killing the socket / crashing the process.
        let res;
        try {
            res = gameDispatcher.processGameAction(
                room.gameType,
                room.gameState,
                playerId,
                actionData
            );
        } catch (err) {
            logger.error('GAME_ACTION engine threw:', err);
            socket.emit(SERVER_EVENTS.GAME_ERROR, '❌ 操作失败：服务端处理时出错');
            return;
        }

        if (res && res.error) {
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
    }, { silent: true });

    onWithSession(CLIENT_EVENTS.RESTART_GAME, (session) => {
        const room = roomManager.getRoom(session.gameType, session.roomId);

        if (room && room.hostId === playerId && room.status === 'playing') {
            const seatedPlayers = roomManager.getSeatedPlayers(room);
            room.gameState = gameDispatcher.initializeGame(room.gameType, seatedPlayers, room);
            emitPerPlayer(room, SERVER_EVENTS.GAME_STARTED, view => ({
                room: view,
                gameState: view.gameState,
                roomId: session.roomId,
            }));
            armTurnTimer(room);
            sendSystemChat(`${session.gameType}:${session.roomId}`, '房主重开了游戏');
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
        if (!chatLimiter.allow('chat')) {
            if (!socket.data.chatLimitLogged) {
                socket.data.chatLimitLogged = true;
                logger.warn(`Rejected chat message: rate limit (address=${clientAddress(socket.request)})`);
            }
            return;
        }
        if (typeof text !== 'string') return;
        const room = roomManager.getRoom(session.gameType, session.roomId);

        if (room && text.trim()) {
            const p = room.players.find(p => p.playerId === playerId);
            if (p) {
                const compositeRoomId = `${session.gameType}:${session.roomId}`;
                io.to(compositeRoomId).emit(SERVER_EVENTS.NEW_CHAT_MESSAGE, {
                    sender: p.name,
                    text: text.substring(0, 100),
                    time: Date.now()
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
        if (!key) return;
        const room = roomManager.getRoom(session.gameType, session.roomId);
        if (!room || room.status !== 'playing') return;
        if (!room.players.some(p => p.playerId === playerId)) return;

        const now = Date.now();
        if (now - (reactionTimes.get(playerId) || 0) < REACTION_COOLDOWN_MS) return;
        reactionTimes.set(playerId, now);

        io.to(`${session.gameType}:${session.roomId}`)
            .emit(SERVER_EVENTS.PLAYER_REACTION, { playerId, key, at: now });
    }, { silent: true });
}
