import { useState, useEffect } from 'react';
import { socket } from '@services/socket';
import { SERVER_EVENTS } from '@shared/events';
import { selectOfflineSeated } from '@/lib/presence';

/**
 * Live list of seated-but-offline players for the room the user is currently in.
 *
 * The server already broadcasts ROOM_UPDATED to every socket in the room
 * (including those on the /play route) whenever a player disconnects or
 * reconnects — see the disconnect / REJOIN handlers in roomHandlers.js. We just
 * listen for it here; no new server event is needed. The initial snapshot also
 * arrives via ROOM_UPDATED, emitted in response to the REJOIN_ROOM that
 * useGameState fires on mount.
 *
 * Returns [] until the first ROOM_UPDATED for this room lands (and in dev
 * preview mode, where socket emits are swallowed and no event ever arrives).
 *
 * @param {string} roomId  raw room id from the route (may be lower-case)
 * @returns {Array} seated offline players (see selectOfflineSeated)
 */
export function useRoomPresence(roomId, gameId) {
    const [players, setPlayers] = useState([]);
    const normalizedRoomId = roomId?.trim().toUpperCase();

    useEffect(() => {
        if (!normalizedRoomId) return undefined;

        const handleRoomUpdated = (room) => {
            if (room?.id === normalizedRoomId && room.gameType === gameId) setPlayers(room.players || []);
        };

        socket.on(SERVER_EVENTS.ROOM_UPDATED, handleRoomUpdated);
        return () => socket.off(SERVER_EVENTS.ROOM_UPDATED, handleRoomUpdated);
    }, [normalizedRoomId, gameId]);

    return selectOfflineSeated(players);
}
