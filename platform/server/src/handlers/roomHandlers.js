// ─────────────────────────────────────────────────────────────────────────
// Room lifecycle handlers — join/create, rejoin, rename, settings, seats,
// leave, disconnect.
// ─────────────────────────────────────────────────────────────────────────

import logger from '../utils/logger.js';
import { isValidRoomId } from '../../../../shared/validators.js';
import { CLIENT_EVENTS, SERVER_EVENTS } from '../../../../shared/events.js';
import { createSocketBinder } from './context.js';
import { clientAddress, createFixedWindowLimiter } from '../middlewares/security.js';

// 强制"一游一房"：把玩家从所有与 targetRoomId 不同的同类型房间里踢出。
// targetRoomId 可以是 null（新建房间时还没有目标 ID）。
function evictFromSameTypeRooms(targetRoomId, gameType, playerId, socket, ctx) {
    const { roomManager, emitPerPlayer, notifyRoomsMutated, viewRoomForPlayer } = ctx;
    const sameTypeRooms = roomManager
        .findRoomsByPlayerId(playerId)
        .filter(r => r.gameType === gameType && r.id !== targetRoomId);
    for (const staleRoom of sameTypeRooms) {
        const leaveResult = roomManager.leaveRoom(staleRoom.gameType, staleRoom.id, playerId);
        if (leaveResult && !leaveResult.destroyed) {
            emitPerPlayer(leaveResult.room, SERVER_EVENTS.ROOM_UPDATED, v => v);
        } else if (leaveResult && leaveResult.destroyed) {
            notifyRoomsMutated();
        }
    }
    if (sameTypeRooms.length > 0) {
        const remaining = roomManager.findRoomsByPlayerId(playerId);
        socket.emit(SERVER_EVENTS.ACTIVE_ROOMS_INFO, remaining.map(r => viewRoomForPlayer(r, playerId)));
    }
}

export function registerRoomHandlers(ctx, socket, playerId) {
    const {
        roomManager, playerSessions,
        notifyTakeover, viewRoomForPlayer, emitPerPlayer, notifyRoomsMutated, clearTurnTimer, joinAddressLimiter,
    } = ctx;
    const { safeOn, onWithSession } = createSocketBinder(ctx, socket, playerId);
    const joinLimiter = createFixedWindowLimiter({ limit: 20, windowMs: 60_000 });

    safeOn(CLIENT_EVENTS.JOIN_OR_CREATE_ROOM, (payload, callback) => {
        const address = clientAddress(socket.request);
        if (!joinLimiter.allow('join') ||
            (process.env.NODE_ENV === 'production' && !joinAddressLimiter.allow(address))) {
            if (!socket.data.joinLimitLogged) {
                socket.data.joinLimitLogged = true;
                logger.warn(`Rejected join request: rate limit (address=${address})`);
            }
            if (callback) callback({ success: false, error: '请求过于频繁，请稍后再试' });
            return;
        }
        if (!payload || typeof payload !== 'object') {
            if (callback) callback({ success: false, error: '❌ 无效的请求' });
            return;
        }
        let { roomId } = payload;
        const { playerName, gameType } = payload;

        // H5: validate gameType against the registry before any side effects.
        // Without this, a malicious / buggy client can create rooms with
        // arbitrary gameType strings, which break downstream code.
        if (!gameType || typeof gameType !== 'string' ||
            !roomManager.gameRegistry.find(g => g.id === gameType)) {
            if (callback) callback({ success: false, error: '❌ 未知或缺失的游戏类型' });
            return;
        }
        // roomId 必须是字符串或空值（数字等其它类型会让 .toUpperCase() 抛异常）
        if (roomId != null && typeof roomId !== 'string') {
            if (callback) callback({ success: false, error: '❌ 无效的房间号' });
            return;
        }

        roomId = roomId ? roomId.toUpperCase() : null;

        const currentRooms = Array.from(socket.rooms);
        currentRooms.forEach(r => {
            if (r !== socket.id) socket.leave(r);
        });

        if (!roomId) {
            const room = roomManager.createRoom(playerId, socket.id, playerName, gameType);
            const compositeRoomId = `${gameType}:${room.id}`;
            socket.join(compositeRoomId);
            // 一游一房：建房成功后才清除其它同类型房间。早于此处会在一次
            // 失败的加入里白白把玩家踢出原房间（bug #2）。
            evictFromSameTypeRooms(room.id, gameType, playerId, socket, ctx);
            notifyTakeover(playerId, socket);
            playerSessions.set(playerId, { gameType, roomId: room.id, socketId: socket.id });
            notifyRoomsMutated();   // 建房只走回调、无广播 → 手动触发快照
            if (callback) callback({ success: true, room: viewRoomForPlayer(room, playerId) });
            return;
        }

        if (!isValidRoomId(roomId)) {
            if (callback) callback({ success: false, error: '❌ 房间号必须是4个字符，仅能包含字母和数字 (A-Z, 0-9)' });
            return;
        }

        const result = roomManager.joinRoom(roomId, playerId, socket.id, playerName, gameType);
        if (result.error) {
            if (callback) callback({ success: false, error: result.error });
            return;
        }

        const compositeRoomId = `${gameType}:${result.room.id}`;
        socket.join(compositeRoomId);
        // 一游一房：加入成功后才清除其它同类型房间（同 bug #2，失败时绝不清）
        evictFromSameTypeRooms(result.room.id, gameType, playerId, socket, ctx);
        notifyTakeover(playerId, socket);
        playerSessions.set(playerId, { gameType, roomId: result.room.id, socketId: socket.id });

        // 广播给其他人(per-player redaction); 自己通过 callback 拿到
        emitPerPlayer(result.room, SERVER_EVENTS.ROOM_UPDATED, v => v, socket.id);
        // isNew=true 表示客户端用一个不存在的房间号 join，服务器自动创建了它。
        if (callback) callback({ success: true, room: viewRoomForPlayer(result.room, playerId), isNew: !!result.isNew });
    });

    safeOn(CLIENT_EVENTS.REJOIN_ROOM, (payload) => {
        if (!payload || typeof payload !== 'object') return;
        const { roomId, gameId } = payload;
        if (typeof roomId !== 'string' || typeof gameId !== 'string' || !roomId || !gameId) return;
        const normalizedRoomId = roomId.trim().toUpperCase();

        const compositeRoomId = `${gameId}:${normalizedRoomId}`;

        const currentRooms = Array.from(socket.rooms);
        currentRooms.forEach(r => {
            if (r !== socket.id && r !== compositeRoomId) socket.leave(r);
        });

        const room = roomManager.rejoinRoom(gameId, normalizedRoomId, playerId, socket.id);
        if (room) {
            socket.join(compositeRoomId);
            // 一游一房：rejoin 成功后才清除其它同类型房间。早于此处会在 rejoin
            // 失败（房间已销毁）时白白踢掉玩家所在的其它房间（bug #3）——而
            // REJOIN 在每次自动重连时都会触发，一次网络抖动就可能误伤。
            evictFromSameTypeRooms(normalizedRoomId, gameId, playerId, socket, ctx);
            notifyTakeover(playerId, socket);
            playerSessions.set(playerId, { gameType: gameId, roomId: room.id, socketId: socket.id });

            const selfView = viewRoomForPlayer(room, playerId);
            socket.emit(SERVER_EVENTS.ROOM_UPDATED, selfView);
            if (room.status === 'playing') {
                socket.emit(SERVER_EVENTS.GAME_STARTED, {
                    room: selfView,
                    gameState: selfView.gameState,
                    roomId: room.id
                });
            }
            // 其他人也要被告知该玩家回来了 (per-player redaction)
            emitPerPlayer(room, SERVER_EVENTS.ROOM_UPDATED, v => v, socket.id);
        } else {
            logger.info(`[Rejoin Failed] Player ${playerId} tried to rejoin non-existent room ${compositeRoomId}`);
            socket.emit(SERVER_EVENTS.REJOIN_FAILED);
        }
    });

    onWithSession(CLIENT_EVENTS.RENAME, (session, newName) => {
        if (roomManager.renamePlayer(session.gameType, session.roomId, playerId, newName)) {
            const room = roomManager.getRoom(session.gameType, session.roomId);
            emitPerPlayer(room, SERVER_EVENTS.ROOM_UPDATED, v => v);
        }
    }, { silent: true });

    onWithSession(CLIENT_EVENTS.CHANGE_SETTINGS, (session, newSettings) => {
        if (roomManager.updateSettings(session.gameType, session.roomId, playerId, newSettings)) {
            const room = roomManager.getRoom(session.gameType, session.roomId);
            emitPerPlayer(room, SERVER_EVENTS.ROOM_UPDATED, v => v);
        }
    }, { silent: true });

    // ── 座位 / 观战事件 ──────────────────────────────────────────────────

    onWithSession(CLIENT_EVENTS.TAKE_SEAT, (session, payload, callback) => {
        const seatIndex = payload?.seatIndex;
        const result = roomManager.takeSeat(session.gameType, session.roomId, playerId, seatIndex);
        if (result.success) {
            emitPerPlayer(result.room, SERVER_EVENTS.ROOM_UPDATED, v => v);
            if (callback) callback({ success: true });
        } else {
            if (callback) callback({ success: false, error: result.error });
        }
    });

    onWithSession(CLIENT_EVENTS.LEAVE_SEAT, (session, _payload, callback) => {
        const result = roomManager.leaveSeat(session.gameType, session.roomId, playerId);
        if (result.success) {
            emitPerPlayer(result.room, SERVER_EVENTS.ROOM_UPDATED, v => v);
            if (callback) callback({ success: true });
        } else {
            if (callback) callback({ success: false, error: result.error });
        }
    });

    onWithSession(CLIENT_EVENTS.LEAVE_ROOM, (session) => {
        // Stale-socket guard (same reasoning as `disconnect`): a LEAVE_ROOM
        // from a superseded socket must not remove the live player.
        if (session.socketId !== socket.id) return;

        const result = roomManager.leaveRoom(session.gameType, session.roomId, playerId);
        playerSessions.delete(playerId);
        const compositeRoomId = `${session.gameType}:${session.roomId}`;
        socket.leave(compositeRoomId);

        if (result && !result.destroyed) {
            emitPerPlayer(result.room, SERVER_EVENTS.ROOM_UPDATED, v => v);
        } else if (result && result.destroyed) {
            clearTurnTimer(compositeRoomId);
            notifyRoomsMutated();   // 房间销毁不广播，但快照必须更新
        }

        const playerRooms = roomManager.findRoomsByPlayerId(playerId);
        socket.emit(SERVER_EVENTS.ACTIVE_ROOMS_INFO, playerRooms.map(r => viewRoomForPlayer(r, playerId)));
    }, { silent: true });

    onWithSession('disconnect', (session) => {
        // Stale-socket guard: a late disconnect from a superseded socket (the
        // player already rejoined on a newer socket) must NOT flip the live
        // player offline. Only act if this socket IS the player's current one.
        if (session.socketId !== socket.id) return;

        const room = roomManager.markPlayerOffline(session.gameType, session.roomId, playerId);
        playerSessions.delete(playerId);

        if (room) {
            emitPerPlayer(room, SERVER_EVENTS.ROOM_UPDATED, v => v);
        }
    }, { silent: true });
}
