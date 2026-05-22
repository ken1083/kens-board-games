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

describe('PLACE_ROAD — round 1 advance', () => {
    function placedFirstSettlement() {
        const s = engine.initializeGame(FOUR_PLAYERS, {}, { rng: () => 0 });
        engine.processAction(s, 'p0', {
            type: ACTIONS.PLACE_SETTLEMENT,
            payload: { q: 0, r: 0, vertex: 0 },
        });
        return s;
    }

    it('accepts a road touching the just-placed settlement, clears pending, advances turn', () => {
        const s = placedFirstSettlement();
        const res = engine.processAction(s, 'p0', {
            type: ACTIONS.PLACE_ROAD,
            payload: { q: 0, r: 0, edge: 0 },   // edge 0 has endpoints v0, v1
        });
        expect(res.success).toBe(true);
        expect(s.roads).toHaveLength(1);
        expect(s.pendingSetupRoad).toBeNull();
        expect(s.currentPlayerIndex).toBe(1);
        expect(s.phase).toBe(PHASES.SETUP_ROUND_1);
        expect(res.chatMessages).toEqual(['{{road}} Alice 放置了道路']);
    });

    it('rejects a road that does not touch the just-placed settlement', () => {
        const s = placedFirstSettlement();
        const res = engine.processAction(s, 'p0', {
            type: ACTIONS.PLACE_ROAD,
            payload: { q: 0, r: 0, edge: 3 },   // edge 3 endpoints v3, v4 (far side)
        });
        expect(res.error).toBe(ERRORS.INVALID_ROAD_SPOT);
    });

    it('round 1 → round 2 transition: last player keeps index, phase flips', () => {
        const s = engine.initializeGame(FOUR_PLAYERS, {}, { rng: () => 0 });
        // Walk 4 players through round 1. Use widely-separated vertices to dodge distance rule.
        const placements = [
            { player: 'p0', q: -2, r:  0, vertex: 0, edge: 0 },
            { player: 'p1', q:  2, r: -2, vertex: 0, edge: 0 },
            { player: 'p2', q:  0, r:  2, vertex: 0, edge: 0 },
            { player: 'p3', q: -2, r:  2, vertex: 3, edge: 3 },
        ];
        for (const p of placements) {
            const r1 = engine.processAction(s, p.player, {
                type: ACTIONS.PLACE_SETTLEMENT,
                payload: { q: p.q, r: p.r, vertex: p.vertex },
            });
            expect(r1.success).toBe(true);
            const r2 = engine.processAction(s, p.player, {
                type: ACTIONS.PLACE_ROAD,
                payload: { q: p.q, r: p.r, edge: p.edge },
            });
            expect(r2.success).toBe(true);
        }
        expect(s.phase).toBe(PHASES.SETUP_ROUND_2);
        expect(s.currentPlayerIndex).toBe(3);   // last player of round 1 goes first in round 2
    });
});

describe('Round-2 resource bootstrap', () => {
    function setupRound2State() {
        const s = engine.initializeGame(FOUR_PLAYERS, {}, { rng: () => 0 });
        s.phase = PHASES.SETUP_ROUND_2;
        s.currentPlayerIndex = 0;
        s.pendingSetupRoad = null;
        // Replace map with a known fixture so the test is deterministic.
        // Vertex (0,0,0) is shared with hexes (0,-1) and (1,-1).
        s.map = [
            { q:  0, r:  0, terrain: 'FOREST',    number: 6 },    // → WOOD
            { q:  0, r: -1, terrain: 'FIELDS',    number: 8 },    // → WHEAT
            { q:  1, r: -1, terrain: 'DESERT',    number: null }, // skipped
        ];
        return s;
    }

    it('grants 1 of each non-desert resource from the 3 incident hexes, deducts bank', () => {
        const s = setupRound2State();
        const initialWoodBank = s.bank.WOOD;
        const initialWheatBank = s.bank.WHEAT;

        const res = engine.processAction(s, 'p0', {
            type: ACTIONS.PLACE_SETTLEMENT,
            payload: { q: 0, r: 0, vertex: 0 },
        });

        expect(res.success).toBe(true);
        expect(s.players[0].resources.WOOD).toBe(1);
        expect(s.players[0].resources.WHEAT).toBe(1);
        expect(s.bank.WOOD).toBe(initialWoodBank - 1);
        expect(s.bank.WHEAT).toBe(initialWheatBank - 1);
        expect(res.chatMessages[0]).toContain('{{wood}}×1');
        expect(res.chatMessages[0]).toContain('{{wheat}}×1');
    });

    it('skips a resource when the bank is exhausted', () => {
        const s = setupRound2State();
        s.bank.WOOD = 0;

        engine.processAction(s, 'p0', {
            type: ACTIONS.PLACE_SETTLEMENT,
            payload: { q: 0, r: 0, vertex: 0 },
        });

        expect(s.players[0].resources.WOOD).toBe(0);
        expect(s.bank.WOOD).toBe(0);    // not negative
        expect(s.players[0].resources.WHEAT).toBe(1);
    });

    it('emits a no-resource message if all incident hexes are desert', () => {
        const s = setupRound2State();
        s.map = [
            { q:  0, r:  0, terrain: 'DESERT', number: null },
            { q:  0, r: -1, terrain: 'DESERT', number: null },
            { q:  1, r: -1, terrain: 'DESERT', number: null },
        ];
        const res = engine.processAction(s, 'p0', {
            type: ACTIONS.PLACE_SETTLEMENT,
            payload: { q: 0, r: 0, vertex: 0 },
        });
        expect(res.chatMessages).toEqual(['{{settlement}} Alice 放置了村庄']);
    });
});

describe('Full setup trace (2 players, startPlayerIndex=1)', () => {
    it('ends in TURN_START with the random starter active and snake order respected', () => {
        const TWO_PLAYERS = [
            { playerId: 'p0', name: 'Alice' },
            { playerId: 'p1', name: 'Bob' },
        ];
        // rng() = 0.6 → floor(0.6 * 2) = 1 → Bob starts
        const s = engine.initializeGame(TWO_PLAYERS, {}, { rng: () => 0.6 });
        expect(s.startPlayerIndex).toBe(1);
        expect(s.currentPlayerIndex).toBe(1);

        // Force a tiny known map so bootstrap doesn't depend on randomness.
        s.map = [
            { q:  0, r:  0, terrain: 'FOREST', number: 6 },
            { q:  2, r:  0, terrain: 'FIELDS', number: 8 },
            { q: -2, r:  0, terrain: 'PASTURE', number: 5 },
            { q:  0, r:  2, terrain: 'HILLS', number: 4 },
        ];

        const order = [];
        const collectChat = (res) => {
            if (res.chatMessages) order.push(...res.chatMessages);
        };

        const turns = [
            // Round 1: Bob → Alice
            { player: 'p1', q:  2, r:  0, vertex: 4, edge: 4 },
            { player: 'p0', q: -2, r:  0, vertex: 1, edge: 1 },
            // Round 2 (reverse): Alice → Bob
            { player: 'p0', q:  0, r:  2, vertex: 0, edge: 0 },
            { player: 'p1', q:  0, r:  0, vertex: 3, edge: 3 },
        ];

        for (const t of turns) {
            collectChat(engine.processAction(s, t.player, {
                type: ACTIONS.PLACE_SETTLEMENT,
                payload: { q: t.q, r: t.r, vertex: t.vertex },
            }));
            collectChat(engine.processAction(s, t.player, {
                type: ACTIONS.PLACE_ROAD,
                payload: { q: t.q, r: t.r, edge: t.edge },
            }));
        }

        expect(s.phase).toBe(PHASES.TURN_START);
        expect(s.currentPlayerIndex).toBe(1);   // Bob (random starter) rolls first
        expect(s.pendingSetupRoad).toBeNull();
        expect(s.players[0].score).toBe(2);
        expect(s.players[1].score).toBe(2);

        const last = order[order.length - 1];
        expect(last).toBe('{{dice}} 开局摆放完成，Bob 先掷骰');
    });
});
