import { describe, expect, it } from 'vitest';
import { longestRoadFor } from '../backend/longestRoad.js';
import { DEV_CARDS, PHASES } from '../shared/constants.js';
import engine from '../backend/engine.js';
import { scenarios, presets } from './devScenarios.js';

const RESOURCE_TYPES = ['WOOD', 'BRICK', 'SHEEP', 'WHEAT', 'ORE'];
const DEVELOPMENT_TYPES = [
    DEV_CARDS.KNIGHT,
    DEV_CARDS.VP,
    DEV_CARDS.ROAD_BUILDING,
    DEV_CARDS.YEAR_OF_PLENTY,
    DEV_CARDS.MONOPOLY,
];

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
