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
});
