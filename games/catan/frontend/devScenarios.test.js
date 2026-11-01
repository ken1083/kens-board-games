import { describe, expect, it } from 'vitest';
import { longestRoadFor } from '../backend/longestRoad.js';
import { DEV_CARDS, PHASES } from '../shared/constants.js';
import engine from '../backend/engine.js';
import { scenarios, presets } from './devScenarios.js';
import { allLandEdges } from '../shared/hexGeometry.js';
import { canPlaceRoad } from '../shared/placementRules.js';

const RESOURCE_TYPES = ['WOOD', 'BRICK', 'SHEEP', 'WHEAT', 'ORE'];
const DEVELOPMENT_TYPES = [
    DEV_CARDS.KNIGHT,
    DEV_CARDS.VP,
    DEV_CARDS.ROAD_BUILDING,
    DEV_CARDS.YEAR_OF_PLENTY,
    DEV_CARDS.MONOPOLY,
];

describe('Catan live regression scenarios', () => {
    const seed = id => {
        const scenario = scenarios.find(sc => sc.id === id);
        expect(scenario).toBeDefined();
        expect(Object.keys(scenario.bots).length).toBeGreaterThan(0);
        const ids = scenario.seats.map((_, index) => `p${index}`);
        const state = scenario.seed.state({ ids, seats: scenario.seats });
        expect(state.players.map(player => player.id)).toEqual(ids);
        return state;
    };
    const act = (state, type, payload) => engine.processAction(state, 'p0', { type, payload });
    it.each([['road-building-blocked', 0], ['road-building-last-space', 1]])('%s has %s actual legal road slots', (id, count) => {
        const state = seed(id);
        const legal = () => allLandEdges(state.map).filter(e => canPlaceRoad(state, state.players[0].color, e.q, e.r, e.edge));
        expect(legal()).toHaveLength(count);
        const player = state.players[0];
        expect(player.piecesLeft.ROAD).toBe(15 - state.roads.filter(r => r.color === player.color).length);
        expect(act(state, 'PLAY_DEV_CARD', { cardType: DEV_CARDS.ROAD_BUILDING }).success).toBe(true);
        if (count) expect(act(state, 'BUILD_ROAD', { ...legal()[0], free: true }).success).toBe(true);
        expect(state.phase).toBe(PHASES.MAIN_PHASE);
        expect(state.pendingRoadBuilding).toBeUndefined();
        expect(player.devCards).toHaveLength(0);
    });
    it('trade-confirm-insufficient preserves acceptance after spending and can be cancelled', () => {
        const state = seed('trade-confirm-insufficient');
        expect(presets.trade['keep-stance'](state, 'p1')).toBeNull();
        expect(act(state, 'BUILD_ROAD', { q: 0, r: 0, edge: 0 }).success).toBe(true);
        expect(state.players[0].resources.WOOD).toBe(0);
        const before = structuredClone(state);
        expect(act(state, 'CONFIRM_TRADE', { partnerId: 'p1' }).error).toBe('INSUFFICIENT_RESOURCES');
        expect(state).toEqual(before);
        expect(act(state, 'CANCEL_TRADE').success).toBe(true);
    });
    it('turn-entry-victory immediately awards the off-turn road holder', () => {
        const state = seed('turn-entry-victory');
        expect(state.cities.filter(c => c.color === 'blue')).toHaveLength(4);
        expect(act(state, 'BUILD_SETTLEMENT', { q: 0, r: 0, vertex: 2 }).success).toBe(true);
        expect(state.longestRoad.holderId).toBe('p1');
        expect(state.players[1].score).toBe(10);
        expect(state.phase).toBe(PHASES.END_GAME);
        expect(state.winnerId).toBe('p1');
        expect(state.winnerIds).toEqual(['p1']);
    });
    it('simultaneous-victory has real 9/8 VP buildings and awards both players after building', () => {
        const state = seed('simultaneous-victory');
        expect(state.players[0].score).toBe(9);
        expect(state.cities.filter(c => c.color === 'red')).toHaveLength(4);
        expect(act(state, 'BUILD_SETTLEMENT', { q: 0, r: 0, vertex: 2 }).success).toBe(true);
        expect(state.phase).toBe(PHASES.END_GAME);
        expect(state.winnerId).toBeNull();
        expect(state.winnerIds).toEqual(['p0', 'p1']);
        expect(state.endGameStats.vpBreakdown.p0.total).toBe(10);
        expect(state.endGameStats.vpBreakdown.p1.total).toBe(10);
    });

    it('knight-victory-stat snapshots the winning third knight in final stats', () => {
        const state = seed('knight-victory-stat');
        const player = state.players[0];

        expect(player.score).toBe(8);
        expect(player.knightsPlayed).toBe(2);
        expect(player.devCards).toEqual([{ type: DEV_CARDS.KNIGHT, boughtThisTurn: false }]);
        expect(state.largestArmy).toEqual({ holderId: null, count: 2 });

        expect(act(state, 'PLAY_DEV_CARD', { cardType: DEV_CARDS.KNIGHT })).toMatchObject({ success: true });
        expect(state.phase).toBe(PHASES.END_GAME);
        expect(state.winnerId).toBe('p0');
        expect(state.endGameStats.dev.p0).toMatchObject({ knight: 3, bought: 3 });
        expect(state.endGameStats.vpBreakdown.p0).toMatchObject({ largestArmy: 2, total: 10 });
    });

    it('timer-long-name starts with the selected 15-minute display timer', () => {
        const state = seed('timer-long-name');

        expect(state.players).toHaveLength(4);
        expect(state.players[0].name).toBe('Alexandria Rose Montgomery (你)');
        expect(state.settings.turnLimitSec).toBe(900);
        expect(state.turnTimer).toMatchObject({ status: 'running' });
        expect(state.turnTimer.deadlineAt - Date.now()).toBeGreaterThan(899_000);
        expect(state.turnTimer.deadlineAt - Date.now()).toBeLessThanOrEqual(900_000);
    });

    it.each(['timer-main', 'timer-long-name', 'timer-interrupt'].flatMap(id => [2, 3, 4].map(count => [id, count])))
        ('%s builds a coherent %i-player timer state', (id, count) => {
            const scenario = scenarios.find(sc => sc.id === id);
            expect(scenario.playerCount).toEqual({ min: 2, max: 4 });
            const seats = scenario.seats.slice(0, count);
            const ids = seats.map((_, i) => `p${i}`);
            const state = scenario.seed.state({ ids, seats });
            expect(state.players.map(p => p.id)).toEqual(ids);
            expect(state.players.map(p => p.name)).toEqual(seats.map(p => p.name));
            const colors = state.players.map(p => p.color);
            for (const key of ['roads', 'settlements', 'cities']) {
                expect(state[key].every(piece => colors.includes(piece.color))).toBe(true);
            }
            for (const resource of RESOURCE_TYPES) {
                expect(state.bank[resource] + state.players.reduce((sum, p) => sum + p.resources[resource], 0)).toBe(19);
            }
            expect(state.devDeck.length + state.players.reduce((sum, p) => sum + p.devCards.length + p.playedDevCards.length, 0)).toBe(25);
            expect(Object.keys(state.stats.econ)).toEqual(ids);
            expect(state.turnTimer.status).toBe('running');
            if (id !== 'timer-interrupt') {
                expect(engine.processAction(state, ids[0], { type: 'END_TURN' }).success).toBe(true);
                expect(state.currentPlayerIndex).toBe(1);
                expect(state.phase).toBe(PHASES.TURN_START);
            }
        });
});

it('discard scenario supports required discards and advances only after everyone finishes', () => {
    const scenario = scenarios.find(sc => sc.id === 'discard');
    expect(scenario).toBeDefined();
    const state = scenario.seed.state({ ids: ['p0', 'p1', 'p2', 'p3'] });
    expect(state.phase).toBe(PHASES.WAIT_DISCARD);
    expect(state.diceRoll.total).toBe(7);
    expect(state.pendingDiscards).toEqual({ p0: 5, p1: 4, p3: 4 });
    for (const id of ['p0', 'p1', 'p3']) {
        expect(state.phase).toBe(PHASES.WAIT_DISCARD);
        const action = presets.discard.highest(state, id);
        expect(engine.processAction(state, id, action)).toMatchObject({ success: true });
    }
    expect(state.pendingDiscards).toBeUndefined();
    expect(state.phase).toBe(PHASES.MOVE_ROBBER);
    expect(state.players.map(p => Object.values(p.resources).reduce((a, b) => a + b, 0)))
        .toEqual([6, 4, 7, 4]);
});

it('waiting-discard starts with only opponents pending and advances on the real timeout', () => {
    const scenario = scenarios.find(sc => sc.id === 'waiting-discard');
    expect(scenario).toBeDefined();
    const state = scenario.seed.state({ ids: ['p0', 'p1', 'p2', 'p3'] });
    expect(state.phase).toBe(PHASES.WAIT_DISCARD);
    expect(state.currentPlayerIndex).toBe(0);
    expect(state.pendingDiscards.p0).toBeUndefined();
    expect(Object.values(state.players[0].resources).reduce((sum, n) => sum + n, 0)).toBe(7);
    expect(state.turnDeadline - Date.now()).toBeGreaterThan(29000);
    expect(engine.processTimeout(state, { rng: () => 0 }).success).toBe(true);
    expect(state.pendingDiscards).toBeUndefined();
    expect(state.phase).toBe(PHASES.MOVE_ROBBER);
    expect(engine.processAction(state, 'p0', { type: 'MOVE_ROBBER', payload: { q: -1, r: 1 } }).success).toBe(true);
});

describe('Catan asset gallery scenario', () => {
    it('varies resource, bank, and development-card counts while covering board assets', () => {
        const scenario = scenarios.find(sc => sc.id === 'asset-gallery');
        expect(scenario).toBeDefined();
        if (!scenario) return;

        const state = scenario.seed.state({ ids: ['p0', 'p1', 'p2', 'p3'] });
        const resources = RESOURCE_TYPES.map(type => state.players[0].resources[type]);
        const bank = RESOURCE_TYPES.map(type => state.bank[type]);
        const devCards = DEVELOPMENT_TYPES.map(type => (
            state.players[0].devCards.filter(card => card.type === type).length
        ));

        expect(new Set(resources).size).toBe(RESOURCE_TYPES.length);
        expect(new Set(bank).size).toBe(RESOURCE_TYPES.length);
        expect(new Set(devCards).size).toBe(DEVELOPMENT_TYPES.length);
        expect(state.longestRoad).toMatchObject({ holderId: 'p0', length: 7 });
        expect(state.largestArmy).toMatchObject({ holderId: 'p2', count: 4 });
        expect(state.players[2]).toMatchObject({ color: 'orange', knightsPlayed: 4 });
        expect(state.players[2].playedDevCards).toHaveLength(4);
        expect(longestRoadFor(state, state.players[0].color)).toBe(7);
        expect(state.roads.length).toBeGreaterThanOrEqual(7);
        expect(state.settlements.length).toBeGreaterThan(0);
        expect(state.cities.length).toBeGreaterThan(0);
    });
});

describe('Catan Road Building low-stock scenario', () => {
    it('starts after the card is played with only one road available', () => {
        const scenario = scenarios.find(sc => sc.id === 'road-building-low-stock');
        expect(scenario).toBeDefined();
        if (!scenario) return;

        const state = scenario.seed.state({ ids: ['p0', 'p1', 'p2', 'p3'] });
        const player = state.players[0];

        expect(state.phase).toBe(PHASES.ROAD_BUILDING);
        expect(state.phaseStack).toEqual([PHASES.MAIN_PHASE]);
        expect(state.pendingRoadBuilding).toEqual({ roadsLeft: 1, roadsTotal: 1 });
        expect(state.currentPlayerIndex).toBe(0);
        expect(state.turnFlags).toMatchObject({ hasRolled: true, devCardPlayed: true });
        expect(player.piecesLeft.ROAD).toBe(1);
        expect(player.devCards.filter(card => card.type === DEV_CARDS.ROAD_BUILDING)).toHaveLength(2);
        expect(player.playedDevCards).toContain(DEV_CARDS.ROAD_BUILDING);
        expect(state.roads.some(road => road.color === player.color)).toBe(true);
    });
});
