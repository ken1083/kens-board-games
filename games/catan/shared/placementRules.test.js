import { describe, it, expect } from 'vitest';
import { canPlaceSettlement } from './placementRules.js';
import { verticesOfEdge } from './hexGeometry.js';

// A vertex has 3 incident edges: 2 live on the hex (q, r) where we're querying
// the vertex, and 1 lives on a neighbor hex. If road-connectivity is checked
// only against the same-hex edges, settlements at the third-edge endpoint get
// rejected for ~1/3 of vertices — regression we hit in real play (the player
// could see they had a road touching the spot but the click didn't register).
describe('canPlaceSettlement — road connectivity across all 3 incident edges', () => {
    const emptyState = { settlements: [], cities: [], roads: [], map: [{ q: 0, r: 0 }] };

    it('accepts every endpoint of a road, regardless of which hex-rep we query', () => {
        // Take an arbitrary edge and verify both endpoints register as connected
        // when queried via the road's own hex (q, r).
        const road = { q: 0, r: 0, edge: 1, color: 'blue' };
        const state = { ...emptyState, roads: [road] };
        const [v1, v2] = verticesOfEdge(road.q, road.r, road.edge);

        expect(canPlaceSettlement(state, 'blue', v1.q, v1.r, v1.vertex)).toBe(true);
        expect(canPlaceSettlement(state, 'blue', v2.q, v2.r, v2.vertex)).toBe(true);
    });

    it('accepts the road endpoint even when the vertex is queried via a neighbor hex-rep (the "third edge" case)', () => {
        // Vertex 0 of hex (0, 0) is shared with (0, -1) [as vertex 2] and
        // (1, -1) [as vertex 4]. The 3 edges at this vertex are:
        //   - edge 5 of (0, 0)        ← on the queried hex
        //   - edge 0 of (0, 0)        ← on the queried hex
        //   - edge 1 of (0, -1)       ← on a neighbor hex (the "third edge")
        // Pre-fix, querying via (0, 0, 0) would miss a road on edge 1 of (0, -1).
        const thirdEdgeRoad = { q: 0, r: -1, edge: 1, color: 'blue' };
        const state = { ...emptyState, roads: [thirdEdgeRoad] };

        expect(canPlaceSettlement(state, 'blue', 0, 0, 0)).toBe(true);
        // And the same vertex queried via the other two hex reps should agree.
        expect(canPlaceSettlement(state, 'blue', 0, -1, 2)).toBe(true);
        expect(canPlaceSettlement(state, 'blue', 1, -1, 4)).toBe(true);
    });

    it('still rejects when no road of the player touches the vertex', () => {
        const otherRoad = { q: 5, r: 5, edge: 0, color: 'blue' };
        const state = { ...emptyState, roads: [otherRoad] };
        expect(canPlaceSettlement(state, 'blue', 0, 0, 0)).toBe(false);
    });

    it('rejects when the touching road is the opponent\'s color', () => {
        const enemyRoad = { q: 0, r: 0, edge: 0, color: 'red' };
        const state = { ...emptyState, roads: [enemyRoad] };
        expect(canPlaceSettlement(state, 'blue', 0, 0, 0)).toBe(false);
    });
});
