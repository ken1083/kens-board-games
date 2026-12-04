// ─────────────────────────────────────────────────────────────────────────
// Catan · Longest Road (Phase 6)
// ─────────────────────────────────────────────────────────────────────────
// Pure functions over gameState. Two entry points:
//
//   longestRoadFor(state, color)
//     → number — length of that player's longest unbroken chain.
//
//   updateLongestRoad(state)
//     → string[] — chat messages to emit. Mutates state.players[*].score and
//                  state.longestRoad.{holderId,length} according to award/transfer
//                  rules. Action finalization checks every player's victory.
//
// Award rule (5th-ed official + common interpretation):
//   • First player to reach length ≥ 5 gets the title (+2 VP).
//   • Another player must be STRICTLY longer to steal it (ties keep).
//   • If the holder's road drops below 5 OR a strict longer competitor appears
//     uniquely, the title transfers / removes accordingly.
//   • If multiple competitors tie at the new strict max, nobody gets it.
//
// Cut rule: an opponent's settlement / city sitting on a vertex of your road
// blocks DFS traversal through that vertex. Edges leading TO the blocked vertex
// still count; you just can't continue past it.

import { catanEntry } from '../shared/feedback.js';
import { vertexKey, edgeKey, verticesOfEdge } from '../shared/hexGeometry.js';

const LONGEST_ROAD_MIN = 5;
const LONGEST_ROAD_VP = 2;

/**
 * Longest unbroken chain length for `color`.
 * Treats roads as edges in a graph whose nodes are vertices; edges of color
 * `color` are traversable; opponent buildings on a vertex block traversal
 * through (but not arrival at) that vertex.
 */
export function longestRoadFor(state, color) {
    const myRoads = state.roads.filter(r => r.color === color);
    if (myRoads.length === 0) return 0;

    const blocked = new Set();
    for (const b of [...state.settlements, ...state.cities]) {
        if (b.color !== color) blocked.add(vertexKey(b.q, b.r, b.vertex));
    }

    // Normalize edges: each gets a canonical key + its two endpoint vertex keys.
    const edges = myRoads.map(r => {
        const [a, b] = verticesOfEdge(r.q, r.r, r.edge);
        return {
            key:  edgeKey(r.q, r.r, r.edge),
            ends: [vertexKey(a.q, a.r, a.vertex), vertexKey(b.q, b.r, b.vertex)],
        };
    });

    // Adjacency: vertexKey → list of edges incident there.
    const byVertex = new Map();
    for (const e of edges) {
        for (const v of e.ends) {
            if (!byVertex.has(v)) byVertex.set(v, []);
            byVertex.get(v).push(e);
        }
    }

    let best = 0;
    const dfs = (currentVertex, visited) => {
        if (visited.size > best) best = visited.size;
        if (blocked.has(currentVertex)) return;
        for (const e of byVertex.get(currentVertex) || []) {
            if (visited.has(e.key)) continue;
            visited.add(e.key);
            const next = e.ends[0] === currentVertex ? e.ends[1] : e.ends[0];
            dfs(next, visited);
            visited.delete(e.key);
        }
    };

    // Start the DFS from each endpoint of each edge. The endpoint itself may
    // be blocked — if so, we still seed `visited` with this edge and explore
    // from the OTHER end (handled naturally: dfs(start, ...) immediately
    // returns due to the blocked check after recording size=1).
    for (const e of edges) {
        for (const start of e.ends) {
            const visited = new Set([e.key]);
            const other = e.ends[0] === start ? e.ends[1] : e.ends[0];
            dfs(other, visited);
        }
    }
    return best;
}

/**
 * Recompute holder + lengths, transfer VP, return chat messages.
 * Pure on the algorithm; mutates `state.players[*].score` and
 * `state.longestRoad` only when the holder actually changes.
 */
export function updateLongestRoad(state) {
    const lengths = {};
    for (const p of state.players) {
        lengths[p.id] = longestRoadFor(state, p.color);
    }

    const oldHolder = state.longestRoad?.holderId ?? null;
    const max = Math.max(0, ...Object.values(lengths));

    let newHolder = null;
    if (max >= LONGEST_ROAD_MIN) {
        // Ties don't transfer: if old holder is still at the (possibly tied) max,
        // they keep it. Otherwise the new max must be uniquely held.
        if (oldHolder && lengths[oldHolder] === max) {
            newHolder = oldHolder;
        } else {
            const topIds = Object.entries(lengths)
                .filter(([, l]) => l === max)
                .map(([id]) => id);
            if (topIds.length === 1) newHolder = topIds[0];
        }
    }

    const newLen = newHolder ? lengths[newHolder] : 0;
    const messages = [];
    if (newHolder !== oldHolder) {
        if (oldHolder) {
            const p = state.players.find(pp => pp.id === oldHolder);
            if (p) p.score = Math.max(0, p.score - LONGEST_ROAD_VP);
        }
        if (newHolder) {
            const p = state.players.find(pp => pp.id === newHolder);
            if (p) {
                p.score += LONGEST_ROAD_VP;
                messages.push(catanEntry('longestRoad', { name: p.name, color: p.color, vp: LONGEST_ROAD_VP }, `{{road:${p.color}}} ${p.name} 获得最长路 (+${LONGEST_ROAD_VP} VP)`));
            }
        } else if (oldHolder) {
            const p = state.players.find(pp => pp.id === oldHolder);
            messages.push(catanEntry('longestRoadLost', { name: p?.name ?? null, color: p?.color ?? null }, `{{road${p?.color ? ':' + p.color : ''}}} ${p?.name ?? '上家'} 失去最长路`));
        }
    }
    state.longestRoad = { holderId: newHolder, length: newLen };
    return messages;
}
