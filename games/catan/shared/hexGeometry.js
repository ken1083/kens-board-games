// ─────────────────────────────────────────────────────────────────────────
// Catan · hex geometry (pure JS, no React)
// ─────────────────────────────────────────────────────────────────────────
// Pointy-top axial coordinates (q, r). Each hex has 6 vertices and 6 edges
// indexed 0–5 clockwise from the top:
//
//          0 (top)
//        ╱   ╲
//    edge 5   edge 0
//      ╱       ╲
//     5         1
//     │         │
//    edge 4   edge 1
//     │         │
//     4         2
//      ╲       ╱
//    edge 3   edge 2
//        ╲   ╱
//          3 (bottom)
//
// A vertex is shared by up to 3 hexes; an edge is shared by up to 2 hexes.
// We canonicalize by enumerating all (q, r, idx) tuples that point to the
// same vertex / edge, sorting lexicographically, and taking the smallest.
// Integer-only, no floating point.

// Vertex i of hex (q, r) is also vertex VERTEX_REMAP[i][k] of the hex at
// offset VERTEX_HEX_NEIGHBORS[i][k] — for k = 0, 1.
const VERTEX_HEX_NEIGHBORS = {
    0: [{ dq:  0, dr: -1 }, { dq:  1, dr: -1 }],   // top
    1: [{ dq:  1, dr: -1 }, { dq:  1, dr:  0 }],   // upper-right
    2: [{ dq:  1, dr:  0 }, { dq:  0, dr:  1 }],   // lower-right
    3: [{ dq:  0, dr:  1 }, { dq: -1, dr:  1 }],   // bottom
    4: [{ dq: -1, dr:  1 }, { dq: -1, dr:  0 }],   // lower-left
    5: [{ dq: -1, dr:  0 }, { dq:  0, dr: -1 }],   // upper-left
};
const VERTEX_REMAP = {
    0: [2, 4],
    1: [3, 5],
    2: [4, 0],
    3: [5, 1],
    4: [0, 2],
    5: [1, 3],
};

// Edge i of hex (q, r) is also edge (i+3)%6 of the hex at this offset.
const EDGE_HEX_NEIGHBOR = {
    0: { dq:  1, dr: -1 },   // top-right
    1: { dq:  1, dr:  0 },   // right
    2: { dq:  0, dr:  1 },   // bottom-right
    3: { dq: -1, dr:  1 },   // bottom-left
    4: { dq: -1, dr:  0 },   // left
    5: { dq:  0, dr: -1 },   // top-left
};

/** Canonical string key for a vertex — same key for all 3 (q, r, v) representations. */
export function vertexKey(q, r, v) {
    const cands = [[q, r, v]];
    const ns = VERTEX_HEX_NEIGHBORS[v];
    const rs = VERTEX_REMAP[v];
    cands.push([q + ns[0].dq, r + ns[0].dr, rs[0]]);
    cands.push([q + ns[1].dq, r + ns[1].dr, rs[1]]);
    cands.sort((a, b) => a[0] - b[0] || a[1] - b[1] || a[2] - b[2]);
    return `${cands[0][0]},${cands[0][1]},${cands[0][2]}`;
}

/** Canonical string key for an edge — same key for both (q, r, e) representations. */
export function edgeKey(q, r, e) {
    const n = EDGE_HEX_NEIGHBOR[e];
    const a = [q, r, e];
    const b = [q + n.dq, r + n.dr, (e + 3) % 6];
    const [k] = [a, b].sort((x, y) => x[0] - y[0] || x[1] - y[1] || x[2] - y[2]);
    return `${k[0]},${k[1]},${k[2]}`;
}

/** The 3 vertices reachable from (q, r, v) by traversing one edge. */
export function adjacentVertices(q, r, v) {
    const reps = [[q, r, v]];
    VERTEX_HEX_NEIGHBORS[v].forEach((n, i) => {
        reps.push([q + n.dq, r + n.dr, VERTEX_REMAP[v][i]]);
    });
    const selfKey = vertexKey(q, r, v);
    const seen = new Map();
    for (const [hq, hr, hv] of reps) {
        const e1 = (hv + 5) % 6;
        const e2 = hv;
        const cand = [
            { q: hq, r: hr, vertex: e1 },
            { q: hq, r: hr, vertex: (e2 + 1) % 6 },
        ];
        for (const c of cand) {
            const k = vertexKey(c.q, c.r, c.vertex);
            if (k === selfKey) continue;
            if (!seen.has(k)) seen.set(k, c);
        }
    }
    return [...seen.values()];
}

/** The 2 edges incident to vertex (q, r, v) on the same hex. */
export function edgesAtVertex(q, r, v) {
    return [
        { q, r, edge: (v + 5) % 6 },
        { q, r, edge: v },
    ];
}

/** The 2 vertices at the endpoints of edge (q, r, e) on the same hex. */
export function verticesOfEdge(q, r, e) {
    return [
        { q, r, vertex: e },
        { q, r, vertex: (e + 1) % 6 },
    ];
}

/** The (up to 3) hexes incident to vertex (q, r, v). Always includes (q, r) itself. */
export function hexesAtVertex(q, r, v) {
    const out = [{ q, r }];
    for (const n of VERTEX_HEX_NEIGHBORS[v]) {
        out.push({ q: q + n.dq, r: r + n.dr });
    }
    return out;
}

/**
 * The 2 hexes incident to edge (q, r, e): (q, r) itself and the hex across
 * the edge. Used by Fog Island placement rules to reject roads that would
 * sit on a fog-bordering edge.
 */
export function hexesAtEdge(q, r, e) {
    const n = EDGE_HEX_NEIGHBOR[e];
    return [{ q, r }, { q: q + n.dq, r: r + n.dr }];
}

/** Enumerate every distinct vertex touched by the given land hexes. */
export function allLandVertices(landMap) {
    const seen = new Set();
    const out = [];
    for (const h of landMap) {
        for (let v = 0; v < 6; v++) {
            const k = vertexKey(h.q, h.r, v);
            if (seen.has(k)) continue;
            seen.add(k);
            out.push({ q: h.q, r: h.r, vertex: v, key: k });
        }
    }
    return out;
}

/** Enumerate every distinct edge touched by the given land hexes. */
export function allLandEdges(landMap) {
    const seen = new Set();
    const out = [];
    for (const h of landMap) {
        for (let e = 0; e < 6; e++) {
            const k = edgeKey(h.q, h.r, e);
            if (seen.has(k)) continue;
            seen.add(k);
            out.push({ q: h.q, r: h.r, edge: e, key: k });
        }
    }
    return out;
}
