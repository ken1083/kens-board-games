// ─────────────────────────────────────────────────────────────────────────
// Catan · placement validation (pure JS, no React)
// ─────────────────────────────────────────────────────────────────────────
// Pure predicates that take a normalized gameState slice
//   { settlements: [{q,r,vertex,color}], cities: [...], roads: [{q,r,edge,color}] }
// and return true/false for "can <color> place this piece here?".
//
// Used by:
//   - the backend engine to authoritatively validate actions
//   - the frontend to highlight legal placement spots during build mode
// Both must agree, so this file is the single source of truth.

import {
    vertexKey, edgeKey,
    adjacentVertices, verticesOfEdge,
} from './hexGeometry.js';

// ─── Lookup helpers ──────────────────────────────────────────────────────

function buildingVertexKeys(state) {
    const keys = new Set();
    for (const b of state.settlements) keys.add(vertexKey(b.q, b.r, b.vertex));
    for (const b of state.cities)      keys.add(vertexKey(b.q, b.r, b.vertex));
    return keys;
}

function occupiedEdgeKeys(state) {
    const keys = new Set();
    for (const r of state.roads) keys.add(edgeKey(r.q, r.r, r.edge));
    return keys;
}

/** Returns {type: 'settlement'|'city', color} if anything sits on this vertex, else null. */
export function getVertexOwner(state, q, r, v) {
    const key = vertexKey(q, r, v);
    for (const s of state.settlements) {
        if (vertexKey(s.q, s.r, s.vertex) === key) return { type: 'settlement', color: s.color };
    }
    for (const c of state.cities) {
        if (vertexKey(c.q, c.r, c.vertex) === key) return { type: 'city', color: c.color };
    }
    return null;
}

// ─── Placement predicates ────────────────────────────────────────────────

/**
 * A settlement spot is valid if:
 *   1. no existing building on that vertex,
 *   2. distance rule: no building on any adjacent vertex,
 *   3. (unless ignoreRoadRule) one of the player's roads ends at this vertex.
 *
 * Setup placement passes ignoreRoadRule: true — roads come AFTER the settlement
 * in the setup turn order.
 */
export function canPlaceSettlement(state, color, q, r, v, { ignoreRoadRule = false } = {}) {
    const buildings = buildingVertexKeys(state);
    const thisKey = vertexKey(q, r, v);
    if (buildings.has(thisKey)) return false;

    // distance rule
    for (const a of adjacentVertices(q, r, v)) {
        if (buildings.has(vertexKey(a.q, a.r, a.vertex))) return false;
    }
    if (ignoreRoadRule) return true;

    // Road connectivity — at least one of the player's roads ends at this
    // vertex. A vertex has 3 incident edges, but `edgesAtVertex` only returns
    // the 2 that live on hex (q,r); the 3rd is on a neighbor hex. So instead
    // of building a same-hex incident-edge set, walk every road and compare
    // its endpoints to this vertex via canonical key — same pattern as
    // canPlaceRoad. Mismatched hex-reps would otherwise reject ~1/3 of valid
    // settlement spots.
    const thisVertexKey = vertexKey(q, r, v);
    return state.roads.some(rd => {
        if (rd.color !== color) return false;
        const [v1, v2] = verticesOfEdge(rd.q, rd.r, rd.edge);
        return vertexKey(v1.q, v1.r, v1.vertex) === thisVertexKey
            || vertexKey(v2.q, v2.r, v2.vertex) === thisVertexKey;
    });
}

/** City upgrade: must be on top of a settlement of the same color. */
export function canPlaceCity(state, color, q, r, v) {
    const owner = getVertexOwner(state, q, r, v);
    return owner?.type === 'settlement' && owner.color === color;
}

/**
 * Road valid if:
 *   1. edge not already occupied,
 *   2. at least one endpoint either:
 *        - has the player's own building, OR
 *        - has the player's own road touching, AND the vertex isn't blocked
 *          by an opponent building (you cannot extend a road through an
 *          opponent's settlement/city).
 */
export function canPlaceRoad(state, color, q, r, e) {
    const occupied = occupiedEdgeKeys(state);
    const thisKey = edgeKey(q, r, e);
    if (occupied.has(thisKey)) return false;

    for (const ep of verticesOfEdge(q, r, e)) {
        const owner = getVertexOwner(state, ep.q, ep.r, ep.vertex);
        if (owner && owner.color === color) return true;          // own building
        if (owner && owner.color !== color) continue;             // blocked by opponent

        // no building → see if any of player's roads ends at this vertex
        const epKey = vertexKey(ep.q, ep.r, ep.vertex);
        const touches = state.roads.some(rd => {
            if (rd.color !== color) return false;
            const [v1, v2] = verticesOfEdge(rd.q, rd.r, rd.edge);
            return vertexKey(v1.q, v1.r, v1.vertex) === epKey
                || vertexKey(v2.q, v2.r, v2.vertex) === epKey;
        });
        if (touches) return true;
    }
    return false;
}

/**
 * Setup-round road: must touch the just-placed settlement at (sq, sr, sv),
 * not any earlier road. The placement-order rule is enforced here, not in
 * canPlaceRoad (which is for the main phase).
 */
export function canPlaceSetupRoad(state, color, q, r, e, justPlacedSettlement) {
    const occupied = occupiedEdgeKeys(state);
    if (occupied.has(edgeKey(q, r, e))) return false;

    const settlementKey = vertexKey(
        justPlacedSettlement.q,
        justPlacedSettlement.r,
        justPlacedSettlement.vertex
    );
    return verticesOfEdge(q, r, e).some(
        ep => vertexKey(ep.q, ep.r, ep.vertex) === settlementKey
    );
}
