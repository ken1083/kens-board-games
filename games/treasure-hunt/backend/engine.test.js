import { describe, it, expect, beforeEach, vi } from 'vitest';
import engine from './engine.js';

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

it('cancels only the sender setup preview and preserves confirmed configuration', () => {
    const state = engine.initializeGame(mockPlayers2P());
    engine.processAction(state, 'A', { payload: { r: 1, c: 1 } });
    engine.processAction(state, 'A', { type: 'CONFIRM_SETUP_SELECTION', payload: {} });
    engine.processAction(state, 'A', { payload: { r: 1, c: 5 } });
    engine.processAction(state, 'B', { payload: { r: 9, c: 9 } });
    const result = engine.processAction(state, 'A', { type: 'CANCEL_SETUP_SELECTION', payload: {} });
    expect(result).toEqual({ success: true });
    expect(state.setupTempSelection.A).toBeNull();
    expect(state.setupTempSelection.B).toEqual({ r: 9, c: 9 });
    expect(state.playerConfigCount.A).toBe(1);
    expect(state.players[1].targetPos).toEqual({ r: 1, c: 1 });
    expect(engine.processAction(state, 'A', { type: 'CONFIRM_SETUP_SELECTION', payload: {} })).toHaveProperty('error');
});

it('rejects spectator setup cancellation without changing player previews', () => {
    const state = engine.initializeGame(mockPlayers2P());
    engine.processAction(state, 'A', { payload: { r: 1, c: 1 } });
    const before = JSON.stringify(state);
    expect(engine.processAction(state, 'spectator', {
        type: 'CANCEL_SETUP_SELECTION', payload: {},
    })).toHaveProperty('error');
    expect(JSON.stringify(state)).toBe(before);
});

it('returns a safe rejection without logging submitted player identifiers', () => {
    const state = engine.initializeGame(mockPlayers2P());
    const error = vi.spyOn(console, 'error').mockImplementation(() => {});
    try {
        expect(engine.processAction(state, 'SUBMITTED_PLAYER_ID_SECRET', {
            type: 'SETUP_TARGET', payload: { r: 0, c: 0 },
        })).toEqual({ error: expect.any(String), code: 'treasure_hunt_not_participant' });
        expect(error).not.toHaveBeenCalled();
    } finally {
        error.mockRestore();
    }
});

it('accepts the legacy untyped setup-selection object', () => {
    const state = engine.initializeGame(mockPlayers2P());

    expect(engine.processAction(state, 'A', {
        payload: { r: 1, c: 1 },
    })).toEqual({ success: true });
    expect(state.setupTempSelection.A).toEqual({ r: 1, c: 1 });
});

it('reports the confirmed setup to spectators without revealing the secret cell', () => {
    const state = engine.initializeGame(mockPlayers2P());
    expect(engine.processAction(state, 'A', { payload: { r: 1, c: 1 } })).toEqual({ success: true });
    expect(engine.getStateForPlayer(state, 'spectator').messageDescriptor).toBeUndefined();
    expect(engine.processAction(state, 'A', { type: 'CONFIRM_SETUP_SELECTION', payload: {} })).toEqual({ success: true });

    const view = engine.getStateForPlayer(state, 'spectator');
    expect(view.players[1]).toMatchObject({ targetName: '?', targetPos: null });
    expect(view.messageDescriptor).toEqual({
        code: 'treasureHuntTreasureConfirmed', params: { name: 'Alice', target: 'Bob' },
    });
});

it('omits final scoring records from unfinished state projections', () => {
    const state = engine.initializeGame(mockPlayers2P());
    state.messageDescriptor = { code: 'treasureHuntFoundTreasure', params: { name: 'Alice', letter: 'H' } };
    expect(engine.getStateForPlayer(state, 'spectator').messageDescriptor).toBeUndefined();
});

it('publishes starts only after all setup is complete, preserving the configurer feedback and hiding previews', () => {
    const state = engine.initializeGame(mockPlayers2P());
    const configure = (id, target, start) => {
        for (const action of [
            { type: 'SETUP_TARGET', payload: target },
            { type: 'CONFIRM_SETUP_SELECTION' },
            { type: 'SETUP_START', payload: start },
            { type: 'CONFIRM_SETUP_SELECTION' },
        ]) expect(engine.processAction(state, id, action).success).toBe(true);
    };
    configure('A', { r: 9, c: 9 }, { r: 9, c: 5 });
    expect(state.phase).toBe('SETUP_POSITIONS');
    const snapshot = structuredClone(state);
    expect(engine.getStateForPlayer(state, 'A').players[1]).toMatchObject({
        startName: 'G', startPos: { r: 9, c: 5 }, currentPos: { r: 9, c: 5 },
    });
    for (const viewer of ['B', 'spectator', null]) {
        const view = engine.getStateForPlayer(state, viewer);
        expect(view.players[1]).toMatchObject({ startName: '?', startPos: null, currentPos: null });
        expect(view.setupTempSelection).toEqual({});
    }
    expect(state).toEqual(snapshot);
    configure('B', { r: 1, c: 1 }, { r: 1, c: 5 });
    expect(state.phase).toBe('PLACE_X');
    for (const viewer of ['A', 'B', 'spectator', null]) {
        expect(engine.getStateForPlayer(state, viewer).players[1]).toMatchObject({
            startName: 'G', startPos: { r: 9, c: 5 }, currentPos: { r: 9, c: 5 },
        });
    }
    const spectator = engine.getStateForPlayer(state, 'spectator');
    expect(spectator.players.every(player => player.targetPos === null && player.targetName === '?')).toBe(true);
});

// ─────────────────────────────────────────────────────────────────────────
// getStateForPlayer — C6 redaction
// In TH: target visible ONLY to the configurer (player at index (X_idx - 1) mod N).
// The target player themselves does NOT see their own target.
// ─────────────────────────────────────────────────────────────────────────
describe('getStateForPlayer (C6: targetPos / targetName redaction, 2P)', () => {
    let state;
    beforeEach(() => {
        state = engine.initializeGame(mockPlayers2P());
        // Fake out the setup: A configured B, B configured A.
        // Visibility: A sees B's target, B sees A's target. Neither sees their own.
        state.players[0].targetPos = { r: 9, c: 9 };       // A's target (set by B)
        state.players[0].targetName = 'H';
        state.players[1].targetPos = { r: 1, c: 1 };       // B's target (set by A)
        state.players[1].targetName = 'A';
    });

    it("A's view: A sees B's target (A is B's configurer); A's own target is hidden", () => {
        const view = engine.getStateForPlayer(state, 'A');
        // A is at index 0; A configured player at index 1 (B) → B's target visible
        expect(view.players[1].targetPos).toEqual({ r: 1, c: 1 });
        expect(view.players[1].targetName).toBe('A');
        // A's own target (set by B) → hidden from A
        expect(view.players[0].targetPos).toBeNull();
        expect(view.players[0].targetName).toBe('?');
    });

    it("B's view: B sees A's target (B is A's configurer); B's own target is hidden", () => {
        const view = engine.getStateForPlayer(state, 'B');
        expect(view.players[0].targetPos).toEqual({ r: 9, c: 9 });
        expect(view.players[0].targetName).toBe('H');
        expect(view.players[1].targetPos).toBeNull();
        expect(view.players[1].targetName).toBe('?');
    });

    it('does not mutate the original gameState', () => {
        const snapshot = JSON.parse(JSON.stringify(state));
        engine.getStateForPlayer(state, 'A');
        expect(state).toEqual(snapshot);
    });
});

describe('getStateForPlayer (C6: 3P configurer ring)', () => {
    let state;
    beforeEach(() => {
        state = engine.initializeGame(mockPlayers3P());
        // 3P ring: A→B, B→C, C→A
        state.players[0].targetPos = { r: 9, c: 9 }; state.players[0].targetName = 'H'; // A's target (set by C)
        state.players[1].targetPos = { r: 1, c: 1 }; state.players[1].targetName = 'A'; // B's target (set by A)
        state.players[2].targetPos = { r: 5, c: 1 }; state.players[2].targetName = 'D'; // C's target (set by B)
    });

    it("A sees B's target only; A's and C's are hidden", () => {
        const view = engine.getStateForPlayer(state, 'A');
        expect(view.players[1].targetPos).toEqual({ r: 1, c: 1 });
        expect(view.players[0].targetPos).toBeNull();
        expect(view.players[2].targetPos).toBeNull();
    });

    it("B sees C's target only; B's and A's are hidden", () => {
        const view = engine.getStateForPlayer(state, 'B');
        expect(view.players[2].targetPos).toEqual({ r: 5, c: 1 });
        expect(view.players[0].targetPos).toBeNull();
        expect(view.players[1].targetPos).toBeNull();
    });

    it("C sees A's target only; C's and B's are hidden", () => {
        const view = engine.getStateForPlayer(state, 'C');
        expect(view.players[0].targetPos).toEqual({ r: 9, c: 9 });
        expect(view.players[1].targetPos).toBeNull();
        expect(view.players[2].targetPos).toBeNull();
    });
});

describe('getStateForPlayer (C6: setupTempSelection filtering)', () => {
    it('keeps only the viewer\'s own pending preview, drops everyone else\'s', () => {
        const state = engine.initializeGame(mockPlayers3P());
        state.setupTempSelection = {
            A: { r: 1, c: 1 },
            B: { r: 5, c: 1 },
            C: { r: 9, c: 9 },
        };
        const viewA = engine.getStateForPlayer(state, 'A');
        expect(viewA.setupTempSelection).toEqual({ A: { r: 1, c: 1 } });

        const viewB = engine.getStateForPlayer(state, 'B');
        expect(viewB.setupTempSelection).toEqual({ B: { r: 5, c: 1 } });

        const viewC = engine.getStateForPlayer(state, 'C');
        expect(viewC.setupTempSelection).toEqual({ C: { r: 9, c: 9 } });
    });

    it('empty/null entries are dropped (no leaky undefined keys)', () => {
        const state = engine.initializeGame(mockPlayers2P());
        state.setupTempSelection = { A: null, B: { r: 1, c: 1 } };
        const viewA = engine.getStateForPlayer(state, 'A');
        expect(viewA.setupTempSelection).toEqual({});
    });
});

describe('getStateForPlayer (C6: winner reveal & spectator)', () => {
    it('once winner is set, all targets become visible to everyone (final reveal)', () => {
        const state = engine.initializeGame(mockPlayers2P());
        state.players[0].targetPos = { r: 9, c: 9 }; state.players[0].targetName = 'H';
        state.players[1].targetPos = { r: 1, c: 1 }; state.players[1].targetName = 'A';
        state.winner = 'Alice';
        const view = engine.getStateForPlayer(state, 'A');
        expect(view.players[0].targetPos).toEqual({ r: 9, c: 9 });
        expect(view.players[1].targetPos).toEqual({ r: 1, c: 1 });
    });

    it('a viewer not in the game (spectator) sees nothing', () => {
        const state = engine.initializeGame(mockPlayers2P());
        state.players[0].targetPos = { r: 9, c: 9 }; state.players[0].targetName = 'H';
        state.players[1].targetPos = { r: 1, c: 1 }; state.players[1].targetName = 'A';
        state.setupTempSelection = { A: { r: 1, c: 1 } };
        const view = engine.getStateForPlayer(state, 'STRANGER');
        for (const p of view.players) {
            expect(p.targetPos).toBeNull();
            expect(p.targetName).toBe('?');
        }
        expect(view.setupTempSelection).toEqual({});
    });

    it('preserves non-secret top-level fields', () => {
        const state = engine.initializeGame(mockPlayers2P());
        const view = engine.getStateForPlayer(state, 'A');
        expect(view.board).toEqual(state.board);
        expect(view.phase).toBe(state.phase);
        expect(view.message).toBe(state.message);
        expect(view.winner).toBe(state.winner);
    });
});

describe('server-side coordinate validation', () => {
    it('rejects a setup selection on a board coordinate label', () => {
        const state = engine.initializeGame(mockPlayers2P());

        const result = engine.processAction(state, 'A', {
            type: 'SETUP_TARGET',
            payload: { r: 0, c: 1 },
        });

        expect(result.error).toBeTruthy();
        expect(state.setupTempSelection.A).toBeNull();
    });

    it('rejects a move from the playable grid to a board coordinate label', () => {
        const state = engine.initializeGame(mockPlayers2P());
        state.phase = 'MOVE';
        state.turnIndex = 0;
        state.players[0].currentPos = { r: 1, c: 1 };
        state.players[0].targetPos = { r: 9, c: 9 };

        const result = engine.processAction(state, 'A', {
            type: 'MOVE',
            payload: { r: 0, c: 1 },
        });

        expect(result.error).toBeTruthy();
        expect(state.players[0].currentPos).toEqual({ r: 1, c: 1 });
    });
});
