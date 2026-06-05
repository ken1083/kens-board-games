// ─────────────────────────────────────────────────────────────────────────
// Catan · map + port generator (pure JS, no React)
// ─────────────────────────────────────────────────────────────────────────
// Produces:
//   { map: [{ q, r, terrain, number }], ports: [{ q, r, edge, ratio, resource }],
//     robberHex: { q, r } }
//
// Land layout: the canonical 19-hex hexagon centered at (0,0), radius 2.
// Port slots: the 9 fixed outer-sea hex/edge pairs used by the standard board.
// Both are deterministic positions; only TERRAIN + NUMBER + PORT-KIND are shuffled.

import { TERRAINS, RESOURCES } from '../shared/constants.js';

// ─── Land hex slots (the 19-tile big hex) ────────────────────────────────

const LAND_COORDS = [];
for (let q = -2; q <= 2; q++) {
    for (let r = -2; r <= 2; r++) {
        const s = -q - r;
        if (s >= -2 && s <= 2) LAND_COORDS.push({ q, r });
    }
}

// ─── Port slots (9 fixed positions on the outer sea ring) ────────────────

// Official Catan port positions: 9 ports on the outer sea ring (radius 3),
// every other sea-hex going clockwise. `edge` is the side of the sea hex that
// faces the adjacent land hex — its two vertices are the dock mooring points.
const PORT_SLOTS = [
    { q:  1, r: -3, edge: 2 },   // N
    { q:  3, r: -3, edge: 3 },   // NE
    { q:  3, r: -1, edge: 4 },   // E
    { q:  2, r:  1, edge: 4 },   // SE
    { q:  0, r:  3, edge: 5 },   // S
    { q: -2, r:  3, edge: 0 },   // SSW (one corner right of the prior -2,3 slot)
    { q: -3, r:  2, edge: 0 },   // SW
    { q: -3, r:  0, edge: 1 },   // W
    { q: -1, r: -2, edge: 2 },   // NW
];

// ─── Tile + token + port distributions ───────────────────────────────────

const TERRAIN_BAG = [
    ...Array(4).fill(TERRAINS.FOREST),
    ...Array(4).fill(TERRAINS.PASTURE),
    ...Array(4).fill(TERRAINS.FIELDS),
    ...Array(3).fill(TERRAINS.HILLS),
    ...Array(3).fill(TERRAINS.MOUNTAINS),
    ...Array(1).fill(TERRAINS.DESERT),
];

const NUMBER_BAG = [2, 3, 3, 4, 4, 5, 5, 6, 6, 8, 8, 9, 9, 10, 10, 11, 11, 12];

const PORT_BAG = [
    { ratio: '3:1', resource: null },
    { ratio: '3:1', resource: null },
    { ratio: '3:1', resource: null },
    { ratio: '3:1', resource: null },
    { ratio: '2:1', resource: RESOURCES.WOOD },
    { ratio: '2:1', resource: RESOURCES.BRICK },
    { ratio: '2:1', resource: RESOURCES.SHEEP },
    { ratio: '2:1', resource: RESOURCES.WHEAT },
    { ratio: '2:1', resource: RESOURCES.ORE },
];

// ─── Helpers ─────────────────────────────────────────────────────────────

function shuffle(arr, rng = Math.random) {
    const a = arr.slice();
    for (let i = a.length - 1; i > 0; i--) {
        const j = Math.floor(rng() * (i + 1));
        [a[i], a[j]] = [a[j], a[i]];
    }
    return a;
}

const HEX_NEIGHBOR_OFFSETS = [
    { dq: 1, dr: 0 },
    { dq: 1, dr: -1 },
    { dq: 0, dr: -1 },
    { dq: -1, dr: 0 },
    { dq: -1, dr: 1 },
    { dq: 0, dr: 1 },
];

function hexNeighbors(q, r) {
    return HEX_NEIGHBOR_OFFSETS.map(({ dq, dr }) => ({ q: q + dq, r: r + dr }));
}

function isRed(num) {
    return num === 6 || num === 8;
}

/** True iff no two red-number tokens (6 / 8) share a hex edge. */
function redTokensValid(hexes) {
    const byKey = new Map();
    for (const h of hexes) byKey.set(`${h.q},${h.r}`, h);
    for (const h of hexes) {
        if (!isRed(h.number)) continue;
        for (const n of hexNeighbors(h.q, h.r)) {
            const nb = byKey.get(`${n.q},${n.r}`);
            if (nb && isRed(nb.number)) return false;
        }
    }
    return true;
}

// ─── Main entrypoint ─────────────────────────────────────────────────────

/**
 * Generate a fresh randomized Catan board.
 *
 * @param {object} [opts]
 * @param {boolean} [opts.redTokensNotAdjacent=true]  6/8 must not be adjacent (official 5th ed.)
 * @param {number}  [opts.maxAttempts=200]            Safety bound on reshuffle loop.
 * @returns {{ map: Array, ports: Array, robberHex: {q:number, r:number} }}
 */
export function generateBoard({ redTokensNotAdjacent = true, maxAttempts = 200, rng = Math.random } = {}) {
    let map;
    for (let attempt = 0; attempt < maxAttempts; attempt++) {
        const terrains = shuffle(TERRAIN_BAG, rng);
        const numbers = shuffle(NUMBER_BAG, rng);
        const tokens = numbers.slice();   // pop from this stack as we walk land coords
        map = LAND_COORDS.map((c, i) => {
            const terrain = terrains[i];
            const number = terrain === TERRAINS.DESERT ? null : tokens.pop();
            return { q: c.q, r: c.r, terrain, number };
        });
        if (!redTokensNotAdjacent || redTokensValid(map)) break;
    }

    const portKinds = shuffle(PORT_BAG, rng);
    const ports = PORT_SLOTS.map((slot, i) => ({
        ...slot,
        ratio: portKinds[i].ratio,
        resource: portKinds[i].resource,
    }));

    const desert = map.find(h => h.terrain === TERRAINS.DESERT);
    const robberHex = desert ? { q: desert.q, r: desert.r } : { q: 0, r: 0 };

    return { map, ports, robberHex };
}
