// Turn time limit — engine hooks. refreshTurnDeadline sets a public deadline
// per phase; processTimeout performs ONE legal auto-action for the current
// phase (reusing the normal handlers) so an AFK player never stalls the table.

import { describe, it, expect } from 'vitest';
import engine from './engine.js';
import { PHASES } from '../shared/constants.js';
import { chatText } from './testChat.js';

const FOUR = [
    { playerId: 'p0', name: 'Alice' },
    { playerId: 'p1', name: 'Bob' },
    { playerId: 'p2', name: 'Carol' },
    { playerId: 'p3', name: 'Dave' },
];

/** Prepare a chosen phase while preserving the normal initialized game shape. */
function base(settings, phase) {
    const s = engine.initializeGame(FOUR, { settings: { catan: settings } }, { rng: () => 0 });
    s.phase = phase;
    s.currentPlayerIndex = 0;
    s.pendingSetupRoad = null;
    s.turnFlags = { hasRolled: phase === PHASES.MAIN_PHASE, devCardPlayed: false };
    return s;
}

const SMALL_MAP = [
    { q: 0, r: 0, terrain: 'FOREST', number: 6 },
    { q: 1, r: 0, terrain: 'FIELDS', number: 8 },
    { q: 0, r: 1, terrain: 'HILLS', number: 5 },
    { q: -1, r: 1, terrain: 'PASTURE', number: 9 },
];
const bag = (o = {}) => ({ WOOD: 0, BRICK: 0, SHEEP: 0, WHEAT: 0, ORE: 0, ...o });
const secsUntil = (deadline, from) => Math.round((deadline - from) / 1000);
const isTimeout = (msgs) => msgs.some(m => m.includes('超时'));

// ── refreshTurnDeadline ────────────────────────────────────────────────────
describe('refreshTurnDeadline', () => {
    it('uses 15s for the roll phase, 30s for discard, configured for main', () => {
        const roll = base({ turnLimitSec: 120 }, PHASES.TURN_START);
        let t0 = Date.now(); engine.refreshTurnDeadline(roll);
        expect(secsUntil(roll.turnDeadline, t0)).toBe(15);

        const disc = base({ turnLimitSec: 120 }, PHASES.WAIT_DISCARD);
        t0 = Date.now(); engine.refreshTurnDeadline(disc);
        expect(secsUntil(disc.turnDeadline, t0)).toBe(30);

        const main = base({ turnLimitSec: 120 }, PHASES.MAIN_PHASE);
        t0 = Date.now(); engine.refreshTurnDeadline(main);
        expect(secsUntil(main.turnDeadline, t0)).toBe(120);
    });

    it('uses 30s when a gold pick is owed, regardless of phase', () => {
        const s = base({ turnLimitSec: 120 }, PHASES.MAIN_PHASE);
        s.pendingGoldChoices = { p0: 1 };
        const t0 = Date.now(); engine.refreshTurnDeadline(s);
        expect(secsUntil(s.turnDeadline, t0)).toBe(30);
    });

    /** Keep the current authoritative deadline across main-phase sub-actions. */
    it('does NOT reset within the same context (sub-actions keep the budget)', () => {
        const s = base({ turnLimitSec: 120 }, PHASES.MAIN_PHASE);
        engine.refreshTurnDeadline(s);
        const first = s.turnDeadline;
        // simulate ~20s elapsed, then another main-phase action refreshes
        s.turnTimer.deadlineAt = Date.now() + 20000;
        s.turnDeadline = s.turnTimer.deadlineAt;
        const mid = s.turnDeadline;
        engine.refreshTurnDeadline(s);                 // still main:0 → unchanged
        expect(s.turnDeadline).toBe(mid);
        expect(first).not.toBe(mid);                   // (sanity: we did move it)
    });

    /** Resume a saved main balance without granting the configured duration again. */
    it('pauses the main budget for a gold pick and resumes it afterwards', () => {
        const s = base({ turnLimitSec: 120 }, PHASES.MAIN_PHASE);
        engine.refreshTurnDeadline(s);                 // main context
        s.turnTimer.deadlineAt = Date.now() + 19000;  // authoritative timer owns the remaining budget
        // Gold revealed (e.g. road touched a fog tile) → interrupt
        s.pendingGoldChoices = { p0: 1 };
        let t0 = Date.now(); engine.refreshTurnDeadline(s);
        expect(secsUntil(s.turnDeadline, t0)).toBe(30); // 30s gold timer
        expect(s.turnTimerStack[0].context).toBe('main:0');
        // Gold resolved → back to main, resumes near 19s (not a fresh 120)
        delete s.pendingGoldChoices;
        t0 = Date.now(); engine.refreshTurnDeadline(s);
        expect(secsUntil(s.turnDeadline, t0)).toBe(19);
        expect(s.turnTimerPaused).toBeUndefined();
    });

    /** Snake-order setup rounds have distinct budgets for the same player. */
    it('treats the two setup rounds as separate contexts (fresh timer each)', () => {
        const s = base({ turnLimitSec: 60 }, PHASES.SETUP_ROUND_1);
        s.currentPlayerIndex = 0;
        engine.refreshTurnDeadline(s);                 // setup1:0
        s.turnTimer.deadlineAt = Date.now() + 4000;   // pretend nearly expired
        // Snake order: same player is first in round 2 → must NOT inherit the
        // round-1 deadline (else one timeout cascades both placements).
        s.phase = PHASES.SETUP_ROUND_2;
        const t0 = Date.now(); engine.refreshTurnDeadline(s);
        expect(secsUntil(s.turnDeadline, t0)).toBe(60);   // fresh, not ~4
    });

    it('is null when unlimited (no setting) or at END_GAME', () => {
        const off = base({ turnLimitSec: null }, PHASES.TURN_START);
        engine.refreshTurnDeadline(off);
        expect(off.turnDeadline).toBeNull();

        const end = base({ turnLimitSec: 60 }, PHASES.END_GAME);
        engine.refreshTurnDeadline(end);
        expect(end.turnDeadline).toBeNull();
    });

    it('initializeGame seeds a deadline for the opening setup when limited', () => {
        const s = engine.initializeGame(FOUR, { settings: { catan: { turnLimitSec: 60 } } }, { rng: () => 0 });
        expect(typeof s.turnDeadline).toBe('number');
        expect(s.turnDeadline).toBeGreaterThan(Date.now());
    });
});

// ── processTimeout ─────────────────────────────────────────────────────────
describe('processTimeout', () => {
    it('TURN_START → auto-rolls (and does not end the turn)', () => {
        const s = base({ turnLimitSec: 60 }, PHASES.TURN_START);
        s.map = SMALL_MAP;
        const res = engine.processTimeout(s, { rng: () => 0 });   // 1+1 = 2, never a 7
        expect(s.turnFlags.hasRolled).toBe(true);
        expect(s.diceRoll.total).toBe(2);
        expect(s.phase).toBe(PHASES.MAIN_PHASE);
        expect(s.currentPlayerIndex).toBe(0);                     // same player keeps their turn
        expect(isTimeout(chatText(res.chatMessages))).toBe(true);
    });

    it('MAIN_PHASE → ends the turn', () => {
        const s = base({ turnLimitSec: 60 }, PHASES.MAIN_PHASE);
        const res = engine.processTimeout(s, { rng: () => 0 });
        expect(s.phase).toBe(PHASES.TURN_START);
        expect(s.currentPlayerIndex).toBe(1);
        expect(isTimeout(chatText(res.chatMessages))).toBe(true);
    });

    it('WAIT_DISCARD → discards exactly the required count for each pending player', () => {
        const s = base({ turnLimitSec: 60 }, PHASES.WAIT_DISCARD);
        s.players[1].resources = bag({ WOOD: 8 });
        s.pendingDiscards = { p1: 4 };
        const res = engine.processTimeout(s, { rng: () => 0 });
        const total = Object.values(s.players[1].resources).reduce((a, b) => a + b, 0);
        expect(total).toBe(4);
        expect(s.phase).toBe(PHASES.MOVE_ROBBER);
        expect(isTimeout(chatText(res.chatMessages))).toBe(true);
        // breakdown of what was discarded (4 wood here), and clock icon only.
        expect(chatText(res.chatMessages).some(m => m.includes('{{wood}}×4'))).toBe(true);
        expect(chatText(res.chatMessages).some(m => m.includes('超时') && m.includes('{{robber}}'))).toBe(false);
    });

    it('gold pick owed → auto-picks an affordable resource', () => {
        const s = base({ turnLimitSec: 60 }, PHASES.MAIN_PHASE);
        s.pendingGoldChoices = { p0: 1 };
        const before = Object.values(s.players[0].resources).reduce((a, b) => a + b, 0);
        const res = engine.processTimeout(s, { rng: () => 0 });
        const after = Object.values(s.players[0].resources).reduce((a, b) => a + b, 0);
        expect(after).toBe(before + 1);
        expect(s.pendingGoldChoices).toBeUndefined();
        expect(isTimeout(chatText(res.chatMessages))).toBe(true);
    });

    it('SETUP → auto-places a legal settlement and its road', () => {
        const s = base({ turnLimitSec: 60 }, PHASES.SETUP_ROUND_1);
        s.map = SMALL_MAP;
        const res = engine.processTimeout(s, { rng: () => 0 });
        expect(s.settlements.length).toBe(1);
        expect(s.settlements[0].color).toBe('red');
        expect(s.roads.length).toBe(1);
        expect(s.players[0].piecesLeft.SETTLEMENT).toBe(4);
        expect(s.players[0].piecesLeft.ROAD).toBe(14);
        expect(s.pendingSetupRoad).toBeNull();          // road placed → setup advanced
        expect(isTimeout(chatText(res.chatMessages))).toBe(true);
    });

    it('MOVE_ROBBER → moves to a legal hex and steals when a victim exists', () => {
        const s = base({ turnLimitSec: 60, friendlyRobber: false }, PHASES.MOVE_ROBBER);
        s.map = [{ q: 0, r: 0, terrain: 'FOREST', number: 6 }, { q: 1, r: 0, terrain: 'FIELDS', number: 8 }];
        s.robberHex = { q: 1, r: 0 };                          // current spot (excluded)
        s.settlements = [{ q: 0, r: 0, vertex: 0, color: 'blue' }];
        s.players[1].resources = bag({ WOOD: 3 });             // blue = p1 has cards
        const res = engine.processTimeout(s, { rng: () => 0 });
        expect(s.robberHex).toEqual({ q: 0, r: 0 });
        expect(s.players[0].resources.WOOD).toBe(1);           // stole 1
        expect(s.players[1].resources.WOOD).toBe(2);
        expect(s.phase).toBe(PHASES.MAIN_PHASE);
        expect(isTimeout(chatText(res.chatMessages))).toBe(true);
    });

    it('ROAD_BUILDING with no legal spot → forfeits and exits the phase', () => {
        const s = base({ turnLimitSec: 60 }, PHASES.ROAD_BUILDING);
        s.map = SMALL_MAP;
        s.pendingRoadBuilding = { roadsLeft: 2 };               // but p0 has no network → no legal road
        const res = engine.processTimeout(s, { rng: () => 0 });
        expect(s.phase).not.toBe(PHASES.ROAD_BUILDING);
        expect(s.pendingRoadBuilding).toBeUndefined();
        expect(isTimeout(chatText(res.chatMessages))).toBe(true);
    });

    it('pauses auto-building when a free road reveals gold, then preserves the remaining road', () => {
        const s = base({ turnLimitSec: 60 }, PHASES.ROAD_BUILDING);
        s.phaseStack = [PHASES.MAIN_PHASE];
        s.pendingRoadBuilding = { roadsLeft: 2, roadsTotal: 2 };
        s.map = [
            { q: 0, r: 0, terrain: 'FOREST', number: 6 },
            { q: 1, r: 0, terrain: 'FOG', hiddenTerrain: 'GOLD', hiddenNumber: 5 },
            { q: 0, r: 1, terrain: 'FIELDS', number: 8 },
        ];
        s.settlements = [{ q: 0, r: 0, vertex: 0, color: 'red' }];
        s.roads = [];

        engine.processTimeout(s, { rng: () => 0 });
        expect(s.roads).toHaveLength(1);
        expect(s.phase).toBe(PHASES.ROAD_BUILDING);
        expect(s.pendingRoadBuilding.roadsLeft).toBe(1);
        expect(s.pendingGoldChoices).toEqual({ p0: 1 });

        engine.processTimeout(s, { rng: () => 0 }); // gold timeout resolves only the interrupt
        expect(s.pendingGoldChoices).toBeUndefined();
        expect(s.roads).toHaveLength(1);
        expect(s.pendingRoadBuilding.roadsLeft).toBe(1);
        engine.processTimeout(s, { rng: () => 0 });
        expect(s.roads).toHaveLength(2);
        expect(s.phase).toBe(PHASES.MAIN_PHASE);
        expect(s.pendingRoadBuilding).toBeUndefined();
    });

    it('forfeits gold picks the empty bank can never pay (no stall)', () => {
        const s = base({ turnLimitSec: 60 }, PHASES.MAIN_PHASE);
        s.pendingGoldChoices = { p0: 2 };
        s.bank = { WOOD: 0, BRICK: 0, SHEEP: 0, WHEAT: 0, ORE: 0 };  // totally empty
        const res = engine.processTimeout(s, { rng: () => 0 });
        expect(s.pendingGoldChoices).toBeUndefined();               // cleared, not stuck
        expect(chatText(res.chatMessages).some(m => m.includes('银行已空'))).toBe(true);
    });

    it('refreshes the deadline after acting', () => {
        const s = base({ turnLimitSec: 60 }, PHASES.MAIN_PHASE);
        engine.processTimeout(s, { rng: () => 0 });             // → TURN_START
        expect(secsUntil(s.turnDeadline, Date.now())).toBe(15); // roll phase
    });
});
