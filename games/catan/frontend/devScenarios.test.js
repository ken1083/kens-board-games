import { describe, expect, it } from 'vitest';
import { longestRoadFor } from '../backend/longestRoad.js';
import { DEV_CARDS, MAPS, PHASES } from '../shared/constants.js';
import { describeVariants } from '../shared/variants.js';
import { isWinningPlayer } from './components/hud/playerHelpers.js';
import engine from '../backend/engine.js';
import { scenarios, presets } from './devScenarios.js';
import { allLandEdges } from '../shared/hexGeometry.js';
import { canPlaceRoad } from '../shared/placementRules.js';
import { replayScenario } from '../../../platform/web/src/lib/dev/engineRunner.js';

const RESOURCE_TYPES = ['WOOD', 'BRICK', 'SHEEP', 'WHEAT', 'ORE'];
const DEVELOPMENT_TYPES = [
    DEV_CARDS.KNIGHT,
    DEV_CARDS.VP,
    DEV_CARDS.ROAD_BUILDING,
    DEV_CARDS.YEAR_OF_PLENTY,
    DEV_CARDS.MONOPOLY,
];

it.each(scenarios.map(scenario => [scenario.id]))('%s has explicit roster metadata and can be projected at its endpoints', id => {
    const template = scenarios.find(sc => sc.id === id);
    expect(template.playerCount).toBeDefined();
    const { min, max, default: initial = template.seats.length } = template.playerCount;
    for (const count of new Set([min, initial, max])) {
        const scenario = { ...template, seats: template.seats.slice(0, count) };
        const ids = scenario.seats.map((_, index) => `p${index}`);
        for (const viewerId of [ids[0], 'spectator']) {
            const view = replayScenario(engine, scenario, { ids, viewerId }).finalState;
            expect(view.players.map(player => player.id)).toEqual(ids);
        }
    }
});

describe('transition scenario rosters', () => {
    const idsToCheck = ['road-building-blocked', 'road-building-last-space', 'trade-confirm-insufficient',
        'turn-entry-victory', 'knight-victory-stat', 'simultaneous-victory'];
    it.each(idsToCheck)('%s keeps valid actors, pieces and supplies at each supported count', id => {
        const template = scenarios.find(sc => sc.id === id);
        expect(template.playerCount.default).toBe(3);
        for (const count of new Set([template.playerCount.min, 3, template.playerCount.max])) {
            const scenario = { ...template, seats: template.seats.slice(0, count) };
            const ids = scenario.seats.map((_, i) => `p${i}`);
            const raw = replayScenario(engine, scenario, { ids, viewerId: ids[0], redact: false }).finalState;
            expect(raw.players.map(player => player.id)).toEqual(ids);
            const colors = raw.players.map(player => player.color);
            for (const key of ['roads', 'settlements', 'cities']) {
                expect(raw[key].every(piece => colors.includes(piece.color))).toBe(true);
            }
            for (const holder of [raw.longestRoad.holderId, raw.largestArmy.holderId]) {
                expect(holder === null || ids.includes(holder)).toBe(true);
            }
            for (const resource of RESOURCE_TYPES) {
                expect(raw.bank[resource] + raw.players.reduce((sum, player) => sum + player.resources[resource], 0)).toBe(19);
            }
            expect(raw.devDeck.length + raw.players.reduce((sum, player) => sum + player.devCards.length + player.playedDevCards.length, 0)).toBe(25);
            for (const viewerId of [ids[0], 'spectator']) {
                const view = replayScenario(engine, scenario, { ids, viewerId }).finalState;
                expect(view.players.map(player => player.id)).toEqual(ids);
                expect(view).not.toHaveProperty('devDeck');
            }
            if (id.startsWith('road-building-')) {
                expect(engine.processAction(raw, ids[0], { type: 'PLAY_DEV_CARD', payload: { cardType: DEV_CARDS.ROAD_BUILDING } }).success).toBe(true);
            } else if (id === 'trade-confirm-insufficient') {
                expect(engine.processAction(raw, ids[0], { type: 'BUILD_ROAD', payload: { q: 0, r: 0, edge: 0 } }).success).toBe(true);
                expect(engine.processAction(raw, ids[0], { type: 'CONFIRM_TRADE', payload: { partnerId: ids[1] } }).error).toBe('INSUFFICIENT_RESOURCES');
            } else if (id === 'turn-entry-victory' || id === 'simultaneous-victory') {
                expect(engine.processAction(raw, ids[0], { type: 'BUILD_SETTLEMENT', payload: { q: 0, r: 0, vertex: 2 } }).success).toBe(true);
                expect(raw.phase).toBe(PHASES.END_GAME);
            }
        }
    });
});

describe('main phase and resource scenario rosters', () => {
    const selected = scenarios.filter(sc => ['mid-game', 'city-upgrade', 'end-game', 'malaysia-map', 'pond-map'].includes(sc.id) || sc.id === 'discard'
        || sc.id === 'waiting-discard' || sc.id === 'panel-workbench'
        || sc.id.startsWith('resource-') || sc.id.startsWith('plenty-'));
    it.each(selected.map(sc => [sc.id]))('%s maintains roster references and supplies', id => {
        const template = scenarios.find(sc => sc.id === id);
        for (const count of [2, 4]) {
            const scenario = { ...template, seats: template.seats.slice(0, count) };
            const ids = scenario.seats.map((_, index) => `p${index}`);
            const raw = replayScenario(engine, scenario, { ids, viewerId: ids[0], redact: false }).finalState;
            expect(raw.players.map(player => player.id)).toEqual(ids);
            expect(raw.settings.balancedDice).toBe(false);
            const colors = raw.players.map(player => player.color);
            for (const key of ['roads', 'settlements', 'cities']) {
                expect(raw[key].every(piece => colors.includes(piece.color))).toBe(true);
            }
            expect(Object.keys(raw.pendingDiscards ?? {}).every(id => ids.includes(id))).toBe(true);
            expect(Object.keys(raw.pendingGoldChoices ?? {}).every(id => ids.includes(id))).toBe(true);
            for (const resource of RESOURCE_TYPES) {
                expect(raw.bank[resource] + raw.players.reduce((sum, player) => sum + player.resources[resource], 0)).toBe(19);
            }
            expect(raw.devDeck.length + raw.players.reduce((sum, player) => sum + player.devCards.length + player.playedDevCards.length, 0)).toBe(25);
            for (const viewerId of [ids[0], 'spectator']) {
                const view = replayScenario(engine, scenario, { ids, viewerId }).finalState;
                expect(view.players.map(player => player.id)).toEqual(ids);
                expect(view).not.toHaveProperty('devDeck');
            }
        }
    });
});

it.each([2, 3, 4].flatMap(count => [1, 7, 8].map(seed => [count, seed])))('roll-production replays legal setup for %i players with seed %i', (count, seed) => {
    const template = scenarios.find(sc => sc.id === 'roll-production');
    const scenario = { ...template, seats: template.seats.slice(0, count) };
    const ids = scenario.seats.map((_, index) => `p${index}`);
    for (const viewerId of [ids[0], 'spectator']) {
        const result = replayScenario(engine, scenario, { ids, viewerId, seed });
        expect(result.finalState.phase).toBe(PHASES.TURN_START);
        expect(result.finalState.players.map(player => player.id)).toEqual(ids);
    }
    const raw = replayScenario(engine, scenario, { ids, viewerId: ids[0], seed, redact: false }).finalState;
    expect(raw.phase).toBe(PHASES.TURN_START);
    expect(raw.settlements).toHaveLength(count * 2);
    expect(raw.roads).toHaveLength(count * 2);
});

it.each(['asset-gallery', 'road-building-low-stock'])('%s retains its named crowns with three or four players', id => {
    const template = scenarios.find(sc => sc.id === id);
    for (const count of [3, 4]) {
        const scenario = { ...template, seats: template.seats.slice(0, count) };
        const ids = scenario.seats.map((_, index) => `p${index}`);
        const raw = replayScenario(engine, scenario, { ids, viewerId: ids[0], redact: false }).finalState;
        expect(raw.players.map(player => player.id)).toEqual(ids);
        expect(raw.longestRoad.holderId).toBe(ids[0]);
        expect(raw.largestArmy.holderId).toBe(ids[2]);
        const colors = raw.players.map(player => player.color);
        for (const key of ['roads', 'settlements', 'cities']) expect(raw[key].every(piece => colors.includes(piece.color))).toBe(true);
        for (const viewerId of [ids[0], 'spectator']) {
            expect(replayScenario(engine, scenario, { ids, viewerId }).finalState.players).toHaveLength(count);
        }
    }
});

it.each([2, 3, 4])('end-game highlights the winner with %i players', count => {
    const template = scenarios.find(sc => sc.id === 'end-game');
    const scenario = { ...template, seats: template.seats.slice(0, count) };
    const ids = scenario.seats.map((_, index) => `p${index}`);
    const state = replayScenario(engine, scenario, { ids, viewerId: ids[0] }).finalState;
    expect(state.players.filter(player => isWinningPlayer(state, player.id)).map(player => player.id)).toEqual([ids[0]]);
});

it.each([['malaysia-map', MAPS.MALAYSIA, '马来西亚', 44], ['pond-map', MAPS.POND, '池塘', 24]])
    ('%s displays the generated map variant', (id, variant, label, tiles) => {
        const template = scenarios.find(sc => sc.id === id);
        for (const count of [2, 4]) {
            const scenario = { ...template, seats: template.seats.slice(0, count) };
            const ids = scenario.seats.map((_, index) => `p${index}`);
            const state = replayScenario(engine, scenario, { ids, viewerId: ids[0] }).finalState;
            expect(state.map).toHaveLength(tiles);
            expect(state.settings.map).toBe(variant);
            expect(describeVariants(state.settings, count).find(setting => setting.key === 'map').value).toBe(label);
        }
    });

it('low-stock supports two players without an absent army holder', () => {
    const template = scenarios.find(sc => sc.id === 'road-building-low-stock');
    expect(template.playerCount).toEqual({ min: 2, max: 4, default: 4 });
    const scenario = { ...template, seats: template.seats.slice(0, 2) };
    const ids = ['p0', 'p1'];
    const state = replayScenario(engine, scenario, { ids, viewerId: ids[0], redact: false }).finalState;
    expect(state.phase).toBe(PHASES.ROAD_BUILDING);
    expect(state.pendingRoadBuilding).toEqual({ roadsLeft: 1, roadsTotal: 1 });
    expect(state.players[0].piecesLeft.ROAD).toBe(1);
    expect(state.largestArmy.holderId).toBeNull();
    const colors = state.players.map(player => player.color);
    for (const key of ['roads', 'settlements', 'cities']) expect(state[key].every(piece => colors.includes(piece.color))).toBe(true);
});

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
