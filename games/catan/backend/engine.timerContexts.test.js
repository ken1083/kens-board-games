import { it, expect, vi } from 'vitest';
import engine from './engine.js';
import { PHASES } from '../shared/constants.js';
import { allLandEdges, edgeKey } from '../shared/hexGeometry.js';
import { canPlaceRoad } from '../shared/placementRules.js';
import { addTimerTime, expireTimer, createTimer, pauseTimer } from '../../../shared/gameTimer.js';
import { chatText } from './testChat.js';

/** Map an old road-only budget to main without losing its deadline or paused gold balance. */
it.each([2000, 500])('preserves the legacy interrupt deadline %s across ancestry migration', deadline => {
    const s = state();
    delete s.turnTimer;
    delete s.turnTimerStack;
    s.phase = PHASES.ROAD_BUILDING;
    s.phaseStack = [PHASES.MAIN_PHASE];
    s.turnTimerContext = 'road:0';
    s.turnDeadline = deadline;
    engine.refreshTurnDeadline(s, { nowMs: 1000 });
    expect(s.turnDeadline).toBe(deadline);
    delete s.turnTimer;
    delete s.turnTimerStack;
    s.pendingGoldChoices = { p0: 1 };
    s.turnTimerContext = 'gold';
    s.turnDeadline = 32000;
    s.turnTimerPaused = { context: 'road:0', remainingMs: 7000 };
    engine.refreshTurnDeadline(s, { nowMs: 12000 });
    expect(s.turnDeadline).toBe(32000);
    expect(s.turnTimerStack).toHaveLength(1);
    expect(s.turnTimerStack[0].context).toBe('main:0');
    expect(s.turnTimerStack[0].timer.remainingMs).toBe(7000);
});

/** Superseded road budgets must not reset an existing gold deadline or recorded main balance. */
it.each([false, true])('migrates a separate road snapshot with its main parent, gold=%s', gold => {
    const s = state();
    const main = s.turnTimer;
    pauseTimer(main, 101000);
    const road = createTimer(120000, 101000);
    s.phase = PHASES.ROAD_BUILDING;
    s.phaseStack = [PHASES.MAIN_PHASE];
    s.turnTimerStack = [{ context: 'main:0', timer: main }];
    s.turnTimerContext = 'road:0';
    s.turnTimer = road;
    let goldTimer;
    if (gold) {
        pauseTimer(road, 111000);
        s.turnTimerStack.push({ context: 'road:0', timer: road });
        goldTimer = createTimer(30000, 111000);
        s.turnTimer = goldTimer;
        s.turnTimerContext = 'gold';
        s.pendingGoldChoices = { p0: 1 };
    }
    engine.refreshTurnDeadline(s, { nowMs: 112000 });
    expect(road.status).toBe('cancelled');
    if (gold) {
        expect(s.turnTimer).toBe(goldTimer);
        expect(s.turnDeadline).toBe(141000);
        expect(main.remainingMs).toBe(20000);
        delete s.pendingGoldChoices;
        engine.refreshTurnDeadline(s, { nowMs: 120000 });
    }
    expect(s.turnTimer).toBe(main);
    expect(s.turnTimerStack).toEqual([]);
    expect(s.turnDeadline).toBe(gold ? 140000 : 132000);
});

/** A knight uses the accepted instant even if time crosses expiry before pausing its source. */
it('captures the action timestamp before mutating an interrupted phase', () => {
    const s = state();
    s.players[0].devCards = [{ type: 'KNIGHT', boughtThisTurn: false }];
    s.settings.friendlyRobber = false;
    s.turnFlags = { hasRolled: true, devCardPlayed: false };
    const now = vi.spyOn(Date, 'now').mockReturnValue(120999);
    const dispatch = engine._dispatchAction;
    const action = vi.spyOn(engine, '_dispatchAction').mockImplementation(
        /** Move time across the boundary after dispatch has accepted the action. */
        function (...args) { now.mockReturnValue(121000); return dispatch.apply(this, args); });
    try {
        const result = engine.processAction(s, 'p0', { type: 'PLAY_DEV_CARD', payload: { cardType: 'KNIGHT' } });
        expect(result.success).toBe(true);
        expect(s.turnTimerStack[0].timer.remainingMs).toBe(1);
    } finally { now.mockRestore(); action.mockRestore(); }
});

/** Gold on either free road must finish before the exhausted shared main turn ends. */
it.each([
    { automatic: true, roadsLeft: 1 }, { automatic: false, roadsLeft: 1 },
    { automatic: true, roadsLeft: 2 }, { automatic: false, roadsLeft: 2 },
])('continues expired roads after gold, automatic=$automatic, roads=$roadsLeft',
    /** Exercise manual and automatic gold completion on final and non-final roads. */ ({ automatic, roadsLeft }) => {
    const s = state();
    s.phaseStack = [PHASES.MAIN_PHASE];
    s.phase = PHASES.ROAD_BUILDING;
    s.pendingRoadBuilding = { roadsLeft, roadsTotal: roadsLeft };
    s.map = [
        { q: 0, r: 0, terrain: 'FOREST', number: 6 },
        { q: 1, r: 0, terrain: 'FOG', hiddenTerrain: 'GOLD', hiddenNumber: 5 },
        { q: 0, r: 1, terrain: 'FIELDS', number: 8 },
    ];
    s.settlements = [{ q: 0, r: 0, vertex: 0, color: 'red' }];
    s.roads = [];
    engine.refreshTurnDeadline(s, { nowMs: 2000 });
    expect(expireTimer(s.turnTimer, 122000)).toBe(true);
    engine.processTimeout(s, { nowMs: 122000, rng: /** Pick the first legal road/resource. */ () => 0 });
    expect(s.pendingGoldChoices).toEqual({ p0: 1 });
    if (automatic) {
        expect(expireTimer(s.turnTimer, 152000)).toBe(true);
        engine.processTimeout(s, { nowMs: 152000, rng: /** Pick the first legal road/resource. */ () => 0 });
    } else {
        engine.processAction(s, 'p0', { type: 'PICK_GOLD_RESOURCE', payload: { resource: 'WOOD' } },
            { nowMs: 151999, rng: /** Pick the first legal remaining road. */ () => 0 });
    }
    expect(s.roads).toHaveLength(roadsLeft);
    expect(s.currentPlayerIndex).toBe(1);
    expect(s.phase).toBe(PHASES.TURN_START);
    expect(s.pendingRoadBuilding).toBeUndefined();
    expect(s.turnTimer.status).toBe('running');
    expect(s.turnDeadline).toBe(automatic ? 167000 : 166999);
});

/** Knight interruptions preserve both pre-roll and main-phase source budgets. */
it.each([PHASES.TURN_START, PHASES.MAIN_PHASE])('restores the knight source %s', phase => {
    const s = state();
    s.phase = phase;
    engine.refreshTurnDeadline(s, { nowMs: 1000 });
    const source = s.turnTimer;
    const budget = source.deadlineAt - 1000;
    s.phaseStack = [phase];
    s.phase = PHASES.MOVE_ROBBER;
    engine.refreshTurnDeadline(s, { nowMs: 6000 });
    expect(source.remainingMs).toBe(budget - 5000);
    s.pendingSteal = { candidates: ['p1'] };
    engine.refreshTurnDeadline(s, { nowMs: 7000 });
    expect(s.turnDeadline).toBe(126000);
    s.phaseStack = [];
    s.phase = phase;
    engine.refreshTurnDeadline(s, { nowMs: 11000 });
    expect(s.turnTimer).toBe(source);
    expect(s.turnDeadline).toBe(11000 + budget - 5000);
});

/** Multi-step setup, partial discard and forced seven transitions retain only valid budgets. */
it('shares substeps and drops completed setup parents after gold changes player', () => {
    const s = state();
    s.phase = PHASES.SETUP_ROUND_2;
    engine.refreshTurnDeadline(s, { nowMs: 1000 });
    s.pendingSetupRoad = { q: 0, r: 0, vertex: 0 };
    engine.refreshTurnDeadline(s, { nowMs: 5000 });
    expect(s.turnDeadline).toBe(121000);
    s.pendingGoldChoices = { p0: 1 };
    engine.refreshTurnDeadline(s, { nowMs: 6000 });
    s.currentPlayerIndex = 1;
    delete s.pendingGoldChoices;
    engine.refreshTurnDeadline(s, { nowMs: 11000 });
    expect(s.turnTimerContext).toBe('setup2:1');
    expect(s.turnTimerStack).toHaveLength(0);
    expect(s.turnDeadline).toBe(131000);
    s.phase = PHASES.WAIT_DISCARD;
    s.pendingDiscards = { p0: 4, p1: 4 };
    engine.refreshTurnDeadline(s, { nowMs: 12000 });
    delete s.pendingDiscards.p0;
    engine.refreshTurnDeadline(s, { nowMs: 16000 });
    expect(s.turnDeadline).toBe(42000);
    s.phase = PHASES.MOVE_ROBBER;
    delete s.pendingDiscards;
    engine.refreshTurnDeadline(s, { nowMs: 20000 });
    expect(s.turnTimerStack).toHaveLength(0);
    expect(s.turnDeadline).toBe(140000);
    s.settings.turnLimitSec = null;
    engine.refreshTurnDeadline(s, { nowMs: 21000 });
    expect(s.turnTimer).toBeNull();
    expect(s.turnTimerStack).toHaveLength(0);
});

/** Make a predictable main-phase game with a two-minute budget. */
function state(map = 'CLASSIC') {
    const s = engine.initializeGame([
        { playerId: 'p0', name: 'Alice' }, { playerId: 'p1', name: 'Bob' },
    ], { settings: { catan: { turnLimitSec: 120, map } } }, { rng: /** Choose the first player deterministically. */ () => 0 });
    s.phase = PHASES.MAIN_PHASE;
    s.turnFlags = { hasRolled: true, devCardPlayed: false };
    s.currentPlayerIndex = 0;
    s.phaseStack = [];
    engine.refreshTurnDeadline(s, { nowMs: 1000 });
    return s;
}

/** Start a real Road Building card with a reachable two-road placement budget. */
function roadCardState(nowMs = 51000) {
    const s = state();
    s.map = [{ q: 0, r: 0, terrain: 'FOREST', number: 6 }];
    s.settlements = [{ q: 0, r: 0, vertex: 0, color: 'red' }];
    s.roads = [];
    s.players[0].devCards = [{ type: 'ROAD_BUILDING', boughtThisTurn: false }];
    s.turnFlags = { hasRolled: true, devCardPlayed: false };
    const timer = s.turnTimer;
    expect(engine.processAction(s, 'p0', { type: 'PLAY_DEV_CARD', payload: { cardType: 'ROAD_BUILDING' } }, { nowMs }).success).toBe(true);
    return { s, timer };
}

/** Playing and completing the card must keep the exact main deadline and timer instance. */
it('shares the main timer through both free roads without pausing or resetting it', () => {
    const { s, timer } = roadCardState();
    expect(s.turnTimer).toBe(timer);
    expect(s.turnDeadline).toBe(121000);
    expect(s.turnTimerContext).toBe('main:0');
    expect(s.turnTimerStack).toEqual([]);
    for (const nowMs of [61000, 71000]) {
        const payload = allLandEdges(s.map).find(/** Pick an actual legal free-road action. */
            e => canPlaceRoad(s, 'red', e.q, e.r, e.edge));
        expect(payload).toBeDefined();
        expect(engine.processAction(s, 'p0', { type: 'BUILD_ROAD', payload }, { nowMs }).success).toBe(true);
        expect(s.turnTimer).toBe(timer);
        expect(s.turnDeadline).toBe(121000);
    }
    expect(s.phase).toBe(PHASES.MAIN_PHASE);
});

/** An exhausted shared budget completes free roads and ends the turn in one settlement. */
it('automatically places outstanding free roads and ends the expired main turn', () => {
    const { s, timer } = roadCardState();
    expect(expireTimer(timer, 121000)).toBe(true);
    const result = engine.processTimeout(s, { nowMs: 121000, rng: /** Pick the first legal free road. */ () => 0 });
    expect(result.success).toBe(true);
    expect(s.roads).toHaveLength(2);
    expect(s.pendingRoadBuilding).toBeUndefined();
    expect(s.currentPlayerIndex).toBe(1);
    expect(s.phase).toBe(PHASES.TURN_START);
    expect(s.turnDeadline).toBe(136000);
    expect(s.turnTimerStack).toEqual([]);
});

/** A rejected continuation must escape to the platform error path instead of spinning. */
it('rejects an invalid expired source turn instead of looping through end-turn failures', () => {
    const { s, timer } = roadCardState();
    s.turnFlags.hasRolled = false;
    expireTimer(timer, 121000);
    expect(/** Let the real end-turn validator reject the corrupted source phase. */
        () => engine.processTimeout(s, { nowMs: 121000, rng: /** Pick the first legal free road. */ () => 0 })).toThrow();
    expect(s.roads).toHaveLength(2);
    expect(s.turnTimer.status).toBe('expired');
});

/** Winning roads stay terminal, including a simultaneous gold reveal and paid roads. */
it.each([
    { mode: 'manual', gold: false }, { mode: 'automatic', gold: false },
    { mode: 'manual', gold: true }, { mode: 'automatic', gold: true },
    { mode: 'paid', gold: true },
])('keeps a winning road terminal, mode=$mode, gold=$gold', /** Exercise each reachable victory path and its timer cleanup. */ ({ mode, gold }) => {
    const s = state(gold ? 'FOG_ISLAND' : 'CLASSIC');
    s.settings.goalVp = 10;
    s.players[0].score = 8;
    let finalRoad = { q: 0, r: 0, edge: 4 };
    if (gold) {
        const fog = s.map.find(/** Set the first gold reveal beyond the four-road approach. */ tile => tile.q === -1 && tile.r === 1);
        Object.assign(fog, { terrain: 'FOG', hiddenTerrain: 'GOLD', hiddenNumber: 5 });
        s.settlements = [{ q: -3, r: 1, vertex: 0, color: 'red' }];
        s.players[0].resources.WOOD = 4;
        s.players[0].resources.BRICK = 4;
        for (const payload of [
            { q: -3, r: 1, edge: 0 }, { q: -3, r: 1, edge: 1 },
            { q: -3, r: 1, edge: 5 }, { q: -3, r: 2, edge: 0 },
        ]) {
            expect(engine.processAction(s, 'p0', { type: 'BUILD_ROAD', payload }, { nowMs: 2000 }).success).toBe(true);
            expect(s.pendingGoldChoices).toBeUndefined();
        }
        expect(fog.terrain).toBe('FOG');
        finalRoad = { q: -2, r: 1, edge: 2 };
    } else {
        s.map = [{ q: 0, r: 0, terrain: 'FOREST', number: 6 }];
        s.roads = [0, 1, 2, 3].map(/** Connect four perimeter edges before the winning fifth. */
            edge => ({ q: 0, r: 0, edge, color: 'red' }));
    }
    if (mode !== 'paid') {
        s.phaseStack = [PHASES.MAIN_PHASE];
        s.phase = PHASES.ROAD_BUILDING;
        s.pendingRoadBuilding = { roadsLeft: 1, roadsTotal: 2 };
    } else {
        s.players[0].resources.WOOD = 1;
        s.players[0].resources.BRICK = 1;
    }
    engine.refreshTurnDeadline(s, { nowMs: 2000 });
    const parent = s.turnTimerStack[0]?.timer;
    const active = s.turnTimer;
    let result;
    if (mode === 'automatic') {
        expect(expireTimer(active, 122000)).toBe(true);
        const edges = allLandEdges(s.map);
        const legal = edges.filter(/** Compute only the automatic pick's legal candidate list. */
            e => canPlaceRoad(s, 'red', e.q, e.r, e.edge));
        const target = legal.findIndex(/** Select the known winning edge without bypassing auto resolution. */
            e => edgeKey(e.q, e.r, e.edge) === edgeKey(finalRoad.q, finalRoad.r, finalRoad.edge));
        expect(target).toBeGreaterThanOrEqual(0);
        result = engine.processTimeout(s, { nowMs: 122000, rng: /** Choose the winning legal edge deterministically. */ () => (target + 0.5) / legal.length });
    } else {
        result = engine.processAction(s, 'p0', { type: 'BUILD_ROAD', payload: finalRoad }, { nowMs: 3000 });
    }
    expect(result.success).toBe(true);
    expect(s.players[0].score).toBe(10);
    expect(s.winnerId).toBe('p0');
    expect(s.phase).toBe(PHASES.END_GAME);
    expect(s.pendingRoadBuilding).toBeUndefined();
    if (gold) expect(s.map.find(/** Verify the final road, rather than the approach, revealed gold. */ tile => tile.q === -1 && tile.r === 1).terrain).toBe('GOLD');
    expect(s.pendingGoldChoices).toBeUndefined();
    expect(s.turnTimer).toBeNull();
    expect(s.turnDeadline).toBeNull();
    expect(s.turnTimerStack).toEqual([]);
    if (parent) expect(parent.status).toBe('cancelled');
    expect(active.status).toBe('cancelled');
});

/** Automatic robber resolution must preserve private card reveals in all three paths. */
it.each(['pending', 'single', 'multiple'])('returns private steal notifications after %s timeout', path => {
    const s = state();
    s.settings.friendlyRobber = false;
    s.phase = PHASES.MOVE_ROBBER;
    s.map = [{ q: 0, r: 0, terrain: 'FOREST', number: 6 }];
    s.robberHex = { q: -1, r: 0 };
    s.players[1].resources.WOOD = 3;
    s.settlements = [{ q: 0, r: 0, vertex: 0, color: 'blue' }];
    if (path === 'pending') s.pendingSteal = { candidates: ['p1'] };
    if (path === 'multiple') {
        const third = structuredClone(s.players[1]);
        third.id = 'p2';
        third.name = 'Carol';
        third.color = 'orange';
        third.resources.BRICK = 3;
        s.players.push(third);
        s.settlements.push({ q: 0, r: 0, vertex: 3, color: 'orange' });
    }
    engine.refreshTurnDeadline(s, { nowMs: 2000 });
    expect(expireTimer(s.turnTimer, 122000)).toBe(true);
    const result = engine.processTimeout(s, { nowMs: 122000, rng: /** Choose Bob and his wood deterministically. */ () => 0 });
    expect(s.players[0].resources.WOOD).toBe(1);
    expect(s.players[1].resources.WOOD).toBe(2);
    expect(s.phase).toBe(PHASES.MAIN_PHASE);
    expect(result.privateMessages).toEqual([
        { playerIds: ['p0'], text: '{{robber}} 你偷到了 Bob 的 {{wood}}×1',
            message: { code: 'catan.youStole', params: { victim: 'Bob', resource: 'WOOD' } } },
        { playerIds: ['p1'], text: '{{robber}} Alice 偷走了你的 {{wood}}×1',
            message: { code: 'catan.stolenFromYou', params: { name: 'Alice', resource: 'WOOD' } } },
    ]);
    expect(chatText(result.chatMessages).join(' ')).not.toContain('{{wood}}');
});

/** Gold pauses the shared road/main balance, including authorized additions to that balance. */
it('pauses the shared main budget for gold and supports adding time to that paused budget', () => {
    const s = state();
    s.phaseStack = [PHASES.MAIN_PHASE];
    s.phase = PHASES.ROAD_BUILDING;
    engine.refreshTurnDeadline(s, { nowMs: 41000 });
    const main = s.turnTimer;
    expect(main.deadlineAt).toBe(121000);
    s.pendingGoldChoices = { p0: 1 };
    engine.refreshTurnDeadline(s, { nowMs: 51000 });
    expect(s.turnTimerStack).toHaveLength(1);
    expect(main.remainingMs).toBe(70000);
    addTimerTime(main, 30000, 51000);
    expect(s.turnDeadline).toBe(81000);
    delete s.pendingGoldChoices;
    engine.refreshTurnDeadline(s, { nowMs: 61000 });
    expect(s.turnDeadline).toBe(161000);
    s.phaseStack = [];
    s.phase = PHASES.MAIN_PHASE;
    engine.refreshTurnDeadline(s, { nowMs: 71000 });
    expect(s.turnTimer).toBe(main);
    expect(s.turnDeadline).toBe(161000);
});

/** Gold on the final road pauses the same main budget after free-road phase completion. */
it('does not restore a completed road phase after its gold choice', () => {
    const s = state();
    s.phaseStack = [PHASES.MAIN_PHASE];
    s.phase = PHASES.ROAD_BUILDING;
    engine.refreshTurnDeadline(s, { nowMs: 41000 });
    s.phaseStack = [];
    s.phase = PHASES.MAIN_PHASE;
    s.pendingGoldChoices = { p0: 1 };
    engine.refreshTurnDeadline(s, { nowMs: 51000 });
    expect(s.turnTimerStack).toHaveLength(1);
    delete s.pendingGoldChoices;
    engine.refreshTurnDeadline(s, { nowMs: 61000 });
    expect(s.turnDeadline).toBe(131000);
});

/** A roll that produces gold must suspend the new main budget, not the roll. */
it('bases a new gold interrupt on the phase after the action', () => {
    const s = state();
    s.phase = PHASES.TURN_START;
    engine.refreshTurnDeadline(s, { nowMs: 1000 });
    s.phase = PHASES.MAIN_PHASE;
    s.pendingGoldChoices = { p0: 1, p1: 1 };
    engine.refreshTurnDeadline(s, { nowMs: 2000 });
    expect(s.turnTimerStack[0].context).toBe('main:0');
    expect(s.turnTimerStack[0].timer.remainingMs).toBe(120000);
    delete s.pendingGoldChoices.p0;
    engine.refreshTurnDeadline(s, { nowMs: 5000 });
    expect(s.turnDeadline).toBe(32000);
    delete s.pendingGoldChoices;
    engine.refreshTurnDeadline(s, { nowMs: 12000 });
    expect(s.turnDeadline).toBe(132000);
});

/** Saved parent budgets are private engine metadata, even to spectators. */
it('redacts internal timer contexts while preserving public time', () => {
    const s = state();
    s.pendingGoldChoices = { p0: 1 };
    engine.refreshTurnDeadline(s, { nowMs: 2000 });
    const view = engine.getStateForPlayer(s, null);
    expect(view.turnTimer.status).toBe('running');
    expect(view.turnTimerStack).toBeUndefined();
    expect(view.turnTimerContext).toBeUndefined();
    view.turnTimer.deadlineAt = 0;
    expect(s.turnTimer.deadlineAt).toBe(32000);
});

/** Existing snapshots retain both their live deadline and paused budget. */
it('migrates a legacy gold interrupt without granting a new budget', () => {
    const s = state();
    delete s.turnTimer;
    delete s.turnTimerStack;
    s.pendingGoldChoices = { p0: 1 };
    s.turnTimerContext = 'gold';
    s.turnDeadline = 32000;
    s.turnTimerPaused = { context: 'main:0', remainingMs: 19000 };
    engine.refreshTurnDeadline(s, { nowMs: 12000 });
    expect(s.turnTimer.deadlineAt).toBe(32000);
    delete s.pendingGoldChoices;
    engine.refreshTurnDeadline(s, { nowMs: 22000 });
    expect(s.turnDeadline).toBe(41000);
});
