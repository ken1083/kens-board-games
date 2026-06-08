# Catan Turn Time Limit — Design

**Date:** 2026-06-06
**Status:** Approved decisions (pending spec review)

## Overview

An optional, host-configurable per-phase time limit. When a player takes too long,
the **server** (authoritative) performs the minimal legal auto-action for the current
phase and the game advances, so an AFK or disconnected player can never stall the table.

Default **off** (无限制) — casual games are unaffected.

### Locked decisions

- **One auto-action per expiry**, then the timer re-arms for the next phase (no
  auto-playing a whole turn in one shot). Exception: a phase's *full obligation* is
  resolved in its one expiry (robber = move **+** steal; setup = settlement **+** road;
  discard = every pending player). The one deliberate non-chain: a TURN_START auto-roll
  does **not** also end the turn — the player still gets their MAIN_PHASE timer.
- **All phases incl. setup** are covered.
- **Timer keeps running through disconnects** (the client auto-reconnects; a gone player
  is auto-played).
- **Setting = enum**, rendered as a discrete stepped slider:
  `{30s, 60s, 120s, 300s, 600s, 900s, 无限制}`, default 无限制.
- **Per-phase split** (only when a limit is set):
  - `ROLL_TIMER_SEC = 15` — roll (TURN_START), one click.
  - `INTERRUPT_TIMER_SEC = 30` — out-of-turn actions that need a moment's thought and may
    involve *other* players: WAIT_DISCARD and Fog-Island gold-pick.
  - configured `turnLimitSec` — the active player's substantive decisions (setup, main,
    robber, road-building).
- **无限制 = no limit for ANYTHING.** When `turnLimitSec` is null, roll / discard /
  gold-pick are unlimited too — the fixed 15s/30s only exist while a limit is set.
- **Year of Plenty / Monopoly:** Option A — these stay atomic; an open picker just
  closes on timeout, the card is **not** consumed (no engine change).
- **Countdown UI** lives on the IntelRail card of whoever the timer waits on (current
  player for most phases; each still-pending player during WAIT_DISCARD / gold-pick).
  One shared, server-synced number. **Text turns red when ≤ 10s remain.**
- **Timeout messages** are explicitly labeled (e.g. `⏱ 超时 · {name} 自动掷骰`) so the log
  shows the action was forced by the timer, not chosen.

### Non-goals

- No pause/grace on disconnect.
- No separate per-phase configurable durations (one configured value + one fixed short
  constant).
- No change to YoP/Monopoly mechanics.

---

## § 1 — Setting (framework: enum + discrete-slider rendering)

New variant in `games/catan/shared/variants.js`:

```js
{
  key: 'turnLimitSec',
  type: 'enum',
  slider: true,                 // render as a discrete stepped slider, not a <select>
  default: null,                // 无限制 (feature off)
  options: [
    { value: 30,  label: '30 秒' },
    { value: 60,  label: '1 分钟' },
    { value: 120, label: '2 分钟' },
    { value: 300, label: '5 分钟' },
    { value: 600, label: '10 分钟' },
    { value: 900, label: '15 分钟' },
    { value: null, label: '无限制' },
  ],
  label: '回合时限',
  hint: 'Turn limit',
  description: '每个待操作阶段的用时上限。超时自动执行该阶段默认操作（掷骰/弃牌/移动强盗/结束回合等），'
             + '一次超时解决一个阶段。掷骰固定 15 秒，弃牌与金矿选牌固定 30 秒。无限制 = 关闭全部计时。',
}
```

- **Validation:** the existing `enum` path already accepts any `options[].value` incl.
  `null`. No change to `validateVariantBag` / RoomManager.
- **`describeVariants`:** the existing enum branch resolves the label (`null → 无限制`).
  Shown as a non-accent chip in the in-game rail.
- **New UI — `EnumSlider`** (`Room.jsx`): `<input type=range min=0 max=opts-1 step=1>`
  whose index maps to `options[idx].value`; dragging snaps through the stops; the current
  option's label is shown. `VariantRow` picks it when `variant.type === 'enum' && variant.slider`;
  plain enums keep the `<select>`. Read-only (non-host) shows the resolved label.

---

## § 2 — Timer model

Constants (engine): `ROLL_TIMER_SEC = 15`, `INTERRUPT_TIMER_SEC = 30`.

When `settings.turnLimitSec` is falsy (`null`) → **no deadlines anywhere** (roll, discard,
gold included). Otherwise `durationForPhase` resolves with this **priority order**:

| Priority | Condition | Duration |
|---|---|---|
| 1 | `turnLimitSec` is null | `null` (unlimited — overrides everything) |
| 2 | `END_GAME` | `null` |
| 3 | any `pendingGoldChoices` owed | `INTERRUPT_TIMER_SEC` (30s) — may involve other players |
| 4 | `WAIT_DISCARD` | `INTERRUPT_TIMER_SEC` (30s) |
| 5 | `TURN_START` | `ROLL_TIMER_SEC` (15s) |
| 6 | else (`SETUP_*`, `MAIN_PHASE`, `MOVE_ROBBER`, `ROAD_BUILDING`) | `turnLimitSec` |

Gold-pick is checked **before** the phase so it gets 30s even though its host phase
(SETUP/MAIN) would otherwise use the configured timer.

The deadline resets on **every** successful action (progress restarts the clock). During
WAIT_DISCARD / gold-pick the deadline is shared across all pending players; any pending
player acting resets it.

---

## § 3 — Engine hooks (Catan)

Two new methods. The platform calls them generically; games that don't define them are
simply never timed.

### `refreshTurnDeadline(gameState)`

```js
// Sets gameState.turnDeadline (epoch ms) or null.
const sec = durationForPhase(gameState);   // null when feature off / END_GAME
gameState.turnDeadline = sec ? Date.now() + sec * 1000 : null;
```

`durationForPhase`: see the § 2 priority table — `null` when `turnLimitSec` is falsy or
END_GAME; `INTERRUPT_TIMER_SEC` for pending gold or WAIT_DISCARD; `ROLL_TIMER_SEC` for
TURN_START; `turnLimitSec` otherwise.

`turnDeadline` is **public** (broadcast, not redacted) so every client renders one synced
countdown. Called at the end of `initializeGame`, after each successful `processAction`
(via a platform passthrough), and at the end of `processTimeout`.

> Implementation note: `processAction` has many early returns. Rather than thread the
> refresh through each, the platform calls `gameDispatcher.refreshTurnDeadline(gameType,
> gameState)` once after a successful action. `initializeGame` calls the engine-internal
> deadline helper directly before returning state.

### `processTimeout(gameState, { rng })`

Performs the one auto-action that discharges the current phase's obligation, reusing the
existing handlers with synthesized payloads, returns `{ chatMessages }`, then calls
`refreshTurnDeadline`. Auto-actions:

| Phase / state | Auto-action |
|---|---|
| any `pendingGoldChoices` (any phase) | for **every** owed player, pick random affordable resources for their full owed count |
| `SETUP_*`, no `pendingSetupRoad` | place a random **valid** settlement, then its connected road (full setup placement) |
| `SETUP_*`, `pendingSetupRoad` set | place a random valid connected road |
| `TURN_START` | auto-roll (does **not** chain to end-turn) |
| `WAIT_DISCARD` | for **every** still-pending player, discard `required` random cards from their hand |
| `MOVE_ROBBER`, `pendingSteal` set | steal from a random candidate |
| `MOVE_ROBBER`, no steal yet | move robber to a random **legal** hex (friendly-robber aware via `isLegalRobberTarget`); if that yields candidates, immediately steal a random one; if no legal hex, skip (robber stays) |
| `ROAD_BUILDING` | place all remaining free roads at random valid spots; forfeit any with no legal spot |
| `MAIN_PHASE` | end turn (clears `pendingTrade`, `pendingSteal`, etc. — already in `handleEndTurn`) |

Each auto-action emits a system chat line **explicitly marked as a timeout**, e.g.
`⏱ 超时 · {name} 自动掷骰 …` / `⏱ 超时 · {name} 自动弃 N 张` — so the log distinguishes a
forced action from a chosen one.

### New auto-picker helpers (engine-internal, built on existing validators)

- `randomSetupSettlement(gameState, color, rng)` — scan all hex vertices, keep those where
  `canPlaceSettlement(..., { ignoreRoadRule:true })`, pick one.
- `randomSetupRoad(gameState, color, pending, rng)` — edges where `canPlaceSetupRoad` holds.
- `randomBuildRoad(gameState, color, rng)` — edges where `canPlaceRoad` holds (road-building).
- `randomLegalRobberHex(gameState, currentId, rng)` — hexes where `isLegalRobberTarget`.
- `randomDiscard(player, required, rng)` — multiset draw of `required` cards from `resources`.
- `randomGoldResource(gameState, rng)` — a resource with `bank > 0`.

Vertices/edges are enumerated as `(q,r,0..5)` over `gameState.map`, deduped by
`vertexKey` / edge key. All reuse `shared/placementRules.js` + `shared/robberRules.js`.

### Dispatcher (`GameDispatcher.js`)

Add thin passthroughs (mirroring `getStateForPlayer`):
- `refreshTurnDeadline(gameType, gameState)` → `engine.refreshTurnDeadline?.(gameState)`
- `processTimeout(gameType, gameState, opts)` → `engine.processTimeout?.(gameState, opts)`
  (returns `{ chatMessages }` or `null` if the engine has no handler).

---

## § 4 — Server timer (platform, `index.js`)

- `const roomTimers = new Map();   // roomKey → setTimeout handle`
- `armTurnTimer(room)`:
  - clear `roomTimers.get(key)`;
  - if `room.status === 'playing'` and `room.gameState?.turnDeadline` is a future ts,
    `setTimeout(() => handleTurnTimeout(room), deadline - Date.now())` and store the handle.
- `handleTurnTimeout(room)`:
  - `const res = gameDispatcher.processTimeout(room.gameType, room.gameState, { rng: Math.random });`
  - broadcast `res.chatMessages` as system `NEW_CHAT_MESSAGE` (same as GAME_ACTION);
  - `emitPerPlayer(room, 'GAME_STATE_UPDATED', …)`;
  - `armTurnTimer(room)` (re-arm from the engine's fresh `turnDeadline`).
- **Arm** after: `START_GAME` (post-init), every successful `GAME_ACTION` (after calling
  `gameDispatcher.refreshTurnDeadline`), `DEV_SEED_STATE`, `RESTART_GAME`.
- **Clear** (`clearTurnTimer(key)`) on: game end (`phase === END_GAME` → arm becomes a
  no-op since `turnDeadline` is null, but clear explicitly), `LEAVE_ROOM`, room close,
  `FORCE_BACK_TO_ROOM`, and when a room is swept/removed.
- The timer is **not** paused on `disconnect` (per decision).

> Guard: `processTimeout` must be defensive — if called when `turnDeadline` is null/past
> a terminal state, it returns `null` and arms nothing. Re-arm always reads the *current*
> `turnDeadline`, so a race (action lands just as the timer fires) self-heals on the next
> broadcast.

---

## § 5 — Client

### Countdown (IntelRail)
`PlayerIntelCard` shows a countdown badge when the timer is waiting on **that** player:
- waiting set = current player for most phases; **all** `pendingDiscards` players during
  WAIT_DISCARD; **all** `pendingGoldChoices` players during a gold-pick window.
- A shared `useCountdown(turnDeadline)` hook ticks `Math.max(0, turnDeadline - Date.now())`
  each second, rendered as `MM:SS` (or seconds). Read-only; the server enforces the cutoff.
- **The text turns red when ≤ 10s remain.**
- When `turnDeadline` is null (feature off / END_GAME) → no badge.

A shared hook `useCountdown(turnDeadline)` returns the remaining seconds; the card decides
whether to show it.

### Closing panels on turn change (#3, and YoP/Monopoly #2 = Option A)
When it stops being the viewer's turn (or `turnDeadline` passes for them), the Board closes
any open client modals — trade panel, trade proposal, dev-card resource pickers
(YoP/Monopoly), steal picker — so an unconfirmed action silently vanishes (nothing
happens; cards not consumed). Implemented by keying modal visibility on "is it still my
turn / my pending action," which already largely holds; audit each modal to ensure it
unmounts/handles `currentPlayerIndex` / phase changes.

---

## § 6 — Tests (TDD)

**Engine — `engine.turnTimer.test.js`**
- `refreshTurnDeadline`: future ts for each timed phase with the right duration (15s for
  TURN_START/WAIT_DISCARD, configured for others); `null` for END_GAME and when
  `turnLimitSec` is null.
- `processTimeout` per phase (seeded rng):
  - SETUP → a legal settlement + connected road appear; piece counts/score update.
  - TURN_START → dice rolled, phase advances (and does **not** end turn).
  - WAIT_DISCARD with two over-limit players → each loses exactly `required` owned cards,
    phase → MOVE_ROBBER.
  - MOVE_ROBBER → robber on a friendly-legal hex; a steal occurs when a candidate exists;
    skips cleanly when no legal hex.
  - MOVE_ROBBER with `pendingSteal` → a candidate is robbed.
  - ROAD_BUILDING → remaining free roads placed at legal spots (or forfeited).
  - gold-pick pending → a resource with bank stock is taken.
  - MAIN_PHASE → turn ends, `pendingTrade` cleared.
- Auto-pickers only ever return engine-legal moves (fuzz a few seeded boards).

**Variants** — `turnLimitSec` enum present; `describeVariants` resolves `null → 无限制`.

**Platform timer wiring** — light: a unit test that `armTurnTimer` schedules/clears given
a `turnDeadline`, using fake timers (`vi.useFakeTimers`) and a stub room; full socket-path
timing is manually verified.

---

## § 7 — File change summary

| File | Change |
|---|---|
| `games/catan/shared/variants.js` | `turnLimitSec` enum entry (+ `slider` flag) |
| `games/catan/shared/constants.js` | `SHORT_TIMER_SEC` (or keep in engine) |
| `games/catan/backend/engine.js` | `refreshTurnDeadline`, `processTimeout`, auto-pickers; set deadline in `initializeGame` |
| `platform/server/src/core/GameDispatcher.js` | `refreshTurnDeadline` / `processTimeout` passthroughs |
| `platform/server/src/index.js` | `roomTimers`, `armTurnTimer`/`clearTurnTimer`/`handleTurnTimeout`, arm/clear wiring |
| `platform/web/src/pages/Room.jsx` | `EnumSlider` for `slider` enums |
| `games/catan/frontend/components/hud/IntelRail.jsx` | countdown badge + `useCountdown` |
| `games/catan/frontend/Board.jsx` (+ modals) | close open panels on turn/phase change |
| tests | engine turn-timer suite, variants, dispatcher/timer wiring |

## § 8 — Commit breakdown (planned)

1. Framework: `turnLimitSec` enum + `EnumSlider` UI + in-game chip.
2. Engine: `refreshTurnDeadline` + `processTimeout` + auto-pickers (+ dispatcher passthroughs) — fully unit-tested.
3. Server: `roomTimers` wiring (arm/clear/handle).
4. Client: countdown badge + panel-close audit.
