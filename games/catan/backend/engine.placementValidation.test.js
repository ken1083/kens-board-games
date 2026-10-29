import { describe, it, expect } from 'vitest';
import engine from './engine.js';
import { ACTIONS, PHASES, ERRORS } from '../shared/constants.js';
import { allLandVertices, allLandEdges, vertexKey, edgeKey } from '../shared/hexGeometry.js';
import { canPlaceSettlement, canPlaceSetupRoad, canPlaceRoad } from '../shared/placementRules.js';
import { presets } from '../frontend/devScenarios.js';

function fresh(map = 'CLASSIC') {
    return engine.initializeGame(
        ['a', 'b', 'c'].map(playerId => ({ playerId, name: playerId })),
        { settings: { catan: { map, redTokensNotAdjacent: false } } }, { rng: () => 0 },
    );
}

function rejectUnchanged(state, type, payload, error) {
    const before = structuredClone(state);
    expect(engine.processAction(state, 'a', { type, payload })).toEqual({ error });
    expect(state).toEqual(before);
}

describe('Catan placement input validation', () => {
    it.each(['CLASSIC', 'FOG_ISLAND', 'MALAYSIA', 'POND'])('keeps %s setup and free-road bots compatible with placement validation', map => {
        const state = fresh(map);
        while ([PHASES.SETUP_ROUND_1, PHASES.SETUP_ROUND_2].includes(state.phase)) {
            const id = state.players[state.currentPlayerIndex].id;
            const action = presets.setup['first-legal'](state, id);
            expect(action).not.toBeNull();
            expect(engine.processAction(state, id, action).success).toBe(true);
        }
        state.phase = PHASES.ROAD_BUILDING;
        state.phaseStack = [PHASES.MAIN_PHASE];
        state.pendingRoadBuilding = { roadsLeft: 2, roadsTotal: 2 };
        for (let i = 0; i < 2; i++) {
            const id = state.players[state.currentPlayerIndex].id;
            const action = presets.turn.minimal(state, id);
            expect(action?.type).toBe(ACTIONS.BUILD_ROAD);
            expect(engine.processAction(state, id, action).success).toBe(true);
        }
        expect(state.phase).toBe(PHASES.MAIN_PHASE);
    });

    const placements = [
        [ACTIONS.PLACE_SETTLEMENT, PHASES.SETUP_ROUND_1, 'vertex', ERRORS.INVALID_SETTLEMENT_SPOT],
        [ACTIONS.PLACE_ROAD, PHASES.SETUP_ROUND_1, 'edge', ERRORS.INVALID_ROAD_SPOT],
        [ACTIONS.BUILD_SETTLEMENT, PHASES.MAIN_PHASE, 'vertex', ERRORS.INVALID_SETTLEMENT_SPOT],
        [ACTIONS.BUILD_CITY, PHASES.MAIN_PHASE, 'vertex', ERRORS.INVALID_CITY_SPOT],
        [ACTIONS.BUILD_ROAD, PHASES.MAIN_PHASE, 'edge', ERRORS.INVALID_ROAD_SPOT],
        [ACTIONS.BUILD_ROAD, PHASES.ROAD_BUILDING, 'edge', ERRORS.INVALID_ROAD_SPOT],
    ];

    it.each(placements)('%s in %s rejects malformed coordinates/indexes before mutation', (type, phase, field, error) => {
        const state = fresh();
        state.phase = phase;
        const player = state.players[0];
        for (const key of Object.keys(player.resources)) player.resources[key] = 8;
        state.settlements = [{ q: 0, r: 0, vertex: 0, color: player.color }];
        if (type === ACTIONS.PLACE_ROAD) state.pendingSetupRoad = state.settlements[0];
        if (phase === PHASES.ROAD_BUILDING) state.pendingRoadBuilding = { roadsLeft: 2, roadsTotal: 2 };
        for (const key of ['q', 'r', field]) {
            for (const value of [null, '0', [], {}, 0.5, NaN, Infinity, Number.MAX_SAFE_INTEGER + 1]) {
                rejectUnchanged(state, type, { q: 0, r: 0, [field]: 0, [key]: value }, error);
            }
        }
        for (const value of [-1, 6]) {
            rejectUnchanged(state, type, { q: 0, r: 0, [field]: value }, error);
        }
    });

    it('rejects an off-board setup settlement without awarding points or advancing setup', () => {
        rejectUnchanged(fresh(), ACTIONS.PLACE_SETTLEMENT,
            { q: 1000, r: 1000, vertex: 0 }, ERRORS.INVALID_SETTLEMENT_SPOT);
    });

    it.each([PHASES.SETUP_ROUND_1, PHASES.MAIN_PHASE, PHASES.ROAD_BUILDING])(
        'rejects an ocean edge connected to a valid coastal settlement in %s', phase => {
            const state = fresh();
            state.phase = phase;
            const settlement = { q: -2, r: 0, vertex: 4, color: 'red' };
            state.settlements = [settlement];
            state.players[0].resources.BRICK = 1;
            state.pendingSetupRoad = settlement;
            state.players[0].resources.WOOD = 1;
            state.pendingRoadBuilding = { roadsLeft: 2, roadsTotal: 2 };
            rejectUnchanged(state, phase === PHASES.SETUP_ROUND_1 ? ACTIONS.PLACE_ROAD : ACTIONS.BUILD_ROAD,
                { q: -3, r: 0, edge: 2 }, ERRORS.INVALID_ROAD_SPOT);
        },
    );

    it.each(['CLASSIC', 'FOG_ISLAND', 'MALAYSIA', 'POND'])('accepts actual %s setup and equivalent coastal coordinates', map => {
        const state = fresh(map);
        expect(state.settings.map).toBe(map);
        const vertex = allLandVertices(state.map).find(v =>
            canPlaceSettlement(state, 'red', v.q, v.r, v.vertex, { ignoreRoadRule: true }));
        expect(vertex).toBeDefined();
        expect(engine.processAction(state, 'a', { type: ACTIONS.PLACE_SETTLEMENT, payload: vertex }).success).toBe(true);
        const edge = allLandEdges(state.map).find(e =>
            canPlaceSetupRoad(state, 'red', e.q, e.r, e.edge, state.pendingSetupRoad));
        expect(edge).toBeDefined();
        expect(engine.processAction(state, 'a', { type: ACTIONS.PLACE_ROAD, payload: edge }).success).toBe(true);

        // Use canonical land keys as the oracle, independently of the predicates.
        const empty = fresh(map);
        empty.phase = PHASES.MAIN_PHASE;
        const vertices = new Map(allLandVertices(empty.map).map(v => [v.key, v]));
        const edges = new Map(allLandEdges(empty.map).map(e => [e.key, e]));
        let checked = 0;
        for (const h of empty.map) for (let i = 0; i < 6; i++) {
            const canonical = vertices.get(vertexKey(h.q, h.r, i));
            expect(canPlaceSettlement(empty, 'red', h.q, h.r, i, { ignoreRoadRule: true }))
                .toBe(canPlaceSettlement(empty, 'red', canonical.q, canonical.r, canonical.vertex, { ignoreRoadRule: true }));
            const canonicalEdge = edges.get(edgeKey(h.q, h.r, i));
            const [cq, cr, ce] = canonicalEdge.key.split(',').map(Number);
            empty.settlements = [{ q: h.q, r: h.r, vertex: i, color: 'red' }];
            expect(canPlaceRoad(empty, 'red', cq, cr, ce))
                .toBe(canPlaceRoad(empty, 'red', h.q, h.r, i));
            if (!empty.map.some(t => t.q === cq && t.r === cr) && canPlaceRoad(empty, 'red', cq, cr, ce)) checked++;
            empty.settlements = [];
        }
        expect(checked).toBeGreaterThan(0);
    });
});
