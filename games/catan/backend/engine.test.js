import { describe, it, expect } from 'vitest';
import engine from './engine.js';
import { PHASES } from '../shared/constants.js';

const FOUR_PLAYERS = [
    { playerId: 'p0', name: 'Alice' },
    { playerId: 'p1', name: 'Bob' },
    { playerId: 'p2', name: 'Carol' },
    { playerId: 'p3', name: 'Dave' },
];

describe('initializeGame', () => {
    it('uses injected RNG to pick startPlayerIndex', () => {
        // rng() returns 0.5 → floor(0.5 * 4) = 2
        const state = engine.initializeGame(FOUR_PLAYERS, {}, { rng: () => 0.5 });
        expect(state.startPlayerIndex).toBe(2);
        expect(state.currentPlayerIndex).toBe(2);
    });

    it('defaults to Math.random when no rng provided', () => {
        const state = engine.initializeGame(FOUR_PLAYERS, {});
        expect(state.startPlayerIndex).toBeGreaterThanOrEqual(0);
        expect(state.startPlayerIndex).toBeLessThan(4);
        expect(state.currentPlayerIndex).toBe(state.startPlayerIndex);
    });

    it('initializes pendingSetupRoad to null and phase to SETUP_ROUND_1', () => {
        const state = engine.initializeGame(FOUR_PLAYERS, {}, { rng: () => 0 });
        expect(state.pendingSetupRoad).toBeNull();
        expect(state.phase).toBe(PHASES.SETUP_ROUND_1);
    });
});
