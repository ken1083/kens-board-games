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
import pondMapDef from '../pond.mapdef.json' with { type: 'json' };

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

// ─── Malaysia land slots (44 tiles, hand-authored bitmap) ─────────────────
// Offset grid rows (1 = land). Converted to axial via q = col − ⌊row/2⌋,
// r = row, so the engine's hexToPx reproduces the drawn silhouette: a thin
// western "Peninsular" mass and an eastern "Borneo" blob, separated by the
// South China Sea. The two masses are intentionally UNCONNECTED — no bridge —
// so each is its own self-contained play area.
const MALAYSIA_BITMAP = [
    '11010000000110',
    '11110000001111',
    '01111000001111',
    '01110000011000',
    '00111000011100',
    '00111001111000',
    '00011001110000',
];
const MALAYSIA_LAND_COORDS = [];
MALAYSIA_BITMAP.forEach((row, r) => {
    for (let col = 0; col < row.length; col++) {
        if (row[col] === '1') MALAYSIA_LAND_COORDS.push({ q: col - Math.floor(r / 2), r });
    }
});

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

// Malaysia terrain + token distributions.
//
// 44 tiles = 40 base resources (8× each of 5) + 2 runtime bonus resources + 2
// deserts. The 2 deserts are placed ONE PER LAND MASS (see generateMalaysia),
// so neither Peninsular nor Borneo can end up with both. The 2 bonus tiles are
// two non-desert, non-duplicate terrains picked by shuffling the 5-item pool —
// so each game two resource types appear 9× and three appear 8×, the pair
// rotating per game for minor asymmetry without imbalance.
const MALAYSIA_RESOURCE_BASE = [
    ...Array(8).fill(TERRAINS.FOREST),
    ...Array(8).fill(TERRAINS.PASTURE),
    ...Array(8).fill(TERRAINS.FIELDS),
    ...Array(8).fill(TERRAINS.HILLS),
    ...Array(8).fill(TERRAINS.MOUNTAINS),
];

// Shuffled each generation; first two items become the bonus pair (guaranteed
// unique and non-desert because the pool only contains the 5 resource types).
const MALAYSIA_BONUS_TERRAIN_POOL = [
    TERRAINS.FOREST, TERRAINS.PASTURE, TERRAINS.FIELDS,
    TERRAINS.HILLS, TERRAINS.MOUNTAINS,
];

// 42 tokens for 42 producing tiles (44 − 2 desert).
// 2 and 12 boosted to 4× (normally very rare on Classic) so large-board rare
// rolls remain relevant. 4 and 10 get 5× as a mid-high sweet spot. 6 and 8
// stay at 4× (same as other numbers) to reduce single-hex dominance.
const MALAYSIA_NUMBER_BAG = [
    2, 2, 2, 2,
    3, 3, 3, 3,
    4, 4, 4, 4, 4,
    5, 5, 5, 5,
    6, 6, 6, 6,
    8, 8, 8, 8,
    9, 9, 9, 9,
    10, 10, 10, 10, 10,
    11, 11, 11, 11,
    12, 12, 12, 12,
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

// ─── Malaysia ports (8 slots, hand-authored in port-editor.html) ──────────
// Each slot is a SEA-hex edge `{ q, r, edge }` facing the coast — its two
// vertices (edge, edge+1) are the dock moorings, same encoding as the other
// maps. 4 on Peninsular, 4 on Borneo. The two masses are separate, so the
// bag (below) is shuffled across all 8 slots globally — a given mass gets a
// random 4 of them.
const MALAYSIA_PORT_SLOTS = [
    { q: 3, r: 3, edge: 4 },     // 半岛
    { q: 6, r: 4, edge: 2 },     // 半岛
    { q: 7, r: 6, edge: 5 },     // 半岛
    { q: 2, r: 0, edge: 3 },     // 半岛
    { q: 13, r: 0, edge: 3 },    // 婆罗洲
    { q: 10, r: 3, edge: 5 },    // 婆罗洲
    { q: 0, r: 7, edge: 0 },     // 婆罗洲
    { q: -1, r: 4, edge: 0 },    // 婆罗洲
];

// Malaysia port bag: 3 generic 3:1 + one 2:1 per resource = 8 (matches the 8
// slots 1:1, shuffled). Every game has exactly one 2:1 of each resource and
// three 3:1 — only WHICH slot gets which is random.
const MALAYSIA_PORT_BAG = [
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

/** Repair retry exhaustion without changing terrain, token counts or the gold token. */
function separateRedTokens(map, rng) {
    const number = hex => hex.number ?? hex.hiddenNumber;
    const adjacent = (a, b) => hexNeighbors(a.q, a.r).some(h => h.q === b.q && h.r === b.r);
    const producing = map.filter(h => Number.isInteger(number(h)));
    const reds = producing.map(number).filter(isRed);
    const others = shuffle(producing.map(number).filter(n => !isRed(n)), rng);
    const fixed = producing.filter(h => (h.hiddenTerrain ?? h.terrain) === TERRAINS.GOLD && isRed(number(h)));
    for (const hex of fixed) reds.splice(reds.indexOf(number(hex)), 1);
    const candidates = shuffle(producing.filter(h => !fixed.includes(h)
        && !fixed.some(gold => adjacent(h, gold))), rng);
    const search = (available, needed) => {
        if (needed === 0) return [];
        if (available.length < needed) return null;
        const [first, ...rest] = available;
        const selected = search(rest.filter(h => !adjacent(first, h)), needed - 1);
        return selected ? [first, ...selected] : search(rest, needed);
    };
    const selected = fixed.some(a => fixed.some(b => adjacent(a, b))) ? null : search(candidates, reds.length);
    if (!selected) throw new Error('Cannot place non-adjacent red tokens on this map');
    const redSlots = new Set(selected);
    const redNumbers = shuffle(reds, rng);
    // Mutate only after a complete valid arrangement has been found.
    for (const hex of producing) {
        if (fixed.includes(hex)) continue;
        hex[hex.terrain === TERRAINS.FOG ? 'hiddenNumber' : 'number'] = redSlots.has(hex) ? redNumbers.pop() : others.pop();
    }
}

/**
 * Flood-fill land coords into connected components via hex adjacency.
 * Malaysia returns exactly 2: Peninsular and Borneo.
 */
function landComponents(coords) {
    const inSet = new Set(coords.map(c => `${c.q},${c.r}`));
    const seen = new Set();
    const comps = [];
    for (const start of coords) {
        const sk = `${start.q},${start.r}`;
        if (seen.has(sk)) continue;
        seen.add(sk);
        const comp = [{ q: start.q, r: start.r }];
        const stack = [start];
        while (stack.length) {
            const cur = stack.pop();
            for (const nb of hexNeighbors(cur.q, cur.r)) {
                const nk = `${nb.q},${nb.r}`;
                if (inSet.has(nk) && !seen.has(nk)) {
                    seen.add(nk);
                    comp.push({ q: nb.q, r: nb.r });
                    stack.push(nb);
                }
            }
        }
        comps.push(comp);
    }
    return comps;
}

// Precomputed once: [Peninsular coords, Borneo coords] — the 2 separate masses.
const MALAYSIA_MASSES = landComponents(MALAYSIA_LAND_COORDS);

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

// ─── Malaysia generator ──────────────────────────────────────────────────

function generateMalaysia({ redTokensNotAdjacent, maxAttempts, rng }) {
    // Choose 2 non-desert, non-duplicate bonus terrains → 40 base + 2 = 42 resources.
    const bonus = shuffle(MALAYSIA_BONUS_TERRAIN_POOL, rng).slice(0, 2);

    let map;
    for (let attempt = 0; attempt < maxAttempts; attempt++) {
        const resources = shuffle([...MALAYSIA_RESOURCE_BASE, ...bonus], rng);

        // Assign terrain per mass: each mass gets (size − 1) resources + exactly
        // 1 desert, so neither Peninsular nor Borneo can hold both deserts.
        const terrainByKey = new Map();
        let cursor = 0;
        for (const mass of MALAYSIA_MASSES) {
            const take = mass.length - 1;
            const massTerrains = shuffle(
                [...resources.slice(cursor, cursor + take), TERRAINS.DESERT],
                rng,
            );
            cursor += take;
            mass.forEach((c, i) => terrainByKey.set(`${c.q},${c.r}`, massTerrains[i]));
        }

        const tokens = shuffle(MALAYSIA_NUMBER_BAG, rng);
        map = MALAYSIA_LAND_COORDS.map(c => {
            const terrain = terrainByKey.get(`${c.q},${c.r}`);
            const number = terrain === TERRAINS.DESERT ? null : tokens.pop();
            return { q: c.q, r: c.r, terrain, number };
        });
        if (!redTokensNotAdjacent || redTokensValid(map)) break;
    }

    // Peninsular and Borneo are two SEPARATE land masses with no connection —
    // there is no bridge. Players build within whichever mass they reach.

    // 8 fixed port slots, bag shuffled across them 1:1.
    const portKinds = shuffle(MALAYSIA_PORT_BAG, rng);
    const ports = MALAYSIA_PORT_SLOTS.map((slot, i) => ({
        ...slot,
        ratio: portKinds[i].ratio,
        resource: portKinds[i].resource,
    }));

    const desert = map.find(h => h.terrain === TERRAINS.DESERT);
    const robberHex = desert ? { q: desert.q, r: desert.r } : { q: 0, r: 0 };

    return { map, ports, robberHex };
}

// ─── Generic mapdef generator (data-driven) ──────────────────────────────
// Builds a board from a map-studio `.mapdef.json` export. Unlike the
// hand-coded generators above, terrain / number / port distributions come
// straight from the file. The "Pond" map is the first consumer.
//
//   mapDef = {
//     name, land:[{q,r}], ports:[{q,r,edge,ratio,resource}],
//     terrainBag:{TERRAIN:count}, numberBag:{ "n":count }
//   }
//
// `numberBag` MAY declare FEWER tokens than there are producing tiles; the
// shortfall is filled each game with DISTINCT random values from ALL_NUMBERS
// (distinct from each other, but free to duplicate the declared bag). `masses`
// is ignored — terrain and numbers draw from one global bag (Pond is a single
// connected landmass; per-mass distribution is out of scope).

const ALL_NUMBERS = [2, 3, 4, 5, 6, 8, 9, 10, 11, 12];

function expandBag(bag) {
    const out = [];
    for (const [k, n] of Object.entries(bag)) {
        for (let i = 0; i < n; i++) out.push(k);
    }
    return out;
}

function generateFromMapDef(mapDef, { redTokensNotAdjacent = true, maxAttempts = 200, rng = Math.random } = {}) {
    const land = mapDef.land;
    const terrainList = expandBag(mapDef.terrainBag);
    if (terrainList.length !== land.length) {
        throw new Error(
            `mapDef "${mapDef.name}": terrainBag total ${terrainList.length} ≠ land count ${land.length}`,
        );
    }
    const fixedTokens = expandBag(mapDef.numberBag).map(Number);

    // Pre-flight checks — terrain bag composition is fixed, so desert count,
    // producing count, and nFill are all constant across reshuffle attempts.
    const desertCount = terrainList.filter(t => t === TERRAINS.DESERT).length;
    const producingCount = land.length - desertCount;
    const nFill = producingCount - fixedTokens.length;
    if (nFill < 0) {
        throw new Error(
            `mapDef "${mapDef.name}": numberBag has ${fixedTokens.length} tokens > ${producingCount} producing tiles`,
        );
    }
    if (nFill > ALL_NUMBERS.length) {
        throw new Error(
            `mapDef "${mapDef.name}": needs ${nFill} fill tokens but only ${ALL_NUMBERS.length} distinct numbers exist; add more to numberBag`,
        );
    }

    let map;
    for (let attempt = 0; attempt < maxAttempts; attempt++) {
        const terrains = shuffle(terrainList, rng);
        const assigned = land.map((c, i) => ({ q: c.q, r: c.r, terrain: terrains[i] }));
        const fill = shuffle(ALL_NUMBERS, rng).slice(0, nFill);
        const tokens = shuffle([...fixedTokens, ...fill], rng);
        let t = 0;
        map = assigned.map(h => (
            h.terrain === TERRAINS.DESERT
                ? { ...h, number: null }
                : { ...h, number: tokens[t++] }
        ));
        if (!redTokensNotAdjacent || redTokensValid(map)) break;
    }

    const portKinds = shuffle(mapDef.ports.map(p => ({ ratio: p.ratio, resource: p.resource })), rng);
    const ports = mapDef.ports.map((slot, i) => ({
        q: slot.q, r: slot.r, edge: slot.edge,
        ratio: portKinds[i].ratio,
        resource: portKinds[i].resource,
    }));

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
 * @param {number}  [opts.maxAttempts=200]             Positive random-attempt bound; exhaustion uses constrained token placement
 * @param {() => number} [opts.rng]                    Injectable RNG (defaults to Math.random)
 * @returns {{ map: Array, ports: Array, robberHex: {q:number, r:number} }}
 */
export function generateBoard({
    variant = MAPS.CLASSIC,
    redTokensNotAdjacent = true,
    maxAttempts = 200,
    rng = Math.random,
} = {}) {
    if (!Number.isSafeInteger(maxAttempts) || maxAttempts < 1) {
        throw new RangeError('maxAttempts must be a positive safe integer');
    }
    let result;
    if (variant === MAPS.FOG_ISLAND) {
        result = generateFogIsland({ redTokensNotAdjacent, maxAttempts, rng });
    } else if (variant === MAPS.MALAYSIA) {
        result = generateMalaysia({ redTokensNotAdjacent, maxAttempts, rng });
    } else if (variant === MAPS.POND) {
        result = generateFromMapDef(pondMapDef, { redTokensNotAdjacent, maxAttempts, rng });
    } else {
        result = generateClassic({ redTokensNotAdjacent, maxAttempts, rng });
    }
    if (redTokensNotAdjacent && !redTokensValid(result.map)) {
        separateRedTokens(result.map, rng);
        if (!redTokensValid(result.map)) throw new Error('Cannot generate a map with non-adjacent red tokens');
    }
    return result;
}

// Re-exports for tests.
export {
    separateRedTokens,
    CLASSIC_LAND_COORDS,
    FOG_ISLAND_LAND_COORDS,
    FOG_INNER_COORDS,
    FOG_INNER_KEYS,
    MALAYSIA_LAND_COORDS,
    MALAYSIA_MASSES,
};
