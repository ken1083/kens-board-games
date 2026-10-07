import { describe, it, expect } from 'vitest';
import { selectOfflineSeated, selectRoomMembers } from './presence.js';

// `selectOfflineSeated` powers the in-game offline banner. It mirrors the
// lobby's `!seat.online` convention (Room.jsx) — a seated player whose socket
// dropped is "offline". Spectators and online players never appear.
describe('selectOfflineSeated', () => {
    const seatedOnline  = { playerId: 'a', name: 'Alice', seated: true,  online: true };
    const seatedOffline = { playerId: 'b', name: 'Bob',   seated: true,  online: false };
    const specOffline   = { playerId: 'c', name: 'Cara',  seated: false, online: false };
    const specOnline    = { playerId: 'd', name: 'Dan',   seated: false, online: true };

    it('returns only seated AND offline players', () => {
        const out = selectOfflineSeated([seatedOnline, seatedOffline, specOffline, specOnline]);
        expect(out).toEqual([seatedOffline]);
    });

    it('returns [] when everyone seated is online', () => {
        expect(selectOfflineSeated([seatedOnline, specOnline])).toEqual([]);
    });

    it('excludes offline spectators (only seated players matter mid-game)', () => {
        expect(selectOfflineSeated([specOffline])).toEqual([]);
    });

    it('treats missing online as online (no false alarm)', () => {
        // A player object without an explicit `online` field must NOT be flagged
        // offline — matches Room.jsx where only an explicit falsy online greys out.
        expect(selectOfflineSeated([{ playerId: 'e', name: 'Eve', seated: true }])).toEqual([]);
    });

    it('is safe on non-array / nullish input', () => {
        expect(selectOfflineSeated(null)).toEqual([]);
        expect(selectOfflineSeated(undefined)).toEqual([]);
        expect(selectOfflineSeated('nope')).toEqual([]);
    });
});

it('projects only public member metadata and classifies by engine identity, for array and object players', () => {
    const room = { hostId: 'host', players: [
        { playerId: 'a', name: 'Alice', seated: false, online: true, socketId: 'secret-socket' },
        { playerId: 'host', name: 'Ken', seated: true, online: false },
    ] };
    const player = { id: 'a', color: '#ff0000', hand: ['secret'], resources: { ore: 3 } };
    for (const players of [[player], { a: player }]) {
        expect(selectRoomMembers(room, { players })).toEqual([
            { id: 'a', name: 'Alice', role: 'participant', color: '#ff0000', isHost: false, online: true },
            { id: 'host', name: 'Ken', role: 'spectator', color: null, isHost: true, online: false },
        ]);
    }
    expect(player.hand).toEqual(['secret']);
    room.players[0].online = false;
    expect(selectRoomMembers(room, { players: [player] })[0]).toMatchObject({ color: '#ff0000', online: false });
    expect(selectRoomMembers(null, { players: [player] })).toBeNull();
    expect(selectRoomMembers({ players: [] }, { players: [] })).toEqual([]);
});
