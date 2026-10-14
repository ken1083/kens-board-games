import { beforeEach, describe, expect, it } from 'vitest';
import rm from './RoomManager.js';
import engine from '../../../../games/high-society/backend/engine.js';
import { GAME_REGISTRY } from '../../../../shared/game-registry.js';

describe('High Society room variants reach the engine', () => {
    beforeEach(() => {
        rm.rooms.clear();
        rm.createRoom('host', 'socket', 'Host', 'high-society', 'ROOM');
    });

    it('registers LOWEST as the default and accepts both choices', () => {
        const variant = GAME_REGISTRY.find(game => game.id === 'high-society').variants[0];
        expect(variant.default).toBe('LOWEST');
        const room = rm.getRoom('high-society', 'ROOM');
        const players = ['host', 'B', 'C'].map(playerId => ({ playerId, name: playerId }));
        expect(engine.initializeGame(players, room).settings.fauxPasDiscard).toBe('LOWEST');
        for (const fauxPasDiscard of ['CHOOSE', 'LOWEST']) {
            expect(rm.updateSettings('high-society', 'ROOM', 'host', {
                'high-society': { fauxPasDiscard },
            })).toBe(true);
            expect(engine.initializeGame(players, room).settings.fauxPasDiscard).toBe(fauxPasDiscard);
        }
    });

    it('rejects invalid options, non-host changes and changes during play atomically', () => {
        const room = rm.getRoom('high-society', 'ROOM');
        for (const fauxPasDiscard of ['UNKNOWN', null, false, 1]) {
            const before = structuredClone(room.settings);
            expect(rm.updateSettings('high-society', 'ROOM', 'host', {
                maxPlayers: 3, 'high-society': { fauxPasDiscard },
            })).toBe(false);
            expect(room.settings).toEqual(before);
        }
        const change = { 'high-society': { fauxPasDiscard: 'CHOOSE' } };
        expect(rm.updateSettings('high-society', 'ROOM', 'B', change)).toBe(false);
        room.status = 'playing';
        expect(rm.updateSettings('high-society', 'ROOM', 'host', change)).toBe(false);
        expect(room.settings['high-society']).toBeUndefined();
    });
});
