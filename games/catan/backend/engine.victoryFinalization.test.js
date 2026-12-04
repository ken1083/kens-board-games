import { describe, it, expect } from 'vitest';
import engine from './engine.js';
import { ACTIONS, PHASES, DEV_CARDS, ERRORS } from '../shared/constants.js';
import { chatText } from './testChat.js';

function state() {
    const result = engine.initializeGame(['a', 'b', 'c'].map(playerId => ({ playerId, name: playerId })),
        { settings: { catan: { goalVp: 5, redTokensNotAdjacent: false } } }, { rng: () => 0 });
    result.phase = PHASES.MAIN_PHASE;
    result.turnFlags.hasRolled = true;
    return result;
}

describe('Catan successful-action victory finalization', () => {
    it.each([PHASES.TURN_START, PHASES.MAIN_PHASE])('records the winning knight from %s before the final development-card snapshot', phase => {
        const s = state(), player = s.players[0];
        s.phase = phase;
        player.score = 3;
        player.knightsPlayed = 2;
        player.playedDevCards = [DEV_CARDS.KNIGHT, DEV_CARDS.KNIGHT];
        player.devCards = [{ type: DEV_CARDS.KNIGHT, boughtThisTurn: false }];
        const result = engine.processAction(s, 'a', { type: ACTIONS.PLAY_DEV_CARD, payload: { cardType: DEV_CARDS.KNIGHT } });
        expect(result.success).toBe(true);
        expect(s.winnerId).toBe('a');
        expect(s.players[0].devCards).toHaveLength(0);
        expect(s.turnFlags.devCardPlayed).toBe(true);
        expect(s.endGameStats.dev.a.knight).toBe(3);
        expect(s.endGameStats.dev.a.bought).toBe(3);
        expect(chatText(result.chatMessages).filter(m => m.includes('赢得游戏'))).toHaveLength(1);
    });

    it('awards an eligible off-turn player after a successful action, counting hidden VP', () => {
        const s = state();
        s.players[1].score = 4;
        s.players[1].devCards = [{ type: DEV_CARDS.VP, boughtThisTurn: false }];
        s.players[1].resources.ORE = 1;
        s.pendingTrade = { proposerId: 'a', give: { WOOD: 1 }, want: { ORE: 1 }, targetIds: null, responses: {} };
        expect(engine.processAction(s, 'b', { type: ACTIONS.RESPOND_TRADE, payload: { response: 'accept' } }).success).toBe(true);
        expect(s.winnerId).toBe('b');
        expect(s.winnerIds).toEqual(['b']);
        expect(s.currentPlayerIndex).toBe(0);
        expect(s.endGameStats.vpBreakdown.b.devCardVp).toBe(1);
    });

    it.each(['manual', 'timeout'])('finishes the first winning free road before %s resolution can place another', mode => {
        const s = state();
        s.settings.goalVp = 10;
        s.settings.turnLimitSec = 60;
        s.players[0].score = 8;
        s.players[0].piecesLeft.ROAD = 11;
        s.settlements = [{ q: 0, r: 0, vertex: 0, color: 'red' }];
        s.roads = [0, 1, 2, 3].map(edge => ({ q: 0, r: 0, edge, color: 'red' }));
        s.phase = PHASES.ROAD_BUILDING;
        s.phaseStack = [PHASES.MAIN_PHASE];
        s.pendingRoadBuilding = { roadsLeft: 2, roadsTotal: 2 };
        engine.refreshTurnDeadline(s, { nowMs: 1000 });
        const result = mode === 'manual'
            ? engine.processAction(s, 'a', { type: ACTIONS.BUILD_ROAD, payload: { q: 0, r: 0, edge: 4, free: true } }, { nowMs: 2000 })
            : engine.processTimeout(s, { nowMs: 62000, rng: () => 0 });
        expect(result.success).toBe(true);
        expect(s.winnerId).toBe('a');
        expect(s.phase).toBe(PHASES.END_GAME);
        expect(s.roads).toHaveLength(5);
        expect(s.players[0].piecesLeft.ROAD).toBe(10);
        expect(s.pendingRoadBuilding).toBeUndefined();
        expect(s.turnTimer).toBeNull();
        expect(chatText(result.chatMessages).filter(m => m.includes('赢得游戏'))).toHaveLength(1);
    });

    it('does not finalize victory after a rejected action', () => {
        const s = state();
        s.players[0].score = 5;
        const before = structuredClone(s);
        const result = engine.processAction(s, 'a', { type: ACTIONS.BUY_DEV_CARD });
        expect(result).toEqual({ error: ERRORS.INSUFFICIENT_RESOURCES });
        expect(s.winnerId).toBeNull();
        expect(s.phase).toBe(PHASES.MAIN_PHASE);
        expect(s).toEqual(before);
    });
});
