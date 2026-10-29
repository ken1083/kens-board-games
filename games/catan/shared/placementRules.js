// ─────────────────────────────────────────────────────────────────────────
// Catan · placement validation (pure JS, no React)
// ─────────────────────────────────────────────────────────────────────────
// Pure predicates that take a normalized gameState slice
//   { map: [{q,r,...}], settlements: [...], cities: [...], roads: [...] }
// and return true/false for "can <color> place this piece here?".
//
// Used by:
//   - the backend engine to authoritatively validate actions
//   - the frontend to highlight legal placement spots during build mode
// Both must agree, so this file is the single source of truth.

import {
    vertexKey, edgeKey,
    adjacentVertices, verticesOfEdge,
    hexesAtVertex, hexesAtEdge,
} from './hexGeometry.js';
import { TERRAINS, PHASES } from './constants.js';

// ─── Lookup helpers ──────────────────────────────────────────────────────

function validPosition(q, r, index) {
    return Number.isSafeInteger(q) && Number.isSafeInteger(r)
        && Number.isInteger(index) && index >= 0 && index < 6;
}

function touchesMap(state, hexes) {
    // Test the actual vertex/edge, so equivalent sea-side coastal coordinates work.
    return Array.isArray(state.map) && hexes.some(h =>
        state.map.some(tile => tile.q === h.q && tile.r === h.r));
}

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

/**
 * Set of "q,r" keys for every FOG tile in state.map. On Classic boards this
 * returns an empty set, so all fog-related checks no-op.
 */
function fogHexKeys(state) {
    const out = new Set();
    if (!state.map) return out;
    for (const t of state.map) {
        if (t.terrain === TERRAINS.FOG) out.add(`${t.q},${t.r}`);
    }
    return out;
}

/**
 * Set of "q,r" keys for every tile that was originally FOG (still set after
 * reveal). Used during setup to keep originally-fog vertices off-limits even
 * after a fog tile has been flipped — players shouldn't be able to race to
 * the inner island via reveal during setup placement.
 */
function originallyFogHexKeys(state) {
    const out = new Set();
    if (!state.map) return out;
    for (const t of state.map) {
        if (t.wasFog) out.add(`${t.q},${t.r}`);
    }
    return out;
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
    if (!validPosition(q, r, v) || !touchesMap(state, hexesAtVertex(q, r, v))) return false;
    const buildings = buildingVertexKeys(state);
    const thisKey = vertexKey(q, r, v);
    if (buildings.has(thisKey)) return false;

    // distance rule
    for (const a of adjacentVertices(q, r, v)) {
        if (buildings.has(vertexKey(a.q, a.r, a.vertex))) return false;
    }

    // Fog Island: a settlement vertex cannot touch any FOG hex — those tiles
    // are sealed off until a road reveals them. No-op on Classic boards.
    const fog = fogHexKeys(state);
    if (fog.size > 0) {
        for (const hex of hexesAtVertex(q, r, v)) {
            if (fog.has(`${hex.q},${hex.r}`)) return false;
        }
    }

    // Fog Island, setup phase only: also reject vertices touching tiles that
    // were originally fog but have since been revealed. Reveals during another
    // player's setup road shouldn't open up sealed-off territory for the next
    // setup settlement. The rule lapses once setup completes.
    if (state.phase === PHASES.SETUP_ROUND_1 || state.phase === PHASES.SETUP_ROUND_2) {
        const wasFog = originallyFogHexKeys(state);
        if (wasFog.size > 0) {
            for (const hex of hexesAtVertex(q, r, v)) {
                if (wasFog.has(`${hex.q},${hex.r}`)) return false;
            }
        }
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
    if (!validPosition(q, r, v) || !touchesMap(state, hexesAtVertex(q, r, v))) return false;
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
    if (!validPosition(q, r, e) || !touchesMap(state, hexesAtEdge(q, r, e))) return false;
    const occupied = occupiedEdgeKeys(state);
    const thisKey = edgeKey(q, r, e);
    if (occupied.has(thisKey)) return false;

    // Fog Island: a road edge cannot lie on the boundary of a FOG hex —
    // either of the two hexes incident to the edge being FOG rejects it.
    // The road may still TOUCH fog via an endpoint vertex (the third hex at
    // that corner), which is the trigger for the reveal mechanic.
    const fog = fogHexKeys(state);
    if (fog.size > 0) {
        for (const hex of hexesAtEdge(q, r, e)) {
            if (fog.has(`${hex.q},${hex.r}`)) return false;
        }
    }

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
    if (!validPosition(q, r, e) || !touchesMap(state, hexesAtEdge(q, r, e))) return false;
    const occupied = occupiedEdgeKeys(state);
    if (occupied.has(edgeKey(q, r, e))) return false;

    // Fog Island: same fog-edge restriction as canPlaceRoad.
    const fog = fogHexKeys(state);
    if (fog.size > 0) {
        for (const hex of hexesAtEdge(q, r, e)) {
            if (fog.has(`${hex.q},${hex.r}`)) return false;
        }
    }

    const settlementKey = vertexKey(
        justPlacedSettlement.q,
        justPlacedSettlement.r,
        justPlacedSettlement.vertex
    );
    return verticesOfEdge(q, r, e).some(
        ep => vertexKey(ep.q, ep.r, ep.vertex) === settlementKey
    );
}
