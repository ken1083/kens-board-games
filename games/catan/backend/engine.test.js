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

// ─── Phase 4: turn loop ──────────────────────────────────────────────────
// Vertex (0,0,0) is shared with hexes (0,-1) and (1,-1) — see VERTEX_HEX_NEIGHBORS.

function seqRng(values) {
    let i = 0;
    return () => values[i++ % values.length];
}

function turnStartState() {
    const s = engine.initializeGame(FOUR_PLAYERS, {}, { rng: () => 0 });
    s.phase = PHASES.TURN_START;
    s.currentPlayerIndex = 0;
    s.pendingSetupRoad = null;
    s.map = [
        { q:  0, r:  0, terrain: 'FOREST',    number: 6 },     // → WOOD
        { q:  0, r: -1, terrain: 'FIELDS',    number: 8 },     // → WHEAT
        { q:  1, r: -1, terrain: 'MOUNTAINS', number: 5 },     // → ORE
        { q: -1, r:  0, terrain: 'DESERT',    number: null },
    ];
    s.robberHex = { q: -1, r: 0 };
    return s;
}

describe('Phase 4 · ROLL_DICE', () => {
    it('writes diceRoll, marks hasRolled, transitions to MAIN_PHASE on non-7', () => {
        const s = turnStartState();
        const res = engine.processAction(s, 'p0',
            { type: ACTIONS.ROLL_DICE }, { rng: seqRng([0.5, 0.5]) });
        expect(res.success).toBe(true);
        expect(s.diceRoll).toMatchObject({ d1: 4, d2: 4, total: 8 });
        expect(s.diceRoll.seq).toBeGreaterThan(0);
        expect(s.turnFlags.hasRolled).toBe(true);
        expect(s.phase).toBe(PHASES.MAIN_PHASE);
    });

    it('settlement at hex vertex earns 1 card on matching roll', () => {
        const s = turnStartState();
        s.settlements.push({ q: 0, r: 0, vertex: 0, color: 'red' });
        engine.processAction(s, 'p0',
            { type: ACTIONS.ROLL_DICE }, { rng: seqRng([0.34, 0.34]) });
        expect(s.diceRoll.total).toBe(6);
        expect(s.players[0].resources.WOOD).toBe(1);
    });

    it('city at hex vertex earns 2 cards', () => {
        const s = turnStartState();
        s.cities.push({ q: 0, r: 0, vertex: 0, color: 'red' });
        engine.processAction(s, 'p0',
            { type: ACTIONS.ROLL_DICE }, { rng: seqRng([0.34, 0.34]) });
        expect(s.players[0].resources.WOOD).toBe(2);
    });

    it('robber hex is suppressed (no production)', () => {
        const s = turnStartState();
        s.settlements.push({ q: 0, r: 0, vertex: 0, color: 'red' });
        s.robberHex = { q: 0, r: 0 };
        engine.processAction(s, 'p0',
            { type: ACTIONS.ROLL_DICE }, { rng: seqRng([0.34, 0.34]) });
        expect(s.players[0].resources.WOOD).toBe(0);
    });

    it('bank-exhaust: demand > stock → that resource is fully suppressed', () => {
        const s = turnStartState();
        s.settlements.push({ q: 0, r: 0, vertex: 0, color: 'red' });
        s.settlements.push({ q: 0, r: 0, vertex: 1, color: 'blue' });
        s.bank.WOOD = 1;
        engine.processAction(s, 'p0',
            { type: ACTIONS.ROLL_DICE }, { rng: seqRng([0.34, 0.34]) });
        expect(s.players[0].resources.WOOD).toBe(0);
        expect(s.players[1].resources.WOOD).toBe(0);
        expect(s.bank.WOOD).toBe(1);
    });

    it('roll 7 with hands>7 → WAIT_DISCARD with required counts', () => {
        const s = turnStartState();
        s.players[1].resources = { WOOD: 5, BRICK: 3, SHEEP: 0, WHEAT: 0, ORE: 0 };
        engine.processAction(s, 'p0',
            { type: ACTIONS.ROLL_DICE }, { rng: seqRng([0.5, 0.34]) });
        expect(s.phase).toBe(PHASES.WAIT_DISCARD);
        expect(s.pendingDiscards).toEqual({ p1: 4 });
    });

    it('roll 7 with no large hands → skip WAIT_DISCARD, go to MOVE_ROBBER', () => {
        const s = turnStartState();
        engine.processAction(s, 'p0',
            { type: ACTIONS.ROLL_DICE }, { rng: seqRng([0.5, 0.34]) });
        expect(s.phase).toBe(PHASES.MOVE_ROBBER);
        expect(s.pendingDiscards).toBeUndefined();
    });
});

describe('Phase 4 · DISCARD_CARDS', () => {
    function waitDiscardState() {
        const s = turnStartState();
        s.phase = PHASES.WAIT_DISCARD;
        s.players[1].resources = { WOOD: 4, BRICK: 4, SHEEP: 0, WHEAT: 0, ORE: 0 };
        s.players[2].resources = { WOOD: 8, BRICK: 0, SHEEP: 0, WHEAT: 0, ORE: 0 };
        s.pendingDiscards = { p1: 4, p2: 4 };
        return s;
    }

    it('valid submission deducts, refunds bank, clears entry', () => {
        const s = waitDiscardState();
        const initialBankWood = s.bank.WOOD;
        const res = engine.processAction(s, 'p1', {
            type: ACTIONS.DISCARD_CARDS, payload: { discards: { WOOD: 2, BRICK: 2 } },
        });
        expect(res.success).toBe(true);
        expect(s.players[1].resources).toMatchObject({ WOOD: 2, BRICK: 2 });
        expect(s.bank.WOOD).toBe(initialBankWood + 2);
        expect(s.pendingDiscards).toEqual({ p2: 4 });
        expect(s.phase).toBe(PHASES.WAIT_DISCARD);
    });

    it('last submitter transitions to MOVE_ROBBER', () => {
        const s = waitDiscardState();
        engine.processAction(s, 'p1', {
            type: ACTIONS.DISCARD_CARDS, payload: { discards: { WOOD: 4 } },
        });
        engine.processAction(s, 'p2', {
            type: ACTIONS.DISCARD_CARDS, payload: { discards: { WOOD: 4 } },
        });
        expect(s.phase).toBe(PHASES.MOVE_ROBBER);
        expect(s.pendingDiscards).toBeUndefined();
    });

    it('wrong count → INVALID_DISCARD', () => {
        const s = waitDiscardState();
        const res = engine.processAction(s, 'p1', {
            type: ACTIONS.DISCARD_CARDS, payload: { discards: { WOOD: 3 } },
        });
        expect(res.error).toBe(ERRORS.INVALID_DISCARD);
    });

    it('insufficient resources → INSUFFICIENT_RESOURCES', () => {
        const s = waitDiscardState();
        const res = engine.processAction(s, 'p1', {
            type: ACTIONS.DISCARD_CARDS, payload: { discards: { ORE: 4 } },
        });
        expect(res.error).toBe(ERRORS.INSUFFICIENT_RESOURCES);
    });

    it('player not in pendingDiscards → INVALID_DISCARD', () => {
        const s = waitDiscardState();
        const res = engine.processAction(s, 'p0', {
            type: ACTIONS.DISCARD_CARDS, payload: { discards: { WOOD: 0 } },
        });
        expect(res.error).toBe(ERRORS.INVALID_DISCARD);
    });
});

describe('Phase 4 · MOVE_ROBBER + STEAL_FROM', () => {
    function moveRobberState() {
        const s = turnStartState();
        s.phase = PHASES.MOVE_ROBBER;
        return s;
    }

    it('rejects moving to the current robber hex', () => {
        const s = moveRobberState();
        const res = engine.processAction(s, 'p0', {
            type: ACTIONS.MOVE_ROBBER, payload: { q: -1, r: 0 },
        });
        expect(res.error).toBe(ERRORS.INVALID_ROBBER_HEX);
    });

    it('rejects target not on the map', () => {
        const s = moveRobberState();
        const res = engine.processAction(s, 'p0', {
            type: ACTIONS.MOVE_ROBBER, payload: { q: 99, r: 99 },
        });
        expect(res.error).toBe(ERRORS.INVALID_ROBBER_HEX);
    });

    it('0 candidates → robber moves, MAIN_PHASE', () => {
        const s = moveRobberState();
        const res = engine.processAction(s, 'p0', {
            type: ACTIONS.MOVE_ROBBER, payload: { q: 0, r: 0 },
        });
        expect(res.success).toBe(true);
        expect(s.robberHex).toEqual({ q: 0, r: 0 });
        expect(s.phase).toBe(PHASES.MAIN_PHASE);
    });

    it('1 candidate → auto-steal one card, MAIN_PHASE', () => {
        const s = moveRobberState();
        s.settlements.push({ q: 0, r: 0, vertex: 0, color: 'blue' });
        s.players[1].resources = { WOOD: 3, BRICK: 0, SHEEP: 0, WHEAT: 0, ORE: 0 };
        const res = engine.processAction(s, 'p0',
            { type: ACTIONS.MOVE_ROBBER, payload: { q: 0, r: 0 } },
            { rng: () => 0 });
        expect(res.success).toBe(true);
        expect(s.phase).toBe(PHASES.MAIN_PHASE);
        expect(s.players[0].resources.WOOD).toBe(1);
        expect(s.players[1].resources.WOOD).toBe(2);
    });

    it('2+ candidates → pendingSteal, stays in MOVE_ROBBER', () => {
        const s = moveRobberState();
        s.settlements.push({ q: 0, r: 0, vertex: 0, color: 'blue' });
        s.settlements.push({ q: 0, r: 0, vertex: 3, color: 'orange' });
        s.players[1].resources = { WOOD: 1, BRICK: 0, SHEEP: 0, WHEAT: 0, ORE: 0 };
        s.players[2].resources = { WOOD: 0, BRICK: 1, SHEEP: 0, WHEAT: 0, ORE: 0 };
        const res = engine.processAction(s, 'p0', {
            type: ACTIONS.MOVE_ROBBER, payload: { q: 0, r: 0 },
        });
        expect(res.success).toBe(true);
        expect(s.phase).toBe(PHASES.MOVE_ROBBER);
        expect(s.pendingSteal.candidates).toEqual(expect.arrayContaining(['p1', 'p2']));
    });

    it('opponent with empty hand is not a candidate', () => {
        const s = moveRobberState();
        s.settlements.push({ q: 0, r: 0, vertex: 0, color: 'blue' });
        s.players[1].resources = { WOOD: 0, BRICK: 0, SHEEP: 0, WHEAT: 0, ORE: 0 };
        const res = engine.processAction(s, 'p0', {
            type: ACTIONS.MOVE_ROBBER, payload: { q: 0, r: 0 },
        });
        expect(res.success).toBe(true);
        expect(s.phase).toBe(PHASES.MAIN_PHASE);
    });

    it('STEAL_FROM: target not in candidates → INVALID_STEAL_TARGET', () => {
        const s = moveRobberState();
        s.pendingSteal = { candidates: ['p1'] };
        s.players[1].resources = { WOOD: 1, BRICK: 0, SHEEP: 0, WHEAT: 0, ORE: 0 };
        const res = engine.processAction(s, 'p0', {
            type: ACTIONS.STEAL_FROM, payload: { targetId: 'p2' },
        });
        expect(res.error).toBe(ERRORS.INVALID_STEAL_TARGET);
    });

    it('STEAL_FROM: valid target transfers card, MAIN_PHASE', () => {
        const s = moveRobberState();
        s.pendingSteal = { candidates: ['p1'] };
        s.players[1].resources = { WOOD: 0, BRICK: 1, SHEEP: 0, WHEAT: 0, ORE: 0 };
        const res = engine.processAction(s, 'p0',
            { type: ACTIONS.STEAL_FROM, payload: { targetId: 'p1' } },
            { rng: () => 0 });
        expect(res.success).toBe(true);
        expect(s.players[0].resources.BRICK).toBe(1);
        expect(s.players[1].resources.BRICK).toBe(0);
        expect(s.phase).toBe(PHASES.MAIN_PHASE);
        expect(s.pendingSteal).toBeUndefined();
    });
});

describe('Phase 4 · END_TURN', () => {
    it('rejected before ROLL_DICE (hasRolled=false)', () => {
        const s = turnStartState();
        s.phase = PHASES.MAIN_PHASE;
        const res = engine.processAction(s, 'p0', { type: ACTIONS.END_TURN });
        expect(res.error).toBe(ERRORS.WRONG_PHASE);
    });

    it('advances to next player, resets turnFlags, preserves diceRoll, phase=TURN_START', () => {
        const s = turnStartState();
        s.phase = PHASES.MAIN_PHASE;
        s.turnFlags = { hasRolled: true };
        s.diceRoll = { d1: 3, d2: 4, total: 7 };
        const res = engine.processAction(s, 'p0', { type: ACTIONS.END_TURN });
        expect(res.success).toBe(true);
        expect(s.currentPlayerIndex).toBe(1);
        expect(s.phase).toBe(PHASES.TURN_START);
        expect(s.turnFlags.hasRolled).toBe(false);
        // diceRoll is intentionally preserved so the dock keeps showing the last roll
        expect(s.diceRoll).toEqual({ d1: 3, d2: 4, total: 7 });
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
