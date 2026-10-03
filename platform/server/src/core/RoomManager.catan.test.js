// RoomManager · generic variant-schema validation for Catan settings.
// This suite imports RoomManager directly (no express), so it runs in the
// worktree even when server runtime deps are absent.

import { describe, it, expect, beforeEach } from 'vitest';
import rm from './RoomManager.js';

describe('RoomManager.updateSettings · catan variant schema', () => {
    beforeEach(() => {
        rm.rooms.clear();
        rm.createRoom('host', 'sock', 'Host', 'catan', 'ROOM');
    });

    it('enforces the registered Catan capacity range of two to four seats', () => {
        expect(rm.updateSettings('catan', 'ROOM', 'host', { maxPlayers: 1 })).toBe(false);
        expect(rm.rooms.get('catan:ROOM').settings.maxPlayers).toBe(4);
        for (const maxPlayers of [2, 3, 4]) {
            expect(rm.updateSettings('catan', 'ROOM', 'host', { maxPlayers })).toBe(true);
            expect(rm.rooms.get('catan:ROOM').settings.maxPlayers).toBe(maxPlayers);
        }
        expect(rm.updateSettings('catan', 'ROOM', 'host', { maxPlayers: 5 })).toBe(false);
        expect(rm.rooms.get('catan:ROOM').settings.maxPlayers).toBe(4);
    });

    it('accepts a valid friendlyRobber toggle and merges it', () => {
        const ok = rm.updateSettings('catan', 'ROOM', 'host', { catan: { friendlyRobber: false } });
        expect(ok).toBe(true);
        expect(rm.rooms.get('catan:ROOM').settings.catan.friendlyRobber).toBe(false);
    });

    it('accepts redTokensNotAdjacent (now schema-driven)', () => {
        const ok = rm.updateSettings('catan', 'ROOM', 'host', { catan: { redTokensNotAdjacent: false } });
        expect(ok).toBe(true);
        expect(rm.rooms.get('catan:ROOM').settings.catan.redTokensNotAdjacent).toBe(false);
    });

    it('deep-merges a partial bag without clobbering siblings', () => {
        rm.updateSettings('catan', 'ROOM', 'host', { catan: { map: 'FOG_ISLAND' } });
        rm.updateSettings('catan', 'ROOM', 'host', { catan: { friendlyRobber: false } });
        const cat = rm.rooms.get('catan:ROOM').settings.catan;
        expect(cat.map).toBe('FOG_ISLAND');
        expect(cat.friendlyRobber).toBe(false);
    });

    it('rejects an illegal enum value (whole update fails)', () => {
        const ok = rm.updateSettings('catan', 'ROOM', 'host', { catan: { map: 'ATLANTIS' } });
        expect(ok).toBe(false);
        expect(rm.rooms.get('catan:ROOM').settings.catan?.map).not.toBe('ATLANTIS');
    });

    it('rejects a non-boolean for a boolean variant', () => {
        const ok = rm.updateSettings('catan', 'ROOM', 'host', { catan: { friendlyRobber: 'yes' } });
        expect(ok).toBe(false);
    });

    it('accepts an in-range number variant (discardLimit)', () => {
        const ok = rm.updateSettings('catan', 'ROOM', 'host', { catan: { discardLimit: 10 } });
        expect(ok).toBe(true);
        expect(rm.rooms.get('catan:ROOM').settings.catan.discardLimit).toBe(10);
    });

    it('rejects an out-of-range / non-integer number variant', () => {
        expect(rm.updateSettings('catan', 'ROOM', 'host', { catan: { discardLimit: 21 } })).toBe(false);
        expect(rm.updateSettings('catan', 'ROOM', 'host', { catan: { discardLimit: 6.5 } })).toBe(false);
    });

    it('accepts null for an auto-capable number variant (goalVp), rejects it otherwise', () => {
        expect(rm.updateSettings('catan', 'ROOM', 'host', { catan: { goalVp: null } })).toBe(true);
        expect(rm.rooms.get('catan:ROOM').settings.catan.goalVp).toBeNull();
        expect(rm.updateSettings('catan', 'ROOM', 'host', { catan: { goalVp: 12 } })).toBe(true);
        expect(rm.rooms.get('catan:ROOM').settings.catan.goalVp).toBe(12);
        expect(rm.updateSettings('catan', 'ROOM', 'host', { catan: { discardLimit: null } })).toBe(false);
    });
});
