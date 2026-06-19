# Catan "Pond" Map — Design

**Date:** 2026-06-12
**Status:** Approved (pending spec review)

## Goal

Add a new playable Catan map, **Pond**, driven by a `.mapdef.json` file (the
export format of `games/catan/frontend/map-studio.html`). Unlike the existing
maps (Classic, Fog Island, Malaysia), whose land/terrain/number/port data is
hand-coded in `mapGenerator.js`, Pond is produced by a **generic data-driven
generator** that reads any `.mapdef.json`. Pond is the first consumer; future
map-studio exports can be wired in with only a JSON file plus the three small
registration edits in section "Wiring".

## Source data

`games/catan/pond.mapdef.json` (renamed from `custom-map.mapdef.json`, with its
internal `"name"` changed to `"pond"`):

- `land`: 24 axial coords `{q, r}` (one connected landmass; q∈2..9, r∈2..6).
- `masses`: one array listing all 24 coords. **Ignored by the generator** (see
  "Out of scope").
- `ports`: 8 entries `{q, r, edge, ratio, resource}`:
  - 3× generic `3:1` (`resource: null`)
  - 5× `2:1`, one per resource: WOOD, BRICK, SHEEP, WHEAT, ORE
- `terrainBag`: `FOREST:5, HILLS:4, PASTURE:5, FIELDS:5, MOUNTAINS:4, DESERT:1,
  GOLD:0` — totals **24** (= `land.length`).
- `numberBag`: each of `2,3,4,5,6,8,9,10,11,12` × 2 = **20** tokens (partial —
  fewer than the 23 producing tiles, by design).

## Architecture

### Generic generator — `generateFromMapDef(mapDef, opts)`

New pure function in `games/catan/backend/mapGenerator.js`. Signature mirrors the
existing generators:

```js
generateFromMapDef(mapDef, { redTokensNotAdjacent = true, maxAttempts = 200, rng = Math.random })
  → { map, ports, robberHex }
```

Algorithm:

1. **Terrain** — expand `terrainBag` (count per terrain) into an array; assert
   the total equals `land.length` (throw if mismatched — authoring error).
   Shuffle via injected `rng`; assign one terrain per land coord.
2. **Producing tiles** — every land tile except `DESERT` receives a number
   token (GOLD included, matching the Fog Island convention where gold carries a
   number). Pond: 24 − 1 desert = **23** producing tiles.
3. **Fixed tokens** — expand `numberBag` → 20 tokens.
4. **Fill tokens** — `producingCount − fixedTokens.length` (= 3 for Pond). Draw
   that many **distinct values** from `{2,3,4,5,6,8,9,10,11,12}` (the 10 valid
   Catan numbers, 7 excluded) using `rng`. The drawn values are distinct from
   **each other** but MAY duplicate values already in the fixed bag (so the board
   total for a given number can reach 3). If `fixedTokens.length > producingCount`,
   throw (authoring error).
5. **Assign** — shuffle `[...fixedTokens, ...fillTokens]` and assign across the
   23 producing tiles; desert gets `number: null`.
6. **Red-token rule** — steps 4–5 (re-pick fill tokens, reshuffle) run inside a
   reshuffle loop bounded by `maxAttempts`. When `redTokensNotAdjacent` is on, the
   loop repeats until `redTokensValid(map)` (no two 6/8 share an edge) or the
   attempt cap is hit (same best-effort semantics as the other generators).
7. **Ports** — Malaysia pattern. The 8 `{q, r, edge}` are **fixed slots**; the 8
   `{ratio, resource}` pairs form a **bag** that is shuffled and reassigned to the
   slots each match. Composition is preserved every game (3× `3:1` + one `2:1` per
   resource); only which slot holds which type is randomized.
8. **robberHex** — the desert tile's `{q, r}` (fallback `{0,0}` if no desert).

All randomness routes through the injected `rng` (seedable-RNG invariant for
dev-scenario replay determinism — see CLAUDE.md).

### Wiring (registration)

- **`games/catan/shared/constants.js`** — add `POND: 'POND'` to the `MAPS` object.
- **`games/catan/backend/mapGenerator.js`** —
  `import pondMapDef from '../pond.mapdef.json' with { type: 'json' };`
  and in `generateBoard`, add
  `if (variant === MAPS.POND) return generateFromMapDef(pondMapDef, { redTokensNotAdjacent, maxAttempts, rng });`
- **`games/catan/shared/variants.js`** — add
  `{ value: 'POND', label: '池塘 (24 格)' }` to the `map` enum `options`, and
  append a sentence describing Pond to that entry's `description`.

The JSON import uses `with { type: 'json' }`, consistent with
`shared/game-registry.js`, and works in both Node (server) and Vite (dev replay).

## Testing

New `games/catan/backend/mapGenerator.pond.test.js`, mirroring
`mapGenerator.malaysia.test.js`:

- `terrainBag` totals 24; every land tile has a terrain.
- Exactly 23 tiles carry a number; the desert carries `null`.
- All 20 fixed tokens from `numberBag` appear in the result.
- The 3 fill tokens are distinct values, each within `{2,3,4,5,6,8,9,10,11,12}`.
- Ports: all 8 fixed positions present; bag composition preserved (3× `3:1` +
  one `2:1` per resource); type→slot assignment varies under different seeds.
- With `redTokensNotAdjacent: true`, no two 6/8 tokens are edge-adjacent.
- Deterministic under a seeded RNG (same seed → identical board).

`npm test` must stay green (test gate).

## Dev scenario + browser verification

Per the frontend-change-workflow skill (mandatory for anything that changes what
renders):

1. Run `npm test` first; confirm backend green.
2. Add a Pond scenario to `games/catan/frontend/devScenarios.js` so the new map's
   state is covered and exercised by the anti-drift replay test
   (`devScenarios.drift.test.mjs`).
3. Verify the **rendered** board in the browser via Playwright (a Dev Preview
   scenario): confirm the 24-tile pond silhouette, number tokens, and 8 ports
   render and center correctly. Arbitrary positive coords already work (Malaysia
   uses them), but the visual is confirmed, not assumed, before claiming done.

## Out of scope

- **Per-mass distribution.** `masses` is ignored; terrain and numbers are drawn
  from a single global bag. Pond is one connected landmass with one desert, so
  Malaysia-style "one desert per mass" logic is unnecessary. A future multi-mass
  mapdef would distribute globally unless/until per-mass logic is added.
- **GOLD/FOG mechanics.** Pond's `terrainBag` has `GOLD:0` and no fog. The
  generator supports GOLD as a normal numbered producing tile generically, but no
  fog/reveal behavior is added.
- **A general map-studio "import" UI.** This wires one mapdef into the engine; it
  does not build an in-app uploader.

## Files touched

| File | Change |
|------|--------|
| `games/catan/pond.mapdef.json` | Renamed from `custom-map.mapdef.json`; `"name": "pond"` |
| `games/catan/backend/mapGenerator.js` | `generateFromMapDef` + JSON import + `generateBoard` branch |
| `games/catan/shared/constants.js` | `MAPS.POND` |
| `games/catan/shared/variants.js` | `map` enum option + description |
| `games/catan/backend/mapGenerator.pond.test.js` | New test (data-driven generator) |
| `games/catan/frontend/devScenarios.js` | Pond dev scenario |
| `games/catan/frontend/devScenarios.drift.test.mjs` | Register Pond scenario (if needed) |
