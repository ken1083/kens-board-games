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

// ─── Phase 5: build (road / settlement / city) ───────────────────────────

function mainPhaseState() {
    const s = turnStartState();
    s.phase = PHASES.MAIN_PHASE;
    s.currentPlayerIndex = 0;
    s.turnFlags = { hasRolled: true };
    return s;
}

/** Player 0 has a settlement at (0,0,v0) and a road at (0,0,e0) → v0-v1. */
function withStarterPiece(s) {
    s.settlements.push({ q: 0, r: 0, vertex: 0, color: 'red' });
    s.roads.push({ q: 0, r: 0, edge: 0, color: 'red' });
    return s;
}

describe('Phase 5 · BUILD_ROAD', () => {
    it('happy path: deducts cost + stock, returns to bank, emits chat', () => {
        const s = withStarterPiece(mainPhaseState());
        s.players[0].resources = { WOOD: 1, BRICK: 1, SHEEP: 0, WHEAT: 0, ORE: 0 };
        const startStock = s.players[0].piecesLeft.ROAD;
        const startBankWood = s.bank.WOOD;

        // Road at (0,0,e5) → endpoints v5,v0 — touches the existing settlement.
        const res = engine.processAction(s, 'p0', {
            type: ACTIONS.BUILD_ROAD, payload: { q: 0, r: 0, edge: 5 },
        });
        expect(res.success).toBe(true);
        expect(s.roads).toHaveLength(2);
        expect(s.players[0].resources.WOOD).toBe(0);
        expect(s.players[0].resources.BRICK).toBe(0);
        expect(s.players[0].piecesLeft.ROAD).toBe(startStock - 1);
        expect(s.bank.WOOD).toBe(startBankWood + 1);
        expect(res.chatMessages).toEqual(['{{road}} Alice 建造了道路']);
    });

    it('insufficient resources → INSUFFICIENT_RESOURCES (resources untouched)', () => {
        const s = withStarterPiece(mainPhaseState());
        s.players[0].resources = { WOOD: 0, BRICK: 0, SHEEP: 0, WHEAT: 0, ORE: 0 };
        const res = engine.processAction(s, 'p0', {
            type: ACTIONS.BUILD_ROAD, payload: { q: 0, r: 0, edge: 5 },
        });
        expect(res.error).toBe(ERRORS.INSUFFICIENT_RESOURCES);
        expect(s.roads).toHaveLength(1);
    });

    it('out of road pieces → OUT_OF_PIECES', () => {
        const s = withStarterPiece(mainPhaseState());
        s.players[0].resources = { WOOD: 1, BRICK: 1, SHEEP: 0, WHEAT: 0, ORE: 0 };
        s.players[0].piecesLeft.ROAD = 0;
        const res = engine.processAction(s, 'p0', {
            type: ACTIONS.BUILD_ROAD, payload: { q: 0, r: 0, edge: 5 },
        });
        expect(res.error).toBe(ERRORS.OUT_OF_PIECES);
    });

    it('disconnected edge → INVALID_ROAD_SPOT', () => {
        const s = withStarterPiece(mainPhaseState());
        s.players[0].resources = { WOOD: 1, BRICK: 1, SHEEP: 0, WHEAT: 0, ORE: 0 };
        // Edge (0,0,3) endpoints v3,v4 — far from settlement, no own road touches.
        const res = engine.processAction(s, 'p0', {
            type: ACTIONS.BUILD_ROAD, payload: { q: 0, r: 0, edge: 3 },
        });
        expect(res.error).toBe(ERRORS.INVALID_ROAD_SPOT);
    });

    it('malformed payload → INVALID_ROAD_SPOT', () => {
        const s = mainPhaseState();
        const res = engine.processAction(s, 'p0', {
            type: ACTIONS.BUILD_ROAD, payload: {},
        });
        expect(res.error).toBe(ERRORS.INVALID_ROAD_SPOT);
    });
});

describe('Phase 5 · BUILD_SETTLEMENT', () => {
    /** Extend from starter to put p0 in position to build a settlement at v2. */
    function ready(s) {
        withStarterPiece(s);
        // Add a second road at e1 (endpoints v1,v2) so v2 has an own road touching.
        s.roads.push({ q: 0, r: 0, edge: 1, color: 'red' });
        return s;
    }

    it('happy path: cost paid, stock decremented, +1 VP, chat', () => {
        const s = ready(mainPhaseState());
        s.players[0].resources = { WOOD: 1, BRICK: 1, SHEEP: 1, WHEAT: 1, ORE: 0 };
        const startStock = s.players[0].piecesLeft.SETTLEMENT;

        const res = engine.processAction(s, 'p0', {
            type: ACTIONS.BUILD_SETTLEMENT, payload: { q: 0, r: 0, vertex: 2 },
        });
        expect(res.success).toBe(true);
        expect(s.settlements).toHaveLength(2);
        expect(s.players[0].resources).toMatchObject({ WOOD: 0, BRICK: 0, SHEEP: 0, WHEAT: 0 });
        expect(s.players[0].piecesLeft.SETTLEMENT).toBe(startStock - 1);
        expect(s.players[0].score).toBe(1);
        expect(res.chatMessages).toEqual(['{{settlement}} Alice 建造了村庄']);
    });

    it('no own road at target vertex → INVALID_SETTLEMENT_SPOT (road rule)', () => {
        const s = withStarterPiece(mainPhaseState());
        // Don't add the e1 extension. v2 has no road touching.
        s.players[0].resources = { WOOD: 1, BRICK: 1, SHEEP: 1, WHEAT: 1, ORE: 0 };
        const res = engine.processAction(s, 'p0', {
            type: ACTIONS.BUILD_SETTLEMENT, payload: { q: 0, r: 0, vertex: 2 },
        });
        expect(res.error).toBe(ERRORS.INVALID_SETTLEMENT_SPOT);
    });

    it('distance rule: adjacent to existing building → INVALID_SETTLEMENT_SPOT', () => {
        const s = withStarterPiece(mainPhaseState());
        s.players[0].resources = { WOOD: 1, BRICK: 1, SHEEP: 1, WHEAT: 1, ORE: 0 };
        // v1 is adjacent to v0 (the existing settlement). e0 already touches v1.
        const res = engine.processAction(s, 'p0', {
            type: ACTIONS.BUILD_SETTLEMENT, payload: { q: 0, r: 0, vertex: 1 },
        });
        expect(res.error).toBe(ERRORS.INVALID_SETTLEMENT_SPOT);
    });

    it('insufficient resources → INSUFFICIENT_RESOURCES', () => {
        const s = ready(mainPhaseState());
        s.players[0].resources = { WOOD: 0, BRICK: 1, SHEEP: 1, WHEAT: 1, ORE: 0 };
        const res = engine.processAction(s, 'p0', {
            type: ACTIONS.BUILD_SETTLEMENT, payload: { q: 0, r: 0, vertex: 2 },
        });
        expect(res.error).toBe(ERRORS.INSUFFICIENT_RESOURCES);
    });

    it('out of settlement pieces → OUT_OF_PIECES', () => {
        const s = ready(mainPhaseState());
        s.players[0].resources = { WOOD: 1, BRICK: 1, SHEEP: 1, WHEAT: 1, ORE: 0 };
        s.players[0].piecesLeft.SETTLEMENT = 0;
        const res = engine.processAction(s, 'p0', {
            type: ACTIONS.BUILD_SETTLEMENT, payload: { q: 0, r: 0, vertex: 2 },
        });
        expect(res.error).toBe(ERRORS.OUT_OF_PIECES);
    });

    it('triggers victory when score reaches VP target (4P → 10)', () => {
        const s = ready(mainPhaseState());
        s.players[0].resources = { WOOD: 1, BRICK: 1, SHEEP: 1, WHEAT: 1, ORE: 0 };
        s.players[0].score = 9;
        const res = engine.processAction(s, 'p0', {
            type: ACTIONS.BUILD_SETTLEMENT, payload: { q: 0, r: 0, vertex: 2 },
        });
        expect(res.success).toBe(true);
        expect(s.phase).toBe(PHASES.END_GAME);
        expect(s.winnerId).toBe('p0');
        expect(s.players[0].score).toBe(10);
        expect(res.chatMessages.some(m => m.includes('赢得游戏'))).toBe(true);
    });
});

describe('Phase 5 · BUILD_CITY', () => {
    it('happy path: removes settlement, adds city, refunds settlement stock, +1 score net', () => {
        const s = withStarterPiece(mainPhaseState());
        s.players[0].score = 1;   // settlement gave 1 VP earlier
        s.players[0].resources = { WOOD: 0, BRICK: 0, SHEEP: 0, WHEAT: 2, ORE: 3 };
        const startCityStock = s.players[0].piecesLeft.CITY;
        const startSettleStock = s.players[0].piecesLeft.SETTLEMENT;

        const res = engine.processAction(s, 'p0', {
            type: ACTIONS.BUILD_CITY, payload: { q: 0, r: 0, vertex: 0 },
        });
        expect(res.success).toBe(true);
        expect(s.settlements).toHaveLength(0);
        expect(s.cities).toHaveLength(1);
        expect(s.cities[0]).toMatchObject({ q: 0, r: 0, vertex: 0, color: 'red' });
        expect(s.players[0].piecesLeft.CITY).toBe(startCityStock - 1);
        expect(s.players[0].piecesLeft.SETTLEMENT).toBe(startSettleStock + 1);
        expect(s.players[0].resources).toMatchObject({ WHEAT: 0, ORE: 0 });
        expect(s.players[0].score).toBe(2);
        expect(res.chatMessages).toEqual(['{{city}} Alice 升级到城市']);
    });

    it('no own settlement at target → INVALID_CITY_SPOT', () => {
        const s = mainPhaseState();
        s.players[0].resources = { WOOD: 0, BRICK: 0, SHEEP: 0, WHEAT: 2, ORE: 3 };
        const res = engine.processAction(s, 'p0', {
            type: ACTIONS.BUILD_CITY, payload: { q: 0, r: 0, vertex: 0 },
        });
        expect(res.error).toBe(ERRORS.INVALID_CITY_SPOT);
    });

    it("cannot upgrade opponent's settlement → INVALID_CITY_SPOT", () => {
        const s = mainPhaseState();
        s.settlements.push({ q: 0, r: 0, vertex: 0, color: 'blue' });
        s.players[0].resources = { WOOD: 0, BRICK: 0, SHEEP: 0, WHEAT: 2, ORE: 3 };
        const res = engine.processAction(s, 'p0', {
            type: ACTIONS.BUILD_CITY, payload: { q: 0, r: 0, vertex: 0 },
        });
        expect(res.error).toBe(ERRORS.INVALID_CITY_SPOT);
    });

    it('insufficient resources → INSUFFICIENT_RESOURCES', () => {
        const s = withStarterPiece(mainPhaseState());
        s.players[0].resources = { WOOD: 0, BRICK: 0, SHEEP: 0, WHEAT: 1, ORE: 3 };
        const res = engine.processAction(s, 'p0', {
            type: ACTIONS.BUILD_CITY, payload: { q: 0, r: 0, vertex: 0 },
        });
        expect(res.error).toBe(ERRORS.INSUFFICIENT_RESOURCES);
    });

    it('out of city pieces → OUT_OF_PIECES', () => {
        const s = withStarterPiece(mainPhaseState());
        s.players[0].resources = { WOOD: 0, BRICK: 0, SHEEP: 0, WHEAT: 2, ORE: 3 };
        s.players[0].piecesLeft.CITY = 0;
        const res = engine.processAction(s, 'p0', {
            type: ACTIONS.BUILD_CITY, payload: { q: 0, r: 0, vertex: 0 },
        });
        expect(res.error).toBe(ERRORS.OUT_OF_PIECES);
    });

    it('triggers victory when score reaches target', () => {
        const s = withStarterPiece(mainPhaseState());
        s.players[0].score = 9;   // settlement counted as 1; will become 10 with city upgrade
        s.players[0].resources = { WOOD: 0, BRICK: 0, SHEEP: 0, WHEAT: 2, ORE: 3 };
        const res = engine.processAction(s, 'p0', {
            type: ACTIONS.BUILD_CITY, payload: { q: 0, r: 0, vertex: 0 },
        });
        expect(res.success).toBe(true);
        expect(s.phase).toBe(PHASES.END_GAME);
        expect(s.winnerId).toBe('p0');
        expect(s.players[0].score).toBe(10);
    });
});

describe('Phase 6 integration · longest road via BUILD_ROAD', () => {
    it('completing a 5-edge chain awards title + 2 VP', () => {
        const s = mainPhaseState();
        // p0 (red) has a settlement at v0 + a 4-road chain on (0,0) edges 0..3.
        s.settlements.push({ q: 0, r: 0, vertex: 0, color: 'red' });
        s.players[0].score = 1;   // for the settlement
        s.players[0].piecesLeft.SETTLEMENT = 4;
        s.players[0].piecesLeft.ROAD = 11;   // 15 - 4 already placed
        s.roads = [
            { q: 0, r: 0, edge: 0, color: 'red' },
            { q: 0, r: 0, edge: 1, color: 'red' },
            { q: 0, r: 0, edge: 2, color: 'red' },
            { q: 0, r: 0, edge: 3, color: 'red' },
        ];
        s.players[0].resources = { WOOD: 1, BRICK: 1, SHEEP: 0, WHEAT: 0, ORE: 0 };

        const res = engine.processAction(s, 'p0', {
            type: ACTIONS.BUILD_ROAD, payload: { q: 0, r: 0, edge: 4 },
        });
        expect(res.success).toBe(true);
        expect(s.longestRoad).toEqual({ holderId: 'p0', length: 5 });
        expect(s.players[0].score).toBe(3);   // 1 (settlement) + 2 (longest road)
        expect(res.chatMessages.some(m => m.includes('获得最长路'))).toBe(true);
    });

    it('longest-road award can trigger victory (combined VP reaches target)', () => {
        const s = mainPhaseState();
        s.settlements.push({ q: 0, r: 0, vertex: 0, color: 'red' });
        s.players[0].score = 8;   // 1 short of the longest-road award pushing to 10
        s.players[0].piecesLeft.SETTLEMENT = 4;
        s.players[0].piecesLeft.ROAD = 11;
        s.roads = [
            { q: 0, r: 0, edge: 0, color: 'red' },
            { q: 0, r: 0, edge: 1, color: 'red' },
            { q: 0, r: 0, edge: 2, color: 'red' },
            { q: 0, r: 0, edge: 3, color: 'red' },
        ];
        s.players[0].resources = { WOOD: 1, BRICK: 1, SHEEP: 0, WHEAT: 0, ORE: 0 };

        const res = engine.processAction(s, 'p0', {
            type: ACTIONS.BUILD_ROAD, payload: { q: 0, r: 0, edge: 4 },
        });
        expect(res.success).toBe(true);
        expect(s.players[0].score).toBe(10);
        expect(s.phase).toBe(PHASES.END_GAME);
        expect(s.winnerId).toBe('p0');
    });
});

describe('Phase 5 · setup decrements piecesLeft', () => {
    it('placing a setup settlement + road decrements stock by 1 each', () => {
        const s = engine.initializeGame(FOUR_PLAYERS, {}, { rng: () => 0 });
        expect(s.players[0].piecesLeft).toEqual({ ROAD: 15, SETTLEMENT: 5, CITY: 4 });

        engine.processAction(s, 'p0', {
            type: ACTIONS.PLACE_SETTLEMENT, payload: { q: 0, r: 0, vertex: 0 },
        });
        engine.processAction(s, 'p0', {
            type: ACTIONS.PLACE_ROAD, payload: { q: 0, r: 0, edge: 0 },
        });
        expect(s.players[0].piecesLeft).toEqual({ ROAD: 14, SETTLEMENT: 4, CITY: 4 });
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
