# Unified Dev Scenarios — Design

- **Date:** 2026-05-30
- **Status:** Approved (pending written-spec review)
- **Topic:** Merge the static "Dev Preview" panel and the "Debug Game (bots)" panel into one
  scenario system whose primary consumer is a **browser agent**.

---

## 1. Context & Motivation

The repo currently ships two overlapping dev-only tools:

| | **DevPreviewPanel** (preview) | **DebugGamePanel** (debug bots) |
|---|---|---|
| Per-game file | `games/<id>/frontend/previewState.js` | `games/<id>/frontend/debugBot.js` |
| Discovery | `platform/web/src/lib/previewRegistry.js` | `platform/web/src/lib/debugBots.js` |
| Server | None — `socket.emit` globally no-op'd | **Real** server; spawns N real bot sockets |
| Seat model | 2 abstract seats `{ A, B }` | N players (host + bots) |
| Purpose | Freeze-frame a UI state | Live play vs scripted bots |

They are already entangled: `debugBot.js` scenarios reuse `previewState.js` snapshots as their
seed (`seedScenarioId` → `debugBots.js#buildSeedState` resolves it against `getPreviewScenarios`,
then `DEV_SEED_STATE` overwrites live server state). So `previewState.js` already serves double
duty.

### Pain points (today)

1. **Drift, no tests.** Snapshots are hand-authored literal copies of the engine's state shape
   (battle-line `previewState.js` ≈ 209 lines, catan ≈ 386). When an engine field is added/renamed,
   snapshots silently go stale. There is **zero** automated coverage.
2. **Fragile ID remapping.** Preview is authored with 2 abstract seats `{ A, B }`; debug games are
   N-player, so `buildSeedState` deep-clones and *recursively* walks every object key replacing
   `preview-*` placeholder IDs, and forces `botCount === seats − 1` with "ghost player" caveats.
   This `remap()` traversal is the most brittle code in the system.
3. **2-seat ceiling.** The A/B perspective model does not scale to Catan's 4 players.
4. **Filtering is faked.** The real server runs `engine.getStateForPlayer(state, viewerId)` to redact
   hidden info; preview hand-writes `hand: []` for opponents, so preview renders a *different* shape
   than production and never exercises the real redaction path.
5. **Non-determinism.** Engines shuffle decks and roll dice with `Math.random`, so live runs and any
   future animation capture are not reproducible — bad for an agent that must assert on output.
6. **Two of everything.** Two panels, two per-game files, two discovery globs, two ID schemes.
7. **Preview dies on refresh.** State lives only in `location.state`; reloading `/<id>/PREVIEW/play`
   loses it and bounces to the room page.
8. **`socket.emit` monkey-patch.** Preview mode swaps `socket.emit` on the instance globally.

### Primary consumer

The feature exists so a **browser agent** (Claude via the browser/preview tools) can verify real
rendered behavior in three intents:

- **Static design** — layout, typography, spacing of a frozen state.
- **Animations** — FlyingCards, dice tumble, etc. (a *state transition* must be triggered).
- **Backend run-through** — the real engine + socket path actually executing.

Agent-first implies three non-negotiables: **determinism** (seeded, scripted — no flake),
**addressability** (navigate straight to a state by URL), **no-flake entry** (no racing 700ms bot
timers or 4 s ack timeouts for the static/animation checks).

---

## 2. Goals / Non-Goals

### Goals
- One scenario definition per game; `mode` (view / animate / live) is a runtime choice.
- Deterministic by construction (seeded RNG; scripted bots).
- URL-addressable entry usable directly by an agent, robust to refresh.
- Replay scenarios through the **real engine** so seeds can't drift and are valid by construction;
  apply the **real** `getStateForPlayer` redaction in no-server modes.
- One panel, one per-game file, one discovery glob, one seat→ID model (arbitrary N).
- Automated test coverage that fails when a scenario no longer replays cleanly.

### Non-Goals
- Replacing production gameplay, matchmaking, or the real room/session lifecycle.
- Shipping any of this to production builds (everything stays gated by `import.meta.env.DEV` /
  `NODE_ENV !== 'production'`, as today).
- Adding RNG seams to engines that have no scenarios yet (marrakech / treasure-hunt, or any future
  game). They get the seam later, when they get scenarios. (Decision below.)
- Forcing every scenario to be a replay. The literal `state` escape hatch stays. (Decision below.)

### Resolved decisions
- **RNG seam scope:** battle-line + catan only (the only games with dev scenarios today).
- **`seed.state` literal escape hatch:** kept. Reachable states use `replay`; contrived/terminal
  states (winner banners, Scout-9-cards) use a literal `state` factory.

---

## 3. Architecture Overview

```
games/<id>/frontend/devScenarios.js        ← per-game: scenarios[] + presets  (replaces previewState.js + debugBot.js)
games/<id>/backend/engine.js               ← + injectable rng param           (battle-line + catan only)
shared/rng.js                              ← createRng(seed): deterministic PRNG (mulberry32)

platform/web/src/lib/dev/
  ├── devRegistry.js     ← one glob; lists scenarios; seat→id assignment   (replaces previewRegistry.js + debugBots.js)
  ├── engineRunner.js    ← lazy-import engine; seeded replay → frames[] (filtered)
  ├── devChannel.js      ← injectInbound(): feed states via the component's REAL socket subscription
  └── liveSession.js     ← spawn deterministic bots + DEV_SEED_STATE      (cleaned-up debug path; no remap)

platform/web/src/pages/DevScenario.jsx     ← route /dev/:gameId/:scenarioId?mode=… — agent entry
platform/web/src/components/GameMount.jsx  ← shared lazy-mount extracted from Game.jsx (used by Game + DevScenario)
platform/web/src/components/DevPanel.jsx    ← one panel linking to /dev/… URLs  (replaces DevPreviewPanel + DebugGamePanel)

platform/server/src/index.js               ← DEV_SEED_STATE handler UNCHANGED
```

**Data-flow per mode:**

- **view:** `engineRunner.run()` → final frame → `getStateForPlayer(frame, viewerId)` →
  `GameMount` renders the real component with that state; `devChannel.injectInbound` delivers it.
- **animate:** runner returns the *sequence* of frames around `focus`; a timed loop (or the
  `window.__dev` stepper) injects them in order so the component animates each diff. No server.
- **live:** `liveSession` creates a room, spawns deterministic bots, `START_GAME`, then
  `DEV_SEED_STATE` with the runner's final frame (real IDs already baked in → no remap); then
  navigates to the real `/:gameId/:roomId/play` (Game.jsx) so the real socket path drives everything.

---

## 4. The Scenario Contract (`games/<id>/frontend/devScenarios.js`)

```js
// Auto-discovered by platform/web/src/lib/dev/devRegistry.js (Vite glob).

export const presets = {                       // bot policies (migrated from debugBot.js)
  turn:    { minimal(state, botId) { … } },
  trade:   { accept() {…}, reject() {…} },
  discard: { highest(state, botId) {…}, random(state, botId) {…} },
  setup:   { 'first-legal'(state, botId) {…} },
};

export const scenarios = [
  {
    id: 'roll-production',                      // unique within this game
    label: '掷骰 · 资源飞行',
    description: 'Short tooltip',

    seats: [                                    // index-addressed; seat 0 = viewer/host by convention
      { name: '玩家1 (你)' },                   // colors optional; engine assigns if omitted
      { name: 'Bot 2' }, { name: 'Bot 3' }, { name: 'Bot 4' },
    ],

    seed: {
      rngSeed: 42,                              // determinism for replay
      // EXACTLY ONE of `replay` or `state`:
      replay: {                                 // preferred — valid by construction, no drift
        settings: { mode: 'TACTICS' },          // → roomData.settings for initializeGame
        actions: [                              // each: { seat, type, payload }
          { seat: 0, type: 'PLACE_SETTLEMENT', payload: { /* … */ } },
          { seat: 0, type: 'ROLL_DICE', payload: {} },
        ],
      },
      state: ({ ids, seats }) => ({ /* full gameState */ }),  // escape hatch for unreachable states
    },

    focus: { afterAction: 1 },                  // animate mode: index of action whose diff to play; optional → last
    bots: { 1: { onMyTurn: 'minimal', onTradeOffer: 'accept', onDiscard: 'highest' }, /* … */ },
  },
];
```

**Rules**
- `seats` length = N players. Seat indices are how every other field references a player.
- `seed.replay.actions[].seat` and `bots` keys are **seat indices**, never raw IDs. The platform maps
  indices → real player IDs per mode (§6). No placeholder IDs appear in scenario files.
- A scenario provides **either** `replay` **or** `state`, not both. The registry validates this.
- `state` is a factory receiving `{ ids, seats }` (real IDs already substituted) so even literal
  states never hard-code placeholder IDs.
- `room` is **derived** by the platform from `seats` + `gameId` + `seed.replay.settings` — authors no
  longer hand-write the `room` object (eliminates a copy that drifts).

---

## 5. Seedable RNG seam (battle-line + catan)

The seam follows catan's **existing parameter-injection convention** — RNG is an optional final
argument that defaults to `Math.random`, so server and existing tests are byte-for-byte unchanged
unless a caller passes a seeded RNG. No instance state, no `setRng`, no shared-singleton concern.

`shared/rng.js`:
```js
export function createRng(seed = 1) {           // mulberry32 — small, deterministic, no deps
  let a = seed >>> 0;
  return function () {
    a |= 0; a = (a + 0x6D2B79F5) | 0;
    let t = Math.imul(a ^ (a >>> 15), 1 | a);
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}
```

**Catan** (`games/catan/backend/engine.js`, `backend/mapGenerator.js`) — API already accepts
`{ rng = Math.random }` on `initializeGame` / `processAction` and threads it into dice / robber /
steal. Remaining gaps to close:
- `initializeGame` must pass its `rng` into `initialDevDeck(rng)` and `generateBoard({ …, rng })`.
- Module-level `shuffle(arr)` → `shuffle(arr, rng = Math.random)`.
- `mapGenerator.js` `shuffle()` and `generateBoard()` → accept and thread `rng`.

**Battle-line** (`games/battle-line/backend/engine.js`) — bring up to the same convention:
- `initializeGame(players, roomData, { rng = Math.random } = {})`; route the starting-player pick and
  the two `this.shuffle(...)` calls through `rng`.
- `shuffle(array, rng = Math.random)`.
- `processAction(gameState, playerId, action, { rng = Math.random } = {})` (Tactics draws use it).

The dispatcher / server call sites pass no RNG → unchanged behavior. Only `engineRunner` passes
`{ rng: createRng(seed) }`.

---

## 6. In-browser engine runner (`engineRunner.js`)

Dev-only. Engines are pure ESM with no Node built-ins (verified), so they import cleanly in the
browser. The runner uses a **lazy** glob (`import.meta.glob(..., { eager: false })`) so engine code is
loaded only when a scenario actually runs, and is tree-shaken from prod.

```
run(gameId, scenario, { ids, viewerId, seed }) → { frames, finalState, error? }
```

1. lazy `import()` the engine for `gameId`.
2. Build `players` from `scenario.seats` with `ids[i]` as each player's id (+ name).
3. `rng = createRng(seed ?? scenario.seed.rngSeed ?? 1)`.
4. If `seed.state`: `state = seed.state({ ids, seats })`; `frames = [clone(state)]`.
   Else (`seed.replay`):
   - `state = engine.initializeGame(players, { settings }, { rng })`; `frames = [clone(state)]`.
   - For each `action`: `res = engine.processAction(state, ids[action.seat], { type, payload }, { rng })`.
     If `res?.error`, **abort** and return `{ error: "scenario <id> action #<n>: <msg>" }`.
     `frames.push(clone(state))`.
5. Map every frame through `engine.getStateForPlayer?.(frame, viewerId) ?? frame` → **real redaction**.
6. Return `{ frames, finalState: lastFrame }`.

`clone` is `structuredClone` (states are plain JSON-ish). Errors are surfaced loudly (not silently
half-rendered) — a malformed scenario fails fast with scenario id + action index.

---

## 7. Feeding states without a server (`devChannel.js`)

```js
import { socket } from '@services/socket';
// DEV-only. Drive the game component's REAL subscription so it cannot tell the difference.
export function injectInbound(event, payload) {
  socket.listeners(event).forEach((fn) => fn(payload));
}
```

- **view** = `injectInbound('GAME_STATE_UPDATED', finalFrame)` once after mount.
- **animate** = inject frames on an interval (default 900 ms; `?speed=` overrides) or via the stepper.

This replaces the global `socket.emit` monkey-patch for the no-server modes. `setPreviewMode(true)` is
still set so any outbound emits the component makes are swallowed (one-directional: app can't talk to a
server, but we can feed it state through its own real listener). The component, `useGameState`, and all
game UI stay 100 % unmodified.

---

## 8. URL-addressable entry (`DevScenario.jsx`) + agent hook

Route (dev-only): `/dev/:gameId/:scenarioId`

| Query param | Default | Meaning |
|---|---|---|
| `mode` | `view` | `view` \| `animate` \| `live` |
| `seat` | `0` | which seat index is "you" (replaces the A/B toggle; now 0..N-1) |
| `seed` | scenario's `rngSeed` | RNG seed override |
| `speed` | `900` (animate) / `700` (live bots) | ms between frames / bot actions; `0` = instant |

`DevScenario.jsx`:
- Looks up the scenario from `devRegistry`. Missing → clear error screen.
- Builds `ids`: **view/animate** → seat `seat` gets `useIdentity()`'s real playerId, others get stable
  synthetic IDs (`dev-seat-<i>`). **live** → seat 0 = host's real playerId, seats 1..N = bot socket IDs.
- **view/animate:** `engineRunner.run(...)` → render via `GameMount` (real lazy component) with
  `initialGameState = frames[0]`, then `injectInbound` per §7. Recomputed from the URL, so **refresh
  just re-runs it** — no reliance on `location.state`.
- **live:** delegate to `liveSession` (§9); on success, `navigate('/:gameId/:roomId/play')`.

**Agent control hook** (dev-only, view/animate): `window.__dev = { frames, index, step(n=1),
seek(i), getState(), play(ms), pause() }` so an agent can deterministically "seek to frame 2,
screenshot" instead of racing an interval.

`GameMount.jsx` is the lazy-import + `Suspense` + error-boundary block currently inline in `Game.jsx`,
extracted so both `Game.jsx` and `DevScenario.jsx` mount game components identically (no duplication,
no divergence).

---

## 9. Live session (`liveSession.js`)

The cleaned-up successor to `debugBots.js#spawnDebugSession` + `DebugGamePanel`'s orchestration:

1. Host (`emitAck`) `JOIN_OR_CREATE_ROOM`; `CHANGE_SETTINGS { maxPlayers: seats.length }`.
2. Spawn `seats.length − 1` bot sockets; each joins + `TAKE_SEAT` at its index.
3. Host `TAKE_SEAT { 0 }`; `START_GAME`; await `GAME_STARTED`.
4. Build the seed with `engineRunner.run(gameId, scenario, { ids: [host, ...botIds], seed })` →
   `finalState`. Because `initializeGame` already ran with the real IDs, **the recursive `remap()` and
   `expectedSeatCount` ghost-player logic are deleted** — the state's IDs are correct by construction.
5. `DEV_SEED_STATE { roomId, gameType, gameState: finalState }`; await the `GAME_STATE_UPDATED` echo.
6. Wire each bot's reactor (existing `makeBotReactor`) using `scenario.bots[seatIndex]`. Determinism:
   default `onDiscard` = `highest` (was `random`); `?speed=0` removes the action delay.
7. Return `{ botIds, stop() }`; kept in a module-level singleton so navigation doesn't orphan bots.

`DEV_SEED_STATE` server handler is unchanged (host-only, `playing`-only, prod-disabled).

---

## 10. Unified panel (`DevPanel.jsx`) + registry (`devRegistry.js`)

- `devRegistry.js`: single `import.meta.glob('…/games/*/frontend/devScenarios.js')`, validates each
  scenario (`id`, exactly one of `replay`/`state`, `seats` non-empty), maps folder→registry id once,
  skips `enabled: false` games. Exposes `listScenarios()` and `getScenario(gameId, id)`.
- `DevPanel.jsx`: one dev-only Lobby panel. Each scenario row shows game/label/description and three
  links — **[👁 View] [🎬 Animate] [🤖 Play]** — pointing at the `/dev/...` URLs. A seat selector
  (0..N-1) replaces the A/B toggle. Because entries are plain links, the agent and the human use the
  exact same addressable entry points.

---

## 11. File inventory

**New**
- `shared/rng.js`
- `platform/web/src/lib/dev/{devRegistry,engineRunner,devChannel,liveSession}.js`
- `platform/web/src/pages/DevScenario.jsx`
- `platform/web/src/components/{GameMount,DevPanel}.jsx`
- `games/battle-line/frontend/devScenarios.js`, `games/catan/frontend/devScenarios.js`

**Modified**
- `games/battle-line/backend/engine.js`, `games/catan/backend/engine.js`,
  `games/catan/backend/mapGenerator.js` — RNG param seam (§5).
- `platform/web/src/pages/Game.jsx` — use extracted `GameMount`.
- `platform/web/src/pages/Lobby.jsx` — render `DevPanel` instead of the two old panels.
- Add the `/dev/:gameId/:scenarioId` route (dev-only) to the router.
- `DEV_PREVIEW.md` → rewritten as `DEV_SCENARIOS.md`; `CLAUDE.md` Dev-tooling notes updated.

**Deleted (after parity verified)**
- `games/*/frontend/previewState.js`, `games/*/frontend/debugBot.js`
- `platform/web/src/lib/previewRegistry.js`, `platform/web/src/lib/debugBots.js`
- `platform/web/src/components/DevPreviewPanel.jsx`, `platform/web/src/components/DebugGamePanel.jsx`

---

## 12. Migration

1. Land `shared/rng.js` + the engine RNG seam (battle-line, catan) with unit tests — no behavior
   change to server.
2. Land the platform plumbing (`devRegistry`, `engineRunner`, `devChannel`, `GameMount`,
   `DevScenario`, route, `DevPanel`) behind the new `/dev` route while the old panels still exist.
3. Author `games/catan/frontend/devScenarios.js` (richest; has both previews + bots) and
   `games/battle-line/frontend/devScenarios.js`. Reachable situations → `replay`; the existing
   contrived ones (battle-line `endgame-winner`, `scout-9-cards`; catan `endGame`) → `state` factory.
4. Verify parity (every old scenario reachable in the new panel + URL), then delete the old files.

---

## 13. Testing

- **`shared/rng.test.mjs`** — same seed → identical sequence; different seeds differ.
- **`engine.*.test.js`** — add a case per engine: seeded `initializeGame` is reproducible
  (deck order / starting player / catan board identical across two seeded runs); default (no rng) path
  still works.
- **`platform/.../dev-scenarios.test.mjs`** — the anti-drift net: import every game's `devScenarios`,
  and for each `replay` scenario run it through the real engine asserting no `{ error }` and basic
  invariants (`players.length === seats.length`, `phase` present). This is run in the Node vitest suite
  (engines import in Node too). This is the coverage that does not exist today.
- Keep `platform/server/src/index.integration.test.mjs` green (DEV_SEED_STATE unchanged).

---

## 14. Error handling

- Runner: `initializeGame` throw or `processAction → { error }` aborts with
  `"scenario <id> action #<n>: <msg>"`; `DevScenario` renders a clear error screen (never a half-board).
- Engine lazy-import failure → error screen naming the game.
- `devRegistry` validation failure (both/neither of `replay`/`state`, empty `seats`, dup id) → the
  scenario is dropped and a `console.error` names the offending file.
- `liveSession` keeps the existing ack-timeout rejects; surfaced in `DevPanel`.

---

## 15. Risks & caveats

- **Browser-safe engines.** Importing `backend/engine.js` client-side requires engines stay free of
  Node built-ins. True today; the `dev-scenarios.test.mjs` + a lint note guard it. (Future games that
  want in-browser scenarios must keep their engine browser-safe.)
- **`replay` requires legal action sequences.** Authors must script valid moves; the runner's
  fail-fast errors make mistakes obvious. Contrived/terminal states stay on the `state` escape hatch.
- **Determinism depends on engine RNG discipline.** Any *new* `Math.random` added to battle-line /
  catan outside the `rng` seam silently breaks reproducibility. Call it out in `CLAUDE.md`.
- **Disabled-game visibility.** `devRegistry` skips `enabled: false` games (matching today's
  `previewRegistry`). All four registered games — treasure-hunt, marrakech, battle-line, catan — are
  currently enabled, so battle-line + catan scenarios list normally. (The `games/spyfall/` folder is
  not registered, so it never appears regardless.)
