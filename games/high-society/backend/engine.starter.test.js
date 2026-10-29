import { describe, expect, it } from 'vitest';
import engine from './engine.js';
import { createRng } from '../../../shared/rng.js';
import { buildStatusDeck, shuffle } from './deck.js';

const players = Array.from({ length: 5 }, (_, i) => ({ playerId: `p${i}`, name: `P${i}` }));

describe('High Society random first player', () => {
    it.each([[0, 0], [0.4, 1], [0.999999, 2]])('uses RNG %s to select seat %s without reordering seats', (value, seat) => {
        const state = engine.initializeGame(players.slice(0, 3), {}, { rng: () => value });
        expect(state.starter).toBe(seat);
        expect(state.active).toBe(seat);
        expect(state.players.map(player => player.id)).toEqual(['p0', 'p1', 'p2']);
        expect(engine.getStateForPlayer(state, null).currentPlayerIndex).toBe(seat);
        const other = state.players[(seat + 1) % 3];
        expect(engine.processAction(state, other.id, { type: 'PASS', payload: { actionSeq: 0 } })).toHaveProperty('error');
        expect(engine.processAction(state, state.players[seat].id, { type: 'PASS', payload: { actionSeq: 0 } }).success).toBe(true);
    });

    it('keeps the shuffled deck unchanged and remains deterministic for a given seed', () => {
        const state = engine.initializeGame(players.slice(0, 3), {}, { rng: createRng(42) });
        expect([state.current, ...state.deck]).toEqual(shuffle(buildStatusDeck(), createRng(42)));
        const again = engine.initializeGame(players.slice(0, 3), {}, { rng: createRng(42) });
        expect(state).toEqual(again);
    });

    it('lets the last of five players start when RNG approaches one', () => {
        const state = engine.initializeGame(players, {}, { rng: () => 0.999999 });
        expect(state.starter).toBe(4);
        expect(state.active).toBe(4);
    });
});
