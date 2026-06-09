// ─────────────────────────────────────────────────────────────────────────
// Catan · map + port generator (pure JS, no React)
// ─────────────────────────────────────────────────────────────────────────
// Produces:
//   { map: [{ q, r, terrain, number, hiddenTerrain?, hiddenNumber? }],
//     ports: [{ q, r, edge, ratio, resource }],
//     robberHex: { q, r } }
//
// Two layouts are supported via `variant`:
//   • CLASSIC      — the canonical 19-hex hexagon centered at (0,0), radius 2.
//   • FOG_ISLAND   — a 31-hex shape (radius 3 minus the 6 corners). The 7
//                    central hexes (origin + its 6 neighbors) start covered
//                    as FOG; exactly one of them hides GOLD. Each fog tile
//                    carries `hiddenTerrain` / `hiddenNumber` so the engine
//                    can reveal it later — these are stripped by
//                    GameDispatcher.getStateForPlayer before broadcast.
// Both layouts use deterministic land slots; only TERRAIN + NUMBER + PORT-KIND
// are shuffled.

import { TERRAINS, RESOURCES, MAPS } from '../shared/constants.js';

// ─── Land hex slots ──────────────────────────────────────────────────────

// CLASSIC: radius-2 hex (19 tiles).
const CLASSIC_LAND_COORDS = [];
for (let q = -2; q <= 2; q++) {
    for (let r = -2; r <= 2; r++) {
        const s = -q - r;
        if (s >= -2 && s <= 2) CLASSIC_LAND_COORDS.push({ q, r });
    }
}

// FOG_ISLAND: radius-3 hex minus the 6 corner tiles (31 tiles).
const FOG_ISLAND_LAND_COORDS = [];
const FOG_CORNERS = new Set([
    '0,-3', '3,-3', '3,0', '0,3', '-3,3', '-3,0',
]);
for (let q = -3; q <= 3; q++) {
    for (let r = -3; r <= 3; r++) {
        const s = -q - r;
        if (s < -3 || s > 3) continue;
        if (FOG_CORNERS.has(`${q},${r}`)) continue;
        FOG_ISLAND_LAND_COORDS.push({ q, r });
    }
}

// The 7 inner hexes that start covered by FOG: the origin and its 6 neighbors.
const FOG_INNER_COORDS = [
    { q:  0, r:  0 },
    { q:  1, r:  0 },
    { q:  1, r: -1 },
    { q:  0, r: -1 },
    { q: -1, r:  0 },
    { q: -1, r:  1 },
    { q:  0, r:  1 },
];
const FOG_INNER_KEYS = new Set(FOG_INNER_COORDS.map(c => `${c.q},${c.r}`));

// ─── Port slots (9 fixed positions on the outer sea ring) ────────────────

// Official Catan port positions: 9 ports on the outer sea ring (radius 3),
// every other sea-hex going clockwise. `edge` is the side of the sea hex that
// faces the adjacent land hex — its two vertices are the dock mooring points.
const CLASSIC_PORT_SLOTS = [
    { q:  1, r: -3, edge: 2 },   // N
    { q:  3, r: -3, edge: 3 },   // NE
    { q:  3, r: -1, edge: 4 },   // E
    { q:  2, r:  1, edge: 4 },   // SE
    { q:  0, r:  3, edge: 5 },   // S
    { q: -2, r:  3, edge: 0 },   // SSW
    { q: -3, r:  2, edge: 0 },   // SW
    { q: -3, r:  0, edge: 1 },   // W
    { q: -1, r: -2, edge: 2 },   // NW
];

// Fog Island ports — 6 slots at the 6 removed corners of the radius-3 hex.
// Each notch is a convenient sea cell with 3 adjacent land tiles; the
// chosen `edge` faces the rim land hex closest to the board's center, so
// every dock points inward.
//
//   slot                    →  faces land
//   (0,-3) edge 2 (TL)      →  (0, -2)
//   (3,-3) edge 3 (TR)      →  (2, -2)
//   (3, 0) edge 4 (MR)      →  (2,  0)
//   (0, 3) edge 5 (BR)      →  (0,  2)
//   (-3,3) edge 0 (BL)      →  (-2, 2)
//   (-3,0) edge 1 (ML)      →  (-2, 0)
const FOG_ISLAND_PORT_SLOTS = [
    { q:  0, r: -3, edge: 2 },   // TL
    { q:  3, r: -3, edge: 3 },   // TR
    { q:  3, r:  0, edge: 4 },   // MR
    { q:  0, r:  3, edge: 5 },   // BR
    { q: -3, r:  3, edge: 0 },   // BL
    { q: -3, r:  0, edge: 1 },   // ML
];

// Fog Island port bag: at most one 2:1 per resource (each 2:1 appears only
// once in the bag), padded with 3:1 slots. Shuffle and take the first 6 —
// expected mix runs ~3 of each, but specific shuffles can swing either way.
const FOG_ISLAND_PORT_BAG = [
    { ratio: '2:1', resource: RESOURCES.WOOD },
    { ratio: '2:1', resource: RESOURCES.BRICK },
    { ratio: '2:1', resource: RESOURCES.SHEEP },
    { ratio: '2:1', resource: RESOURCES.WHEAT },
    { ratio: '2:1', resource: RESOURCES.ORE },
    { ratio: '3:1', resource: null },
    { ratio: '3:1', resource: null },
    { ratio: '3:1', resource: null },
    { ratio: '3:1', resource: null },
];

// ─── Tile + token + port distributions ───────────────────────────────────

const CLASSIC_TERRAIN_BAG = [
    ...Array(4).fill(TERRAINS.FOREST),
    ...Array(4).fill(TERRAINS.PASTURE),
    ...Array(4).fill(TERRAINS.FIELDS),
    ...Array(3).fill(TERRAINS.HILLS),
    ...Array(3).fill(TERRAINS.MOUNTAINS),
    ...Array(1).fill(TERRAINS.DESERT),
];

const CLASSIC_NUMBER_BAG = [2, 3, 3, 4, 4, 5, 5, 6, 6, 8, 8, 9, 9, 10, 10, 11, 11, 12];

// Fog Island terrain distribution (31 tiles, per user spec):
//   7 forest, 7 hills, 5 pasture, 5 fields, 5 mountains, 1 desert, 1 gold.
const FOG_ISLAND_TERRAIN_BAG = [
    ...Array(7).fill(TERRAINS.FOREST),
    ...Array(7).fill(TERRAINS.HILLS),
    ...Array(5).fill(TERRAINS.PASTURE),
    ...Array(5).fill(TERRAINS.FIELDS),
    ...Array(5).fill(TERRAINS.MOUNTAINS),
    ...Array(1).fill(TERRAINS.DESERT),
    ...Array(1).fill(TERRAINS.GOLD),
];

// Fog Island has 30 producing tiles (31 − 1 desert). Designed distribution
// (per Phase-2 spec):
//   2×2, 3×3, 4×4, 5×3, 6×3, 8×3, 9×3, 10×4, 11×3, 12×2  → 30 tokens.
const FOG_ISLAND_NUMBER_BAG = [
    2, 2,
    3, 3, 3,
    4, 4, 4, 4,
    5, 5, 5,
    6, 6, 6,
    8, 8, 8,
    9, 9, 9,
    10, 10, 10, 10,
    11, 11, 11,
    12, 12,
];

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

/**
 * Adjacency rule for red number tokens (6 / 8) — no two reds share a hex edge.
 * Applies to BOTH visible and hidden (under-fog) numbers, since fog tiles will
 * eventually reveal and their real number then matters.
 */
function redTokensValid(hexes) {
    const byKey = new Map();
    for (const h of hexes) byKey.set(`${h.q},${h.r}`, h);
    for (const h of hexes) {
        const n = h.number ?? h.hiddenNumber;
        if (!isRed(n)) continue;
        for (const nb of hexNeighbors(h.q, h.r)) {
            const adj = byKey.get(`${nb.q},${nb.r}`);
            if (!adj) continue;
            const adjN = adj.number ?? adj.hiddenNumber;
            if (isRed(adjN)) return false;
        }
    }
    return true;
}

// ─── Classic generator ──────────────────────────────────────────────────

function generateClassic({ redTokensNotAdjacent, maxAttempts, rng }) {
    let map;
    for (let attempt = 0; attempt < maxAttempts; attempt++) {
        const terrains = shuffle(CLASSIC_TERRAIN_BAG, rng);
        const numbers = shuffle(CLASSIC_NUMBER_BAG, rng);
        const tokens = numbers.slice();
        map = CLASSIC_LAND_COORDS.map((c, i) => {
            const terrain = terrains[i];
            const number = terrain === TERRAINS.DESERT ? null : tokens.pop();
            return { q: c.q, r: c.r, terrain, number };
        });
        if (!redTokensNotAdjacent || redTokensValid(map)) break;
    }

    const portKinds = shuffle(PORT_BAG, rng);
    const ports = CLASSIC_PORT_SLOTS.map((slot, i) => ({
        ...slot,
        ratio: portKinds[i].ratio,
        resource: portKinds[i].resource,
    }));

    const desert = map.find(h => h.terrain === TERRAINS.DESERT);
    const robberHex = desert ? { q: desert.q, r: desert.r } : { q: 0, r: 0 };

    return { map, ports, robberHex };
}

// ─── Fog Island generator ───────────────────────────────────────────────

function generateFogIsland({ redTokensNotAdjacent, maxAttempts, rng }) {
    let map;
    for (let attempt = 0; attempt < maxAttempts; attempt++) {
        // 1. Decide which 6 non-gold, non-desert terrains join GOLD under the
        //    fog. (Desert stays in the outer ring so the fog reveal always
        //    grants 1 resource and the robber's starting spot is visible.)
        const innerNonGold = shuffle(
            FOG_ISLAND_TERRAIN_BAG.filter(t => t !== TERRAINS.GOLD && t !== TERRAINS.DESERT),
            rng,
        ).slice(0, 6);
        const innerBag = shuffle([TERRAINS.GOLD, ...innerNonGold], rng);

        // 2. Remaining 24 tiles fill the outer ring (24 = 31 − 7 inner).
        //    Build it by subtracting `innerNonGold` from the full bag (minus gold).
        const outerBag = (() => {
            const out = FOG_ISLAND_TERRAIN_BAG
                .filter(t => t !== TERRAINS.GOLD)
                .slice();
            for (const t of innerNonGold) {
                const idx = out.indexOf(t);
                if (idx >= 0) out.splice(idx, 1);
            }
            return shuffle(out, rng);
        })();

        // 3. Reserve the gold tile's token. Gold ALWAYS sits on a red number
        //    (6 or 8) — half the time each. Remove that one token from the
        //    bag, then shuffle the remaining 29 across the other producing
        //    tiles.
        const goldToken = rng() < 0.5 ? 6 : 8;
        const remainingBag = FOG_ISLAND_NUMBER_BAG.slice();
        remainingBag.splice(remainingBag.indexOf(goldToken), 1);
        const numbers = shuffle(remainingBag, rng);

        const innerByCoord = new Map();
        FOG_INNER_COORDS.forEach((c, i) => {
            innerByCoord.set(`${c.q},${c.r}`, innerBag[i]);
        });

        let outerIdx = 0;
        map = FOG_ISLAND_LAND_COORDS.map(c => {
            const key = `${c.q},${c.r}`;
            const inner = FOG_INNER_KEYS.has(key);
            const terrain = inner ? innerByCoord.get(key) : outerBag[outerIdx++];
            if (inner) {
                // Fog tile: store the real terrain/number hidden; expose FOG.
                let hiddenNumber;
                if (terrain === TERRAINS.DESERT) hiddenNumber = null;
                else if (terrain === TERRAINS.GOLD) hiddenNumber = goldToken;
                else hiddenNumber = numbers.pop();
                return {
                    q: c.q, r: c.r,
                    terrain: TERRAINS.FOG,
                    number: null,
                    hiddenTerrain: terrain,
                    hiddenNumber,
                    // Persists past reveal so setup-phase settlement placement
                    // can still treat these vertices as off-limits.
                    wasFog: true,
                };
            }
            const number = terrain === TERRAINS.DESERT ? null : numbers.pop();
            return { q: c.q, r: c.r, terrain, number };
        });

        if (!redTokensNotAdjacent || redTokensValid(map)) break;
    }

    // Use the Fog Island-specific bag: ≤1 of each 2:1 resource, padded with
    // 3:1 fillers. Shuffle, take the first 6 to populate the port slots.
    const portKinds = shuffle(FOG_ISLAND_PORT_BAG, rng);
    const ports = FOG_ISLAND_PORT_SLOTS.map((slot, i) => ({
        ...slot,
        ratio: portKinds[i].ratio,
        resource: portKinds[i].resource,
    }));

    // Robber starts on the (visible) desert tile in the outer ring.
    const desert = map.find(h => h.terrain === TERRAINS.DESERT);
    const robberHex = desert ? { q: desert.q, r: desert.r } : { q: 0, r: 0 };

    return { map, ports, robberHex };
}

// ─── Main entrypoint ─────────────────────────────────────────────────────

/**
 * Generate a fresh randomized Catan board.
 *
 * @param {object} [opts]
 * @param {string}  [opts.variant=MAPS.CLASSIC]        MAPS.CLASSIC | MAPS.FOG_ISLAND
 * @param {boolean} [opts.redTokensNotAdjacent=true]   6/8 must not be adjacent
 * @param {number}  [opts.maxAttempts=200]             Safety bound on reshuffle loop
 * @param {() => number} [opts.rng]                    Injectable RNG (defaults to Math.random)
 * @returns {{ map: Array, ports: Array, robberHex: {q:number, r:number} }}
 */
export function generateBoard({
    variant = MAPS.CLASSIC,
    redTokensNotAdjacent = true,
    maxAttempts = 200,
    rng = Math.random,
} = {}) {
    if (variant === MAPS.FOG_ISLAND) {
        return generateFogIsland({ redTokensNotAdjacent, maxAttempts, rng });
    }
    return generateClassic({ redTokensNotAdjacent, maxAttempts, rng });
}

// Re-exports for tests.
export {
    CLASSIC_LAND_COORDS,
    FOG_ISLAND_LAND_COORDS,
    FOG_INNER_COORDS,
    FOG_INNER_KEYS,
};
