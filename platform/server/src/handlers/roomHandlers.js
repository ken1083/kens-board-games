// ─────────────────────────────────────────────────────────────────────────
// Room lifecycle handlers — join/create, rejoin, rename, settings, seats,
// leave, disconnect.
// ─────────────────────────────────────────────────────────────────────────

import { isValidRoomId } from '../../../../shared/validators.js';
import { CLIENT_EVENTS, SERVER_EVENTS } from '../../../../shared/events.js';
import { normalizeGameId } from '../../../../shared/game-registry.js';
import { createSocketBinder } from './context.js';
import { destroyDevRoom, isDevScenarioHost } from './devHandlers.js';
import { clientAddress, fingerprintClientAddress } from '../middlewares/security.js';
import { MAX_ROOM_MEMBERS, MAX_ROOMS_PER_GAME } from '../resourceLimits.js';
import { GAME_REGISTRY } from '../../../../shared/game-registry.js';

function leaveOtherSocketRooms(socket, destinationRoomId) {
    for (const joinedRoom of socket.rooms) {
        if (joinedRoom !== socket.id && joinedRoom !== destinationRoomId) {
            socket.leave(joinedRoom);
        }
    }
}

// Retain memberships, but only the current room may address this transport.
function deactivateOtherRooms(targetRoomId, gameType, playerId, socket, ctx) {
    const { roomManager, emitPerPlayer, viewRoomsForPlayer } = ctx;
    const otherRooms = roomManager
        .findRoomsByPlayerId(playerId)
        .filter(r => r.gameType !== gameType || r.id !== targetRoomId);
    for (const room of otherRooms) {
        const player = room.players.find(member => member.playerId === playerId);
        if (!player.online && !player.socketId) continue;
        if (isDevScenarioHost(room, playerId)) {
            destroyDevRoom(ctx, room, socket.data.log, 'host_left_scenario');
            continue;
        }
        if (player.online) roomManager.markPlayerOffline(room.gameType, room.id, playerId);
        player.socketId = null;
        socket.data.log.info({
            event: 'room.player_offline', result: 'success',
            gameType: room.gameType, roomId: room.id, reason: 'room_switch',
        });
        emitPerPlayer(room, SERVER_EVENTS.ROOM_UPDATED, view => view);
    }
    if (otherRooms.length > 0) {
        const remaining = roomManager.findRoomsByPlayerId(playerId);
        socket.emit(SERVER_EVENTS.ACTIVE_ROOMS_INFO, viewRoomsForPlayer(remaining, playerId));
    }
}

export function registerRoomHandlers(ctx, socket, playerId) {
    const {
        roomManager, playerSessions,
        notifyTakeover, viewRoomForPlayer, viewRoomsForPlayer, emitPerPlayer, notifyRoomsMutated, clearTurnTimer, joinAddressLimiter, joinSessionLimiter,
    } = ctx;
    const { safeOn, onWithSession } = createSocketBinder(ctx, socket, playerId);

    safeOn(CLIENT_EVENTS.JOIN_OR_CREATE_ROOM, (payload, callback) => {
        const address = clientAddress(socket.request);
        const sessionAllowed = joinSessionLimiter.allow(playerId);
        const addressAllowed = sessionAllowed &&
            (process.env.NODE_ENV !== 'production' || joinAddressLimiter.allow(address));
        if (!sessionAllowed || !addressAllowed) {
            ctx.counters.rateLimitDrops.join++;
            ctx.counters.roomActions.rejected++;
            if (!socket.data.joinLimitLogged) {
                socket.data.joinLimitLogged = true;
                socket.data.log.warn({
                    event: 'security.rate_limited', result: 'rejected',
                    scope: sessionAllowed ? 'join_address' : 'join_session',
                    ...(sessionAllowed && { clientKey: fingerprintClientAddress(socket.request) }),
                    limit: sessionAllowed ? 60 : 20, windowMs: 60_000,
                });
            }
            if (callback) callback({ success: false, code: 'rate_limited', error: '请求过于频繁，请稍后再试' });
            return;
        }
        if (!payload || typeof payload !== 'object') {
            ctx.counters.roomActions.rejected++;
            socket.data.log.debug({
                event: 'room.created', result: 'rejected', reason: 'invalid_game_type',
            });
            if (callback) callback({ success: false, code: 'invalid_request', error: '❌ 无效的请求' });
            return;
        }
        let { roomId } = payload;
        const { playerName } = payload;
        const gameType = normalizeGameId(payload.gameType);

        // H5: validate gameType against the registry before any side effects.
        // Without this, a malicious / buggy client can create rooms with
        // arbitrary gameType strings, which break downstream code.
        if (!gameType || typeof gameType !== 'string' ||
            !roomManager.gameRegistry.find(g => g.id === gameType)) {
            const unavailable = GAME_REGISTRY.some(game => game.enabled && game.id === gameType);
            ctx.counters.roomActions.rejected++;
            socket.data.log.debug({
                event: 'room.created', result: 'rejected',
                reason: unavailable ? 'game_unavailable' : 'invalid_game_type',
            });
            if (callback) callback({
                success: false,
                code: unavailable ? 'game_unavailable' : 'invalid_game_type',
                error: unavailable ? '该游戏暂不可用，请返回大厅选择其他游戏' : '❌ 未知或缺失的游戏类型',
            });
            return;
        }
        // roomId 必须是字符串或空值（数字等其它类型会让 .toUpperCase() 抛异常）
        if (roomId != null && typeof roomId !== 'string') {
            ctx.counters.roomActions.rejected++;
            socket.data.log.debug({
                event: 'room.joined', result: 'rejected', gameType,
                reason: 'invalid_room_id',
            });
            if (callback) callback({ success: false, code: 'invalid_room_code', error: '❌ 无效的房间号' });
            return;
        }

        roomId = roomId ? roomId.toUpperCase() : null;

        if (!roomId) {
            const room = roomManager.createRoom(playerId, socket.id, playerName, gameType);
            if (!room) {
                ctx.counters.roomActions.rejected++;
                socket.data.log.warn({
                    event: 'room.created', result: 'rejected', gameType,
                    reason: 'room_capacity',
                    current: MAX_ROOMS_PER_GAME, limit: MAX_ROOMS_PER_GAME,
                });
                if (callback) callback({ success: false, code: 'room_capacity', error: '该游戏的房间数量已达到服务器上限，请稍后再试' });
                return;
            }
            // Dev scenario rooms are destroyed when the host leaves and never persisted.
            if (payload.devScenario === true && process.env.NODE_ENV !== 'production') room.devScenario = true;
            const compositeRoomId = `${gameType}:${room.id}`;
            socket.join(compositeRoomId);
            leaveOtherSocketRooms(socket, compositeRoomId);
            deactivateOtherRooms(room.id, gameType, playerId, socket, ctx);
            notifyTakeover(playerId, socket);
            playerSessions.set(playerId, { gameType, roomId: room.id, socketId: socket.id });
            notifyRoomsMutated();   // 建房只走回调、无广播 → 手动触发快照
            ctx.counters.roomActions.success++;
            socket.data.log.info({
                event: 'room.created', result: 'success', gameType, roomId: room.id,
                creation: 'explicit', memberCount: room.players.length,
            });
            if (callback) callback({ success: true, room: viewRoomForPlayer(room, playerId) });
            return;
        }

        if (!isValidRoomId(roomId)) {
            ctx.counters.roomActions.rejected++;
            socket.data.log.debug({
                event: 'room.joined', result: 'rejected', gameType,
                reason: 'invalid_room_id',
            });
            if (callback) callback({ success: false, code: 'room_code_format', error: '❌ 房间号必须是4个字符，仅能包含字母和数字 (A-Z, 0-9)' });
            return;
        }

        const result = roomManager.joinRoom(roomId, playerId, socket.id, playerName, gameType);
        if (result.error) {
            ctx.counters.roomActions.rejected++;
            if (result.code === 'room_capacity') {
                socket.data.log.warn({
                    event: 'room.created', result: 'rejected', gameType,
                    reason: result.code, current: MAX_ROOMS_PER_GAME, limit: MAX_ROOMS_PER_GAME,
                });
            } else {
                const current = roomManager.getRoom(gameType, roomId)?.players.length;
                socket.data.log[result.code === 'member_capacity' ? 'warn' : 'info']({
                    event: 'room.joined', result: 'rejected', gameType, roomId,
                    reason: result.code,
                    ...(result.code === 'member_capacity' && {
                        current, limit: MAX_ROOM_MEMBERS,
                    }),
                });
            }
            if (callback) callback({ success: false, code: result.code, error: result.error });
            return;
        }

        const compositeRoomId = `${gameType}:${result.room.id}`;
        socket.join(compositeRoomId);
        leaveOtherSocketRooms(socket, compositeRoomId);
        deactivateOtherRooms(result.room.id, gameType, playerId, socket, ctx);
        notifyTakeover(playerId, socket);
        playerSessions.set(playerId, { gameType, roomId: result.room.id, socketId: socket.id });

        // 广播给其他人(per-player redaction); 自己通过 callback 拿到
        emitPerPlayer(result.room, SERVER_EVENTS.ROOM_UPDATED, v => v, socket.id);
        ctx.counters.roomActions.success++;
        if (result.isNew) {
            socket.data.log.info({
                event: 'room.created', result: 'success', gameType, roomId: result.room.id,
                creation: 'join_missing_room', memberCount: result.room.players.length,
            });
        } else {
            socket.data.log.info({
                event: 'room.joined', result: 'success', gameType, roomId: result.room.id,
                joinType: result.isRejoin ? 'existing_member' : 'new_member',
                memberCount: result.room.players.length,
            });
        }
        // isNew=true 表示客户端用一个不存在的房间号 join，服务器自动创建了它。
        if (callback) callback({ success: true, room: viewRoomForPlayer(result.room, playerId), isNew: !!result.isNew });
    });

    safeOn(CLIENT_EVENTS.REJOIN_ROOM, (payload, callback) => {
        if (!payload || typeof payload !== 'object') {
            ctx.counters.roomActions.rejected++;
            socket.data.log.debug({
                event: 'room.rejoined', result: 'rejected', reason: 'invalid_payload',
            });
            if (callback) callback({
                success: false,
                code: 'invalid_rejoin',
                error: '❌ 无效的重连请求',
            });
            return;
        }
        const { roomId } = payload;
        const gameId = normalizeGameId(payload.gameId);
        if (typeof roomId !== 'string' || typeof gameId !== 'string' || !roomId || !gameId ||
            !roomManager.gameRegistry.some(game => game.id === gameId)) {
            const unavailable = GAME_REGISTRY.some(game => game.enabled && game.id === gameId)
                && !roomManager.gameRegistry.some(game => game.id === gameId);
            ctx.counters.roomActions.rejected++;
            socket.data.log.debug({
                event: 'room.rejoined', result: 'rejected',
                reason: unavailable ? 'game_unavailable' : 'invalid_payload',
            });
            if (callback) callback({
                success: false,
                code: unavailable ? 'game_unavailable' : 'invalid_rejoin',
                error: unavailable ? '该游戏暂不可用，请返回大厅选择其他游戏' : '❌ 无效的重连请求',
            });
            return;
        }
        const normalizedRoomId = roomId.trim().toUpperCase();
        if (!isValidRoomId(normalizedRoomId)) {
            ctx.counters.roomActions.rejected++;
            socket.data.log.debug({
                event: 'room.rejoined', result: 'rejected', reason: 'invalid_payload',
            });
            socket.emit(SERVER_EVENTS.REJOIN_FAILED);
            if (callback) callback({
                success: false,
                code: 'room_or_member_not_found',
                error: '❌ 房间不存在或您不在该房间中',
            });
            return;
        }

        const compositeRoomId = `${gameId}:${normalizedRoomId}`;

        const room = roomManager.rejoinRoom(gameId, normalizedRoomId, playerId, socket.id);
        if (room) {
            socket.join(compositeRoomId);
            leaveOtherSocketRooms(socket, compositeRoomId);
            deactivateOtherRooms(normalizedRoomId, gameId, playerId, socket, ctx);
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
            ctx.sendChatHistory(room, playerId, socket);
            ctx.counters.roomActions.success++;
            socket.data.log.info({
                event: 'room.rejoined', result: 'success',
                gameType: gameId, roomId: room.id, roomStatus: room.status,
            });
            if (callback) callback({ success: true });
        } else {
            ctx.counters.roomActions.rejected++;
            socket.data.log.info({
                event: 'room.rejoined', result: 'rejected',
                gameType: gameId, roomId: normalizedRoomId,
                reason: 'room_or_member_not_found',
            });
            socket.emit(SERVER_EVENTS.REJOIN_FAILED);
            if (callback) callback({
                success: false,
                code: 'room_or_member_not_found',
                error: '❌ 房间不存在或您不在该房间中',
            });
        }
    });

    onWithSession(CLIENT_EVENTS.RENAME, (session, newName) => {
        if (roomManager.renamePlayer(session.gameType, session.roomId, playerId, newName)) {
            const room = roomManager.getRoom(session.gameType, session.roomId);
            emitPerPlayer(room, SERVER_EVENTS.ROOM_UPDATED, v => v);
            ctx.counters.roomActions.success++;
            socket.data.log.info({
                event: 'room.renamed', result: 'success',
                gameType: session.gameType, roomId: session.roomId,
            });
        } else {
            ctx.counters.roomActions.rejected++;
            socket.data.log.debug({
                event: 'room.renamed', result: 'rejected',
                gameType: session.gameType, roomId: session.roomId,
                reason: 'not_applied',
            });
        }
    }, { silent: true });

    onWithSession(CLIENT_EVENTS.CHANGE_SETTINGS, (session, newSettings) => {
        if (roomManager.updateSettings(session.gameType, session.roomId, playerId, newSettings)) {
            const room = roomManager.getRoom(session.gameType, session.roomId);
            emitPerPlayer(room, SERVER_EVENTS.ROOM_UPDATED, v => v);
            const loggedSettings = {
                ...(Object.hasOwn(newSettings, 'maxPlayers') && { maxPlayers: room.settings.maxPlayers }),
                ...(Object.hasOwn(newSettings, 'mode') && { mode: room.settings.mode }),
            };
            ctx.counters.roomActions.success++;
            socket.data.log.info({
                event: 'room.settings_changed', result: 'success',
                gameType: session.gameType, roomId: session.roomId,
                changedKeys: Object.keys(loggedSettings), settings: loggedSettings,
            });
        } else {
            ctx.counters.roomActions.rejected++;
            socket.data.log.debug({
                event: 'room.settings_changed', result: 'rejected',
                gameType: session.gameType, roomId: session.roomId,
                reason: 'not_applied',
            });
        }
    }, { silent: true });

    // ── 座位 / 观战事件 ──────────────────────────────────────────────────

    onWithSession(CLIENT_EVENTS.TAKE_SEAT, (session, payload, callback) => {
        const seatIndex = payload?.seatIndex;
        const result = roomManager.takeSeat(session.gameType, session.roomId, playerId, seatIndex);
        if (result.success) {
            emitPerPlayer(result.room, SERVER_EVENTS.ROOM_UPDATED, v => v);
            ctx.counters.roomActions.success++;
            socket.data.log.info({
                event: 'room.seat_changed', result: 'success',
                gameType: session.gameType, roomId: session.roomId,
                action: 'take', seatIndex,
            });
            if (callback) callback({ success: true });
        } else {
            ctx.counters.roomActions.rejected++;
            socket.data.log.info({
                event: 'room.seat_changed', result: 'rejected',
                gameType: session.gameType, roomId: session.roomId,
                action: 'take', reason: result.code,
                ...(result.code !== 'invalid_seat' && Number.isInteger(seatIndex) && { seatIndex }),
            });
            if (callback) callback({
                success: false,
                code: result.code === 'game_in_progress' ? 'seat_game_started' : result.code,
                error: result.error,
            });
        }
    });

    onWithSession(CLIENT_EVENTS.LEAVE_SEAT, (session, _payload, callback) => {
        const seatIndex = roomManager.getRoom(session.gameType, session.roomId)
            ?.players.find(player => player.playerId === playerId)?.seatIndex;
        const result = roomManager.leaveSeat(session.gameType, session.roomId, playerId);
        if (result.success) {
            emitPerPlayer(result.room, SERVER_EVENTS.ROOM_UPDATED, v => v);
            ctx.counters.roomActions.success++;
            socket.data.log.info({
                event: 'room.seat_changed', result: 'success',
                gameType: session.gameType, roomId: session.roomId,
                action: 'leave', seatIndex,
            });
            if (callback) callback({ success: true });
        } else {
            ctx.counters.roomActions.rejected++;
            socket.data.log.info({
                event: 'room.seat_changed', result: 'rejected',
                gameType: session.gameType, roomId: session.roomId,
                action: 'leave', reason: result.code,
            });
            if (callback) callback({
                success: false,
                code: result.code === 'game_in_progress' ? 'leave_seat_game_started' : result.code,
                error: result.error,
            });
        }
    });

    onWithSession(CLIENT_EVENTS.LEAVE_ROOM, (session) => {
        const scenarioRoom = roomManager.getRoom(session.gameType, session.roomId);
        if (isDevScenarioHost(scenarioRoom, playerId)) {
            destroyDevRoom(ctx, scenarioRoom, socket.data.log, 'host_left_room');
            ctx.counters.roomActions.success++;
            socket.emit(SERVER_EVENTS.ACTIVE_ROOMS_INFO, viewRoomsForPlayer(roomManager.findRoomsByPlayerId(playerId), playerId));
            return;
        }
        const result = roomManager.leaveRoom(session.gameType, session.roomId, playerId);
        playerSessions.delete(playerId);
        const compositeRoomId = `${session.gameType}:${session.roomId}`;
        socket.leave(compositeRoomId);

        if (result && !result.destroyed) {
            ctx.counters.roomActions.success++;
            socket.data.log.info({
                event: 'room.left', result: 'success',
                gameType: session.gameType, roomId: session.roomId,
                leaveType: result.markedOffline ? 'marked_offline' : 'removed',
                ...(result.markedOffline
                    ? { roomStatus: result.room.status }
                    : { memberCount: result.room.players.length }),
            });
            if (result.hostTransfer) {
                socket.data.log.info({
                    event: 'room.host_transferred', result: 'success',
                    gameType: session.gameType, roomId: session.roomId,
                    ...result.hostTransfer, reason: 'host_left',
                });
            }
            emitPerPlayer(result.room, SERVER_EVENTS.ROOM_UPDATED, v => v);
        } else if (result && result.destroyed) {
            ctx.counters.roomActions.success++;
            socket.data.log.info({
                event: 'room.destroyed', result: 'success',
                gameType: session.gameType, roomId: session.roomId, reason: 'empty',
            });
            clearTurnTimer(compositeRoomId);
            notifyRoomsMutated();   // 房间销毁不广播，但快照必须更新
        } else {
            ctx.counters.roomActions.rejected++;
            socket.data.log.info({
                event: 'room.left', result: 'rejected',
                gameType: session.gameType, roomId: session.roomId,
                reason: 'room_not_found',
            });
        }

        const playerRooms = roomManager.findRoomsByPlayerId(playerId);
        socket.emit(SERVER_EVENTS.ACTIVE_ROOMS_INFO, viewRoomsForPlayer(playerRooms, playerId));
    }, { silent: true });

    safeOn('disconnect', reason => {
        const session = playerSessions.get(playerId);
        const current = session?.socketId === socket.id;
        socket.data.log.info({
            event: 'socket.disconnected', result: 'success', reason,
            sessionState: current ? 'current' : 'stale',
            gameType: current ? session.gameType : undefined,
            roomId: current ? session.roomId : undefined,
            roomEffect: current ? 'marked_offline' : 'none',
        });
        if (!current) return;
        const scenarioRoom = roomManager.getRoom(session.gameType, session.roomId);
        if (isDevScenarioHost(scenarioRoom, playerId)) {
            destroyDevRoom(ctx, scenarioRoom, socket.data.log, 'host_disconnected');
            return;
        }
        const room = roomManager.markPlayerOffline(session.gameType, session.roomId, playerId);
        playerSessions.delete(playerId);
        if (room) {
            socket.data.log.info({
                event: 'room.player_offline', result: 'success',
                gameType: session.gameType, roomId: session.roomId,
                reason: 'socket_disconnect', roomStatus: room.status,
            });
            emitPerPlayer(room, SERVER_EVENTS.ROOM_UPDATED, view => view);
        }
    });
}
