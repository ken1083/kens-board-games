import { describe, it, expect } from 'vitest';
import engine from './engine.js';
import { ACTIONS, PHASES, DEV_CARDS, ERRORS } from '../shared/constants.js';
import { allLandEdges } from '../shared/hexGeometry.js';
import { canPlaceRoad } from '../shared/placementRules.js';
import { chatText } from './testChat.js';

function mainState(turnLimitSec = 0) {
    const state = engine.initializeGame(['a', 'b', 'c'].map(playerId => ({ playerId, name: playerId })),
        { settings: { catan: { turnLimitSec, redTokensNotAdjacent: false, balancedDice: false } } }, { rng: () => 0 });
    state.phase = PHASES.MAIN_PHASE;
    state.turnFlags.hasRolled = true;
    engine.refreshTurnDeadline(state, { nowMs: 1000 });
    return state;
}

function act(state, id, type, payload) {
    return engine.processAction(state, id, { type, payload }, { nowMs: 2000, rng: () => 0.4 });
}

// Two coastal starting networks cut at their far ends; blue blocks their exits.
function blockedRoads(limit, leaveOne) {
    const state = mainState(limit);
    state.settlements = [
        { q: -2, r: 0, vertex: 4, color: 'red' }, { q: 0, r: 2, vertex: 3, color: 'red' },
        { q: -2, r: 0, vertex: 0, color: 'blue' }, { q: 0, r: 2, vertex: 5, color: 'blue' },
    ];
    state.roads = [
        { q: -2, r: 0, edge: 4, color: 'red' }, { q: -2, r: 0, edge: 5, color: 'red' },
        { q: 0, r: 2, edge: 3, color: 'red' }, { q: 0, r: 2, edge: 4, color: 'red' },
    ];
    const exits = allLandEdges(state.map).filter(e => canPlaceRoad(state, 'red', e.q, e.r, e.edge));
    const last = exits[0];
    for (const edge of exits) {
        if (leaveOne && edge.key === last.key) continue;
        state.roads.push({ ...edge, color: 'blue' });
    }
    // Opponent roads beyond the remaining exit prevent a second extension.
    if (leaveOne) {
        const expanded = { ...state, roads: [...state.roads, { ...last, color: 'red' }] };
        const extensions = allLandEdges(state.map).filter(e => canPlaceRoad(expanded, 'red', e.q, e.r, e.edge));
        state.roads.push(...extensions.map(e => ({ ...e, color: 'blue' })));
    }
    state.players[0].devCards = [{ type: DEV_CARDS.ROAD_BUILDING, boughtThisTurn: false }];
    return { state, last };
}

describe('Catan unavailable free roads', () => {
    it.each([0, 60])('consumes the card but stays in main when no legal road exists (limit %s)', limit => {
        const { state } = blockedRoads(limit, false);
        expect(allLandEdges(state.map).filter(e => canPlaceRoad(state, 'red', e.q, e.r, e.edge))).toHaveLength(0);
        const result = act(state, 'a', ACTIONS.PLAY_DEV_CARD, { cardType: DEV_CARDS.ROAD_BUILDING });
        expect(result.success).toBe(true);
        expect(state.phase).toBe(PHASES.MAIN_PHASE);
        expect(state.pendingRoadBuilding).toBeUndefined();
        expect(state.players[0].devCards).toHaveLength(0);
        expect(state.players[0].playedDevCards).toEqual([DEV_CARDS.ROAD_BUILDING]);
        expect(chatText(result.chatMessages).join(' ')).toContain('没有合法');
        expect(act(state, 'a', ACTIONS.END_TURN).success).toBe(true);
    });

    it.each([0, 60])('returns to main after the last available free road (limit %s)', limit => {
        const { state, last } = blockedRoads(limit, true);
        expect(canPlaceRoad(state, 'red', last.q, last.r, last.edge)).toBe(true);
        expect(act(state, 'a', ACTIONS.PLAY_DEV_CARD, { cardType: DEV_CARDS.ROAD_BUILDING }).success).toBe(true);
        const result = act(state, 'a', ACTIONS.BUILD_ROAD, { ...last, free: true });
        expect(result.success).toBe(true);
        expect(allLandEdges(state.map).filter(e => canPlaceRoad(state, 'red', e.q, e.r, e.edge))).toHaveLength(0);
        expect(state.phase).toBe(PHASES.MAIN_PHASE);
        expect(state.pendingRoadBuilding).toBeUndefined();
        expect(state.players[0].resources.WOOD).toBe(0);
        expect(chatText(result.chatMessages).join(' ')).toContain('没有合法');
    });
});

describe('Catan rejected trade confirmation', () => {
    it.each(['proposer', 'partner'])('preserves the whole state when the %s cannot pay', missing => {
        const state = mainState();
        state.players[0].resources.WOOD = 1;
        state.players[1].resources.ORE = 1;
        expect(act(state, 'a', ACTIONS.PROPOSE_TRADE, { give: { WOOD: 1 }, want: { ORE: 1 } }).success).toBe(true);
        expect(act(state, 'b', ACTIONS.RESPOND_TRADE, { response: 'accept' }).success).toBe(true);
        if (missing === 'proposer') {
            state.settlements = [{ q: 0, r: 0, vertex: 0, color: 'red' }];
            state.players[0].resources.BRICK = 1;
            expect(act(state, 'a', ACTIONS.BUILD_ROAD, { q: 0, r: 0, edge: 0 }).success).toBe(true);
        } else state.players[1].resources.ORE = 0;
        const before = structuredClone(state);
        expect(act(state, 'a', ACTIONS.CONFIRM_TRADE, { partnerId: 'b' })).toEqual({ error: ERRORS.INSUFFICIENT_RESOURCES });
        expect(state).toEqual(before);
        expect(act(state, 'a', ACTIONS.CANCEL_TRADE).success).toBe(true);
    });
});

describe('Catan immediate all-player victory', () => {
    it.each([[0, 0], [60, 0], [0, 9], [60, 9]])('resolves off-turn and simultaneous wins (limit %s, builder score %s)', (limit, builderScore) => {
        const state = mainState(limit);
        state.currentPlayerIndex = 2;
        state.players[2].score = builderScore;
        state.players[1].score = 8;
        state.players[0].score = 5;
        state.longestRoad = { holderId: 'a', length: 5 };
        state.roads = [0, 1, 2, 3, 4].flatMap(edge => [
            { q: 0, r: 0, edge, color: 'red' }, { q: 2, r: 0, edge, color: 'blue' },
        ]);
        state.settlements = [{ q: 0, r: 1, vertex: 2, color: 'orange' }];
        state.roads.push({ q: 0, r: 1, edge: 0, color: 'orange' }, { q: 0, r: 1, edge: 1, color: 'orange' });
        Object.assign(state.players[2].resources, { WOOD: 1, BRICK: 1, SHEEP: 1, WHEAT: 1 });
        const result = act(state, 'c', ACTIONS.BUILD_SETTLEMENT, { q: 0, r: 0, vertex: 2 });
        expect(result.success).toBe(true);
        expect(state.longestRoad.holderId).toBe('b');
        expect(state.players[1].score).toBe(10);
        expect(state.phase).toBe(PHASES.END_GAME);
        expect(state.currentPlayerIndex).toBe(2);
        expect(state.winnerId).toBe(builderScore === 9 ? null : 'b');
        expect(state.winnerIds).toEqual(builderScore === 9 ? ['b', 'c'] : ['b']);
        expect(state.isDraw).not.toBe(true);
        expect(state.endGameStats).toBeTruthy();
        expect(state.turnTimer).toBeNull();
        expect(state.turnDeadline).toBeNull();
        expect(chatText(result.chatMessages).join(' ')).toContain(builderScore === 9 ? '共同获胜' : '赢得游戏');
        const terminal = structuredClone(state);
        expect(act(state, 'c', ACTIONS.END_TURN).error).toBeTruthy();
        expect(state).toEqual(terminal);
    });

    it('counts hidden VP and the configured target when the next turn begins', () => {
        const state = mainState();
        state.settings.goalVp = 12;
        state.players[1].score = 11;
        state.players[1].devCards = [{ type: DEV_CARDS.VP, boughtThisTurn: false }];
        expect(act(state, 'a', ACTIONS.END_TURN).success).toBe(true);
        expect(state.winnerId).toBe('b');
        expect(state.phase).toBe(PHASES.END_GAME);
    });

    it('checks the incoming player after timeout ends the preceding turn', () => {
        const state = mainState(60);
        state.players[1].score = 10;
        expect(engine.processTimeout(state, { nowMs: 62000 }).success).toBe(true);
        expect(state.winnerId).toBe('b');
        expect(state.phase).toBe(PHASES.END_GAME);
        expect(state.turnTimer).toBeNull();
    });

    it('starts the next turn normally below the VP target', () => {
        const state = mainState();
        expect(act(state, 'a', ACTIONS.END_TURN).success).toBe(true);
        expect(state.phase).toBe(PHASES.TURN_START);
        expect(state.currentPlayerIndex).toBe(1);
        expect(state.winnerId).toBeNull();
    });
});
