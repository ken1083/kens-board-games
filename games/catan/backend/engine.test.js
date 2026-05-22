import { describe, it, expect } from 'vitest';
import engine from './engine.js';
import { PHASES, ACTIONS, ERRORS } from '../shared/constants.js';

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

describe('processAction pre-gate', () => {
    function freshState() {
        // startPlayerIndex = 0 → currentPlayerIndex = 0 → p0's turn
        return engine.initializeGame(FOUR_PLAYERS, {}, { rng: () => 0 });
    }

    it('rejects unknown action type with WRONG_PHASE', () => {
        const s = freshState();
        const res = engine.processAction(s, 'p0', { type: 'ROLL_DICE', payload: {} });
        expect(res.error).toBe(ERRORS.WRONG_PHASE);
    });

    it('rejects PLACE_SETTLEMENT from a non-current player', () => {
        const s = freshState();
        const res = engine.processAction(s, 'p1', {
            type: ACTIONS.PLACE_SETTLEMENT,
            payload: { q: 0, r: 0, vertex: 0 },
        });
        expect(res.error).toBe(ERRORS.NOT_YOUR_TURN);
    });

    it('rejects PLACE_ROAD before settlement (pendingSetupRoad is null)', () => {
        const s = freshState();
        const res = engine.processAction(s, 'p0', {
            type: ACTIONS.PLACE_ROAD,
            payload: { q: 0, r: 0, edge: 0 },
        });
        expect(res.error).toBe(ERRORS.MUST_PLACE_SETTLEMENT);
    });

    it('rejects PLACE_SETTLEMENT when pendingSetupRoad is set', () => {
        const s = freshState();
        s.pendingSetupRoad = { q: 0, r: 0, vertex: 0 };
        const res = engine.processAction(s, 'p0', {
            type: ACTIONS.PLACE_SETTLEMENT,
            payload: { q: 0, r: 0, vertex: 2 },
        });
        expect(res.error).toBe(ERRORS.MUST_PLACE_ROAD);
    });

    it('rejects malformed action with WRONG_PHASE', () => {
        const s = freshState();
        const res = engine.processAction(s, 'p0', null);
        expect(res.error).toBe(ERRORS.WRONG_PHASE);
    });
});

describe('PLACE_SETTLEMENT — round 1', () => {
    function freshState() {
        return engine.initializeGame(FOUR_PLAYERS, {}, { rng: () => 0 });
    }

    it('accepts a legal first settlement, sets pendingSetupRoad, +1 VP, emits chat', () => {
        const s = freshState();
        const res = engine.processAction(s, 'p0', {
            type: ACTIONS.PLACE_SETTLEMENT,
            payload: { q: 0, r: 0, vertex: 0 },
        });
        expect(res.success).toBe(true);
        expect(s.settlements).toHaveLength(1);
        expect(s.settlements[0]).toMatchObject({ q: 0, r: 0, vertex: 0, color: 'red' });
        expect(s.players[0].score).toBe(1);
        expect(s.pendingSetupRoad).toEqual({ q: 0, r: 0, vertex: 0 });
        expect(res.chatMessages).toEqual(['{{settlement}} Alice 放置了村庄']);
    });

    it('rejects a settlement on an already-occupied vertex (distance rule)', () => {
        const s = freshState();
        s.settlements.push({ q: 0, r: 0, vertex: 0, color: 'red' });
        const res = engine.processAction(s, 'p0', {
            type: ACTIONS.PLACE_SETTLEMENT,
            payload: { q: 0, r: 0, vertex: 0 },
        });
        expect(res.error).toBe(ERRORS.INVALID_SETTLEMENT_SPOT);
    });

    it('does NOT grant resources in round 1', () => {
        const s = freshState();
        engine.processAction(s, 'p0', {
            type: ACTIONS.PLACE_SETTLEMENT,
            payload: { q: 0, r: 0, vertex: 0 },
        });
        const total = Object.values(s.players[0].resources).reduce((a, b) => a + b, 0);
        expect(total).toBe(0);
    });
});
