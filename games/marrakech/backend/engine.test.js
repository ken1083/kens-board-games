import { describe, it, expect, beforeEach } from 'vitest';
import engine from './engine.js';
import { GAME_PHASES, DIRECTIONS, INITIAL_DIRHAMS } from '../shared/constants.js';

// ─────────────────────────────────────────────────────────────────────────
// Helpers
// ─────────────────────────────────────────────────────────────────────────
const mockPlayers2P = () => [
    { playerId: 'A', name: 'Alice' },
    { playerId: 'B', name: 'Bob' },
];
const mockPlayers3P = () => [
    { playerId: 'A', name: 'Alice' },
    { playerId: 'B', name: 'Bob' },
    { playerId: 'C', name: 'Charlie' },
];

const sumValues = (obj) => Object.values(obj).reduce((a, b) => a + b, 0);

// ─────────────────────────────────────────────────────────────────────────
// getStateForPlayer — C5 redaction
// ─────────────────────────────────────────────────────────────────────────
describe('getStateForPlayer (C5: rugInventory redaction)', () => {
    let state;
    beforeEach(() => { state = engine.initializeGame(mockPlayers2P()); });

    it('strips rugInventory from every player (own and others)', () => {
        const view = engine.getStateForPlayer(state, 'A');
        for (const p of view.players) {
            expect(p.rugInventory).toBeUndefined();
        }
    });

    it('preserves rugCountsRemaining, currentRugColor, dirhams, rugsRemaining, assignedColors, id, name, color, isBankrupt', () => {
        const view = engine.getStateForPlayer(state, 'A');
        for (let i = 0; i < view.players.length; i++) {
            const before = state.players[i];
            const after = view.players[i];
            expect(after.id).toBe(before.id);
            expect(after.name).toBe(before.name);
            expect(after.color).toBe(before.color);
            expect(after.assignedColors).toEqual(before.assignedColors);
            expect(after.dirhams).toBe(before.dirhams);
            expect(after.rugsRemaining).toBe(before.rugsRemaining);
            expect(after.currentRugColor).toBe(before.currentRugColor);
            expect(after.isBankrupt).toBe(before.isBankrupt);
            expect(after.rugCountsRemaining).toEqual(before.rugCountsRemaining);
        }
    });

    it('preserves non-player top-level fields (board, assam, phase, turnIndex, message)', () => {
        const view = engine.getStateForPlayer(state, 'A');
        expect(view.board).toEqual(state.board);
        expect(view.assam).toEqual(state.assam);
        expect(view.phase).toBe(state.phase);
        expect(view.turnIndex).toBe(state.turnIndex);
        expect(view.message).toBe(state.message);
        expect(view.winner).toBe(state.winner);
    });

    it('does not mutate the original gameState', () => {
        const snapshot = JSON.parse(JSON.stringify(state));
        engine.getStateForPlayer(state, 'A');
        expect(state).toEqual(snapshot);
    });

    it('redaction is symmetric — A and B see the same shape', () => {
        const viewA = engine.getStateForPlayer(state, 'A');
        const viewB = engine.getStateForPlayer(state, 'B');
        // Both views must equally strip rugInventory from every player.
        expect(viewA).toEqual(viewB);
    });

    it('handles missing/empty state gracefully', () => {
        expect(engine.getStateForPlayer(null, 'A')).toBeNull();
        expect(engine.getStateForPlayer({}, 'A')).toEqual({});
        expect(engine.getStateForPlayer({ players: [] }, 'A')).toEqual({ players: [] });
    });
});

// ─────────────────────────────────────────────────────────────────────────
// Counter invariants
// ─────────────────────────────────────────────────────────────────────────
describe('rugCountsRemaining invariant (post-init)', () => {
    it('2P: sum(rugCountsRemaining) === rugInventory.length, only assigned colors appear', () => {
        const state = engine.initializeGame(mockPlayers2P());
        for (const p of state.players) {
            expect(sumValues(p.rugCountsRemaining)).toBe(p.rugInventory.length);
            // counter has exactly the two assigned colors (no extras, no missing)
            expect(Object.keys(p.rugCountsRemaining).sort())
                .toEqual([...p.assignedColors].sort());
            // each individual count is non-negative
            for (const v of Object.values(p.rugCountsRemaining)) {
                expect(v).toBeGreaterThanOrEqual(0);
            }
            // 2P: 12 of each color in pile, 1 popped as currentRugColor → sum = 23
            // (12 + 12 - 1 = 23 distributed; + currentRugColor = 24 total)
            expect(sumValues(p.rugCountsRemaining)).toBe(23);
            // rugsRemaining = inventory length + 1 (the currentRugColor)
            expect(p.rugsRemaining).toBe(sumValues(p.rugCountsRemaining) + 1);
        }
    });

    it('3P: each player has exactly one color in their counter, count = inventory length', () => {
        const state = engine.initializeGame(mockPlayers3P());
        for (const p of state.players) {
            expect(p.assignedColors.length).toBe(1);
            expect(Object.keys(p.rugCountsRemaining)).toEqual(p.assignedColors);
            expect(sumValues(p.rugCountsRemaining)).toBe(p.rugInventory.length);
            // 3P: 15 rugs total, 1 popped → 14 remaining
            expect(sumValues(p.rugCountsRemaining)).toBe(14);
        }
    });
});

describe('rugCountsRemaining invariant (post place-rug)', () => {
    it('after a successful PLACE_RUG, counter still equals inventory length, current color updated', () => {
        const state = engine.initializeGame(mockPlayers2P());
        // Drive the state directly into PLACE_RUG phase — bypass dice randomness.
        state.phase = GAME_PHASES.PLACE_RUG;
        // Assam starts at (3,3) facing UP. Snapshot pre-action.
        const player = state.players[state.turnIndex];
        const inventoryLenBefore = player.rugInventory.length;
        const currentBefore = player.currentRugColor;

        // Place a rug at (3,2)-(3,1) — adjacent to Assam at (3,3), not on Assam, empty cells.
        const result = engine.processAction(state, player.id, {
            type: 'PLACE_RUG',
            payload: { rugC1: { r: 3, c: 2 }, rugC2: { r: 3, c: 1 } }
        });
        expect(result.success).toBe(true);

        // Player object after the action — re-fetch from gameState because turnIndex moved.
        const after = state.players.find(p => p.id === player.id);

        // The placed color was `currentBefore`; after the draw, currentRugColor is the next pop
        // (or null if the inventory was already empty — not the case here at init).
        expect(after.currentRugColor).not.toBe(undefined);
        // Inventory shrank by exactly 1
        expect(after.rugInventory.length).toBe(inventoryLenBefore - 1);
        // Counter still equals inventory length
        expect(sumValues(after.rugCountsRemaining)).toBe(after.rugInventory.length);
        // All counts non-negative
        for (const v of Object.values(after.rugCountsRemaining)) {
            expect(v).toBeGreaterThanOrEqual(0);
        }
        // rugsRemaining decremented by 1 (placed one rug)
        expect(after.rugsRemaining).toBe(sumValues(after.rugCountsRemaining) + 1);
    });
});

// ─────────────────────────────────────────────────────────────────────────
// Init basics (so the rest of the file is meaningful as broader coverage)
// ─────────────────────────────────────────────────────────────────────────
describe('initializeGame basics', () => {
    it('2P deals 2 colors × 12 rugs each (24 total per player, 1 currentRugColor + 23 in inventory)', () => {
        const state = engine.initializeGame(mockPlayers2P());
        for (const p of state.players) {
            expect(p.assignedColors.length).toBe(2);
            expect(p.rugsRemaining).toBe(24);
            expect(p.dirhams).toBe(INITIAL_DIRHAMS);
            expect(p.isBankrupt).toBe(false);
        }
        // colors are distinct between players (no shared color in 2P)
        const allColors = state.players.flatMap(p => p.assignedColors);
        expect(new Set(allColors).size).toBe(allColors.length);
    });

    it('starts in MOVE_ASSAM_TURN phase with Assam at center facing UP', () => {
        const state = engine.initializeGame(mockPlayers2P());
        expect(state.phase).toBe(GAME_PHASES.MOVE_ASSAM_TURN);
        expect(state.assam.r).toBe(3);
        expect(state.assam.c).toBe(3);
        expect(state.assam.direction).toBe(DIRECTIONS.UP);
        expect(state.turnIndex).toBe(0);
        expect(state.winner).toBeNull();
    });
});

// ─────────────────────────────────────────────────────────────────────────
// Seedable RNG — initializeGame / processAction accept an injected rng
// (dev-scenario replay determinism; default Math.random path unchanged)
// ─────────────────────────────────────────────────────────────────────────
describe('seedable rng', () => {
    it('same rng seed → identical shuffled rug piles', () => {
        const seq = () => {
            let i = 0;
            return () => ((i = (i * 9301 + 49297) % 233280) / 233280);
        };
        const a = engine.initializeGame(mockPlayers2P(), {}, { rng: seq() });
        const b = engine.initializeGame(mockPlayers2P(), {}, { rng: seq() });
        expect(a.players[0].rugInventory).toEqual(b.players[0].rugInventory);
        expect(a.players[0].currentRugColor).toBe(b.players[0].currentRugColor);
    });

    it('ROLL_DICE routes through the injected rng', () => {
        const state = engine.initializeGame(mockPlayers2P(), {}, { rng: () => 0 });
        expect(state.assam.moveSeq).toBe(0);
        expect(state.diceRollSeq).toBe(0);
        engine.processAction(state, 'A', { type: 'TURN_ASSAM', payload: { direction: DIRECTIONS.UP } });
        // rng() = 0 → first die face is always picked
        const res = engine.processAction(state, 'A', { type: 'ROLL_DICE' }, { rng: () => 0 });
        expect(res.success).toBe(true);
        expect(state.latestDiceRoll).toBe(1);
        expect(state.diceRollSeq).toBe(1);
        expect(state.assam.moveSeq).toBe(1);

        state.phase = GAME_PHASES.MOVE_ASSAM_ROLL;
        engine.processAction(state, 'A', { type: 'ROLL_DICE' }, { rng: () => 0 });
        expect(state.latestDiceRoll).toBe(1);
        expect(state.diceRollSeq).toBe(2);
        expect(state.assam.moveSeq).toBe(2);
    });

    it('still works with no rng arg (defaults to Math.random)', () => {
        const state = engine.initializeGame(mockPlayers2P());
        expect(state.players[0].rugInventory.length).toBeGreaterThan(0);
    });
});
