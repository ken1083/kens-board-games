# Catan Variant Framework + Friendly Robber — Design

**Date:** 2026-06-05
**Status:** Implemented (backend/shared fully tested; frontend unverified — see notes)

## Scope

This spec covers three deliverables, in implementation order:

1. **Variant framework** — a declarative table that is the single source of truth for
   Catan room settings, replacing today's hardcoded per-setting wiring.
2. **Room UI** — auto-render one setting row per variant, each with a `?` help icon
   that reveals a description on click.
3. **Two variants wired through the framework**:
   - `redTokensNotAdjacent` — already implemented in the engine, currently has **no UI**.
     The framework exposes it as a visible toggle (approved behavior change).
   - `friendlyRobber` (strict) — new rule.

**Balanced dice** was added in a follow-up pass — see the addendum at the end of this doc.

## Non-goals

- No change to how games other than Catan handle settings (the framework is generic but
  only Catan declares a variant table for now).
- No new robber UX beyond gating illegal placements and a banner note.

---

## § 1 — Variant framework (declarative table)

### New file: `games/catan/shared/variants.js`

The single source of truth. Each entry fully describes a variant:

```js
export const CATAN_VARIANTS = [
  {
    key: 'map',
    type: 'enum',
    default: 'CLASSIC',
    options: [
      { value: 'CLASSIC',    label: '经典 (19 格)' },
      { value: 'FOG_ISLAND', label: '迷雾岛 (31 格)' },
    ],
    label: '地图',
    hint: 'Map',
    description: '经典为官方 19 格大六边形。迷雾岛为 31 格，中央 7 格初始被迷雾覆盖，'
               + '道路触及时翻开，其中 1 格为金矿（任选 1 种资源）。',
  },
  {
    key: 'redTokensNotAdjacent',
    type: 'boolean',
    default: true,
    label: '红点不相邻',
    hint: 'Spread 6 & 8',
    description: '开启后，高频数字 6 与 8（红色数字）不会相邻放置，使产出更均衡。',
  },
  {
    key: 'friendlyRobber',
    type: 'boolean',
    default: true,
    label: '友好强盗',
    hint: 'Friendly robber',
    description: '严格版友好强盗：分数 ≤ 2 的玩家受保护，强盗不能放在与受保护对手建筑相邻的格子上。'
               + '若全盘没有任何合法格子，强盗留在原地、本回合无人被偷。',
  },
];
```

### Helpers (same file)

```js
// → { map:'CLASSIC', redTokensNotAdjacent:true, friendlyRobber:true }
export function defaultVariants();

// Validate a partial settings bag against the table.
// Returns a validated subset (only known keys with legal values),
// or null if ANY provided value is illegal (so callers can reject outright).
export function validateVariantBag(bag);
```

`validateVariantBag` rules per entry type:
- `boolean` → value must be `typeof === 'boolean'`.
- `enum` → value must equal one of `options[].value`.
- Unknown keys → ignored (not copied into the result).

### Integration points (all read the table; none hardcode keys)

**Registry — `shared/game-registry.js`**
Static-import `CATAN_VARIANTS` and add `variants: CATAN_VARIANTS` to the catan registry
entry. Other games omit the field.

**RoomManager — `platform/server/src/core/RoomManager.js` `updateSettings`**
Replace the `gameType === 'catan'` special-case block (and its inline `ALLOWED_MAPS` set)
with generic logic. The validator is a small inline loop over the registry entry's
schema — no import beyond the registry RoomManager already holds:

```js
const entry = this.gameRegistry.find(g => g.id === gameType);
const schema = entry?.variants;                       // undefined for games w/o variants
if (schema && newSettings[gameType] && typeof newSettings[gameType] === 'object') {
  const sub = newSettings[gameType];
  const bag = {};
  for (const def of schema) {
    if (!(def.key in sub)) continue;
    const v = sub[def.key];
    if (def.type === 'boolean') {
      if (typeof v !== 'boolean') return false;       // illegal → reject whole update
    } else if (def.type === 'enum') {
      if (!def.options.some(o => o.value === v)) return false;
    }
    bag[def.key] = v;
  }
  if (Object.keys(bag).length) validated[gameType] = bag;
}
```

The existing deep-merge that special-cases `catan` is generalized to the `gameType`
namespace:

```js
const mergedSub = validated[gameType]
  ? { ...(room.settings[gameType] || {}), ...validated[gameType] }
  : undefined;
room.settings = { ...room.settings, ...validated };
if (mergedSub) room.settings[gameType] = mergedSub;
```

> Note: RoomManager already statically imports `shared/game-registry.js`, so reading the
> schema off the registry entry adds no new coupling and keeps the platform layer
> game-agnostic. `variants.js`'s `validateVariantBag(bag)` (catan-bound, validates against
> `CATAN_VARIANTS`) is the convenience wrapper used by the engine/tests; RoomManager uses
> the inline schema loop above so it stays game-agnostic.

**Engine — `games/catan/backend/engine.js` `initializeGame`**
Replace the manual destructure of `redTokensNotAdjacent` / `map` with:

```js
const settings = { ...defaultVariants(), ...(roomData?.settings?.catan ?? {}) };
// use settings.map, settings.redTokensNotAdjacent, settings.friendlyRobber
```

Store the **full resolved bag** in `gameState.settings` (today it stores only
`{ redTokensNotAdjacent, map }`). Existing tests asserting that shape will be updated.

---

## § 2 — Room UI (auto-render + help icon)

### `platform/web/src/pages/Room.jsx`

- Import `CATAN_VARIANTS` (via `@games/catan/shared/variants.js`) and `HelpCircle` from
  `lucide-react`.
- Remove the hardcoded map `SettingRow` and `formatCatanMapLabel`.
- Render the catan block as a `.map()` over `CATAN_VARIANTS`:
  - **enum** → `<select>` (same styling as the current map select), options from
    `entry.options`; read-only value = the matching option's `label`.
  - **boolean** → `<select>` with `开启 / 关闭` (keeps styling consistent; avoids a new
    toggle component); read-only value = `开 / 关`.
  - `onChange` → `changeSetting('catan', { [entry.key]: newValue })`.
- Gating unchanged: editable only when `isMeHost && room.status === 'lobby'`.

### Help icon

Extend `SettingRow` with an optional `help` prop (the description string). When present,
render a `?` button (`HelpCircle`, 14px, muted) immediately after the `label`. Clicking it
toggles a small popover/callout showing the description text.

```jsx
function SettingRow({ label, hint, value, canEdit, editor, help }) { ... }
```

A self-contained `HelpHint` sub-component owns the open/close `useState` so each row's
popover is independent. Click-outside or a second click closes it. Popover styling matches
the existing neutral/dark-mode palette used in the panel. Keyboard: the button is a real
`<button>` (focusable, Enter/Space toggles).

---

## § 3 — Strict friendly robber

### New shared rule: `games/catan/shared/robberRules.js`

Mirrors `placementRules.js` so both engine and frontend import one source of truth.

```js
import { vertexKey } from './hexGeometry.js';

export const FRIENDLY_ROBBER_VP_THRESHOLD = 2;

// Public score only (settlements/cities/longest road/largest army) — NOT effectiveScore,
// so hidden VP dev cards never leak via robber legality.
export const isProtected = (player) => player.score <= FRIENDLY_ROBBER_VP_THRESHOLD;

// True if placing the robber on (q,r) is allowed under the friendly-robber rule.
// Friendly off → always true. Friendly on → false if the hex touches any
// PROTECTED player's building (settlement or city). The rule applies to ALL
// members INCLUDING the active player: if they are themselves protected, their
// own hexes are off-limits too.
export function isFriendlyRobberLegal(gameState, currentPlayerId, q, r);

// True if (q,r) is a legal robber target overall:
//   • hex exists in gameState.map
//   • (q,r) !== current robberHex   (must move)
//   • isFriendlyRobberLegal(...)
export function isLegalRobberTarget(gameState, currentPlayerId, q, r);

// True if ANY hex on the board is a legal robber target.
export function hasLegalRobberTarget(gameState, currentPlayerId);
```

### Engine changes — `games/catan/backend/engine.js`

**Placement validation** — in `handleMoveRobber`, after the existing "hex exists" and
"different hex" checks, add:

```js
if (!isFriendlyRobberLegal(gameState, current.id, q, r)) {
  return { error: ERRORS.FRIENDLY_ROBBER_PROTECTED };
}
```

No change to `stealCandidates`: a legal hex provably touches zero protected players, so
the steal step can never hit a protected player. The placement restriction subsumes the
soft "can't steal from protected" rule.

**Auto-skip when no legal hex at all** — per decision, the player must still move the
robber whenever a legal hex exists (even a useless empty one); the robber only stays put
when there is *no* legal target anywhere. Add a helper and call it at each site that
transitions into `MOVE_ROBBER`:

```js
// Returns chat messages. If a legal target exists → just sets phase = MOVE_ROBBER.
// If none exists → robber stays, popPhaseOrMain(), emit a skip message.
function enterMoveRobber(gameState, current) {
  if (hasLegalRobberTarget(gameState, current.id)) {
    gameState.phase = PHASES.MOVE_ROBBER;
    return [`{{robber}} ${current.name} 移动强盗`];
  }
  popPhaseOrMain(gameState);            // pops phaseStack (knight) or → MAIN_PHASE (roll-7)
  return ['{{robber}} 没有合法的强盗落点，强盗留在原地'];
}
```

Three call sites currently set `phase = MOVE_ROBBER` directly — route them through
`enterMoveRobber`:
1. `handleRollDice` — roll of 7 with no pending discards.
2. `handleDiscardCards` — last discard resolved.
3. `playKnight` — note: `playKnight` pushes the source phase onto `phaseStack` *before*
   entering, so `popPhaseOrMain` correctly returns to `TURN_START`/`MAIN_PHASE` if the
   knight finds no legal target (the card is still consumed — acceptable).

`getStateForPlayer` needs no change (friendly robber uses only public fields).

### New error code — `games/catan/shared/constants.js`

Add `FRIENDLY_ROBBER_PROTECTED: 'FRIENDLY_ROBBER_PROTECTED'` to `ERRORS` for a clear
client toast.

### Frontend — `games/catan/frontend/components/RobberDragLayer.jsx`

In the `onUp` handler, before `setPending`, gate the staged hex with
`isLegalRobberTarget(gameState, currentPlayerId, target.q, target.r)`. Illegal hexes don't
stage (the server still rejects as a backstop). The instruction banner notes that hexes
adjacent to protected players are off-limits when friendly robber is on.

*(Optional polish, not required: dim/disallow illegal hexes visually in
`InteractiveBoard`. Deferred.)*

---

## § 4 — Testing (TDD)

**`variants.js`**
- `defaultVariants()` returns every key at its declared default.
- `validateVariantBag`: accepts a valid bag; returns null on a bad enum value and on a
  non-boolean for a boolean key; ignores unknown keys.

**RoomManager `updateSettings`** (`index.integration.test.mjs` patterns)
- Valid catan bag (e.g. `{ friendlyRobber: true }`) is accepted and deep-merged without
  clobbering siblings (`map`).
- Illegal value (bad map enum, non-boolean friendlyRobber) → update rejected (returns
  false), room settings unchanged.

**Engine — friendly robber**
- Off → robber may move onto a hex touching a low-VP opponent (unchanged behavior).
- On → placing on a hex touching a protected (≤2 VP) opponent returns
  `FRIENDLY_ROBBER_PROTECTED`; placing on a hex touching only non-protected opponents
  succeeds and allows a steal.
- On, all opponents protected but empty hexes exist → a legal (empty) hex placement is
  required and succeeds with no steal; `FRIENDLY_ROBBER_PROTECTED` on protected hexes.
- On, **no legal hex anywhere** (constructed fixture) → `enterMoveRobber` auto-skips:
  robber stays, phase returns to MAIN_PHASE/source, skip chat message emitted.
- `isProtected` uses public `score` (a player with score 2 but holding a hidden VP card is
  still protected — verifies no effectiveScore usage).

**Engine — defaults**
- `initializeGame` with no settings yields `gameState.settings` equal to
  `defaultVariants()`; with a partial bag, missing keys fall back to defaults.

---

## File change summary

| File | Change |
|------|--------|
| `games/catan/shared/variants.js` | **new** — table + helpers |
| `games/catan/shared/robberRules.js` | **new** — friendly-robber predicates |
| `games/catan/shared/constants.js` | add `FRIENDLY_ROBBER_PROTECTED` error |
| `shared/game-registry.js` | add `variants` to catan entry |
| `platform/server/src/core/RoomManager.js` | generic schema-driven settings validation/merge |
| `games/catan/backend/engine.js` | defaults from table; `enterMoveRobber`; friendly placement check |
| `platform/web/src/pages/Room.jsx` | auto-render variant rows; `HelpHint`; extend `SettingRow` |
| tests | variants, RoomManager, engine friendly-robber + defaults |

---

## Addendum — Balanced dice (weighted, no-pool)

Added after the framework + friendly robber. Default **off**.

### Model
A deck/pool would become predictable as it empties. Instead, keep a running
histogram and re-weight the 11 totals each roll toward the under-represented ones:

```
weight(t) = FREQ(t) · exp( K · (expected(t) − observed(t)) )
expected(t) = FREQ(t)/36 · rolls          FREQ = {2:1,…,7:6,…,12:1}
```

Sample a total ∝ weight, then synthesize a uniformly-random (d1,d2) pair summing to
it for display. Every total always keeps positive weight → the next roll is never
forced/predictable. `K = BALANCE_STRENGTH = 0.5`.

### Files
- `games/catan/shared/balancedDice.js` — pure module: `createDiceBalance`,
  `totalWeights`, `rollBalancedTotal`, `facesForTotal`, `rollBalanced`.
- `games/catan/shared/variants.js` — `balancedDice` table entry (default false).
- `engine.js` — `initializeGame` seeds `gameState.diceBalance` when on;
  `handleRollDice` uses `rollBalanced` when the tracker is present. `diceBalance` is
  public (every roll is announced anyway) so no redaction in `getStateForPlayer`.

### Statistical verification (`balancedDice.test.js` + manual sim)
- **Unbiased:** over 200k rolls the empirical distribution matches the theoretical
  2d6 curve to two decimal places for every total.
- **More balanced:** over 20,000 games of 72 rolls, mean sum-of-squared-deviation
  from the ideal counts is **10.3 (balanced) vs 63.8 (pure random) — an ~84%
  reduction**. The automated test asserts balanced < 60% of random.
- **Non-degenerate:** all totals keep positive weight from any history; lagging
  totals are boosted above saturated ones.

---

## Addendum — `number` variant type + discard limit & goal VP

Extends the framework with a third schema type so numeric rule values are
configurable. Turn time limit is deliberately **not** here — it needs a runtime
timer subsystem and gets its own spec.

### `number` type
`{ key, type:'number', default, min, max, step:1, nullable?, resolveDefault?, warn?, label, hint, description }`
- Validated (both `validateVariantBag` and the RoomManager loop) as an integer in
  `[min, max]`. If `nullable` is set, the value may also be `null` (= "use engine
  default"); `null` is illegal otherwise.
- `resolveDefault(playerCount) → number` — for nullable entries, the concrete number
  the UI DISPLAYS while the stored value is `null` (e.g. goalVp → `getVpToWin`).
- `warn(value) → string | null` — UI-only advisory shown under the row; backend
  ignores it.
- UI (`Room.jsx`): a draggable `NumberSlider` (always visible) plus a **默认** button
  that snaps the value to its default (`null` for nullable entries, else `default`).

### Entries
- `discardLimit` — `default 7, [5,20]`. `handleRollDice` reads
  `settings.discardLimit ?? 7`; the rob-on-7 chat line prints the configured limit.
- `goalVp` — `default null, [5,20]`, `nullable`, `resolveDefault = getVpToWin`.
  `checkVictory` reads `settings.goalVp ?? getVpToWin(playerCount)`. The 默认 button
  stores `null` (displays 15 for 2p / 10 for 3-4p). `warn`: < 10 → "may end early",
  > 15 → "may be hard to end".

### Tests
- `variants.test.js` — number range/integer/null-only-when-auto; `goalVp.warn`.
- `RoomManager.catan.test.js` — number accept/reject incl. null gating.
- `engine.ruleVariants.test.js` — discard fires at `hand > limit` (default 7 and
  custom 9); victory at a fixed `goalVp` and at the auto player-count target.
