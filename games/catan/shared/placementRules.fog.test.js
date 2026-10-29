// ─────────────────────────────────────────────────────────────────────────
// Catan · Fog Island placement restrictions
// ─────────────────────────────────────────────────────────────────────────
// Fog tiles are sealed off until a road reveals them:
//   • A settlement vertex may not touch any FOG hex.
//   • A road edge may not lie on the boundary of a FOG hex (both incident
//     hexes are checked).
//   • A road MAY still touch fog via an endpoint vertex (the third hex at the
//     corner) — that's the reveal trigger, and must stay legal.
// All of these no-op on Classic boards (no FOG tiles → empty fog set).

import { describe, it, expect } from 'vitest';
import { canPlaceSettlement, canPlaceRoad, canPlaceSetupRoad } from './placementRules.js';
import { TERRAINS, PHASES } from './constants.js';
import { hexesAtVertex, hexesAtEdge, verticesOfEdge } from './hexGeometry.js';

// Include the visible tile used by the legal placements as well as its fog neighbor.
const FOG_AT_1_0 = { settlements: [], cities: [], roads: [], map: [
    { q: 1, r: 0, terrain: TERRAINS.FOG },
    { q: 2, r: 0, terrain: TERRAINS.HILLS },
] };

describe('Fog Island placement · settlements', () => {
    it('rejects a settlement on a vertex that touches a FOG hex', () => {
        // Vertex 5 of (2, 0) is incident to (2,0), (1,0), (2,-1) → touches fog.
        expect(hexesAtVertex(2, 0, 5).some(h => h.q === 1 && h.r === 0)).toBe(true);
        expect(canPlaceSettlement(FOG_AT_1_0, 'red', 2, 0, 5, { ignoreRoadRule: true })).toBe(false);
    });

    it('allows a settlement on a vertex that does NOT touch fog', () => {
        // Vertex 1 of (2, 0) is incident to (2,0), (3,-1), (3,0) → no fog.
        expect(hexesAtVertex(2, 0, 1).some(h => h.q === 1 && h.r === 0)).toBe(false);
        expect(canPlaceSettlement(FOG_AT_1_0, 'red', 2, 0, 1, { ignoreRoadRule: true })).toBe(true);
    });

    it('does not restrict settlements on a Classic board (no fog set)', () => {
        const classic = { settlements: [], cities: [], roads: [], map: [{ q: 2, r: 0, terrain: TERRAINS.HILLS }] };
        expect(canPlaceSettlement(classic, 'red', 2, 0, 5, { ignoreRoadRule: true })).toBe(true);
    });
});

describe('Fog Island placement · roads', () => {
    it('rejects a road whose edge borders a FOG hex', () => {
        // Edge 4 of (2, 0) is incident to (2,0) and (1,0) → borders fog.
        expect(hexesAtEdge(2, 0, 4).some(h => h.q === 1 && h.r === 0)).toBe(true);
        // Even with a connecting building, the fog-edge rule rejects first.
        const state = {
            ...FOG_AT_1_0,
            settlements: [{ q: 2, r: 0, vertex: 0, color: 'red' }],
        };
        expect(canPlaceRoad(state, 'red', 2, 0, 4)).toBe(false);
    });

    it('allows a road whose edge does not border fog but whose vertex touches fog (the reveal trigger)', () => {
        // Edge 5 of (2, 0) is incident to (2,0) and (2,-1) → no fog border.
        expect(hexesAtEdge(2, 0, 5).some(h => h.q === 1 && h.r === 0)).toBe(false);
        // But an endpoint of edge 5 (vertex 5) touches fog (1, 0).
        const ends = verticesOfEdge(2, 0, 5);
        expect(ends.some(e => hexesAtVertex(e.q, e.r, e.vertex).some(h => h.q === 1 && h.r === 0))).toBe(true);
        // Connectivity: a same-color settlement at (2, 0, 0) (an endpoint of edge 5).
        const state = {
            ...FOG_AT_1_0,
            settlements: [{ q: 2, r: 0, vertex: 0, color: 'red' }],
        };
        expect(canPlaceRoad(state, 'red', 2, 0, 5)).toBe(true);
    });

    it('applies the same fog-edge rule to setup roads', () => {
        const justPlaced = { q: 2, r: 0, vertex: 5 };
        // Setup road on edge 4 of (2,0) borders fog → rejected even though it
        // touches the just-placed settlement.
        expect(canPlaceSetupRoad(FOG_AT_1_0, 'red', 2, 0, 4, justPlaced)).toBe(false);
    });
});

describe('Fog Island placement · setup wasFog rule', () => {
    // Tile at (1, 0) is no longer FOG (it was revealed to HILLS) but still
    // carries wasFog: true so setup placement around it stays blocked.
    const REVEALED_AT_1_0 = {
        settlements: [], cities: [], roads: [],
        map: [{ q: 1, r: 0, terrain: TERRAINS.HILLS, number: 8, wasFog: true }],
    };

    it('rejects a setup settlement on a vertex touching a revealed-but-originally-fog tile', () => {
        const state = { ...REVEALED_AT_1_0, phase: PHASES.SETUP_ROUND_1 };
        expect(canPlaceSettlement(state, 'red', 2, 0, 5, { ignoreRoadRule: true })).toBe(false);
    });

    it('also rejects in SETUP_ROUND_2', () => {
        const state = { ...REVEALED_AT_1_0, phase: PHASES.SETUP_ROUND_2 };
        expect(canPlaceSettlement(state, 'red', 2, 0, 5, { ignoreRoadRule: true })).toBe(false);
    });

    it('allows the same vertex once setup is done (rule lapses in MAIN_PHASE)', () => {
        const state = { ...REVEALED_AT_1_0, phase: PHASES.MAIN_PHASE };
        // ignoreRoadRule because we only care about the wasFog gate here.
        expect(canPlaceSettlement(state, 'red', 2, 0, 5, { ignoreRoadRule: true })).toBe(true);
    });

    it('no-op when wasFog is absent (Classic board)', () => {
        const classic = {
            settlements: [], cities: [], roads: [],
            map: [{ q: 1, r: 0, terrain: TERRAINS.HILLS, number: 8 }],
            phase: PHASES.SETUP_ROUND_1,
        };
        expect(canPlaceSettlement(classic, 'red', 2, 0, 5, { ignoreRoadRule: true })).toBe(true);
    });
});
