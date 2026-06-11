import { describe, it, expect } from 'vitest';
import { selectOfflineSeated } from './presence.js';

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
