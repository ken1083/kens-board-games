import { describe, it, expect, beforeEach } from 'vitest';
import engine from './engine.js';
import { TACTICS_CARDS, FLAG_STATUS, FLAG_ENVIRONMENT, GAME_CONFIG } from '../shared/constants.js';
import { createRng } from '../../../shared/rng.js';
import { getAllCards } from '../shared/validators.js';
import { GameDispatcher } from '../../../platform/server/src/core/GameDispatcher.js';

// ─────────────────────────────────────────────────────────────────────────
// Helpers to build deterministic gameStates.
// ─────────────────────────────────────────────────────────────────────────
const troop = (suit, value) => ({ suit, value, id: `${suit}_${value}` });
const morale = (id) => ({ ...TACTICS_CARDS[id] });

function makeFlag(overrides = {}) {
    return {
        status: FLAG_STATUS.UNCLAIMED,
        environment: FLAG_ENVIRONMENT.NONE,
        cards: { A: [], B: [] },
        claimedBy: null,
        completedOrder: [],
        ...overrides,
    };
}

function makeState(overrides = {}) {
    return {
        mode: 'CLASSIC',
        phase: 'PLAYING',
        subPhase: 'PLAYING',
        turn: 'A',
        troopDeck: [troop('Black', 1), troop('Green', 2), troop('Orange', 3)],
        tacticsDeck: [],
        flags: Array.from({ length: 9 }, () => makeFlag()),
        players: {
            A: { id: 'A', name: 'Alice', color: '#f00', hand: [troop('Black', 5), troop('Green', 6), troop('Orange', 7)], claimedCount: 0, claimChances: 3, tacticsPlayed: 0, usedLeader: false },
            B: { id: 'B', name: 'Bob', color: '#00f', hand: [troop('Pink', 5), troop('Purple', 6), troop('Teal', 7)], claimedCount: 0, claimChances: 3, tacticsPlayed: 0, usedLeader: false },
        },
        discardPile: [],
        winner: null,
        message: '',
        ...overrides,
    };
}

// ─────────────────────────────────────────────────────────────────────────
// getStateForPlayer — locks in the C1 fix.
// ─────────────────────────────────────────────────────────────────────────
describe('getStateForPlayer (C1: hidden-info redaction)', () => {
    let state;
    beforeEach(() => { state = makeState(); });

    it.each(['spectator', null])('masks both hands and both decks for %s, including after game over', viewer => {
        state.tacticsDeck = [morale('SCOUT')];
        for (const phase of ['PLAYING', 'FINISHED']) {
            state.phase = phase;
            const view = engine.getStateForPlayer(state, viewer);
            for (const player of Object.values(view.players)) {
                expect(player.hand).toEqual(Array(player.hand.length).fill({ hidden: true }));
            }
            expect(view.troopDeck).toEqual(Array(3).fill({ hidden: true }));
            expect(view.tacticsDeck).toEqual([{ hidden: true }]);
        }
    });

    it('shows the viewer their own hand cards intact', () => {
        const view = engine.getStateForPlayer(state, 'A');
        expect(view.players.A.hand).toEqual(state.players.A.hand);
    });

    it('Scout draws and returns keep card identities out of spectator state and public messages', () => {
        state.mode = 'TACTICS';
        state.subPhase = 'RESOLVING_GUILE';
        state.guileAction = { type: 'SCOUT', step: 'DRAWING' };
        const secretIds = [...state.troopDeck, ...Object.values(state.players).flatMap(player => player.hand)].map(card => card.id);
        expect(engine.handleScoutResolution(state, 'A', { drawSet: { troop: 3, tactics: 0 } })).toEqual({ success: true });
        for (const step of ['RETURNING_FIRST', 'RETURNING_SECOND', null]) {
            const view = engine.getStateForPlayer(state, 'spectator');
            expect(view.guileAction?.step ?? null).toBe(step);
            const wire = JSON.stringify(view);
            for (const id of secretIds) expect(wire.includes(id)).toBe(false);
            expect(view.players.A.hand).toHaveLength(state.players.A.hand.length);
            expect(view.troopDeck).toHaveLength(state.troopDeck.length);
            if (step) expect(engine.handleScoutResolution(state, 'A', { handIndex: 3 })).toEqual({ success: true });
        }
    });

    it("masks opponents' hand contents but preserves length", () => {
        const view = engine.getStateForPlayer(state, 'A');
        expect(view.players.B.hand.length).toBe(state.players.B.hand.length);
        for (const card of view.players.B.hand) {
            expect(card).toEqual({ hidden: true });
            expect(card.suit).toBeUndefined();
            expect(card.value).toBeUndefined();
        }
    });

    it('masks troopDeck and tacticsDeck contents but preserves length', () => {
        state.tacticsDeck = [morale('SCOUT'), morale('REDEPLOY')];
        const view = engine.getStateForPlayer(state, 'A');
        expect(view.troopDeck.length).toBe(3);
        expect(view.tacticsDeck.length).toBe(2);
        for (const c of view.troopDeck) expect(c).toEqual({ hidden: true });
        for (const c of view.tacticsDeck) expect(c).toEqual({ hidden: true });
    });

    it('does not mutate the original gameState', () => {
        const snapshot = JSON.parse(JSON.stringify(state));
        engine.getStateForPlayer(state, 'A');
        expect(state).toEqual(snapshot);
    });

    it('preserves non-secret fields untouched (flags, turn, phase, message)', () => {
        state.flags[0].cards.A = [troop('Black', 3)];
        const view = engine.getStateForPlayer(state, 'A');
        expect(view.turn).toBe(state.turn);
        expect(view.phase).toBe(state.phase);
        expect(view.subPhase).toBe(state.subPhase);
        expect(view.flags).toEqual(state.flags);
    });

    it('handles empty hand / empty deck gracefully', () => {
        state.players.A.hand = [];
        state.players.B.hand = [];
        state.troopDeck = [];
        state.tacticsDeck = [];
        const view = engine.getStateForPlayer(state, 'A');
        expect(view.players.A.hand).toEqual([]);
        expect(view.players.B.hand).toEqual([]);
        expect(view.troopDeck).toEqual([]);
        expect(view.tacticsDeck).toEqual([]);
    });
});

// ─────────────────────────────────────────────────────────────────────────
// canPlayerPlay — currently has H2 deadlock bug; these tests document
// expected (post-fix) behaviour AND the current bug.
// ─────────────────────────────────────────────────────────────────────────
describe('canPlayerPlay', () => {
    it('returns true when player has placeable troop and an open flag', () => {
        const state = makeState();
        expect(engine.canPlayerPlay(state, 'A')).toBe(true);
    });

    it('returns false when hand is empty', () => {
        const state = makeState();
        state.players.A.hand = [];
        expect(engine.canPlayerPlay(state, 'A')).toBe(false);
    });

    it('returns false when every flag is claimed', () => {
        const state = makeState();
        state.flags.forEach(f => { f.status = FLAG_STATUS.P1_CLAIMED; });
        expect(engine.canPlayerPlay(state, 'A')).toBe(false);
    });

    // H2 (FIXED): canPlayerPlay verifies Guile cards have a valid target, not
    // just that they exist in hand — otherwise the player gets stuck
    // (canPlayerPlay says "true" but handlePlayGuile rejects).
    it('returns false when only Guile in hand is an orphan DESERTER (H2)', () => {
        const state = makeState();
        state.players.A.hand = [morale('DESERTER')];
        state.players.B.hand = [];
        // No opponent cards anywhere — DESERTER has no valid target.
        state.flags.forEach(f => { f.cards = { A: [], B: [] }; });
        expect(engine.canPlayerPlay(state, 'A')).toBe(false);
    });

    it('returns false when only Guile in hand is an orphan REDEPLOY (H2)', () => {
        const state = makeState();
        state.players.A.hand = [morale('REDEPLOY')];
        state.flags.forEach(f => { f.cards = { A: [], B: [] }; });
        // No own cards on field — REDEPLOY has nothing to move.
        expect(engine.canPlayerPlay(state, 'A')).toBe(false);
    });

    it('returns false when only Guile in hand is an orphan TRAITOR (H2)', () => {
        const state = makeState();
        state.players.A.hand = [morale('TRAITOR')];
        // Opponent has only tactics cards on field — no troops to steal.
        state.flags.forEach(f => { f.cards = { A: [], B: [] }; });
        state.flags[0].cards.B = [morale('SHIELD_BEARERS')]; // morale, not a troop
        expect(engine.canPlayerPlay(state, 'A')).toBe(false);
    });

    it('returns false when TRAITOR has a source but every unclaimed flag is full on player side', () => {
        // 8 flags claimed, 1 unclaimed. Unclaimed flag: player A has 3 cards (full),
        // opponent B has 1 troop (valid source). No destination exists for the stolen card.
        const state = makeState();
        state.players.A.hand = [morale('TRAITOR')];
        state.flags.forEach((f, i) => {
            if (i < 8) {
                f.status = FLAG_STATUS.P1_CLAIMED;
                f.claimedBy = 'A';
            } else {
                f.cards.A = [troop('Black', 1), troop('Black', 2), troop('Black', 3)]; // full
                f.cards.B = [troop('Pink', 5)]; // valid troop source
            }
        });
        expect(engine.canPlayerPlay(state, 'A')).toBe(false);
    });

    it('returns true when DESERTER has at least one opponent card to target (H2 positive)', () => {
        const state = makeState();
        state.players.A.hand = [morale('DESERTER')];
        state.flags.forEach(f => { f.cards = { A: [], B: [] }; });
        state.flags[2].cards.B = [troop('Pink', 5)]; // a valid target exists
        expect(engine.canPlayerPlay(state, 'A')).toBe(true);
    });

    it('returns true when REDEPLOY has at least one own card to move (H2 positive)', () => {
        const state = makeState();
        state.players.A.hand = [morale('REDEPLOY')];
        state.flags.forEach(f => { f.cards = { A: [], B: [] }; });
        state.flags[1].cards.A = [troop('Black', 3)]; // own card to redeploy
        expect(engine.canPlayerPlay(state, 'A')).toBe(true);
    });

    it('SCOUT is usable when canPlayTactics holds and a draw card remains', () => {
        const state = makeState();
        state.players.A.hand = [morale('SCOUT')];
        state.flags.forEach(f => { f.cards = { A: [], B: [] }; });
        expect(engine.canPlayerPlay(state, 'A')).toBe(true);
    });

    it('treats SCOUT as unplayable when both draw decks are empty', () => {
        const state = makeState({ troopDeck: [], tacticsDeck: [] });
        state.players.A.hand = [morale('SCOUT')];
        state.flags.forEach(f => { f.cards = { A: [], B: [] }; });

        expect(engine.canPlayerPlay(state, 'A')).toBe(false);

        const result = engine.processAction(state, 'A', {
            type: 'PLAY_GUILE',
            payload: { cardIndex: 0 },
        });
        expect(result.error).toBeTruthy();
        expect(state.players.A.hand).toHaveLength(1);
        expect(state.subPhase).toBe('PLAYING');
    });
});

// ─────────────────────────────────────────────────────────────────────────
// tryAutoClaim
// ─────────────────────────────────────────────────────────────────────────
describe('handleScoutResolution', () => {
    it.each([[1, 0, 1], [1, 1, 2], [0, 1, 1], [2, 2, 3]])('Scout instruction matches its legal draw with %i troop and %i tactics remaining', (troops, tactics, required) => {
        const state = makeState({
            mode: 'TACTICS',
            troopDeck: getAllCards().slice(0, troops),
            tacticsDeck: [morale('REDEPLOY'), morale('DESERTER')].slice(0, tactics),
        });
        state.players.A.hand = [morale('SCOUT'), troop('Purple', 9)];
        expect(engine.processAction(state, 'A', { type: 'PLAY_GUILE', payload: { cardIndex: 0 } }).success).toBe(true);
        expect(state.message).toContain(`共 ${required} 张牌`);
        const drawnTroops = Math.min(troops, required);
        expect(engine.processAction(state, 'A', { type: 'RESOLVE_GUILE', payload: { drawSet: { troop: drawnTroops, tactics: required - drawnTroops } } }).success).toBe(true);
        expect(state.players.A.hand).toHaveLength(1 + required);
    });

    it('finishes Scout after the first return when no second card exists', () => {
        const state = makeState({
            troopDeck: [troop('Black', 1)],
            tacticsDeck: [],
        });
        state.players.A.hand = [morale('SCOUT')];

        expect(engine.processAction(state, 'A', {
            type: 'PLAY_GUILE',
            payload: { cardIndex: 0 },
        })).toMatchObject({ success: true });
        expect(engine.handleScoutResolution(state, 'A', {
            drawSet: { troop: 1, tactics: 0 },
        })).toEqual({ success: true });
        expect(engine.handleScoutResolution(state, 'A', { handIndex: 0 })).toEqual({ success: true });

        expect(state.players.A.hand).toEqual([]);
        expect(state.guileAction).toBeUndefined();
        expect(state.subPhase).toBe('CLAIMING');
    });

    it('rejects forged excessive draw counts without drawing cards', () => {
        const state = makeState({
            guileAction: { type: 'SCOUT', step: 'DRAWING' },
        });
        const originalDeckLength = state.troopDeck.length;
        const originalHandLength = state.players.A.hand.length;

        const result = engine.handleScoutResolution(state, 'A', {
            drawSet: { troop: 999, tactics: 0 },
        });

        expect(result).toEqual({ error: '抽牌方案无效', code: 'battle_line_invalid_scout_draw' });
        expect(state.troopDeck).toHaveLength(originalDeckLength);
        expect(state.players.A.hand).toHaveLength(originalHandLength);
    });

    it('draws every remaining card when fewer than three remain', () => {
        const state = makeState({
            troopDeck: [troop('Black', 1)],
            tacticsDeck: [morale('REDEPLOY')],
            guileAction: { type: 'SCOUT', step: 'DRAWING' },
        });
        const originalHandLength = state.players.A.hand.length;

        const result = engine.handleScoutResolution(state, 'A', {
            drawSet: { troop: 1, tactics: 1 },
        });

        expect(result).toEqual({ success: true });
        expect(state.players.A.hand).toHaveLength(originalHandLength + 2);
        expect(state.guileAction.step).toBe('RETURNING_FIRST');
    });

    it('rejects a draw count larger than its selected deck', () => {
        const state = makeState({
            troopDeck: [],
            tacticsDeck: [morale('REDEPLOY'), morale('DESERTER'), morale('TRAITOR')],
            guileAction: { type: 'SCOUT', step: 'DRAWING' },
        });
        const originalHandLength = state.players.A.hand.length;

        const result = engine.handleScoutResolution(state, 'A', {
            drawSet: { troop: 3, tactics: 0 },
        });

        expect(result).toEqual({ error: '抽牌方案无效', code: 'battle_line_invalid_scout_draw' });
        expect(state.players.A.hand).toHaveLength(originalHandLength);
        expect(state.guileAction.step).toBe('DRAWING');
    });
});

describe('tryAutoClaim', () => {
    it.each([
        ['CLASSIC', [], 'A'],
        ['TACTICS', [morale('SCOUT')], 'A'],
        ['TACTICS', [], 'A'],
        ['CLASSIC', [], 'B'],
    ])('stops refill after terminal deployment (%s, %j, winner %s)', (mode, tacticsDeck, winner) => {
        const state = makeState({ mode, tacticsDeck });
        for (const index of [0, 2, 4, 6]) {
            state.flags[index].claimedBy = winner;
            state.flags[index].status = winner === 'A' ? FLAG_STATUS.P1_CLAIMED : FLAG_STATUS.P2_CLAIMED;
        }
        state.players[winner].claimedCount = 4;
        state.flags[8].cards = {
            A: [troop('Black', 3), troop('Black', 4)],
            B: winner === 'A' ? [troop('Green', 1), troop('Orange', 2), troop('Pink', 3)]
                : [troop('Green', 6), troop('Green', 7), troop('Green', 8)],
        };
        state.flags[8].completedOrder = ['B'];
        state.players.A.hand = [troop(winner === 'A' ? 'Black' : 'Pink', 5), troop('Purple', 9)];
        const decksBefore = structuredClone({ troop: state.troopDeck, tactics: state.tacticsDeck });
        expect(engine.processAction(state, 'A', { type: 'PLAY_CARD', payload: { cardIndex: 0, flagIndex: 8 } }).success).toBe(true);
        expect(state.phase).toBe('FINISHED');
        expect(state.winner).toBe(winner);
        expect(state.result).toEqual({ reason: 'fiveFlags', decidingFlag: 9 });
        expect(state.flags[8].claimMethod).toBe('formation');
        const spectator = engine.getStateForPlayer(state, 'spectator');
        expect(spectator.result).toEqual(state.result);
        expect(spectator.players.A.hand).toEqual([{ hidden: true }]);
        expect(state.players.A.hand).toEqual([troop('Purple', 9)]);
        expect({ troop: state.troopDeck, tactics: state.tacticsDeck }).toEqual(decksBefore);
        expect(state.subPhase).not.toBe('DRAWING');
    });

    it('includes the resolved morale value in a Fog auto-claim message', () => {
        const state = makeState();
        state.flags[0] = makeFlag({
            environment: 'FOG', completedOrder: ['A', 'B'],
            cards: { A: [troop('Black', 1), troop('Orange', 4), morale('ALEXANDER')], B: [troop('Pink', 2), troop('Purple', 3), troop('Teal', 4)] },
        });
        expect(engine.tryAutoClaim(state, 0)).toBe(true);
        expect(state.message).toContain('10（ALEXANDER）');
        expect(state.flags[0].claimedBy).toBe('A');
    });

    it('claims for the winner when both sides full', () => {
        const state = makeState();
        // A: WEDGE 3-4-5 (sum 12), B: SKIRMISH 5-6-7 (sum 18)
        state.flags[0].cards.A = [troop('Black', 3), troop('Black', 4), troop('Black', 5)];
        state.flags[0].cards.B = [troop('Pink', 5), troop('Purple', 6), troop('Teal', 7)];
        state.flags[0].completedOrder = ['A', 'B'];

        const claimed = engine.tryAutoClaim(state, 0);
        expect(claimed).toBe(true);
        // A's WEDGE (strength 5) beats B's SKIRMISH (strength 2)
        expect(state.flags[0].claimedBy).toBe('A');
        expect(state.players.A.claimedCount).toBe(1);
    });

    it('returns false when one side is not yet full', () => {
        const state = makeState();
        state.flags[0].cards.A = [troop('Black', 3), troop('Black', 4), troop('Black', 5)];
        state.flags[0].cards.B = [troop('Pink', 5)];
        const claimed = engine.tryAutoClaim(state, 0);
        expect(claimed).toBe(false);
        expect(state.flags[0].claimedBy).toBeNull();
    });

    it('M4: returns false on a true tie instead of defaulting to p2', () => {
        const state = makeState();
        // Both sides build the same BATTALION (same-suit, same sum). Identical
        // strength + identical sum. completedOrder left empty so the tie-breaker
        // in compareFormations also returns 0 → result === 0.
        state.flags[0].cards.A = [troop('Black', 1), troop('Black', 2), troop('Black', 4)];
        state.flags[0].cards.B = [troop('Pink', 1), troop('Pink', 2), troop('Pink', 4)];
        state.flags[0].completedOrder = [];

        const claimed = engine.tryAutoClaim(state, 0);
        expect(claimed).toBe(false);
        expect(state.flags[0].claimedBy).toBeNull();
        expect(state.flags[0].status).toBe(FLAG_STATUS.UNCLAIMED);
        expect(state.players.A.claimedCount).toBe(0);
        expect(state.players.B.claimedCount).toBe(0);
    });

    it('respects MUD environment (requires 4 cards)', () => {
        const state = makeState();
        state.flags[0].environment = FLAG_ENVIRONMENT.MUD;
        // Only 3 cards each → not enough under MUD
        state.flags[0].cards.A = [troop('Black', 3), troop('Black', 4), troop('Black', 5)];
        state.flags[0].cards.B = [troop('Pink', 5), troop('Purple', 6), troop('Teal', 7)];
        expect(engine.tryAutoClaim(state, 0)).toBe(false);
    });
});

describe('formation completion order invalidation', () => {
    it('does not let a broken formation keep its original tie priority', () => {
        const state = makeState({
            mode: 'CLASSIC',
            troopDeck: [],
            subPhase: 'RESOLVING_GUILE',
            turn: 'B',
            guileAction: { type: 'DESERTER', step: 'SELECT_TARGET' },
            players: {
                A: { ...makeState().players.A, hand: [troop('Teal', 10), troop('Black', 5)] },
                B: { ...makeState().players.B, hand: [troop('Pink', 6)], tacticsPlayed: 1 },
            },
        });
        state.flags[0].cards.A = [troop('Black', 1), troop('Black', 4), troop('Black', 8)];
        state.flags[0].cards.B = [troop('Pink', 1), troop('Pink', 3)];
        state.flags[0].completedOrder = ['A'];

        expect(engine.processAction(state, 'B', {
            type: 'RESOLVE_GUILE',
            payload: { flagIndex: 0, cardIndex: 2 },
        }).success).toBe(true);
        expect(state.flags[0].completedOrder).toEqual([]);

        expect(engine.processAction(state, 'B', { type: 'END_TURN' }).success).toBe(true);
        expect(engine.processAction(state, 'A', {
            type: 'PLAY_CARD',
            payload: { cardIndex: 0, flagIndex: 1 },
        }).success).toBe(true);
        expect(engine.processAction(state, 'A', { type: 'END_TURN' }).success).toBe(true);
        expect(engine.processAction(state, 'B', {
            type: 'PLAY_CARD',
            payload: { cardIndex: 0, flagIndex: 0 },
        }).success).toBe(true);
        expect(state.flags[0].completedOrder).toEqual(['B']);
        expect(engine.processAction(state, 'B', { type: 'END_TURN' }).success).toBe(true);
        expect(engine.processAction(state, 'A', {
            type: 'PLAY_CARD',
            payload: { cardIndex: 0, flagIndex: 0 },
        }).success).toBe(true);

        expect(state.flags[0].completedOrder).toEqual(['B', 'A']);
        expect(state.flags[0].claimedBy).toBe('B');
    });
});

// ─────────────────────────────────────────────────────────────────────────
// checkWinCondition
// ─────────────────────────────────────────────────────────────────────────
describe('checkWinCondition', () => {
    it('declares winner on 5 total flags claimed', () => {
        const state = makeState();
        state.players.A.claimedCount = 5;
        engine.checkWinCondition(state);
        expect(state.phase).toBe('FINISHED');
        expect(state.winner).toBe('A');
    });

    it('declares winner on 3 adjacent flags claimed', () => {
        const state = makeState();
        // A claims flags 2, 3, 4 (adjacent)
        for (const i of [2, 3, 4]) {
            state.flags[i].claimedBy = 'A';
            state.flags[i].status = FLAG_STATUS.P1_CLAIMED;
        }
        engine.checkWinCondition(state);
        expect(state.phase).toBe('FINISHED');
        expect(state.winner).toBe('A');
        expect(state.result).toEqual({ reason: 'threeAdjacent' });
    });

    it('does NOT declare a winner on 3 non-adjacent flags', () => {
        const state = makeState();
        for (const i of [1, 3, 5]) {
            state.flags[i].claimedBy = 'A';
            state.flags[i].status = FLAG_STATUS.P1_CLAIMED;
        }
        engine.checkWinCondition(state);
        expect(state.phase).toBe('PLAYING');
        expect(state.winner).toBeNull();
    });

    it('claim by opponent breaks adjacency run', () => {
        const state = makeState();
        // A has 0, 1; B has 2; A has 3 → no 3-in-a-row for A
        state.flags[0].claimedBy = 'A';
        state.flags[1].claimedBy = 'A';
        state.flags[2].claimedBy = 'B';
        state.flags[3].claimedBy = 'A';
        engine.checkWinCondition(state);
        expect(state.phase).toBe('PLAYING');
    });
});

// ─────────────────────────────────────────────────────────────────────────
// initializeGame — uses random shuffle, so we test invariants not exact values
// ─────────────────────────────────────────────────────────────────────────
describe('initializeGame', () => {
    it('deals HAND_SIZE cards to each player from the troop deck', () => {
        const players = [{ playerId: 'A', name: 'Alice' }, { playerId: 'B', name: 'Bob' }];
        const state = engine.initializeGame(players, { settings: { mode: 'CLASSIC' } });
        expect(state.players.A.hand.length).toBe(GAME_CONFIG.HAND_SIZE);
        expect(state.players.B.hand.length).toBe(GAME_CONFIG.HAND_SIZE);
        // 60 total troop cards - 14 dealt = 46 in deck
        expect(state.troopDeck.length).toBe(60 - 2 * GAME_CONFIG.HAND_SIZE);
    });

    it('creates 9 unclaimed flags', () => {
        const players = [{ playerId: 'A', name: 'Alice' }, { playerId: 'B', name: 'Bob' }];
        const state = engine.initializeGame(players, {});
        expect(state.flags.length).toBe(GAME_CONFIG.NUM_FLAGS);
        for (const f of state.flags) {
            expect(f.status).toBe(FLAG_STATUS.UNCLAIMED);
            expect(f.cards.A).toEqual([]);
            expect(f.cards.B).toEqual([]);
        }
    });

    it('TACTICS mode includes a tactics deck, CLASSIC does not', () => {
        const players = [{ playerId: 'A', name: 'Alice' }, { playerId: 'B', name: 'Bob' }];
        const tacState = engine.initializeGame(players, { settings: { mode: 'TACTICS' } });
        const clState = engine.initializeGame(players, { settings: { mode: 'CLASSIC' } });
        expect(tacState.tacticsDeck.length).toBe(Object.keys(TACTICS_CARDS).length);
        expect(clState.tacticsDeck.length).toBe(0);
    });

    it('picks one of the players as the starter', () => {
        const players = [{ playerId: 'A', name: 'Alice' }, { playerId: 'B', name: 'Bob' }];
        const state = engine.initializeGame(players, {});
        expect(['A', 'B']).toContain(state.turn);
    });
});

// ─────────────────────────────────────────────────────────────────────────
// processAction — turn enforcement
// ─────────────────────────────────────────────────────────────────────────
// ─────────────────────────────────────────────────────────────────────────
// handleClaimFlag — proof-logic conservatism
// Rule: when proving a claim against an incomplete opponent, the only cards
// subtracted from the opponent's possible-draw pool are the publicly-played
// cards (on-field + discarded). The claimer's own hand is NOT subtracted —
// proofs must be conservative so the opponent gets credit for any unseen card.
// ─────────────────────────────────────────────────────────────────────────
describe('handleClaimFlag — proof-logic conservatism', () => {
    it('awards rubble 27 against Shield Bearers whose best possible Mud rubble is 26', () => {
        const state = makeState({ mode: 'TACTICS', subPhase: 'CLAIMING', troopDeck: [], tacticsDeck: [] });
        const pool = [troop('Teal', 4), troop('Pink', 4), troop('Green', 1), troop('Green', 6), troop('Teal', 7), troop('Purple', 10)];
        const own = [troop('Black', 3), troop('Black', 7), troop('Orange', 8), troop('Purple', 9)];
        state.flags[0].environment = FLAG_ENVIRONMENT.MUD;
        state.flags[0].cards = { A: own, B: [TACTICS_CARDS.SHIELD_BEARERS] };
        state.flags[0].completedOrder = ['A'];
        state.players.A.hand = pool;
        state.players.B.hand = [];
        const privateOrDeployed = [...pool, ...own];
        state.discardPile = [...getAllCards().filter(card => !privateOrDeployed.some(other => other.id === card.id)),
            ...Object.values(TACTICS_CARDS).filter(card => card.id !== 'SHIELD_BEARERS')];
        const result = engine.processAction(state, 'A', { type: 'CLAIM_FLAG', payload: { flagIndex: 0 } });
        expect(result.success).toBe(true);
        expect(state.flags[0].claimedBy).toBe('A');
        expect(state.players.A.claimChances).toBe(3);
    });

    it.each([
        [[2, 5, 7, 9], false],
        [[2, 5, 9, 10], true],
    ])('compares a Mud flush %j against the possible opposing flush of 25', (values, wins) => {
        const state = makeState({ mode: 'TACTICS', subPhase: 'CLAIMING', troopDeck: [], tacticsDeck: [] });
        const pool = [troop('Black', 4), troop('Black', 6), troop('Black', 8), troop('Black', 10),
            troop('Orange', 1), troop('Orange', 4), troop('Orange', 9)];
        state.flags[0].environment = FLAG_ENVIRONMENT.MUD;
        state.flags[0].cards.A = values.map(value => troop('Green', value));
        state.flags[0].cards.B = [troop('Black', 1)];
        state.flags[0].completedOrder = ['A'];
        state.players.A.hand = [pool[6]];
        state.players.B.hand = pool.slice(0, 6);
        const privateOrDeployed = [...pool, ...state.flags[0].cards.A, ...state.flags[0].cards.B];
        state.discardPile = getAllCards().filter(card => !privateOrDeployed.some(other => other.id === card.id));
        const result = engine.processAction(state, 'A', { type: 'CLAIM_FLAG', payload: { flagIndex: 0 } });
        expect(result.success).toBe(true);
        expect(state.flags[0].claimedBy).toBe(wins ? 'A' : null);
        expect(state.players.A.claimChances).toBe(wins ? 3 : 2);
    });

    it('claim fails when an incomplete opponent could form a winning formation from the deck', () => {
        // A holds RUBBLE 1-2-9 mixed (strength 1, sum 12).
        // B has Black-4, Black-5 — opponent can complete WEDGE 4-5-6 or 3-4-5
        //   from the deck (Black-3 / Black-6 are both available).
        // → A's claim must fail.
        const state = makeState({
            phase: 'PLAYING',
            subPhase: 'CLAIMING',
            turn: 'A',
        });
        state.flags[0].cards.A = [troop('Pink', 1), troop('Green', 2), troop('Orange', 9)];
        state.flags[0].cards.B = [troop('Black', 4), troop('Black', 5)];
        state.flags[0].completedOrder = ['A'];
        state.players.A.hand = [troop('Teal', 7)];
        state.players.B.hand = [troop('Pink', 8)];

        const result = engine.processAction(state, 'A', {
            type: 'CLAIM_FLAG',
            payload: { flagIndex: 0 }
        });
        expect(result.success).toBe(true);
        // Claim must FAIL — punishment branch decrements claimChances
        expect(state.flags[0].claimedBy).toBeNull();
        expect(state.players.A.claimChances).toBe(2);
    });

    it("claimer's hand cards do NOT block opponent's best-possible formation (conservatism)", () => {
        // Same scenario as above, but now A holds Black-3 and Black-6 in hand.
        // Under the conservative proof rule, A's hand is NOT considered visible,
        // so the opponent's best-possible still includes Black-3 / Black-6 →
        // opponent can form WEDGE 4-5-6 or 3-4-5 → A's claim still fails.
        const state = makeState({
            phase: 'PLAYING',
            subPhase: 'CLAIMING',
            turn: 'A',
        });
        state.flags[0].cards.A = [troop('Pink', 1), troop('Green', 2), troop('Orange', 9)];
        state.flags[0].cards.B = [troop('Black', 4), troop('Black', 5)];
        state.flags[0].completedOrder = ['A'];
        state.players.A.hand = [troop('Black', 3), troop('Black', 6)];
        state.players.B.hand = [troop('Pink', 8)];

        const result = engine.processAction(state, 'A', {
            type: 'CLAIM_FLAG',
            payload: { flagIndex: 0 }
        });
        expect(result.success).toBe(true);
        expect(state.flags[0].claimedBy).toBeNull();
        expect(state.players.A.claimChances).toBe(2);
    });
});

describe('processAction — turn enforcement', () => {
    it('rejects actions from a non-turn player', () => {
        const state = makeState({ turn: 'A' });
        const result = engine.processAction(state, 'B', { type: 'PLAY_CARD', payload: { cardIndex: 0, flagIndex: 0 } });
        expect(result.error).toBeTruthy();
    });

    it('rejects unknown action types', () => {
        const state = makeState();
        const result = engine.processAction(state, 'A', { type: 'FOOBAR', payload: {} });
        expect(result.error).toBeTruthy();
    });

    it('rejects all actions once phase is FINISHED', () => {
        const state = makeState({ phase: 'FINISHED' });
        const result = engine.processAction(state, 'A', { type: 'PLAY_CARD', payload: { cardIndex: 0, flagIndex: 0 } });
        expect(result.error).toBeTruthy();
    });
});

describe('rng seam (determinism)', () => {
  const players = [{ playerId: 'p1', name: 'A' }, { playerId: 'p2', name: 'B' }];
  it('same seed → identical initial state', () => {
    const s1 = engine.initializeGame(players, { settings: { mode: 'TACTICS' } }, { rng: createRng(99) });
    const s2 = engine.initializeGame(players, { settings: { mode: 'TACTICS' } }, { rng: createRng(99) });
    expect(s1).toEqual(s2);
  });
  it('different seeds → different deck order (overwhelmingly likely)', () => {
    const s1 = engine.initializeGame(players, { settings: { mode: 'TACTICS' } }, { rng: createRng(1) });
    const s2 = engine.initializeGame(players, { settings: { mode: 'TACTICS' } }, { rng: createRng(2) });
    expect(s1.troopDeck).not.toEqual(s2.troopDeck);
  });
  it('still works with no rng arg (defaults to Math.random)', () => {
    const s = engine.initializeGame(players, { settings: { mode: 'CLASSIC' } });
    expect(s.players.p1.hand.length).toBe(7);
  });
});

describe('action payload validation — reject without mutation', () => {
    const invalidIndices = ['length', 'constructor', '__proto__', '0', -1, 0.5, NaN, Infinity, null, undefined, true, [], {}, 999];
    const cases = [
        { method: 'handlePlayCard', payload: { cardIndex: 0, flagIndex: 0 }, keys: ['cardIndex', 'flagIndex'] },
        { method: 'handlePlayGuile', payload: { cardIndex: 0 }, keys: ['cardIndex'], guile: 'SCOUT' },
        { method: 'handleDiscardCard', payload: { cardIndex: 0 }, keys: ['cardIndex'], discard: true },
        { method: 'handleClaimFlag', payload: { flagIndex: 0 }, keys: ['flagIndex'] },
        { method: 'handleDeserterResolution', payload: { flagIndex: 0, cardIndex: 0 }, keys: ['flagIndex', 'cardIndex'], guile: 'DESERTER' },
        { method: 'handleTraitorResolution', payload: { flagIndex: 0, cardIndex: 0 }, keys: ['flagIndex', 'cardIndex'], guile: 'TRAITOR', step: 'SELECT_SOURCE' },
        { method: 'handleRedeployResolution', payload: { flagIndex: 0, cardIndex: 0 }, keys: ['flagIndex', 'cardIndex'], guile: 'REDEPLOY', step: 'SELECT_SOURCE' },
        { method: 'handleTraitorResolution', payload: { destinationFlagIndex: 1 }, keys: ['destinationFlagIndex'], guile: 'TRAITOR', step: 'SELECT_DESTINATION' },
        { method: 'handleRedeployResolution', payload: { destinationFlagIndex: 1 }, keys: ['destinationFlagIndex'], guile: 'REDEPLOY', step: 'SELECT_DESTINATION' },
        { method: 'handleScoutResolution', payload: { handIndex: 0 }, keys: ['handIndex'], guile: 'SCOUT', step: 'RETURNING_FIRST' },
    ];

    function validationState(testCase) {
        const state = makeState({ mode: 'TACTICS' });
        state.flags[0].cards.A = [troop('Black', 2)];
        state.flags[0].cards.B = [troop('Green', 2)];
        if (testCase.method === 'handleClaimFlag') {
            state.flags[0].cards.A = [troop('Black', 3), troop('Black', 4), troop('Black', 5)];
        }
        if (testCase.guile) {
            state.players.A.hand = [morale(testCase.guile), troop('Teal', 8)];
            state.guileAction = { type: testCase.guile, step: testCase.step || 'SELECT_TARGET' };
            if (testCase.step === 'SELECT_DESTINATION') {
                const owner = testCase.guile === 'TRAITOR' ? 'B' : 'A';
                state.guileAction.source = { flagIndex: 0, cardIndex: 0, card: state.flags[0].cards[owner][0] };
            }
        }
        if (testCase.discard) {
            state.flags.forEach(flag => { flag.status = FLAG_STATUS.P1_CLAIMED; });
        }
        return state;
    }

    for (const testCase of cases) {
        it(`${testCase.method} accepts the corresponding integer payload (${testCase.step || 'initial'})`, () => {
            const state = validationState(testCase);
            expect(engine[testCase.method](state, 'A', testCase.payload)).toEqual({ success: true });
        });
        for (const key of testCase.keys) {
            it(`${testCase.method} rejects malformed ${key} before changing state`, () => {
                for (const index of invalidIndices) {
                    const state = validationState(testCase);
                    const before = structuredClone(state);
                    const result = engine[testCase.method](state, 'A', { ...testCase.payload, [key]: index });
                    expect(result.error, `${key}=${String(index)}`).toBeTruthy();
                    expect(state).toEqual(before);
                }
            });
        }
    }

    it('rejects property-name indices through GameDispatcher while preserving the real cards', () => {
        const dispatcher = new GameDispatcher();
        dispatcher.engines['battle-line'] = engine;
        for (const cardIndex of ['length', 'constructor']) {
            const state = engine.initializeGame([{ playerId: 'A', name: 'Alice' }, { playerId: 'B', name: 'Bob' }],
                { settings: { mode: 'CLASSIC' } }, { rng: createRng(1) });
            const before = structuredClone(state);
            expect(dispatcher.processGameAction('battle-line', state, state.turn,
                { type: 'PLAY_CARD', payload: { cardIndex, flagIndex: 0 } }).error).toBeTruthy();
            expect(state).toEqual(before);
        }
    });

    it('rejects malformed action envelopes without throwing or changing state', () => {
        const state = makeState();
        const before = structuredClone(state);
        for (const action of [null, undefined, [], 'PLAY_CARD', 1, {}, { type: 1 }, { type: ['END_TURN'] }]) {
            expect(engine.processAction(state, 'A', action).error).toBeTruthy();
            expect(state).toEqual(before);
        }
    });

    it('rejects non-object payloads at every payload-consuming handler', () => {
        for (const method of new Set([...cases.map(testCase => testCase.method), 'handleDrawCard', 'handleResolveGuile'])) {
            for (const payload of [undefined, null, [], 0, true, 'bad']) {
                const state = makeState({ subPhase: 'RESOLVING_GUILE', guileAction: { type: 'SCOUT', step: 'DRAWING' } });
                const before = structuredClone(state);
                expect(engine[method](state, 'A', payload).error).toBeTruthy();
                expect(state).toEqual(before);
            }
        }
    });

    it('rejects a coerced Redeploy discard flag without discarding or moving', () => {
        const testCase = cases.find(candidate => candidate.guile === 'REDEPLOY' && candidate.step === 'SELECT_DESTINATION');
        for (const isDiscard of ['false', 'true', 0, 1, null, [], {}]) {
            const state = validationState(testCase);
            const before = structuredClone(state);
            expect(engine.handleRedeployResolution(state, 'A', { destinationFlagIndex: 1, isDiscard }).error).toBeTruthy();
            expect(state).toEqual(before);
        }
    });

    it('rejects array Scout draw sets, including arrays with named counts', () => {
        const state = makeState({ guileAction: { type: 'SCOUT', step: 'DRAWING' } });
        const before = structuredClone(state);
        const drawSet = Object.assign([], { troop: 3, tactics: 0 });
        expect(engine.handleScoutResolution(state, 'A', { drawSet }).error).toBeTruthy();
        expect(state).toEqual(before);
    });
});
