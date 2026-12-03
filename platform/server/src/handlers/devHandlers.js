// ─────────────────────────────────────────────────────────────────────────
// Dev-only handlers.
// ─────────────────────────────────────────────────────────────────────────

import { CLIENT_EVENTS, SERVER_EVENTS } from '../../../../shared/events.js';
import { createSocketBinder } from './context.js';

export function destroyDevRoom(ctx, room, log, reason) {
    const { roomManager, playerSessions, clearTurnTimer, notifyRoomsMutated, io } = ctx;
    const { gameType, id: roomId } = room;
    const roomKey = `${gameType}:${roomId}`;
    const destroyed = roomManager.destroyRoom(gameType, roomId);
    for (const player of destroyed.players) {
        const current = playerSessions.get(player.playerId);
        if (current?.gameType === gameType && current.roomId === roomId) {
            playerSessions.delete(player.playerId);
        }
    }
    clearTurnTimer(roomKey);
    io.in(roomKey).socketsLeave(roomKey);
    notifyRoomsMutated();
    log.info({ event: 'dev.room_destroyed', result: 'success', gameType, roomId, reason });
}

// A dev scenario room only lives while its host page is open.
export const isDevScenarioHost = (room, playerId) => room?.devScenario === true && room.hostId === playerId;

export function registerDevHandlers(ctx, socket, playerId) {
    const {
        roomManager, gameDispatcher, emitPerPlayer, armTurnTimer, viewRoomsForPlayer,
    } = ctx;
    const { safeOn, onWithSession } = createSocketBinder(ctx, socket, playerId);

    // ── DEV_SEED_STATE ────────────────────────────────────────────────────
    // Dev-only escape hatch for the debug-game tool: the host of an active
    // room may overwrite the live gameState with a prepared snapshot so the
    // debug session can jump to a target scenario without replaying setup.
    //
    // Guards (all required):
    //   • NODE_ENV !== 'production' — disabled entirely in prod builds.
    //   • Caller must be host of the room.
    //   • Room must be in 'playing' status (so room.gameState already exists
    //     and the broadcast path makes sense).
    safeOn(CLIENT_EVENTS.DEV_SEED_STATE, (payload) => {
        if (process.env.NODE_ENV === 'production') return;
        const { roomId, gameType, gameState } = payload || {};
        if (!roomId || !gameType || !gameState) return;
        const room = roomManager.getRoom(gameType, roomId);
        if (!room || room.status !== 'playing') return;
        if (room.hostId !== playerId) return;
        room.gameState = gameState;
        gameDispatcher.refreshTurnDeadline(room.gameType, room.gameState);
        emitPerPlayer(room, SERVER_EVENTS.GAME_STATE_UPDATED, view => ({
            ...view.gameState,
            roomId,
        }));
        socket.data.log.debug({
            event: 'dev.state_seeded', result: 'success', gameType, roomId,
        });
        armTurnTimer(room);
    });

    onWithSession(CLIENT_EVENTS.DEV_DESTROY_ROOM, (_session, payload, callback) => {
        if (process.env.NODE_ENV === 'production') {
            if (callback) callback({ success: false });
            return;
        }
        const { gameType, roomId } = payload || {};
        if (typeof gameType !== 'string' || typeof roomId !== 'string') {
            if (callback) callback({ success: false });
            return;
        }
        const room = roomManager.getRoom(gameType, roomId);
        if (!room || room.hostId !== playerId) {
            if (callback) callback({ success: false });
            return;
        }
        destroyDevRoom(ctx, room, socket.data.log, 'host_request');
        const playerRooms = roomManager.findRoomsByPlayerId(playerId);
        socket.emit(SERVER_EVENTS.ACTIVE_ROOMS_INFO, viewRoomsForPlayer(playerRooms, playerId));
        if (callback) callback({ success: true });
    });
}
