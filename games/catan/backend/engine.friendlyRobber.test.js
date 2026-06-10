// Variant defaults + strict friendly robber (engine integration).

import { describe, it, expect } from 'vitest';
import engine from './engine.js';
import { PHASES, ACTIONS, ERRORS } from '../shared/constants.js';
import { defaultVariants } from '../shared/variants.js';

const FOUR_PLAYERS = [
    { playerId: 'p0', name: 'Alice' },
    { playerId: 'p1', name: 'Bob' },
    { playerId: 'p2', name: 'Carol' },
    { playerId: 'p3', name: 'Dave' },
];

function seqRng(values) {
    let i = 0;
    return () => values[i++ % values.length];
}

describe('initializeGame · variant defaults', () => {
    it('seeds gameState.settings from defaultVariants() when no settings given', () => {
        const s = engine.initializeGame(FOUR_PLAYERS, {}, { rng: () => 0 });
        expect(s.settings).toEqual(defaultVariants());
    });

    it('merges a partial catan settings bag over the defaults', () => {
        const s = engine.initializeGame(
            FOUR_PLAYERS,
            { settings: { catan: { map: 'FOG_ISLAND', friendlyRobber: false } } },
            { rng: () => 0 },
        );
        expect(s.settings.map).toBe('FOG_ISLAND');
        expect(s.settings.friendlyRobber).toBe(false);
        expect(s.settings.redTokensNotAdjacent).toBe(true); // untouched default
    });
});

// MOVE_ROBBER fixture: p0 is current. Protected opp (p1, score 0) sits on hex A;
// non-protected opp (p2, score 4) sits on hex B; hex C and D are empty.
function moveRobberState(friendlyRobber) {
    const s = engine.initializeGame(FOUR_PLAYERS, {}, { rng: () => 0 });
    s.settings.friendlyRobber = friendlyRobber;
    s.phase = PHASES.MOVE_ROBBER;
    s.currentPlayerIndex = 0;
    s.pendingSetupRoad = null;
    s.map = [
        { q: 0, r: 0, terrain: 'FOREST', number: 6 },     // A — protected opp p1
        { q: 5, r: 0, terrain: 'FIELDS', number: 8 },     // B — non-protected opp p2
        { q: 10, r: 0, terrain: 'HILLS', number: 4 },     // C — empty
        { q: 0, r: 5, terrain: 'DESERT', number: null },  // D — current robber hex
    ];
    s.robberHex = { q: 0, r: 5 };
    s.players[1].score = 0;   // protected
    s.players[2].score = 4;   // not protected
    s.settlements = [
        { q: 0, r: 0, vertex: 0, color: s.players[1].color },
        { q: 5, r: 0, vertex: 0, color: s.players[2].color },
    ];
    s.players[1].resources = { WOOD: 2, BRICK: 0, SHEEP: 0, WHEAT: 0, ORE: 0 };
    s.players[2].resources = { WOOD: 0, BRICK: 2, SHEEP: 0, WHEAT: 0, ORE: 0 };
    return s;
}

describe('friendly robber OFF · classic behavior', () => {
    it('can move onto a low-VP opponent hex and steal', () => {
        const s = moveRobberState(false);
        const res = engine.processAction(
            s, 'p0', { type: ACTIONS.MOVE_ROBBER, payload: { q: 0, r: 0 } },
            { rng: () => 0 },
        );
        expect(res.success).toBe(true);
        expect(s.robberHex).toEqual({ q: 0, r: 0 });
        expect(s.players[0].resources.WOOD).toBe(1);  // stole from p1
    });
});

describe('friendly robber ON · strict placement', () => {
    it('rejects placing on a hex touching a protected opponent', () => {
        const s = moveRobberState(true);
        const res = engine.processAction(
            s, 'p0', { type: ACTIONS.MOVE_ROBBER, payload: { q: 0, r: 0 } },
            { rng: () => 0 },
        );
        expect(res.error).toBe(ERRORS.FRIENDLY_ROBBER_PROTECTED);
        expect(s.robberHex).toEqual({ q: 0, r: 5 });  // unchanged
    });

    it('allows placing on a hex touching only a non-protected opponent, and steals', () => {
        const s = moveRobberState(true);
        const res = engine.processAction(
            s, 'p0', { type: ACTIONS.MOVE_ROBBER, payload: { q: 5, r: 0 } },
            { rng: () => 0 },
        );
        expect(res.success).toBe(true);
        expect(s.robberHex).toEqual({ q: 5, r: 0 });
        expect(s.players[0].resources.BRICK).toBe(1);  // stole from p2
    });

    it('allows placing on an empty hex (no steal)', () => {
        const s = moveRobberState(true);
        const res = engine.processAction(
            s, 'p0', { type: ACTIONS.MOVE_ROBBER, payload: { q: 10, r: 0 } },
            { rng: () => 0 },
        );
        expect(res.success).toBe(true);
        expect(s.robberHex).toEqual({ q: 10, r: 0 });
        expect(s.phase).toBe(PHASES.MAIN_PHASE);
    });
});

describe('friendly robber ON · auto-skip when no legal hex', () => {
    it('roll of 7 with every non-current hex protected → robber stays, MAIN_PHASE', () => {
        const s = engine.initializeGame(FOUR_PLAYERS, {}, { rng: () => 0 });
        s.settings.friendlyRobber = true;
        // balancedDice defaults ON; this test forces a 7 via plain-2d6 rng mapping.
        s.settings.balancedDice = false;
        delete s.diceBalance;
        s.phase = PHASES.TURN_START;
        s.currentPlayerIndex = 0;
        s.pendingSetupRoad = null;
        // Two hexes only: A is the current robber hex; B touches a protected opp.
        s.map = [
            { q: 0, r: 0, terrain: 'DESERT', number: null }, // A — current robber
            { q: 5, r: 0, terrain: 'FIELDS', number: 8 },    // B — protected opp p1
        ];
        s.robberHex = { q: 0, r: 0 };
        s.players[1].score = 0;
        s.settlements = [{ q: 5, r: 0, vertex: 0, color: s.players[1].color }];
        // Force a roll of 7 (d1=3, d2=4). No player holds > 7 cards → no discard.
        const res = engine.processAction(
            s, 'p0', { type: ACTIONS.ROLL_DICE, payload: {} },
            { rng: seqRng([0.4, 0.6]) },
        );
        expect(res.success).toBe(true);
        expect(s.diceRoll.total).toBe(7);
        expect(s.robberHex).toEqual({ q: 0, r: 0 });  // stayed put
        expect(s.phase).toBe(PHASES.MAIN_PHASE);
        expect(s.pendingSteal).toBeUndefined();
    });
});
