import { describe, it, expect } from 'vitest';
import engine from './engine.js';
import { PHASES, PHASE_ACTIONS, ACTIONS, ERRORS, DEV_CARDS } from '../shared/constants.js';
import { createRng } from '../../../shared/rng.js';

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
        expect(chatText(res.chatMessages)).toEqual(['{{settlement:red}} Alice 放置了村庄']);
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
        expect(chatText(res.chatMessages)).toEqual(['{{road:red}} Alice 放置了道路']);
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
            { player: 'p0', q: -2, r: 0, vertex: 0, edge: 0 },
            { player: 'p1', q: 2, r: -2, vertex: 0, edge: 0 },
            { player: 'p2', q: 0, r: 2, vertex: 0, edge: 0 },
            { player: 'p3', q: -2, r: 2, vertex: 3, edge: 3 },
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
            { q: 0, r: 0, terrain: 'FOREST', number: 6 },    // → WOOD
            { q: 0, r: -1, terrain: 'FIELDS', number: 8 },    // → WHEAT
            { q: 1, r: -1, terrain: 'DESERT', number: null }, // skipped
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
        expect(chatText(res.chatMessages)[0]).toContain('{{wood}}×1');
        expect(chatText(res.chatMessages)[0]).toContain('{{wheat}}×1');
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
            { q: 0, r: 0, terrain: 'DESERT', number: null },
            { q: 0, r: -1, terrain: 'DESERT', number: null },
            { q: 1, r: -1, terrain: 'DESERT', number: null },
        ];
        const res = engine.processAction(s, 'p0', {
            type: ACTIONS.PLACE_SETTLEMENT,
            payload: { q: 0, r: 0, vertex: 0 },
        });
        expect(chatText(res.chatMessages)).toEqual(['{{settlement:red}} Alice 放置了村庄']);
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
    // These fixtures assert classic robber mechanics (steal from any opponent).
    // Friendly robber now defaults ON, so disable it here; the friendly-robber
    // rule has its own dedicated suite (engine.friendlyRobber.test.js).
    s.settings.friendlyRobber = false;
    // Balanced dice also defaults ON; these fixtures assert plain-2d6 rng
    // mapping, so force it off (engine.balancedDice.test.js covers the variant).
    s.settings.balancedDice = false;
    delete s.diceBalance;
    s.phase = PHASES.TURN_START;
    s.currentPlayerIndex = 0;
    s.pendingSetupRoad = null;
    s.map = [
        { q: 0, r: 0, terrain: 'FOREST', number: 6 },     // → WOOD
        { q: 0, r: -1, terrain: 'FIELDS', number: 8 },     // → WHEAT
        { q: 1, r: -1, terrain: 'MOUNTAINS', number: 5 },     // → ORE
        { q: -1, r: 0, terrain: 'DESERT', number: null },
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

    it('gives the last wood to a sole city recipient', () => {
        const s = turnStartState();
        // city on a forest hex
        s.cities.push({ q: 0, r: 0, vertex: 0, color: 'red' });
        // bank has only 1 wood
        s.bank.WOOD = 1;
        // roll the forest hex's number
        const res = engine.processAction(s, 'p0',
            { type: ACTIONS.ROLL_DICE }, { rng: seqRng([0.34, 0.34]) }
        )
        // expect the action to succeed
        expect(res.success).toBe(true);
        // expect the dice roll a 6
        expect(s.diceRoll.total).toBe(6);
        // expect the player to get 1 wood instead of 2 or 0.
        expect(s.players[0].resources.WOOD).toBe(1);
        // expect the bank to have 0 wood left.
        expect(s.bank.WOOD).toBe(0);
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

    it('robber-blocked production emits a system chat message', () => {
        const s = turnStartState();
        // City on a forest hex → would produce 2 wood, but robber blocks it.
        s.cities.push({ q: 0, r: 0, vertex: 0, color: 'red' });
        s.robberHex = { q: 0, r: 0 };
        const res = engine.processAction(s, 'p0',
            { type: ACTIONS.ROLL_DICE }, { rng: seqRng([0.34, 0.34]) });
        expect(res.success).toBe(true);
        // No production occurred...
        expect(s.players[0].resources.WOOD).toBe(0);
        // ...but a "blocked by robber" chat message tells the player why.
        const blockedMsg = chatText(res.chatMessages).find(m => m.includes('被强盗挡住'));
        expect(blockedMsg).toBeDefined();
        expect(blockedMsg).toContain('Alice');
        expect(blockedMsg).toContain('{{wood}}×2');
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
        // Public line stays vague; private lines reveal the card to thief+victim only.
        expect(chatText(res.chatMessages).some(m => m.includes('偷取 1 张资源'))).toBe(true);
        const thiefMsg = res.privateMessages.find(pm => pm.playerIds.includes('p0'));
        const victimMsg = res.privateMessages.find(pm => pm.playerIds.includes('p1'));
        expect(thiefMsg.playerIds).toEqual(['p0']);
        expect(thiefMsg.text).toContain('{{wood}}×1');
        expect(victimMsg.playerIds).toEqual(['p1']);
        expect(victimMsg.text).toContain('{{wood}}×1');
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
        // Private reveal targets exactly the thief (p0) and victim (p1).
        expect(res.privateMessages.map(pm => pm.playerIds.join())).toEqual(['p0', 'p1']);
        expect(res.privateMessages.every(pm => pm.text.includes('{{brick}}×1'))).toBe(true);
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
        expect(chatText(res.chatMessages)).toEqual(['{{road:red}} Alice 建造了道路']);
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
        expect(chatText(res.chatMessages)).toEqual(['{{settlement:red}} Alice 建造了村庄']);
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
        expect(chatText(res.chatMessages).some(m => m.includes('赢得游戏'))).toBe(true);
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
        expect(chatText(res.chatMessages)).toEqual(['{{city:red}} Alice 升级到城市']);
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
        expect(chatText(res.chatMessages).some(m => m.includes('获得最长路'))).toBe(true);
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

// ─── Phase 7: dev cards ──────────────────────────────────────────────────

describe('Phase 7 · BUY_DEV_CARD', () => {
    it('happy path: deducts cost, draws top card with boughtThisTurn=true', () => {
        const s = mainPhaseState();
        s.players[0].resources = { WOOD: 0, BRICK: 0, SHEEP: 1, WHEAT: 1, ORE: 1 };
        s.devDeck = [DEV_CARDS.KNIGHT, DEV_CARDS.MONOPOLY];
        const res = engine.processAction(s, 'p0', { type: ACTIONS.BUY_DEV_CARD });
        expect(res.success).toBe(true);
        expect(s.players[0].devCards).toEqual([{ type: 'KNIGHT', boughtThisTurn: true }]);
        expect(s.devDeck).toEqual([DEV_CARDS.MONOPOLY]);
        expect(s.players[0].resources).toMatchObject({ SHEEP: 0, WHEAT: 0, ORE: 0 });
    });

    it('empty deck → NO_DEV_CARDS_LEFT', () => {
        const s = mainPhaseState();
        s.players[0].resources = { WOOD: 0, BRICK: 0, SHEEP: 1, WHEAT: 1, ORE: 1 };
        s.devDeck = [];
        const res = engine.processAction(s, 'p0', { type: ACTIONS.BUY_DEV_CARD });
        expect(res.error).toBe(ERRORS.NO_DEV_CARDS_LEFT);
    });

    it('insufficient resources → INSUFFICIENT_RESOURCES', () => {
        const s = mainPhaseState();
        s.players[0].resources = { WOOD: 0, BRICK: 0, SHEEP: 1, WHEAT: 1, ORE: 0 };
        const res = engine.processAction(s, 'p0', { type: ACTIONS.BUY_DEV_CARD });
        expect(res.error).toBe(ERRORS.INSUFFICIENT_RESOURCES);
    });

    it('buying a VP card that completes victory triggers END_GAME', () => {
        const s = mainPhaseState();
        s.players[0].score = 9;
        s.players[0].resources = { WOOD: 0, BRICK: 0, SHEEP: 1, WHEAT: 1, ORE: 1 };
        s.devDeck = [DEV_CARDS.VP];
        const res = engine.processAction(s, 'p0', { type: ACTIONS.BUY_DEV_CARD });
        expect(res.success).toBe(true);
        expect(s.phase).toBe(PHASES.END_GAME);
        expect(s.winnerId).toBe('p0');
    });
});

describe('Phase 7 · PLAY_DEV_CARD validation', () => {
    it("VP card cannot be played → INVALID_DEV_CARD_PLAY", () => {
        const s = mainPhaseState();
        s.players[0].devCards = [{ type: DEV_CARDS.VP, boughtThisTurn: false }];
        const res = engine.processAction(s, 'p0', {
            type: ACTIONS.PLAY_DEV_CARD, payload: { cardType: DEV_CARDS.VP },
        });
        expect(res.error).toBe(ERRORS.INVALID_DEV_CARD_PLAY);
    });

    it('card bought this turn cannot be played → CANT_PLAY_DEV_CARD', () => {
        const s = mainPhaseState();
        s.players[0].devCards = [{ type: DEV_CARDS.MONOPOLY, boughtThisTurn: true }];
        const res = engine.processAction(s, 'p0', {
            type: ACTIONS.PLAY_DEV_CARD, payload: { cardType: DEV_CARDS.MONOPOLY },
        });
        expect(res.error).toBe(ERRORS.CANT_PLAY_DEV_CARD);
    });

    it('only 1 non-VP card per turn → second play CANT_PLAY_DEV_CARD', () => {
        const s = mainPhaseState();
        s.players[0].devCards = [
            { type: DEV_CARDS.MONOPOLY, boughtThisTurn: false },
            { type: DEV_CARDS.MONOPOLY, boughtThisTurn: false },
        ];
        engine.processAction(s, 'p0', {
            type: ACTIONS.PLAY_DEV_CARD, payload: { cardType: DEV_CARDS.MONOPOLY, resource: 'WOOD' },
        });
        const res = engine.processAction(s, 'p0', {
            type: ACTIONS.PLAY_DEV_CARD, payload: { cardType: DEV_CARDS.MONOPOLY, resource: 'WOOD' },
        });
        expect(res.error).toBe(ERRORS.CANT_PLAY_DEV_CARD);
    });

    it('non-knight in TURN_START → WRONG_PHASE', () => {
        const s = turnStartState();
        s.players[0].devCards = [{ type: DEV_CARDS.MONOPOLY, boughtThisTurn: false }];
        const res = engine.processAction(s, 'p0', {
            type: ACTIONS.PLAY_DEV_CARD, payload: { cardType: DEV_CARDS.MONOPOLY, resource: 'WOOD' },
        });
        expect(res.error).toBe(ERRORS.WRONG_PHASE);
    });

    it('player does not own the card → CANT_PLAY_DEV_CARD', () => {
        const s = mainPhaseState();
        s.players[0].devCards = [];
        const res = engine.processAction(s, 'p0', {
            type: ACTIONS.PLAY_DEV_CARD, payload: { cardType: DEV_CARDS.MONOPOLY, resource: 'WOOD' },
        });
        expect(res.error).toBe(ERRORS.CANT_PLAY_DEV_CARD);
    });
});

describe('Phase 7 · KNIGHT', () => {
    it('plays from TURN_START → MOVE_ROBBER, phaseStack pushed, knightsPlayed++', () => {
        const s = turnStartState();
        s.players[0].devCards = [{ type: DEV_CARDS.KNIGHT, boughtThisTurn: false }];
        const res = engine.processAction(s, 'p0', {
            type: ACTIONS.PLAY_DEV_CARD, payload: { cardType: DEV_CARDS.KNIGHT },
        });
        expect(res.success).toBe(true);
        expect(s.phase).toBe(PHASES.MOVE_ROBBER);
        expect(s.phaseStack).toEqual([PHASES.TURN_START]);
        expect(s.players[0].knightsPlayed).toBe(1);
        expect(s.players[0].devCards).toEqual([]);
    });

    it('after no-candidate robber move, pops back to TURN_START (can still roll)', () => {
        const s = turnStartState();
        s.players[0].devCards = [{ type: DEV_CARDS.KNIGHT, boughtThisTurn: false }];
        engine.processAction(s, 'p0', {
            type: ACTIONS.PLAY_DEV_CARD, payload: { cardType: DEV_CARDS.KNIGHT },
        });
        engine.processAction(s, 'p0', {
            type: ACTIONS.MOVE_ROBBER, payload: { q: 0, r: 0 },
        });
        expect(s.phase).toBe(PHASES.TURN_START);
        expect(s.phaseStack).toEqual([]);
    });

    it('after MAIN_PHASE knight + steal, pops back to MAIN_PHASE', () => {
        const s = mainPhaseState();
        s.players[0].devCards = [{ type: DEV_CARDS.KNIGHT, boughtThisTurn: false }];
        s.settlements.push({ q: 0, r: 0, vertex: 0, color: 'blue' });
        s.players[1].resources = { WOOD: 1, BRICK: 0, SHEEP: 0, WHEAT: 0, ORE: 0 };
        engine.processAction(s, 'p0', {
            type: ACTIONS.PLAY_DEV_CARD, payload: { cardType: DEV_CARDS.KNIGHT },
        });
        engine.processAction(s, 'p0',
            { type: ACTIONS.MOVE_ROBBER, payload: { q: 0, r: 0 } },
            { rng: () => 0 });
        expect(s.phase).toBe(PHASES.MAIN_PHASE);
    });

    it('3rd knight awards largest army (+2 VP)', () => {
        const s = mainPhaseState();
        s.players[0].knightsPlayed = 2;
        s.players[0].devCards = [{ type: DEV_CARDS.KNIGHT, boughtThisTurn: false }];
        const res = engine.processAction(s, 'p0', {
            type: ACTIONS.PLAY_DEV_CARD, payload: { cardType: DEV_CARDS.KNIGHT },
        });
        expect(res.success).toBe(true);
        expect(s.largestArmy).toEqual({ holderId: 'p0', count: 3 });
        expect(s.players[0].score).toBe(2);
        expect(chatText(res.chatMessages).some(m => m.includes('最大军团'))).toBe(true);
    });
});

describe('Phase 7 · ROAD_BUILDING', () => {
    it('rejects a late free-road placement after both free roads are built without charging resources', () => {
        const s = mainPhaseState();
        s.players[0].resources.WOOD = 3;
        s.players[0].resources.BRICK = 3;
        s.settlements.push({ q: 0, r: 0, vertex: 0, color: 'red' });
        s.players[0].devCards = [{ type: DEV_CARDS.ROAD_BUILDING, boughtThisTurn: false }];
        expect(engine.processAction(s, 'p0', {
            type: ACTIONS.PLAY_DEV_CARD, payload: { cardType: DEV_CARDS.ROAD_BUILDING },
        }).success).toBe(true);
        const resources = { ...s.players[0].resources };
        const bank = { ...s.bank };
        for (const edge of [0, 5]) {
            expect(engine.processAction(s, 'p0', {
                type: ACTIONS.BUILD_ROAD, payload: { q: 0, r: 0, edge, free: true },
            }).success).toBe(true);
        }
        expect(s.players[0].resources).toEqual(resources);
        expect(s.bank).toEqual(bank);
        expect(s.players[0].devCards).toEqual([]);
        expect(s.players[0].playedDevCards).toContain(DEV_CARDS.ROAD_BUILDING);
        expect(s.phase).toBe(PHASES.MAIN_PHASE);
        const before = structuredClone(s);
        expect(engine.processAction(s, 'p0', {
            type: ACTIONS.BUILD_ROAD, payload: { q: 0, r: 0, edge: 1, free: true },
        }).error).toBe(ERRORS.WRONG_PHASE);
        expect(s).toEqual(before);
        // An explicitly chosen normal road still has its normal cost.
        expect(engine.processAction(s, 'p0', {
            type: ACTIONS.BUILD_ROAD, payload: { q: 0, r: 0, edge: 1 },
        }).success).toBe(true);
        expect(s.players[0].resources.WOOD).toBe(resources.WOOD - 1);
        expect(s.players[0].resources.BRICK).toBe(resources.BRICK - 1);
    });

    it('enters ROAD_BUILDING with roadsLeft=2', () => {
        const s = mainPhaseState();
        s.settlements = [{ q: 0, r: 0, vertex: 0, color: s.players[0].color }];
        s.players[0].devCards = [{ type: DEV_CARDS.ROAD_BUILDING, boughtThisTurn: false }];
        const res = engine.processAction(s, 'p0', {
            type: ACTIONS.PLAY_DEV_CARD, payload: { cardType: DEV_CARDS.ROAD_BUILDING },
        });
        expect(res.success).toBe(true);
        expect(s.phase).toBe(PHASES.ROAD_BUILDING);
        expect(s.pendingRoadBuilding.roadsLeft).toBe(2);
        expect(s.pendingRoadBuilding.roadsTotal).toBe(2);
        expect(s.phaseStack).toEqual([PHASES.MAIN_PHASE]);
    });

    it('enters ROAD_BUILDING with a one-road stock as 0/1 progress', () => {
        const s = mainPhaseState();
        s.settlements = [{ q: 0, r: 0, vertex: 0, color: s.players[0].color }];
        s.players[0].piecesLeft.ROAD = 1;
        s.players[0].devCards = [{ type: DEV_CARDS.ROAD_BUILDING, boughtThisTurn: false }];
        const res = engine.processAction(s, 'p0', {
            type: ACTIONS.PLAY_DEV_CARD, payload: { cardType: DEV_CARDS.ROAD_BUILDING },
        });
        expect(res.success).toBe(true);
        expect(s.phase).toBe(PHASES.ROAD_BUILDING);
        expect(s.pendingRoadBuilding).toEqual({ roadsLeft: 1, roadsTotal: 1 });
    });

    it('BUILD_ROAD in ROAD_BUILDING is free (no resources required)', () => {
        const s = mainPhaseState();
        s.settlements.push({ q: 0, r: 0, vertex: 0, color: 'red' });
        s.players[0].piecesLeft.ROAD = 2;
        s.players[0].resources = { WOOD: 0, BRICK: 0, SHEEP: 0, WHEAT: 0, ORE: 0 };
        s.phase = PHASES.ROAD_BUILDING;
        s.phaseStack = [PHASES.MAIN_PHASE];
        s.pendingRoadBuilding = { roadsLeft: 2 };

        const res = engine.processAction(s, 'p0', {
            type: ACTIONS.BUILD_ROAD, payload: { q: 0, r: 0, edge: 0 },
        });
        expect(res.success).toBe(true);
        expect(s.roads).toHaveLength(1);
        expect(s.players[0].resources).toMatchObject({ WOOD: 0, BRICK: 0 });
        expect(s.pendingRoadBuilding.roadsLeft).toBe(1);
        expect(s.phase).toBe(PHASES.ROAD_BUILDING);
    });

    it('second free road pops back to MAIN_PHASE', () => {
        const s = mainPhaseState();
        s.settlements.push({ q: 0, r: 0, vertex: 0, color: 'red' });
        s.players[0].piecesLeft.ROAD = 2;
        s.players[0].resources = { WOOD: 0, BRICK: 0, SHEEP: 0, WHEAT: 0, ORE: 0 };
        s.phase = PHASES.ROAD_BUILDING;
        s.phaseStack = [PHASES.MAIN_PHASE];
        s.pendingRoadBuilding = { roadsLeft: 2 };

        engine.processAction(s, 'p0', {
            type: ACTIONS.BUILD_ROAD, payload: { q: 0, r: 0, edge: 0 },
        });
        engine.processAction(s, 'p0', {
            type: ACTIONS.BUILD_ROAD, payload: { q: 0, r: 0, edge: 5 },
        });
        expect(s.phase).toBe(PHASES.MAIN_PHASE);
        expect(s.pendingRoadBuilding).toBeUndefined();
        expect(s.roads).toHaveLength(2);
    });

    it('0 roads in stock → wasted, no phase change', () => {
        const s = mainPhaseState();
        s.players[0].piecesLeft.ROAD = 0;
        s.players[0].devCards = [{ type: DEV_CARDS.ROAD_BUILDING, boughtThisTurn: false }];
        const res = engine.processAction(s, 'p0', {
            type: ACTIONS.PLAY_DEV_CARD, payload: { cardType: DEV_CARDS.ROAD_BUILDING },
        });
        expect(res.success).toBe(true);
        expect(s.phase).toBe(PHASES.MAIN_PHASE);
        expect(s.players[0].devCards).toEqual([]);   // card still consumed
    });
});

describe('Phase 7 · YEAR_OF_PLENTY', () => {
    it.each([
        ['half-hidden', ['WOOD', 'WOOD']], ['fully-hidden', ['WOOD', 'WOOD']],
        ['fully-hidden', ['BRICK', 'WOOD']], ['half-hidden', ['WOOD', 'SHEEP']],
    ])('takes the one card the bank has from a two-card intent in %s mode (%j)', (hiddenBank, resources) => {
        const s = mainPhaseState();
        s.settings.hiddenBank = hiddenBank;
        s.bank = { WOOD: 1, BRICK: 0, SHEEP: 0, WHEAT: 0, ORE: 0 };
        s.players[0].devCards = [{ type: DEV_CARDS.YEAR_OF_PLENTY, boughtThisTurn: false }];
        expect(engine.processAction(s, 'p0', {
            type: ACTIONS.PLAY_DEV_CARD,
            payload: { cardType: DEV_CARDS.YEAR_OF_PLENTY, resources },
        }).success).toBe(true);
        expect(s.players[0].resources).toMatchObject({ WOOD: 1, BRICK: 0, SHEEP: 0 });
        expect(s.bank.WOOD).toBe(0);
        expect(s.players[0].devCards).toHaveLength(0);
    });

    it.each([
        [1, 0, ['WOOD', 'GOLD'], ERRORS.INVALID_DEV_CARD_PLAY],
        [1, 0, ['BRICK', 'SHEEP'], ERRORS.INSUFFICIENT_RESOURCES],
        [1, 1, ['WOOD', 'WOOD'], ERRORS.INSUFFICIENT_RESOURCES],
        [2, 0, ['WOOD'], ERRORS.INVALID_DEV_CARD_PLAY],
        [1, 0, ['WOOD', 'WOOD', 'WOOD'], ERRORS.INVALID_DEV_CARD_PLAY],
    ])('hidden intent validates every resource and quantity (%i wood, %i brick)', (wood, brick, resources, error) => {
        const s = mainPhaseState();
        s.settings.hiddenBank = 'fully-hidden';
        s.bank = { WOOD: wood, BRICK: brick, SHEEP: 0, WHEAT: 0, ORE: 0 };
        s.players[0].devCards = [{ type: DEV_CARDS.YEAR_OF_PLENTY, boughtThisTurn: false }];
        const before = structuredClone(s);
        expect(engine.processAction(s, 'p0', {
            type: ACTIONS.PLAY_DEV_CARD,
            payload: { cardType: DEV_CARDS.YEAR_OF_PLENTY, resources },
        })).toEqual({ error });
        expect(s).toEqual(before);
    });
    it('takes the only remaining card and consumes Year of Plenty once', () => {
        const s = mainPhaseState();
        s.bank = { WOOD: 1, BRICK: 0, SHEEP: 0, WHEAT: 0, ORE: 0 };
        s.players[0].devCards = [{ type: DEV_CARDS.YEAR_OF_PLENTY, boughtThisTurn: false }];
        const result = engine.processAction(s, 'p0', {
            type: ACTIONS.PLAY_DEV_CARD,
            payload: { cardType: DEV_CARDS.YEAR_OF_PLENTY, resources: ['WOOD'] },
        });
        expect(result.success).toBe(true);
        expect(s.bank.WOOD).toBe(0);
        expect(s.players[0].resources.WOOD).toBe(1);
        expect(s.players[0].devCards).toHaveLength(0);
        expect(s.turnFlags.devCardPlayed).toBe(true);
    });

    it.each([
        [0, [], ERRORS.INSUFFICIENT_RESOURCES],
        [1, ['WOOD', 'WOOD'], ERRORS.INVALID_DEV_CARD_PLAY],
        [2, ['WOOD'], ERRORS.INVALID_DEV_CARD_PLAY],
    ])('rejects incorrect choice count with bank total %i without changing state', (stock, resources, error) => {
        const s = mainPhaseState();
        s.bank = { WOOD: stock, BRICK: 0, SHEEP: 0, WHEAT: 0, ORE: 0 };
        s.players[0].devCards = [{ type: DEV_CARDS.YEAR_OF_PLENTY, boughtThisTurn: false }];
        const before = structuredClone(s);
        expect(engine.processAction(s, 'p0', {
            type: ACTIONS.PLAY_DEV_CARD,
            payload: { cardType: DEV_CARDS.YEAR_OF_PLENTY, resources },
        })).toEqual({ error });
        expect(s).toEqual(before);
    });

    it('pulls 2 named resources from bank to player', () => {
        const s = mainPhaseState();
        s.players[0].devCards = [{ type: DEV_CARDS.YEAR_OF_PLENTY, boughtThisTurn: false }];
        const startWood = s.bank.WOOD;
        const startWheat = s.bank.WHEAT;
        const res = engine.processAction(s, 'p0', {
            type: ACTIONS.PLAY_DEV_CARD,
            payload: { cardType: DEV_CARDS.YEAR_OF_PLENTY, resources: ['WOOD', 'WHEAT'] },
        });
        expect(res.success).toBe(true);
        expect(s.players[0].resources.WOOD).toBe(1);
        expect(s.players[0].resources.WHEAT).toBe(1);
        expect(s.bank.WOOD).toBe(startWood - 1);
        expect(s.bank.WHEAT).toBe(startWheat - 1);
    });

    it('two of the same resource is allowed when bank has both', () => {
        const s = mainPhaseState();
        s.players[0].devCards = [{ type: DEV_CARDS.YEAR_OF_PLENTY, boughtThisTurn: false }];
        const res = engine.processAction(s, 'p0', {
            type: ACTIONS.PLAY_DEV_CARD,
            payload: { cardType: DEV_CARDS.YEAR_OF_PLENTY, resources: ['ORE', 'ORE'] },
        });
        expect(res.success).toBe(true);
        expect(s.players[0].resources.ORE).toBe(2);
    });

    it('bank insufficient → INSUFFICIENT_RESOURCES (card NOT consumed)', () => {
        const s = mainPhaseState();
        s.bank.ORE = 1;
        s.players[0].devCards = [{ type: DEV_CARDS.YEAR_OF_PLENTY, boughtThisTurn: false }];
        const res = engine.processAction(s, 'p0', {
            type: ACTIONS.PLAY_DEV_CARD,
            payload: { cardType: DEV_CARDS.YEAR_OF_PLENTY, resources: ['ORE', 'ORE'] },
        });
        expect(res.error).toBe(ERRORS.INSUFFICIENT_RESOURCES);
        expect(s.players[0].devCards).toHaveLength(1);   // not consumed
        expect(s.bank.ORE).toBe(1);
    });

    it('invalid resource → INVALID_DEV_CARD_PLAY', () => {
        const s = mainPhaseState();
        s.players[0].devCards = [{ type: DEV_CARDS.YEAR_OF_PLENTY, boughtThisTurn: false }];
        const res = engine.processAction(s, 'p0', {
            type: ACTIONS.PLAY_DEV_CARD,
            payload: { cardType: DEV_CARDS.YEAR_OF_PLENTY, resources: ['GOLD', 'WOOD'] },
        });
        expect(res.error).toBe(ERRORS.INVALID_DEV_CARD_PLAY);
    });
});

describe('Gold · sequential picks and competing players', () => {
    it('blocks every other legal action until all players finish gold, then resumes the original phase', () => {
        for (const phase of [PHASES.MAIN_PHASE, PHASES.ROAD_BUILDING, PHASES.SETUP_ROUND_2]) {
            const s = mainPhaseState();
            s.phase = phase;
            s.pendingGoldChoices = { p0: 1, p1: 1 };
            s.players[0].devCards = [{ type: DEV_CARDS.MONOPOLY, boughtThisTurn: false }];
            const before = structuredClone(s);
            for (const type of PHASE_ACTIONS[phase].filter(type => type !== ACTIONS.PICK_GOLD_RESOURCE)) {
                expect(engine.processAction(s, 'p0', {
                    type, payload: { cardType: DEV_CARDS.MONOPOLY, resource: 'WOOD' },
                }), `${phase}: ${type}`).toEqual({ error: ERRORS.GOLD_PICK_PENDING });
                expect(s).toEqual(before);
            }
            // Finishing your own pick still leaves the other player's event pending.
            expect(engine.processAction(s, 'p0', {
                type: ACTIONS.PICK_GOLD_RESOURCE, payload: { resource: 'WOOD' },
            }).success).toBe(true);
            const afterOwnPick = structuredClone(s);
            expect(engine.processAction(s, 'p0', {
                type: PHASE_ACTIONS[phase][0], payload: {},
            })).toEqual({ error: ERRORS.GOLD_PICK_PENDING });
            expect(s).toEqual(afterOwnPick);
            expect(engine.processAction(s, 'p1', {
                type: ACTIONS.PICK_GOLD_RESOURCE, payload: { resource: 'BRICK' },
            }).success).toBe(true);
            expect(s.pendingGoldChoices).toBeUndefined();
            if (phase !== PHASES.SETUP_ROUND_2) expect(s.phase).toBe(phase);
            if (phase === PHASES.MAIN_PHASE) {
                expect(engine.processAction(s, 'p0', { type: ACTIONS.END_TURN }).success).toBe(true);
            }
        }
    });

    it.each([1, 2, 3, 4, 5, 6])('resolves %i owed picks one at a time', count => {
        const s = mainPhaseState();
        s.pendingGoldChoices = { p0: count };
        s.bank = { WOOD: 3, BRICK: 3, SHEEP: 0, WHEAT: 0, ORE: 0 };
        for (let i = 0; i < count; i++) {
            expect(engine.processAction(s, 'p0', {
                type: ACTIONS.PICK_GOLD_RESOURCE, payload: { resource: i < 3 ? 'WOOD' : 'BRICK' },
            }).success).toBe(true);
            expect(s.pendingGoldChoices?.p0 || 0).toBe(count - i - 1);
        }
        expect(s.pendingGoldChoices).toBeUndefined();
        expect(s.players[0].resources.WOOD + s.players[0].resources.BRICK).toBe(count);
    });

    it('rejects a stale pick after another player takes the last wood, then allows retry', () => {
        const s = mainPhaseState();
        s.pendingGoldChoices = { p0: 2, p1: 1 };
        s.bank = { WOOD: 1, BRICK: 2, SHEEP: 0, WHEAT: 0, ORE: 0 };
        expect(engine.processAction(s, 'p1', {
            type: ACTIONS.PICK_GOLD_RESOURCE, payload: { resource: 'WOOD' },
        }).success).toBe(true);
        const before = structuredClone(s);
        expect(engine.processAction(s, 'p0', {
            type: ACTIONS.PICK_GOLD_RESOURCE, payload: { resource: 'WOOD' },
        })).toEqual({ error: ERRORS.INSUFFICIENT_RESOURCES });
        expect(s).toEqual(before);
        expect(engine.processAction(s, 'p0', {
            type: ACTIONS.PICK_GOLD_RESOURCE, payload: { resource: 'BRICK' },
        }).success).toBe(true);
        expect(s.pendingGoldChoices.p0).toBe(1);
        expect(engine.processAction(s, 'p0', {
            type: ACTIONS.PICK_GOLD_RESOURCE, payload: { resource: 'BRICK' },
        }).success).toBe(true);
        expect(s.pendingGoldChoices).toBeUndefined();
        expect(s.bank).toEqual({ WOOD: 0, BRICK: 0, SHEEP: 0, WHEAT: 0, ORE: 0 });
    });
});

describe('Phase 7 · MONOPOLY', () => {
    it('takes all of named resource from opponents', () => {
        const s = mainPhaseState();
        s.players[0].devCards = [{ type: DEV_CARDS.MONOPOLY, boughtThisTurn: false }];
        s.players[1].resources = { WOOD: 3, BRICK: 0, SHEEP: 0, WHEAT: 0, ORE: 0 };
        s.players[2].resources = { WOOD: 1, BRICK: 0, SHEEP: 0, WHEAT: 0, ORE: 0 };
        const res = engine.processAction(s, 'p0', {
            type: ACTIONS.PLAY_DEV_CARD,
            payload: { cardType: DEV_CARDS.MONOPOLY, resource: 'WOOD' },
        });
        expect(res.success).toBe(true);
        expect(s.players[0].resources.WOOD).toBe(4);
        expect(s.players[1].resources.WOOD).toBe(0);
        expect(s.players[2].resources.WOOD).toBe(0);
        // Public chat shows total + per-victim breakdown.
        expect(chatText(res.chatMessages)[0]).toContain('{{wood}}×4');
        expect(chatText(res.chatMessages)[0]).toContain('Bob 3');
        expect(chatText(res.chatMessages)[0]).toContain('Carol 1');
    });

    it('opponents with 0 of the resource: no-op', () => {
        const s = mainPhaseState();
        s.players[0].devCards = [{ type: DEV_CARDS.MONOPOLY, boughtThisTurn: false }];
        const res = engine.processAction(s, 'p0', {
            type: ACTIONS.PLAY_DEV_CARD,
            payload: { cardType: DEV_CARDS.MONOPOLY, resource: 'ORE' },
        });
        expect(res.success).toBe(true);
        expect(s.players[0].resources.ORE).toBe(0);
    });

    it('invalid resource → INVALID_DEV_CARD_PLAY', () => {
        const s = mainPhaseState();
        s.players[0].devCards = [{ type: DEV_CARDS.MONOPOLY, boughtThisTurn: false }];
        const res = engine.processAction(s, 'p0', {
            type: ACTIONS.PLAY_DEV_CARD,
            payload: { cardType: DEV_CARDS.MONOPOLY, resource: 'GOLD' },
        });
        expect(res.error).toBe(ERRORS.INVALID_DEV_CARD_PLAY);
    });
});

describe('Phase 7 · boughtThisTurn lifecycle', () => {
    it('END_TURN clears boughtThisTurn flags for the ending player', () => {
        const s = mainPhaseState();
        s.players[0].devCards = [{ type: DEV_CARDS.KNIGHT, boughtThisTurn: true }];
        engine.processAction(s, 'p0', { type: ACTIONS.END_TURN });
        expect(s.players[0].devCards[0].boughtThisTurn).toBe(false);
    });
});

// ─── Phase 8: trade ──────────────────────────────────────────────────────

describe('Phase 8 · TRADE_WITH_BANK', () => {
    it('default 4:1 trade swaps 4 give for 1 want', () => {
        const s = mainPhaseState();
        s.players[0].resources = { WOOD: 4, BRICK: 0, SHEEP: 0, WHEAT: 0, ORE: 0 };
        const startBankWood = s.bank.WOOD;
        const startBankBrick = s.bank.BRICK;
        const res = engine.processAction(s, 'p0', {
            type: ACTIONS.TRADE_WITH_BANK, payload: { give: 'WOOD', want: 'BRICK' },
        });
        expect(res.success).toBe(true);
        expect(s.players[0].resources.WOOD).toBe(0);
        expect(s.players[0].resources.BRICK).toBe(1);
        expect(s.bank.WOOD).toBe(startBankWood + 4);
        expect(s.bank.BRICK).toBe(startBankBrick - 1);
    });

    it('3:1 port reduces ratio to 3 for any give resource', () => {
        const s = mainPhaseState();
        s.ports = [{ q: 0, r: 0, edge: 0, ratio: '3:1', resource: null }];
        // Port edge (0,0,e0) has endpoints v0 and v1 — give p0 a settlement at v0.
        s.settlements.push({ q: 0, r: 0, vertex: 0, color: 'red' });
        s.players[0].resources = { WOOD: 3, BRICK: 0, SHEEP: 0, WHEAT: 0, ORE: 0 };
        const res = engine.processAction(s, 'p0', {
            type: ACTIONS.TRADE_WITH_BANK, payload: { give: 'WOOD', want: 'BRICK' },
        });
        expect(res.success).toBe(true);
        expect(s.players[0].resources.WOOD).toBe(0);
        expect(s.players[0].resources.BRICK).toBe(1);
    });

    it('2:1 port reduces ratio to 2 only for matching resource', () => {
        const s = mainPhaseState();
        s.ports = [{ q: 0, r: 0, edge: 0, ratio: '2:1', resource: 'WOOD' }];
        s.settlements.push({ q: 0, r: 0, vertex: 0, color: 'red' });
        s.players[0].resources = { WOOD: 2, BRICK: 0, SHEEP: 0, WHEAT: 0, ORE: 0 };
        // Wood → 2:1 because matching port
        const res = engine.processAction(s, 'p0', {
            type: ACTIONS.TRADE_WITH_BANK, payload: { give: 'WOOD', want: 'BRICK' },
        });
        expect(res.success).toBe(true);
        expect(s.players[0].resources.WOOD).toBe(0);
        expect(s.players[0].resources.BRICK).toBe(1);
    });

    it('2:1 port does NOT apply to other resources', () => {
        const s = mainPhaseState();
        s.ports = [{ q: 0, r: 0, edge: 0, ratio: '2:1', resource: 'WOOD' }];
        s.settlements.push({ q: 0, r: 0, vertex: 0, color: 'red' });
        s.players[0].resources = { WOOD: 0, BRICK: 2, SHEEP: 0, WHEAT: 0, ORE: 0 };
        const res = engine.processAction(s, 'p0', {
            type: ACTIONS.TRADE_WITH_BANK, payload: { give: 'BRICK', want: 'WOOD' },
        });
        // Player only has 2 brick; needs 4 (default ratio) → INSUFFICIENT_RESOURCES
        expect(res.error).toBe(ERRORS.INSUFFICIENT_RESOURCES);
    });

    it('port without an adjacent own building does not apply', () => {
        const s = mainPhaseState();
        s.ports = [{ q: 0, r: 0, edge: 0, ratio: '3:1', resource: null }];
        // No settlement on the port edge.
        s.players[0].resources = { WOOD: 3, BRICK: 0, SHEEP: 0, WHEAT: 0, ORE: 0 };
        const res = engine.processAction(s, 'p0', {
            type: ACTIONS.TRADE_WITH_BANK, payload: { give: 'WOOD', want: 'BRICK' },
        });
        expect(res.error).toBe(ERRORS.INSUFFICIENT_RESOURCES);
    });

    it('insufficient resources at default 4:1 → INSUFFICIENT_RESOURCES', () => {
        const s = mainPhaseState();
        s.players[0].resources = { WOOD: 3, BRICK: 0, SHEEP: 0, WHEAT: 0, ORE: 0 };
        const res = engine.processAction(s, 'p0', {
            type: ACTIONS.TRADE_WITH_BANK, payload: { give: 'WOOD', want: 'BRICK' },
        });
        expect(res.error).toBe(ERRORS.INSUFFICIENT_RESOURCES);
    });

    it('same give and want → INVALID_BANK_TRADE', () => {
        const s = mainPhaseState();
        s.players[0].resources = { WOOD: 4, BRICK: 0, SHEEP: 0, WHEAT: 0, ORE: 0 };
        const res = engine.processAction(s, 'p0', {
            type: ACTIONS.TRADE_WITH_BANK, payload: { give: 'WOOD', want: 'WOOD' },
        });
        expect(res.error).toBe(ERRORS.INVALID_BANK_TRADE);
    });
});

describe('Phase 8 · PROPOSE / RESPOND / CANCEL', () => {
    it('PROPOSE_TRADE sets pendingTrade with proposer + give/want/targets', () => {
        const s = mainPhaseState();
        s.players[0].resources = { WOOD: 1, BRICK: 1, SHEEP: 0, WHEAT: 0, ORE: 0 };
        const res = engine.processAction(s, 'p0', {
            type: ACTIONS.PROPOSE_TRADE,
            payload: { give: { WOOD: 1 }, want: { ORE: 2 }, targetIds: ['p1'] },
        });
        expect(res.success).toBe(true);
        expect(s.pendingTrade).toMatchObject({
            proposerId: 'p0',
            give: { WOOD: 1 },
            want: { ORE: 2 },
            targetIds: ['p1'],
        });
    });

    it('broadcast trade (targetIds=null) is accepted', () => {
        const s = mainPhaseState();
        s.players[0].resources = { WOOD: 1, BRICK: 0, SHEEP: 0, WHEAT: 0, ORE: 0 };
        const res = engine.processAction(s, 'p0', {
            type: ACTIONS.PROPOSE_TRADE,
            payload: { give: { WOOD: 1 }, want: { ORE: 1 }, targetIds: null },
        });
        expect(res.success).toBe(true);
        expect(s.pendingTrade.targetIds).toBeNull();
    });

    it('proposer without resources → INSUFFICIENT_RESOURCES', () => {
        const s = mainPhaseState();
        s.players[0].resources = { WOOD: 0, BRICK: 0, SHEEP: 0, WHEAT: 0, ORE: 0 };
        const res = engine.processAction(s, 'p0', {
            type: ACTIONS.PROPOSE_TRADE,
            payload: { give: { WOOD: 1 }, want: { ORE: 1 }, targetIds: ['p1'] },
        });
        expect(res.error).toBe(ERRORS.INSUFFICIENT_RESOURCES);
        expect(s.pendingTrade).toBeUndefined();
    });

    it('empty give or want → INVALID_TRADE', () => {
        const s = mainPhaseState();
        s.players[0].resources = { WOOD: 1, BRICK: 0, SHEEP: 0, WHEAT: 0, ORE: 0 };
        const res = engine.processAction(s, 'p0', {
            type: ACTIONS.PROPOSE_TRADE,
            payload: { give: {}, want: { ORE: 1 } },
        });
        expect(res.error).toBe(ERRORS.INVALID_TRADE);
    });

    it('PROPOSE_TRADE allows the same resource on both sides (wash trade)', () => {
        const s = mainPhaseState();
        s.players[0].resources = { WOOD: 1, BRICK: 0, SHEEP: 0, WHEAT: 0, ORE: 0 };
        const res = engine.processAction(s, 'p0', {
            type: ACTIONS.PROPOSE_TRADE,
            payload: { give: { WOOD: 1 }, want: { WOOD: 1 } },
        });
        expect(res.success).toBe(true);
        expect(s.pendingTrade).toBeDefined();
    });

    it('PROPOSE_TRADE while an offer is already open → TRADE_IN_PROGRESS', () => {
        const s = mainPhaseState();
        s.players[0].resources = { WOOD: 2, BRICK: 0, SHEEP: 0, WHEAT: 0, ORE: 0 };
        s.pendingTrade = { proposerId: 'p0', give: { WOOD: 1 }, want: { ORE: 1 }, targetIds: null, responses: {} };
        const res = engine.processAction(s, 'p0', {
            type: ACTIONS.PROPOSE_TRADE,
            payload: { give: { WOOD: 1 }, want: { BRICK: 1 } },
        });
        expect(res.error).toBe(ERRORS.TRADE_IN_PROGRESS);
    });

    it('TRADE_WITH_BANK while an offer is open → TRADE_IN_PROGRESS', () => {
        const s = mainPhaseState();
        s.players[0].resources = { WOOD: 4, BRICK: 0, SHEEP: 0, WHEAT: 0, ORE: 0 };
        s.pendingTrade = { proposerId: 'p0', give: { WOOD: 1 }, want: { ORE: 1 }, targetIds: null, responses: {} };
        const res = engine.processAction(s, 'p0', {
            type: ACTIONS.TRADE_WITH_BANK, payload: { give: 'WOOD', want: 'BRICK' },
        });
        expect(res.error).toBe(ERRORS.TRADE_IN_PROGRESS);
    });

    it('RESPOND_TRADE accept records status WITHOUT swapping', () => {
        const s = mainPhaseState();
        s.players[0].resources = { WOOD: 1, BRICK: 0, SHEEP: 0, WHEAT: 0, ORE: 0 };
        s.players[1].resources = { WOOD: 0, BRICK: 0, SHEEP: 0, WHEAT: 0, ORE: 2 };
        s.pendingTrade = {
            proposerId: 'p0', give: { WOOD: 1 }, want: { ORE: 2 },
            targetIds: ['p1'], responses: {},
        };
        const res = engine.processAction(s, 'p1', {
            type: ACTIONS.RESPOND_TRADE, payload: { response: 'accept' },
        });
        expect(res.success).toBe(true);
        // No resources moved; offer stays open with the recorded stance.
        expect(s.players[0].resources).toMatchObject({ WOOD: 1, ORE: 0 });
        expect(s.players[1].resources).toMatchObject({ WOOD: 0, ORE: 2 });
        expect(s.pendingTrade.responses).toEqual({ p1: 'accept' });
    });

    it('responder may change stance (accept → reject) before confirm', () => {
        const s = mainPhaseState();
        s.players[1].resources = { WOOD: 0, BRICK: 0, SHEEP: 0, WHEAT: 0, ORE: 2 };
        s.pendingTrade = {
            proposerId: 'p0', give: { WOOD: 1 }, want: { ORE: 2 },
            targetIds: ['p1'], responses: {},
        };
        engine.processAction(s, 'p1', { type: ACTIONS.RESPOND_TRADE, payload: { response: 'accept' } });
        engine.processAction(s, 'p1', { type: ACTIONS.RESPOND_TRADE, payload: { response: 'reject' } });
        expect(s.pendingTrade.responses).toEqual({ p1: 'reject' });
    });

    it("'reconsider' records a neutral stance (distinct from never-responded) and is not confirmable", () => {
        const s = mainPhaseState();
        s.players[0].resources = { WOOD: 1, BRICK: 0, SHEEP: 0, WHEAT: 0, ORE: 0 };
        s.players[1].resources = { WOOD: 0, BRICK: 0, SHEEP: 0, WHEAT: 0, ORE: 2 };
        s.pendingTrade = {
            proposerId: 'p0', give: { WOOD: 1 }, want: { ORE: 2 },
            targetIds: null, responses: {},
        };
        engine.processAction(s, 'p1', { type: ACTIONS.RESPOND_TRADE, payload: { response: 'accept' } });
        engine.processAction(s, 'p1', { type: ACTIONS.RESPOND_TRADE, payload: { response: 'reconsider' } });
        // Recorded as an explicit stance — NOT deleted (so it differs from undefined).
        expect(s.pendingTrade.responses).toEqual({ p1: 'reconsider' });
        // Proposer cannot seal it.
        const res = engine.processAction(s, 'p0', { type: ACTIONS.CONFIRM_TRADE, payload: { partnerId: 'p1' } });
        expect(res.error).toBe(ERRORS.TRADE_PARTNER_NOT_READY);
    });

    it('CONFIRM_TRADE swaps with the chosen accepter and clears pendingTrade', () => {
        const s = mainPhaseState();
        s.players[0].resources = { WOOD: 1, BRICK: 0, SHEEP: 0, WHEAT: 0, ORE: 0 };
        s.players[1].resources = { WOOD: 0, BRICK: 0, SHEEP: 0, WHEAT: 0, ORE: 2 };
        s.pendingTrade = {
            proposerId: 'p0', give: { WOOD: 1 }, want: { ORE: 2 },
            targetIds: null, responses: { p1: 'accept' },
        };
        const res = engine.processAction(s, 'p0', {
            type: ACTIONS.CONFIRM_TRADE, payload: { partnerId: 'p1' },
        });
        expect(res.success).toBe(true);
        expect(s.players[0].resources).toMatchObject({ WOOD: 0, ORE: 2 });
        expect(s.players[1].resources).toMatchObject({ WOOD: 1, ORE: 0 });
        expect(s.pendingTrade).toBeUndefined();
    });

    it('CONFIRM_TRADE chooses among multiple accepters (only the partner trades)', () => {
        const s = mainPhaseState();
        s.players[0].resources = { WOOD: 1, BRICK: 0, SHEEP: 0, WHEAT: 0, ORE: 0 };
        s.players[1].resources = { WOOD: 0, BRICK: 0, SHEEP: 0, WHEAT: 0, ORE: 2 };
        s.players[2].resources = { WOOD: 0, BRICK: 0, SHEEP: 0, WHEAT: 0, ORE: 2 };
        s.pendingTrade = {
            proposerId: 'p0', give: { WOOD: 1 }, want: { ORE: 2 },
            targetIds: null, responses: { p1: 'accept', p2: 'accept' },
        };
        engine.processAction(s, 'p0', { type: ACTIONS.CONFIRM_TRADE, payload: { partnerId: 'p2' } });
        // p2 traded; p1 untouched.
        expect(s.players[2].resources).toMatchObject({ WOOD: 1, ORE: 0 });
        expect(s.players[1].resources).toMatchObject({ WOOD: 0, ORE: 2 });
    });

    it('CONFIRM_TRADE on a non-accepter → TRADE_PARTNER_NOT_READY', () => {
        const s = mainPhaseState();
        s.players[0].resources = { WOOD: 1, BRICK: 0, SHEEP: 0, WHEAT: 0, ORE: 0 };
        s.pendingTrade = {
            proposerId: 'p0', give: { WOOD: 1 }, want: { ORE: 2 },
            targetIds: null, responses: { p1: 'reject' },
        };
        const res = engine.processAction(s, 'p0', {
            type: ACTIONS.CONFIRM_TRADE, payload: { partnerId: 'p1' },
        });
        expect(res.error).toBe(ERRORS.TRADE_PARTNER_NOT_READY);
        expect(s.pendingTrade).toBeDefined();
    });

    it('CONFIRM_TRADE when proposer spent their give cards → offer stays', () => {
        const s = mainPhaseState();
        s.players[0].resources = { WOOD: 0, BRICK: 0, SHEEP: 0, WHEAT: 0, ORE: 0 };
        s.players[1].resources = { WOOD: 0, BRICK: 0, SHEEP: 0, WHEAT: 0, ORE: 2 };
        s.pendingTrade = {
            proposerId: 'p0', give: { WOOD: 1 }, want: { ORE: 2 },
            targetIds: null, responses: { p1: 'accept' },
        };
        const res = engine.processAction(s, 'p0', {
            type: ACTIONS.CONFIRM_TRADE, payload: { partnerId: 'p1' },
        });
        expect(res.error).toBe(ERRORS.INSUFFICIENT_RESOURCES);
        expect(s.pendingTrade.responses).toEqual({ p1: 'accept' });
    });

    it('CONFIRM_TRADE when partner spent their want cards → offer and stances stay', () => {
        const s = mainPhaseState();
        s.players[0].resources = { WOOD: 1, BRICK: 0, SHEEP: 0, WHEAT: 0, ORE: 0 };
        s.players[1].resources = { WOOD: 0, BRICK: 0, SHEEP: 0, WHEAT: 0, ORE: 0 };
        s.pendingTrade = {
            proposerId: 'p0', give: { WOOD: 1 }, want: { ORE: 2 },
            targetIds: null, responses: { p1: 'accept', p2: 'accept' },
        };
        const res = engine.processAction(s, 'p0', {
            type: ACTIONS.CONFIRM_TRADE, payload: { partnerId: 'p1' },
        });
        expect(res.error).toBe(ERRORS.INSUFFICIENT_RESOURCES);
        expect(s.pendingTrade).toBeDefined();
        expect(s.pendingTrade.responses).toEqual({ p1: 'accept', p2: 'accept' });
    });

    it('CONFIRM_TRADE by a non-proposer → NOT_YOUR_TURN', () => {
        const s = mainPhaseState();
        s.pendingTrade = {
            proposerId: 'p0', give: { WOOD: 1 }, want: { ORE: 2 },
            targetIds: null, responses: { p1: 'accept' },
        };
        // p1 isn't the current player, so the dispatch's current-player gate
        // rejects before reaching the handler.
        const res = engine.processAction(s, 'p1', {
            type: ACTIONS.CONFIRM_TRADE, payload: { partnerId: 'p1' },
        });
        expect(res.error).toBe(ERRORS.NOT_YOUR_TURN);
    });

    it('playing a Knight mid-offer clears the pending trade', () => {
        const s = mainPhaseState();
        s.players[0].devCards = [{ type: DEV_CARDS.KNIGHT, boughtThisTurn: false }];
        s.players[0].playedDevCards = [];
        s.pendingTrade = {
            proposerId: 'p0', give: { WOOD: 1 }, want: { ORE: 2 },
            targetIds: null, responses: { p1: 'accept' },
        };
        const res = engine.processAction(s, 'p0', {
            type: ACTIONS.PLAY_DEV_CARD, payload: { cardType: DEV_CARDS.KNIGHT },
        });
        expect(res.success).toBe(true);
        expect(s.pendingTrade).toBeUndefined();
    });

    it("responder lacking 'want' resources → INSUFFICIENT_RESOURCES (trade stays)", () => {
        const s = mainPhaseState();
        s.players[0].resources = { WOOD: 1, BRICK: 0, SHEEP: 0, WHEAT: 0, ORE: 0 };
        s.players[1].resources = { WOOD: 0, BRICK: 0, SHEEP: 0, WHEAT: 0, ORE: 0 };
        s.pendingTrade = { proposerId: 'p0', give: { WOOD: 1 }, want: { ORE: 2 }, targetIds: ['p1'] };
        const res = engine.processAction(s, 'p1', {
            type: ACTIONS.RESPOND_TRADE, payload: { response: 'accept' },
        });
        expect(res.error).toBe(ERRORS.INSUFFICIENT_RESOURCES);
        expect(s.pendingTrade).toBeDefined();
    });

    it('non-target responder → NOT_A_TRADE_TARGET', () => {
        const s = mainPhaseState();
        s.players[0].resources = { WOOD: 1, BRICK: 0, SHEEP: 0, WHEAT: 0, ORE: 0 };
        s.players[2].resources = { WOOD: 0, BRICK: 0, SHEEP: 0, WHEAT: 0, ORE: 2 };
        s.pendingTrade = { proposerId: 'p0', give: { WOOD: 1 }, want: { ORE: 2 }, targetIds: ['p1'] };
        const res = engine.processAction(s, 'p2', {
            type: ACTIONS.RESPOND_TRADE, payload: { response: 'accept' },
        });
        expect(res.error).toBe(ERRORS.NOT_A_TRADE_TARGET);
    });

    it('proposer cannot respond to own trade → NOT_A_TRADE_TARGET', () => {
        const s = mainPhaseState();
        s.pendingTrade = { proposerId: 'p0', give: { WOOD: 1 }, want: { ORE: 2 }, targetIds: null };
        const res = engine.processAction(s, 'p0', {
            type: ACTIONS.RESPOND_TRADE, payload: { response: 'accept' },
        });
        expect(res.error).toBe(ERRORS.NOT_A_TRADE_TARGET);
    });

    it('reject keeps trade open (proposer cancels manually)', () => {
        const s = mainPhaseState();
        s.pendingTrade = { proposerId: 'p0', give: { WOOD: 1 }, want: { ORE: 2 }, targetIds: ['p1'] };
        const res = engine.processAction(s, 'p1', {
            type: ACTIONS.RESPOND_TRADE, payload: { response: 'reject' },
        });
        expect(res.success).toBe(true);
        expect(s.pendingTrade).toBeDefined();
    });

    it('CANCEL_TRADE by proposer clears pendingTrade', () => {
        const s = mainPhaseState();
        s.pendingTrade = { proposerId: 'p0', give: { WOOD: 1 }, want: { ORE: 2 }, targetIds: null };
        const res = engine.processAction(s, 'p0', { type: ACTIONS.CANCEL_TRADE });
        expect(res.success).toBe(true);
        expect(s.pendingTrade).toBeUndefined();
    });

    it('RESPOND_TRADE with no open trade → TRADE_NOT_OPEN', () => {
        const s = mainPhaseState();
        const res = engine.processAction(s, 'p1', {
            type: ACTIONS.RESPOND_TRADE, payload: { response: 'accept' },
        });
        expect(res.error).toBe(ERRORS.TRADE_NOT_OPEN);
    });

    it('END_TURN clears pendingTrade', () => {
        const s = mainPhaseState();
        s.pendingTrade = { proposerId: 'p0', give: { WOOD: 1 }, want: { ORE: 2 }, targetIds: null };
        engine.processAction(s, 'p0', { type: ACTIONS.END_TURN });
        expect(s.pendingTrade).toBeUndefined();
    });

    it('PROPOSE_TRADE during WAIT_DISCARD is blocked by pre-gate (WRONG_PHASE)', () => {
        const s = mainPhaseState();
        s.phase = PHASES.WAIT_DISCARD;
        s.players[0].resources = { WOOD: 1, BRICK: 0, SHEEP: 0, WHEAT: 0, ORE: 0 };
        const res = engine.processAction(s, 'p0', {
            type: ACTIONS.PROPOSE_TRADE,
            payload: { give: { WOOD: 1 }, want: { ORE: 2 }, targetIds: ['p1'] },
        });
        expect(res.error).toBe(ERRORS.WRONG_PHASE);
    });
});

// ─── Largest army unit tests ─────────────────────────────────────────────

import { updateLargestArmy } from './largestArmy.js';
import { chatText } from './testChat.js';

describe('updateLargestArmy', () => {
    function st(playerCount = 3) {
        return {
            largestArmy: { holderId: null, count: 0 },
            players: Array.from({ length: playerCount }, (_, i) => ({
                id: `p${i}`, name: `P${i}`, color: ['red', 'blue', 'orange', 'purple'][i], score: 0, knightsPlayed: 0,
            })),
        };
    }

    it('no holder when max knights < 3', () => {
        const s = st();
        s.players[0].knightsPlayed = 2;
        const msgs = chatText(updateLargestArmy(s));
        expect(s.largestArmy.holderId).toBeNull();
        expect(s.players[0].score).toBe(0);
        expect(msgs).toEqual([]);
    });

    it('first to 3 knights gets +2 VP', () => {
        const s = st();
        s.players[0].knightsPlayed = 3;
        const msgs = chatText(updateLargestArmy(s));
        expect(s.largestArmy).toEqual({ holderId: 'p0', count: 3 });
        expect(s.players[0].score).toBe(2);
        expect(msgs[0]).toContain('最大军团');
    });

    it('tied opponent does NOT take — ties keep holder', () => {
        const s = st();
        s.largestArmy = { holderId: 'p0', count: 3 };
        s.players[0].score = 2;
        s.players[0].knightsPlayed = 3;
        s.players[1].knightsPlayed = 3;
        const msgs = chatText(updateLargestArmy(s));
        expect(s.largestArmy.holderId).toBe('p0');
        expect(msgs).toEqual([]);
    });

    it('strictly-more opponent takes', () => {
        const s = st();
        s.largestArmy = { holderId: 'p0', count: 3 };
        s.players[0].score = 2;
        s.players[0].knightsPlayed = 3;
        s.players[1].knightsPlayed = 4;
        updateLargestArmy(s);
        expect(s.largestArmy).toEqual({ holderId: 'p1', count: 4 });
        expect(s.players[0].score).toBe(0);
        expect(s.players[1].score).toBe(2);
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
            { q: 0, r: 0, terrain: 'FOREST', number: 6 },
            { q: 2, r: 0, terrain: 'FIELDS', number: 8 },
            { q: -2, r: 0, terrain: 'PASTURE', number: 5 },
            { q: 0, r: 2, terrain: 'HILLS', number: 4 },
        ];

        const order = [];
        const collectChat = (res) => {
            if (chatText(res.chatMessages)) order.push(...chatText(res.chatMessages));
        };

        const turns = [
            // Round 1: Bob → Alice
            { player: 'p1', q: 2, r: 0, vertex: 4, edge: 4 },
            { player: 'p0', q: -2, r: 0, vertex: 1, edge: 1 },
            // Round 2 (reverse): Alice → Bob
            { player: 'p0', q: 0, r: 2, vertex: 0, edge: 0 },
            { player: 'p1', q: 0, r: 0, vertex: 3, edge: 3 },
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

describe('rng seam (determinism)', () => {
    const players = [
        { playerId: 'p1', name: 'A' }, { playerId: 'p2', name: 'B' },
        { playerId: 'p3', name: 'C' }, { playerId: 'p4', name: 'D' },
    ];
    it('same seed → identical board + dev deck + start player', () => {
        const s1 = engine.initializeGame(players, {}, { rng: createRng(123) });
        const s2 = engine.initializeGame(players, {}, { rng: createRng(123) });
        expect(s1.map).toEqual(s2.map);
        expect(s1.devDeck).toEqual(s2.devDeck);
        expect(s1.currentPlayerIndex).toEqual(s2.currentPlayerIndex);
    });
    it('different seeds → different board', () => {
        const s1 = engine.initializeGame(players, {}, { rng: createRng(1) });
        const s2 = engine.initializeGame(players, {}, { rng: createRng(2) });
        expect(s1.map).not.toEqual(s2.map);
    });
});

describe('gameState.message cleared after processAction', () => {
    it('clears message after a successful setup action so stale text does not re-appear in chat', () => {
        const s = engine.initializeGame(FOUR_PLAYERS, {}, { rng: () => 0 });
        expect(s.message).toBeTruthy();
        engine.processAction(s, 'p0', {
            type: ACTIONS.PLACE_SETTLEMENT,
            payload: { q: 0, r: 0, vertex: 0 },
        });
        expect(s.message).toBe('');
    });

    it('clears message after a successful ROLL_DICE action', () => {
        const s = engine.initializeGame(FOUR_PLAYERS, {}, { rng: () => 0 });
        s.phase = PHASES.TURN_START;
        s.currentPlayerIndex = 0;
        s.pendingSetupRoad = null;
        engine.processAction(s, 'p0', { type: ACTIONS.ROLL_DICE }, { rng: () => 0.1 });
        expect(s.message).toBe('');
    });
});
