// Balanced dice — engine integration (variant wiring + roll path).

import { describe, it, expect } from 'vitest';
import engine from './engine.js';
import { PHASES, ACTIONS } from '../shared/constants.js';

const FOUR_PLAYERS = [
    { playerId: 'p0', name: 'Alice' },
    { playerId: 'p1', name: 'Bob' },
    { playerId: 'p2', name: 'Carol' },
    { playerId: 'p3', name: 'Dave' },
];

describe('balanced dice · variant wiring', () => {
    it('on by default → seeds a diceBalance tracker', () => {
        const s = engine.initializeGame(FOUR_PLAYERS, {}, { rng: () => 0 });
        expect(s.settings.balancedDice).toBe(true);
        expect(s.diceBalance).toBeDefined();
    });

    it('off → no diceBalance tracker', () => {
        const s = engine.initializeGame(
            FOUR_PLAYERS,
            { settings: { catan: { balancedDice: false } } },
            { rng: () => 0 },
        );
        expect(s.settings.balancedDice).toBe(false);
        expect(s.diceBalance).toBeUndefined();
    });

    it('on → seeds a zeroed diceBalance tracker', () => {
        const s = engine.initializeGame(
            FOUR_PLAYERS,
            { settings: { catan: { balancedDice: true } } },
            { rng: () => 0 },
        );
        expect(s.settings.balancedDice).toBe(true);
        expect(s.diceBalance.rolls).toBe(0);
        for (let t = 2; t <= 12; t++) expect(s.diceBalance.counts[t]).toBe(0);
    });
});

describe('balanced dice · roll path', () => {
    function balancedTurnState() {
        const s = engine.initializeGame(
            FOUR_PLAYERS,
            { settings: { catan: { balancedDice: true } } },
            { rng: () => 0 },
        );
        s.phase = PHASES.TURN_START;
        s.currentPlayerIndex = 0;
        s.pendingSetupRoad = null;
        s.map = [{ q: 0, r: 0, terrain: 'DESERT', number: null }]; // no production
        s.robberHex = { q: 0, r: 0 };
        return s;
    }

    it('ROLL_DICE records the result into diceBalance', () => {
        const s = balancedTurnState();
        const res = engine.processAction(
            s, 'p0', { type: ACTIONS.ROLL_DICE, payload: {} },
            { rng: () => 0.5 },
        );
        expect(res.success).toBe(true);
        const { d1, d2, total } = s.diceRoll;
        expect(d1 + d2).toBe(total);
        expect(s.diceBalance.rolls).toBe(1);
        expect(s.diceBalance.counts[total]).toBe(1);
    });

    it('the very first balanced roll stays within the natural 2d6 range', () => {
        const s = balancedTurnState();
        engine.processAction(
            s, 'p0', { type: ACTIONS.ROLL_DICE, payload: {} },
            { rng: () => 0 },
        );
        expect(s.diceRoll.total).toBeGreaterThanOrEqual(2);
        expect(s.diceRoll.total).toBeLessThanOrEqual(12);
    });
});
