import { describe, it, expect, beforeEach } from 'vitest';
import engine from './engine.js';
import { GAME_PHASES, DIRECTIONS, INITIAL_DIRHAMS, RUG_COUNTS } from '../shared/constants.js';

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

    it.each(['spectator', null])('hides every inventory from %s while preserving public counts and turn state', viewer => {
        const view = engine.getStateForPlayer(state, viewer);
        expect(view).toEqual(engine.getStateForPlayer(state, 'A'));
        for (const player of view.players) expect(player).not.toHaveProperty('rugInventory');
        expect(view.players.map(player => player.rugCountsRemaining)).toEqual(state.players.map(player => player.rugCountsRemaining));
    });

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
            expect(sumValues(p.rugCountsRemaining)).toBe(RUG_COUNTS[2] - 1);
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
            expect(sumValues(p.rugCountsRemaining)).toBe(RUG_COUNTS[3] - 1);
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
    it('2P deals the configured rug total across 2 assigned colors', () => {
        const state = engine.initializeGame(mockPlayers2P());
        for (const p of state.players) {
            expect(p.assignedColors.length).toBe(2);
            expect(p.rugsRemaining).toBe(RUG_COUNTS[2]);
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

it('records the amount actually paid and the next player when payment causes bankruptcy', () => {
    const state = engine.initializeGame(mockPlayers3P());
    const [payer, receiver] = state.players;
    state.phase = GAME_PHASES.PAY_TAX;
    state.pendingTax = { amount: 4, receiverId: receiver.id };
    payer.dirhams = 1;

    expect(engine.processAction(state, payer.id, { type: 'CONFIRM_PAYMENT' })).toEqual({ success: true });
    expect(receiver.dirhams).toBe(INITIAL_DIRHAMS + 1);
    expect(state.messageDescriptor).toMatchObject({
        code: 'marrakechBankrupt',
        params: { name: 'Alice', recipient: 'Bob', amount: 1, next: 'Bob' },
    });
});

it('ends the game when the last player with a rug goes bankrupt', () => {
    const state = engine.initializeGame(mockPlayers3P());
    const [alice, bob, charlie] = state.players;
    for (const [index, player] of state.players.entries()) {
        player.rugInventory = [];
        for (const color of player.assignedColors) player.rugCountsRemaining[color] = 0;
        player.rugsRemaining = index === 2 ? 1 : 0;
        if (index !== 2) player.currentRugColor = null;
    }
    alice.dirhams = 50;
    bob.dirhams = 39;
    charlie.dirhams = 1;
    state.turnIndex = 2;
    state.phase = GAME_PHASES.PAY_TAX;
    state.pendingTax = { amount: 4, receiverId: alice.id };

    expect(engine.processAction(state, charlie.id, { type: 'CONFIRM_PAYMENT' })).toEqual({ success: true });

    expect(state.phase).toBe(GAME_PHASES.GAME_OVER);
    expect(state.pendingTax).toBeNull();
    expect(alice.dirhams).toBe(51);
    expect(state.finalScores.map(({ name, points, rank }) => ({ name, points, rank }))).toEqual([
        { name: 'Alice', points: 51, rank: 1 },
        { name: 'Bob', points: 39, rank: 2 },
        { name: 'Charlie', points: 0, rank: null },
    ]);
    expect(state.messageDescriptor).toMatchObject({
        code: 'marrakechGameEnded',
        params: { winners: ['Alice'], lastPlayerStanding: false },
    });
    expect(state.messageDescriptor.params.lastAction).toEqual({
        code: 'marrakechBankrupt', params: { name: 'Charlie', recipient: 'Alice', amount: 1 },
    });
    expect(engine.processAction(state, alice.id, { type: 'ROLL_DICE' }).code).toBe('marrakech_game_over');
});

it.each([[0, true], [1, false]])('rejects placement with %i rugs and color available = %s before changing the state', (remaining, hasColor) => {
    const state = engine.initializeGame(mockPlayers3P());
    const [player] = state.players;
    state.phase = GAME_PHASES.PLACE_RUG;
    player.rugsRemaining = remaining;
    if (!hasColor) player.currentRugColor = null;
    const before = structuredClone(state);

    const result = engine.processAction(state, player.id, {
        type: 'PLACE_RUG', payload: { rugC1: { r: 3, c: 2 }, rugC2: { r: 3, c: 1 } },
    });

    expect(result).toMatchObject({ code: 'marrakech_no_rug_available' });
    expect(state).toEqual(before);
});

describe('final rankings', () => {
    it('publishes authoritative competition ranks and keeps bankrupt players last', () => {
        const board = Array.from({ length: 7 }, () => Array(7).fill(null));
        board[0][0] = board[0][1] = { ownerId: 'A' };
        board[0][2] = board[0][3] = { ownerId: 'C' };
        board[0][4] = board[0][5] = board[0][6] = { ownerId: 'B' };
        board[1][0] = { ownerId: 'D' };
        const state = {
            board,
            players: [
                { id: 'A', name: 'Amina', color: '#ff3b30', dirhams: 5, isBankrupt: false },
                { id: 'B', name: 'Basil', color: '#007aff', dirhams: 4, isBankrupt: false },
                { id: 'C', name: 'Celine', color: '#8d30ff', dirhams: 5, isBankrupt: false },
                { id: 'D', name: 'Dario', color: '#34c759', dirhams: 0, isBankrupt: true },
            ],
        };

        engine.calculateFinalScoresAndWin(state);

        expect(state.finalScores).toEqual([
            { playerId: 'A', name: 'Amina', color: '#ff3b30', rank: 1, dirhams: 5, rugCells: 2, points: 7, isWinner: true, isBankrupt: false },
            { playerId: 'C', name: 'Celine', color: '#8d30ff', rank: 1, dirhams: 5, rugCells: 2, points: 7, isWinner: true, isBankrupt: false },
            { playerId: 'B', name: 'Basil', color: '#007aff', rank: 3, dirhams: 4, rugCells: 3, points: 7, isWinner: false, isBankrupt: false },
            { playerId: 'D', name: 'Dario', color: '#34c759', rank: null, dirhams: 0, rugCells: 1, points: 0, isWinner: false, isBankrupt: true },
        ]);
        expect(state.winner).toBe('Amina 和 Celine');
        expect(engine.getStateForPlayer(state, 'A').finalScores).toEqual(state.finalScores);
    });

    it('publishes final rankings when bankruptcy leaves one active player', () => {
        const state = {
            board: Array.from({ length: 7 }, () => Array(7).fill(null)),
            players: [
                { id: 'A', name: 'Amina', color: '#ff3b30', dirhams: 12, isBankrupt: false },
                { id: 'B', name: 'Basil', color: '#007aff', dirhams: 0, isBankrupt: true },
            ],
        };

        engine.proceedToPlaceRugOrNextTurn(state, state.players[1]);

        expect(state.phase).toBe(GAME_PHASES.GAME_OVER);
        expect(state.finalScores).toEqual([
            { playerId: 'A', name: 'Amina', color: '#ff3b30', rank: 1, dirhams: 12, rugCells: 0, points: 12, isWinner: true, isBankrupt: false },
            { playerId: 'B', name: 'Basil', color: '#007aff', rank: null, dirhams: 0, rugCells: 0, points: 0, isWinner: false, isBankrupt: true },
        ]);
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
