# Catan "Pond" Map Implementation Plan

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:subagent-driven-development (recommended) or superpowers:executing-plans to implement this plan task-by-task. Steps use checkbox (`- [ ]`) syntax for tracking.

**Goal:** Add a new playable Catan map, "Pond", driven by a `.mapdef.json` file via a new generic data-driven board generator.

**Architecture:** A new pure function `generateFromMapDef(mapDef, opts)` in `mapGenerator.js` reads terrain/number/port distributions straight from a map-studio `.mapdef.json` export. The number bag is intentionally short (20 tokens for 23 producing tiles); the generator fills the 3-tile shortfall each game with distinct random values. Ports follow the Malaysia pattern: fixed slots, shuffled type-bag. Pond is registered as a `MAPS.POND` variant alongside Classic / Fog Island / Malaysia.

**Tech Stack:** Node ESM, Vitest, React (Vite), Socket.io. JSON imported via `with { type: 'json' }`.

**Design doc:** `docs/superpowers/specs/2026-06-12-catan-pond-map-design.md`

---

### Task 1: Rename the mapdef file and set its name

**Files:**
- Rename: `games/catan/custom-map.mapdef.json` → `games/catan/pond.mapdef.json`
- Modify: `games/catan/pond.mapdef.json` (the `"name"` field)

- [ ] **Step 1: Rename the file via git**

Run:
```bash
git mv games/catan/custom-map.mapdef.json games/catan/pond.mapdef.json
```

- [ ] **Step 2: Change the internal name to "pond"**

In `games/catan/pond.mapdef.json`, change the first property:
```json
  "name": "pond",
```
(was `"name": "custom-map",`). Leave everything else (`land`, `masses`, `ports`, `terrainBag`, `numberBag`) untouched.

- [ ] **Step 3: Commit**

```bash
git add games/catan/pond.mapdef.json
git commit -m "chore(catan): rename custom-map.mapdef.json to pond.mapdef.json"
```

---

### Task 2: `MAPS.POND` constant + generic mapdef generator (TDD)

**Files:**
- Test: `games/catan/backend/mapGenerator.pond.test.js` (create)
- Modify: `games/catan/shared/constants.js` (add `POND` to `MAPS`)
- Modify: `games/catan/backend/mapGenerator.js` (import + `generateFromMapDef` + `generateBoard` branch)

- [ ] **Step 1: Write the failing test**

Create `games/catan/backend/mapGenerator.pond.test.js`:

```js
import { describe, it, expect } from 'vitest';
import { generateBoard } from './mapGenerator.js';
import { TERRAINS, MAPS } from '../shared/constants.js';
import { vertexKey, verticesOfEdge } from '../shared/hexGeometry.js';
import pondMapDef from '../pond.mapdef.json' with { type: 'json' };

const key = (h) => `${h.q},${h.r}`;
const gen = () => generateBoard({ variant: MAPS.POND });

const LAND_TERRAINS = new Set([
    TERRAINS.FOREST, TERRAINS.HILLS, TERRAINS.PASTURE,
    TERRAINS.FIELDS, TERRAINS.MOUNTAINS, TERRAINS.DESERT,
]);

const NEIGHBORS = [[1, 0], [1, -1], [0, -1], [-1, 0], [-1, 1], [0, 1]];

// Small deterministic LCG for seeded determinism checks.
function seeded() {
    let s = 0x12345678;
    return () => { s = (s * 1664525 + 1013904223) >>> 0; return s / 2 ** 32; };
}

describe('generateBoard — Pond variant (data-driven mapdef)', () => {
    it('produces 24 land tiles matching the mapdef coords', () => {
        const { map } = gen();
        expect(map).toHaveLength(24);
        expect(new Set(map.map(key))).toEqual(new Set(pondMapDef.land.map(key)));
        for (const h of map) expect(LAND_TERRAINS.has(h.terrain)).toBe(true);
    });

    it('matches the terrainBag distribution (1 desert, no gold)', () => {
        const { map } = gen();
        const counts = {};
        for (const h of map) counts[h.terrain] = (counts[h.terrain] ?? 0) + 1;
        expect(counts[TERRAINS.FOREST]).toBe(5);
        expect(counts[TERRAINS.HILLS]).toBe(4);
        expect(counts[TERRAINS.PASTURE]).toBe(5);
        expect(counts[TERRAINS.FIELDS]).toBe(5);
        expect(counts[TERRAINS.MOUNTAINS]).toBe(4);
        expect(counts[TERRAINS.DESERT]).toBe(1);
        expect(counts[TERRAINS.GOLD] ?? 0).toBe(0);
    });

    it('numbers all 23 producing tiles, desert none, all legal', () => {
        const { map } = gen();
        const numbered = map.filter(h => h.number != null);
        expect(numbered).toHaveLength(23);
        for (const h of map) {
            if (h.terrain === TERRAINS.DESERT) {
                expect(h.number).toBeNull();
            } else {
                expect(h.number).toBeGreaterThanOrEqual(2);
                expect(h.number).toBeLessThanOrEqual(12);
                expect(h.number).not.toBe(7);
            }
        }
    });

    it('includes all 20 declared tokens plus exactly 3 distinct fill tokens', () => {
        const { map } = gen();
        const numbers = map.filter(h => h.number != null).map(h => h.number);
        const declared = [];
        for (const [n, c] of Object.entries(pondMapDef.numberBag)) {
            for (let i = 0; i < c; i++) declared.push(Number(n));
        }
        expect(declared).toHaveLength(20);
        // Subtract the declared multiset; the remainder is the 3 fill tokens.
        const remaining = numbers.slice();
        for (const d of declared) {
            const idx = remaining.indexOf(d);
            expect(idx).toBeGreaterThanOrEqual(0);   // every declared token present
            remaining.splice(idx, 1);
        }
        expect(remaining).toHaveLength(3);
        expect(new Set(remaining).size).toBe(3);     // 3 distinct values
        for (const n of remaining) {
            expect(n).toBeGreaterThanOrEqual(2);
            expect(n).toBeLessThanOrEqual(12);
            expect(n).not.toBe(7);
        }
    });

    it('never places two red (6/8) tokens on adjacent hexes', () => {
        for (let i = 0; i < 25; i++) {
            const { map } = generateBoard({ variant: MAPS.POND, redTokensNotAdjacent: true });
            const byKey = new Map(map.map(h => [key(h), h]));
            for (const h of map) {
                if (h.number !== 6 && h.number !== 8) continue;
                for (const [dq, dr] of NEIGHBORS) {
                    const nb = byKey.get(`${h.q + dq},${h.r + dr}`);
                    if (nb && (nb.number === 6 || nb.number === 8)) {
                        throw new Error(`red ${h.number} at ${key(h)} adjacent to red ${nb.number} at ${key(nb)}`);
                    }
                }
            }
        }
    });

    it('returns 8 ports at the fixed mapdef slots: 3×3:1 + one 2:1 per resource', () => {
        const { ports } = gen();
        expect(ports).toHaveLength(8);
        const slotKey = p => `${p.q},${p.r},${p.edge}`;
        expect(new Set(ports.map(slotKey)))
            .toEqual(new Set(pondMapDef.ports.map(slotKey)));
        const generic = ports.filter(p => p.ratio === '3:1');
        expect(generic).toHaveLength(3);
        for (const p of generic) expect(p.resource).toBeNull();
        const twoToOne = ports.filter(p => p.ratio === '2:1');
        expect(twoToOne).toHaveLength(5);
        expect(twoToOne.map(p => p.resource).sort())
            .toEqual(['BRICK', 'ORE', 'SHEEP', 'WHEAT', 'WOOD']);
    });

    it('places every port on a sea-hex edge facing the coast', () => {
        const { map, ports } = gen();
        const landKeys = new Set();
        for (const h of map) for (let v = 0; v < 6; v++) landKeys.add(vertexKey(h.q, h.r, v));
        for (const p of ports) {
            // Port hex itself must be SEA (not a land tile)…
            expect(map.some(h => h.q === p.q && h.r === p.r)).toBe(false);
            // …and both mooring vertices must be real land vertices.
            for (const ep of verticesOfEdge(p.q, p.r, p.edge)) {
                expect(landKeys.has(vertexKey(ep.q, ep.r, ep.vertex))).toBe(true);
            }
        }
    });

    it('starts the robber on the desert tile', () => {
        const { map, robberHex } = gen();
        const tile = map.find(h => h.q === robberHex.q && h.r === robberHex.r);
        expect(tile.terrain).toBe(TERRAINS.DESERT);
    });

    it('is deterministic under a seeded rng', () => {
        const a = generateBoard({ variant: MAPS.POND, rng: seeded() });
        const b = generateBoard({ variant: MAPS.POND, rng: seeded() });
        expect(a).toEqual(b);
    });
});
```

- [ ] **Step 2: Run the test to verify it fails**

Run:
```bash
npm test -- mapGenerator.pond
```
Expected: FAIL. `MAPS.POND` is `undefined`, so `generateBoard` falls through to the Classic generator → 19 tiles, not 24 (first assertion fails). (Also the file may error on the missing import name — that's fine, still a fail.)

- [ ] **Step 3: Add the `POND` map constant**

In `games/catan/shared/constants.js`, extend the `MAPS` object:

```js
export const MAPS = {
    CLASSIC: 'CLASSIC',         // 官方 19 格大六边形
    FOG_ISLAND: 'FOG_ISLAND',   // 31 格迷雾岛：中央 7 格初始被迷雾覆盖，其中 1 格为金矿
    MALAYSIA: 'MALAYSIA',       // 44 格马来西亚：半岛 + 婆罗洲双陆地，两块独立不相连
    POND: 'POND'                // 24 格池塘：数据驱动地图，3 格数字每局随机
};
```

- [ ] **Step 4: Add the JSON import, generator, and `generateBoard` branch**

In `games/catan/backend/mapGenerator.js`:

(a) Add the JSON import near the top, just after the existing `constants.js` import (line ~20):

```js
import { TERRAINS, RESOURCES, MAPS } from '../shared/constants.js';
import pondMapDef from '../pond.mapdef.json' with { type: 'json' };
```

(b) Add the generic generator just BEFORE the `// ─── Main entrypoint ───` section (after `generateMalaysia`):

```js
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
    const terrainList = expandBag(mapDef.terrainBag);          // ['FOREST', 'HILLS', …]
    if (terrainList.length !== land.length) {
        throw new Error(
            `mapDef "${mapDef.name}": terrainBag total ${terrainList.length} ≠ land count ${land.length}`,
        );
    }
    const fixedTokens = expandBag(mapDef.numberBag).map(Number);

    let map;
    for (let attempt = 0; attempt < maxAttempts; attempt++) {
        const terrains = shuffle(terrainList, rng);
        const assigned = land.map((c, i) => ({ q: c.q, r: c.r, terrain: terrains[i] }));
        const producing = assigned.filter(h => h.terrain !== TERRAINS.DESERT);
        const nFill = producing.length - fixedTokens.length;
        if (nFill < 0) {
            throw new Error(
                `mapDef "${mapDef.name}": numberBag has ${fixedTokens.length} tokens > ${producing.length} producing tiles`,
            );
        }
        // Fill the shortfall with `nFill` DISTINCT values (shuffle ALL_NUMBERS, take nFill).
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

    // Ports: fixed slots, shuffled type-bag (same as Malaysia).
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
```

(c) Add the `POND` branch inside `generateBoard` (just before the final `return generateClassic(...)`):

```js
    if (variant === MAPS.MALAYSIA) {
        return generateMalaysia({ redTokensNotAdjacent, maxAttempts, rng });
    }
    if (variant === MAPS.POND) {
        return generateFromMapDef(pondMapDef, { redTokensNotAdjacent, maxAttempts, rng });
    }
    return generateClassic({ redTokensNotAdjacent, maxAttempts, rng });
```

- [ ] **Step 5: Run the test to verify it passes**

Run:
```bash
npm test -- mapGenerator.pond
```
Expected: PASS (all assertions green).

> If only the `places every port on a sea-hex edge facing the coast` test fails, a port's `edge` in `pond.mapdef.json` faces open sea rather than the coast. That is a map-authoring issue: open the slot in `games/catan/frontend/map-studio.html` (or hand-fix the `edge` in the JSON) so both mooring vertices touch land. Not expected if authored correctly in map-studio.

- [ ] **Step 6: Commit**

```bash
git add games/catan/backend/mapGenerator.js games/catan/backend/mapGenerator.pond.test.js games/catan/shared/constants.js
git commit -m "feat(catan): data-driven mapdef generator + Pond map (MAPS.POND)"
```

---

### Task 3: Expose Pond in the room settings variant table

**Files:**
- Modify: `games/catan/shared/variants.js` (the `map` enum entry)

- [ ] **Step 1: Add the Pond option and extend the description**

In `games/catan/shared/variants.js`, in the first `CATAN_VARIANTS` entry (`key: 'map'`):

Add to `options` (after the MALAYSIA line):
```js
            { value: 'MALAYSIA', label: '马来西亚 (44 格)' },
            { value: 'POND', label: '池塘 (24 格)' },
```

Append to the `description` string (after the Malaysia sentence, before the closing quote):
```js
            + '池塘为 24 格单陆地，8 个港口位置固定但种类每局随机洗牌；地图自带 20 枚固定数字，'
            + '其余 3 格每局随机抽取 3 个互不相同的数字。',
```

- [ ] **Step 2: Run the full test suite to confirm nothing regressed**

Run:
```bash
npm test
```
Expected: PASS. (The variant table is validated generically; adding an enum option requires no code change elsewhere. RoomManager will now accept `{ catan: { map: 'POND' } }`.)

- [ ] **Step 3: Commit**

```bash
git add games/catan/shared/variants.js
git commit -m "feat(catan): expose Pond map in room settings"
```

---

### Task 4: Dev scenario for the Pond board (frontend-change-workflow step 2)

**Files:**
- Modify: `games/catan/frontend/devScenarios.js` (append a scenario to the `scenarios` array)

The anti-drift test (`platform/web/src/lib/dev/devScenarios.drift.test.mjs`) imports the catan `scenarios` array and iterates every entry automatically, so no separate registration is needed — adding the scenario is sufficient.

- [ ] **Step 1: Append the Pond preview scenario**

In `games/catan/frontend/devScenarios.js`, add this object as the last element of the `scenarios` array (after the `malaysia-map` scenario, before the closing `];`):

```js
    // ── Scenario 6: Pond map (24 格, data-driven mapdef) ──────────────────
    //
    // View-only look at the 24-tile Pond board. Terrain/numbers are random
    // placeholder (regenerated each load) from the generic mapdef generator —
    // 20 fixed tokens + 3 random distinct fill tokens. Ports: fixed slots,
    // shuffled types. No buildings — pure silhouette/token/port preview.
    {
        id: 'pond-map',
        label: '池塘地图 · 预览',
        description: '24 格单陆地。8 港口位置固定、种类每局随机；20 枚固定数字 + 3 枚每局随机的互不相同数字。',
        seats: [
            { name: '玩家1 (你)' },
            { name: '玩家2' },
            { name: '玩家3' },
            { name: '玩家4' },
        ],
        seed: {
            state: ({ ids }) => {
                const { map, ports, robberHex } = generateBoard({ variant: MAPS.POND });
                const mk = (i, score, res) => ({
                    id: ids[i], name: `玩家${i + 1}${i === 0 ? ' (你)' : ''}`,
                    color: PLAYER_COLOR_ORDER[i], score,
                    resources: res, devCards: [], playedDevCards: [], knightsPlayed: 0,
                    piecesLeft: { ROAD: 15, SETTLEMENT: 5, CITY: 4 },
                });
                return {
                    phase: PHASES.MAIN_PHASE,
                    phaseStack: [],
                    currentPlayerIndex: 0,
                    message: '池塘地图预览 — 地形为随机占位',
                    map, ports, robberHex,
                    settlements: [],
                    cities: [],
                    roads: [],
                    players: [
                        mk(0, 2, { WOOD: 1, BRICK: 1, SHEEP: 1, WHEAT: 1, ORE: 1 }),
                        mk(1, 2, { WOOD: 1, BRICK: 1, SHEEP: 1, WHEAT: 1, ORE: 1 }),
                        mk(2, 2, { WOOD: 1, BRICK: 1, SHEEP: 1, WHEAT: 1, ORE: 1 }),
                        mk(3, 2, { WOOD: 1, BRICK: 1, SHEEP: 1, WHEAT: 1, ORE: 1 }),
                    ],
                    bank: { WOOD: 19, BRICK: 19, SHEEP: 19, WHEAT: 19, ORE: 19 },
                    diceRoll: { d1: 3, d2: 4, total: 7, seq: 1 },
                    devDeckRemaining: 25,
                    turnFlags: { hasRolled: true, devCardPlayed: false },
                    longestRoad: { holderId: null, length: 0 },
                    largestArmy: { holderId: null, count: 0 },
                    pendingSetupRoad: null,
                    stats: null,
                    endGameStats: null,
                };
            },
        },
        bots: {
            1: { onMyTurn: 'minimal', onDiscard: 'highest' },
            2: { onMyTurn: 'minimal', onDiscard: 'highest' },
            3: { onMyTurn: 'minimal', onDiscard: 'highest' },
        },
    },
];
```

(`generateBoard`, `MAPS`, `PHASES`, and `PLAYER_COLOR_ORDER` are already imported at the top of this file.)

- [ ] **Step 2: Run the anti-drift test to confirm the scenario replays cleanly**

Run:
```bash
npm test -- devScenarios.drift
```
Expected: PASS, including `catan > "pond-map" is structurally valid` and `catan > "pond-map" runs without engine error`.

- [ ] **Step 3: Run the full suite once more**

Run:
```bash
npm test
```
Expected: PASS (whole suite green — the test gate).

- [ ] **Step 4: Commit**

```bash
git add games/catan/frontend/devScenarios.js
git commit -m "test(catan): Pond map dev-preview scenario"
```

---

### Task 5: Browser verification of the rendered Pond board (frontend-change-workflow step 3)

**This task changes what renders, so the board MUST be visually confirmed before claiming done. Per the frontend-change-workflow skill, ASK THE USER before driving Playwright.**

**Files:** none (verification only).

- [ ] **Step 1: Start the frontend dev server**

The Pond preview is a pure Dev Preview scenario (replays the engine in-browser), so only the frontend is required:
```bash
npm run dev
```
(Note the worktree's Vite port — see `platform/web/.env.local` if set, else 5173.)

- [ ] **Step 2: Ask the user for the go-ahead to run Playwright**

State the target explicitly and wait for approval:
> "Ready to verify in the browser: I'll navigate Playwright to `/dev/catan/pond-map?mode=view`, screenshot the board, and confirm the 24-tile silhouette, number tokens, and 8 ports render and center correctly. Go ahead?"

- [ ] **Step 3: Drive Playwright and screenshot (after approval)**

Navigate to `http://localhost:<vite-port>/dev/catan/pond-map?mode=view`, take a full-board screenshot, and inspect:
- 24 land hexes forming the pond silhouette (no stray/overlapping tiles, board centered in view).
- Every non-desert tile shows a number token; exactly one desert with no token.
- 8 port docks render on the sea edges around the coast, moorings touching land.

- [ ] **Step 4: Record the outcome**

If correct, state it plainly with the screenshot as evidence. If anything renders wrong (off-center, clipped, ports in open water), STOP and treat it as a bug: diagnose via `superpowers:systematic-debugging` before claiming done. Do not assert completion without the screenshot confirming it.

---

## Notes for the implementer

- **DRY:** `generateFromMapDef` deliberately reuses the existing `shuffle` and `redTokensValid` helpers already in `mapGenerator.js`. Do not duplicate them.
- **Seedable-RNG invariant:** every random draw in `generateFromMapDef` routes through the injected `rng` (terrain shuffle, fill pick, token shuffle, port shuffle). Never call `Math.random` directly — dev-scenario replay determinism depends on this (see CLAUDE.md).
- **No frontend component edits:** the board renderer already draws whatever `gameState.map`/`ports` contain (Malaysia proved arbitrary positive coords work); Pond needs no `Board.jsx` change.
```
