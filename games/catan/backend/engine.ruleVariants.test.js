// Configurable rule variants — discard limit (rob-on-7 threshold) and goal VP
// (victory target). Both are read from gameState.settings; default behavior is
// unchanged.

import { describe, it, expect } from 'vitest';
import engine from './engine.js';
import { PHASES, ACTIONS } from '../shared/constants.js';
import { chatText } from './testChat.js';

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

// rng yielding d1=6, d2=1 → a total of 7.
const ROLL_SEVEN = () => seqRng([0.9, 0.0]);

function stateWith(settings, phase) {
    // balancedDice defaults ON; these fixtures assert plain-2d6 rng mapping,
    // so force it off unless a test opts back in.
    const s = engine.initializeGame(
        FOUR_PLAYERS,
        { settings: { catan: { balancedDice: false, ...settings } } },
        { rng: () => 0 },
    );
    s.phase = phase;
    s.currentPlayerIndex = 0;
    s.pendingSetupRoad = null;
    s.turnFlags = { hasRolled: phase === PHASES.MAIN_PHASE, devCardPlayed: false };
    return s;
}

const bag = (n) => ({ WOOD: n, BRICK: 0, SHEEP: 0, WHEAT: 0, ORE: 0 });

describe('discard limit', () => {
    it('default limit 7: a hand of 8 must discard, 7 does not', () => {
        const s = stateWith({}, PHASES.TURN_START);
        s.players[1].resources = bag(8);
        s.players[2].resources = bag(7);
        engine.processAction(s, 'p0', { type: ACTIONS.ROLL_DICE, payload: {} }, { rng: ROLL_SEVEN() });
        expect(s.diceRoll.total).toBe(7);
        expect(s.phase).toBe(PHASES.WAIT_DISCARD);
        expect(s.pendingDiscards).toEqual({ p1: 4 });
    });

    it('custom limit 9: a hand of 10 discards, 9 does not', () => {
        const s = stateWith({ discardLimit: 9 }, PHASES.TURN_START);
        s.players[1].resources = bag(10);
        s.players[2].resources = bag(9);
        engine.processAction(s, 'p0', { type: ACTIONS.ROLL_DICE, payload: {} }, { rng: ROLL_SEVEN() });
        expect(s.phase).toBe(PHASES.WAIT_DISCARD);
        expect(s.pendingDiscards).toEqual({ p1: 5 });
    });

    it('mentions the configured limit in the chat message', () => {
        const s = stateWith({ discardLimit: 9 }, PHASES.TURN_START);
        s.players[1].resources = bag(10);
        const res = engine.processAction(s, 'p0', { type: ACTIONS.ROLL_DICE, payload: {} }, { rng: ROLL_SEVEN() });
        expect(chatText(res.chatMessages).some(m => m.includes('9'))).toBe(true);
    });
});

describe('goal VP', () => {
    function cityWinSetup(s, scoreBefore) {
        s.players[0].score = scoreBefore;
        s.players[0].resources = { WOOD: 0, BRICK: 0, SHEEP: 0, WHEAT: 2, ORE: 3 };
        s.settlements.push({ q: 0, r: 0, vertex: 0, color: 'red' });
        return engine.processAction(s, 'p0', {
            type: ACTIONS.BUILD_CITY, payload: { q: 0, r: 0, vertex: 0 },
        });
    }

    it('custom goalVp triggers victory at the configured target', () => {
        const s = stateWith({ goalVp: 5 }, PHASES.MAIN_PHASE);
        const res = cityWinSetup(s, 4);   // 4 → 5 = target
        expect(res.success).toBe(true);
        expect(s.phase).toBe(PHASES.END_GAME);
        expect(s.winnerId).toBe('p0');
    });

    it('auto (null) goalVp uses the player-count default (4p = 10)', () => {
        const win = stateWith({}, PHASES.MAIN_PHASE);     // goalVp default null
        expect(cityWinSetup(win, 9).success).toBe(true);   // 9 → 10 = auto target
        expect(win.phase).toBe(PHASES.END_GAME);

        const noWin = stateWith({}, PHASES.MAIN_PHASE);
        expect(cityWinSetup(noWin, 7).success).toBe(true); // 7 → 8 < 10
        expect(noWin.phase).toBe(PHASES.MAIN_PHASE);
        expect(noWin.winnerId).toBeNull();
    });
});
