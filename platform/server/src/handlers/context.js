// ─────────────────────────────────────────────────────────────────────────
// Handler context — shared per-server state & helpers for all socket handlers.
//
// createHandlerContext() owns the session map, the turn timers and the
// broadcast helpers; createSocketBinder() wraps socket.on with the two
// cross-cutting concerns every handler needs:
//
//   safeOn        — try/catch so a malformed payload (or a handler bug) logs
//                   and answers the callback instead of crashing the process.
//                   Socket.io does NOT trap exceptions in event handlers.
//   onWithSession — resolves the player's session (keyed by stable playerId)
//                   before invoking the handler; absent session → optional
//                   callback error / silent return.
// ─────────────────────────────────────────────────────────────────────────

import logger from '../utils/logger.js';
import { getGameCompletionReason } from '../core/gameCompletion.js';
import { CLIENT_EVENTS, SERVER_EVENTS } from '../../../../shared/events.js';
import { GAME_ERROR_CODES } from '../../../../shared/game-error-codes.js';
import { createFixedWindowLimiter } from '../middlewares/security.js';
import { MAX_LIVE_SOCKETS } from '../resourceLimits.js';
import { expireTimer, cancelTimer } from '../../../../shared/gameTimer.js';
import { appendChatMessage, getChatHistory, recordStateMessage } from '../core/ChatHistory.js';
import { sendGameChatMessages } from '../utils/gameChatMessages.js';
import { BATTLE_LINE_PRIVATE_RECORD, readBattleLineRecord } from '../../../../games/battle-line/shared/feedback.js';
import { CATAN_PRIVATE_RECORDS, readCatanRecord } from '../../../../games/catan/shared/feedback.js';

/** Own authenticated sessions, per-player broadcasts and authoritative timer scheduling. */
export function createHandlerContext({ io, roomManager, gameDispatcher, counters, onRoomsMutated = null }) {
    // playerSessions: Map { playerId → { gameType, roomId, socketId } }
    // Keyed by stable playerId (not ephemeral socket.id) so refresh /
    // auto-reconnect keep the session intact. socketId is stored so the
    // disconnect handler can tell whether a disconnecting socket is the
    // player's CURRENT socket or a superseded one (stale-socket guard).
    const playerSessions = new Map();

    // roomKey ("gameType:roomId") → setTimeout handle (turn timer)
    const roomTimers = new Map();

    const reactionLimiter = createFixedWindowLimiter({
        limit: 1,
        windowMs: 1500,
        maxKeys: MAX_LIVE_SOCKETS,
    });
    const joinAddressLimiter = createFixedWindowLimiter({ limit: 60, windowMs: 60_000 });
    const joinSessionLimiter = createFixedWindowLimiter({ limit: 20, windowMs: 60_000 });
    const chatSessionLimiter = createFixedWindowLimiter({ limit: 10, windowMs: 10_000 });

    // ── Duplicate-tab takeover ────────────────────────────────────────────
    // If a player already has a session bound to a different socket AND that
    // socket is still connected, notify it that it is being superseded. The
    // refresh case (old socket already disconnected) is a no-op.
    function notifyTakeover(playerId, currentSocket) {
        const prev = playerSessions.get(playerId);
        if (!prev) return;
        if (prev.socketId === currentSocket.id) return;
        const oldSocket = io.sockets.sockets.get(prev.socketId);
        if (oldSocket && oldSocket.connected) {
            oldSocket.emit(SERVER_EVENTS.SESSION_TAKEOVER);
            currentSocket.data.log.info({
                event: 'session.takeover', result: 'success',
                previousSocketId: prev.socketId, socketId: currentSocket.id,
                gameType: prev.gameType, roomId: prev.roomId,
            });
        }
    }

    // ── Per-player view helpers (C1-C6 fix) ──────────────────────────────
    // Strip opponents' hidden info before sending any state over the wire.

    /**
     * Return a copy of `room` whose gameState has been redacted for
     * `viewerPlayerId`. Lobby rooms omit any stale game state.
     */
    function viewRoomForPlayer(room, viewerPlayerId) {
        if (!room || !room.gameState) return room;
        return {
            ...room,
            gameState: room.status === 'playing' ? gameDispatcher.getStateForPlayer(
                room.gameType, room.gameState, viewerPlayerId
            ) : null,
        };
    }

    function viewRoomsForPlayer(rooms, viewerPlayerId) {
        return rooms.flatMap(room => {
            try { return [viewRoomForPlayer(room, viewerPlayerId)]; }
            catch { return []; }
        });
    }

    /**
     * Emit one event to every connected player in `room`, redacting per
     * viewer. `buildPayload(view)` receives the player-specific room view.
     * Pass `excludeSocketId` to skip a particular socket.
     */
    function emitPerPlayer(room, eventName, buildPayload, excludeSocketId = null, ...extraArgs) {
        if (!room || !Array.isArray(room.players)) return;
        captureStateChat(room);
        for (const player of room.players) {
            if (!player.socketId) continue;
            if (excludeSocketId && player.socketId === excludeSocketId) continue;
            let view;
            try {
                view = viewRoomForPlayer(room, player.playerId);
            } catch {
                io.to(player.socketId).emit(SERVER_EVENTS.GAME_ERROR, '游戏状态暂时无法同步，请稍后重试', GAME_ERROR_CODES.STATE_SYNC_FAILED);
                continue;
            }
            io.to(player.socketId).emit(eventName, buildPayload(view), ...extraArgs);
        }
        // 持久化钩子：每个状态变更最终都经过这里广播 —— 这是触发房间快照
        // 防抖保存的统一咽喉点（不广播的变更路径需手动调 notifyRoomsMutated）。
        if (onRoomsMutated) onRoomsMutated();
    }

    /** 不经过 emitPerPlayer 的变更路径（建房回调、房间销毁）手动触发持久化。 */
    function notifyRoomsMutated() {
        if (onRoomsMutated) onRoomsMutated();
    }

    /** Broadcast a system chat line to everyone in a composite room. */
    function sendSystemChat(compositeRoomId, text, extra = {}) {
        const [gameType, roomId] = compositeRoomId.split(':');
        const room = roomManager.getRoom(gameType, roomId);
        if (!room) return;
        sendChatMessage(room, {
            sender: '系统',
            text,
            time: Date.now(),
            ...extra,
            isSystem: true,
        });
    }

    function sendChatMessage(room, payload, recipientIds = null) {
        const message = appendChatMessage(room, payload, recipientIds);
        if (!message) return;
        if (message.isPrivate) {
            for (const player of room.players) {
                if (player.socketId && recipientIds.includes(player.playerId)) {
                    io.to(player.socketId).emit(SERVER_EVENTS.NEW_CHAT_MESSAGE, message);
                }
            }
        } else io.to(`${room.gameType}:${room.id}`).emit(SERVER_EVENTS.NEW_CHAT_MESSAGE, message);
        notifyRoomsMutated();
    }

    function captureStateChat(room) {
        const message = recordStateMessage(room);
        if (message) {
            io.to(`${room.gameType}:${room.id}`).emit(SERVER_EVENTS.NEW_CHAT_MESSAGE, message);
            notifyRoomsMutated();
        }
    }

    function sendChatHistory(room, playerId, socket) {
        captureStateChat(room);
        socket.emit(SERVER_EVENTS.CHAT_HISTORY, getChatHistory(room, playerId));
    }

    // ── Turn timer (server-authoritative) ────────────────────────────────
    // A room with a running game may carry a gameState.turnDeadline (set by
    // the engine when the turn-limit variant is on). We arm a single
    // setTimeout per room from that deadline; on expiry the engine
    // auto-resolves the current phase and we re-arm from the fresh deadline.
    // The timer keeps running through disconnects so an AFK player never
    // stalls play.

    /** Cancel the scheduled wake-up without changing the game's saved budget. */
    function clearTurnTimer(roomKey) {
        const h = roomTimers.get(roomKey);
        if (h) { clearTimeout(h); roomTimers.delete(roomKey); }
    }

    /** Schedule one guarded wake-up; long deadlines are checked in safe chunks. */
    function armTurnTimer(room) {
        if (!room) return;
        const roomKey = `${room.gameType}:${room.id}`;
        clearTurnTimer(roomKey);
        if (room.status !== 'playing') return;
        const state = room.gameState;
        const timer = state?.turnTimer;
        if (timer && timer.status !== 'running') return;
        const deadline = timer ? timer.deadlineAt : state?.turnDeadline;
        if (!Number.isSafeInteger(deadline) || deadline < 0) return;
        const revision = timer?.revision;
        const delay = Math.min(2147483647, Math.max(0, deadline - Date.now()));
        /** Ignore callbacks from replaced rooms, states, budgets or scheduler handles. */
        const wake = () => {
            if (roomTimers.get(roomKey) !== handle) return;
            roomTimers.delete(roomKey);
            if (room.gameState !== state || state.turnTimer !== timer || timer?.revision !== revision) return;
            if (typeof roomManager.getRoom === 'function' && roomManager.getRoom(room.gameType, room.id) !== room) return;
            if (!settleExpiredTimer(room)) armTurnTimer(room);
        };
        const handle = setTimeout(wake, delay);
        roomTimers.set(roomKey, handle);
    }

    /** Record private game notifications through the chat pipeline and deliver only to named members. */
    function sendPrivateSystemMessages(room, messages) {
        if (!Array.isArray(messages)) return;
        for (const message of messages) {
            const targets = new Set(message.playerIds || []);
            const descriptor = room.gameType === 'battle-line' && message.message?.code === BATTLE_LINE_PRIVATE_RECORD
                ? readBattleLineRecord(message.message)
                : room.gameType === 'catan' && CATAN_PRIVATE_RECORDS.includes(message.message?.code)
                    ? readCatanRecord(message.message) : null;
            if (targets.size === 0 || (!message.text && !descriptor)) continue;
            sendChatMessage(room, {
                sender: '系统', text: message.text, time: Date.now(),
                isSystem: true, isPrivate: true,
                ...(descriptor && { message: descriptor }),
            }, [...targets]);
        }
    }

    /** Consume expiry before calling a game's optional hook, including late action checks. */
    function settleExpiredTimer(room, nowMs = Date.now()) {
        if (!room || room.status !== 'playing' || !room.gameState) return false;
        if (typeof roomManager.getRoom === 'function' && roomManager.getRoom(room.gameType, room.id) !== room) return false;
        const roomKey = `${room.gameType}:${room.id}`;
        const timer = room.gameState.turnTimer;
        if (timer) {
            if (!expireTimer(timer, nowMs)) return false;
        } else if (!Number.isSafeInteger(room.gameState.turnDeadline) || nowMs < room.gameState.turnDeadline) {
            return false;
        }
        clearTurnTimer(roomKey);
        room.gameState.turnDeadline = null;
        const startedAt = performance.now();
        const wasComplete = Boolean(getGameCompletionReason(room.gameState));
        let res;
        try {
            res = gameDispatcher.processTimeout?.(room.gameType, room.gameState, { rng: Math.random, nowMs });
            if (res?.error) throw new Error('Game timeout action failed');
        } catch (err) {
            if (room.gameState.turnTimer) cancelTimer(room.gameState.turnTimer);
            room.gameState.turnDeadline = null;
            logger.error({
                event: 'game.timeout', result: 'failed',
                gameType: room.gameType, roomId: room.id,
                reason: 'engine_exception', durationMs: Math.round(performance.now() - startedAt), err,
            });
            /** Broadcast only the safe, projected state following an engine failure. */
            emitPerPlayer(room, SERVER_EVENTS.GAME_STATE_UPDATED, view => ({ ...view.gameState, roomId: room.id }));
            /** Give players a public failure message without engine/private details. */
            emitPerPlayer(room, SERVER_EVENTS.GAME_ERROR, () => '计时器自动操作失败，请联系房主', null, GAME_ERROR_CODES.AUTOMATIC_ACTION_FAILED);
            return true;
        }
        sendGameChatMessages(sendSystemChat, room, res?.chatMessages);
        sendPrivateSystemMessages(room, res?.privateMessages);
        /** Publish the new timer and game state through the existing privacy projection. */
        emitPerPlayer(room, SERVER_EVENTS.GAME_STATE_UPDATED, view => ({
            ...view.gameState,
            roomId: room.id,
        }));
        // A hook that keeps a spent legacy deadline must not cause a 0ms loop.
        if (!room.gameState.turnTimer && room.gameState.turnDeadline <= nowMs) room.gameState.turnDeadline = null;
        armTurnTimer(room);
        logger.info({
            event: 'game.timeout', result: 'success',
            gameType: room.gameType, roomId: room.id,
            durationMs: Math.round(performance.now() - startedAt),
        });
        const completionReason = getGameCompletionReason(room.gameState);
        if (!wasComplete && completionReason) {
            logger.info({
                event: 'game.completed', result: 'success',
                gameType: room.gameType, roomId: room.id,
                reason: completionReason, completionSource: 'timeout',
            });
        }
        return true;
    }

    return {
        io,
        roomManager,
        gameDispatcher,
        counters,
        playerSessions,
        roomTimers,
        reactionLimiter,
        joinAddressLimiter,
        joinSessionLimiter,
        chatSessionLimiter,
        notifyTakeover,
        viewRoomForPlayer,
        viewRoomsForPlayer,
        emitPerPlayer,
        notifyRoomsMutated,
        sendSystemChat,
        sendPrivateSystemMessages,
        sendChatMessage,
        sendChatHistory,
        clearTurnTimer,
        armTurnTimer,
        settleExpiredTimer,
    };
}

/**
 * Per-socket registration helpers.
 * Every handler module registers its events through these wrappers.
 */
export function createSocketBinder(ctx, socket, playerId) {
    /**
     * socket.on with a try/catch backstop. A handler exception (e.g. a
     * non-string payload hitting .trim()) is logged and — when the client
     * passed an ack callback — answered with a generic failure, instead of
     * crashing the whole Node process.
     */
    const safeOn = (event, handler) => {
        socket.on(event, (...args) => {
            const startedAt = Date.now();
            try {
                handler(...args);
            } catch (err) {
                socket.data.log.error({
                    event: 'socket.handler_failed', result: 'failed',
                    clientEvent: event, durationMs: Date.now() - startedAt, err,
                });
                const cb = args[args.length - 1];
                if (typeof cb === 'function') {
                    cb({ success: false, code: 'server_request_failed', error: '❌ 服务器处理请求时出错' });
                }
            }
        });
    };

    /**
     * safeOn + session resolution. The handler receives (session, payload,
     * callback). Without a session: answer the callback (unless `silent`)
     * and return.
     */
    const onWithSession = (event, handler, { silent = false } = {}) => {
        safeOn(event, (payload, callback) => {
            const session = ctx.playerSessions.get(playerId);
            if (!session || session.socketId !== socket.id) {
                ctx.counters.staleSocketEvents++;
                if (!socket.data.sessionRejectionLogged) {
                    socket.data.sessionRejectionLogged = true;
                    socket.data.log.warn({
                        event: 'socket.event_rejected', result: 'rejected',
                        clientEvent: event,
                        reason: session ? 'stale_socket' : 'missing_session',
                    });
                }
                if (!silent && typeof callback === 'function') {
                    callback({ success: false, code: 'not_connected_to_room', error: '❌ 未连接到房间' });
                }
                return;
            }
            handler(session, payload, callback);
        });
    };

    return { safeOn, onWithSession };
}

/** Register a read-only time query before room membership, using the safe socket binder. */
export function registerTimeHandlers(ctx, socket, playerId) {
    const { safeOn } = createSocketBinder(ctx, socket, playerId);
    /** Answer only a valid ACK callback; no client-supplied time enters game state. */
    safeOn(CLIENT_EVENTS.SYNC_TIME, (_payload, callback) => {
        if (typeof callback === 'function') callback({ serverNow: Date.now() });
    });
}
