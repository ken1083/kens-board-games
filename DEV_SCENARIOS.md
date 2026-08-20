# Dev Scenarios

A **dev-only** system for inspecting any game's UI in a specific, reproducible
situation — without finding players and grinding to that state. Built for a
**browser agent** (deterministic, URL-addressable, no-flake) and equally usable
by a human from the lobby.

> Everything here is gated by `import.meta.env.DEV` (client) / `NODE_ENV !== 'production'`
> (server) and tree-shaken from production builds.

One scenario definition per game feeds **three modes**:

| Mode | Server? | What it's for |
|---|---|---|
| **view** | No | Static layout / typography / spacing of one frozen state |
| **animate** | No | Play a deterministic state sequence → animations (dice, FlyingCards, card deals) |
| **live** | **Yes** | Real engine + scripted bots actually executing — backend run-through |

---

## How it works

```
Lobby ─ <DevPanel/> ─ lists scenarios, links to /dev URLs
                          │
   /dev/:gameId/:scenarioId?mode=view|animate|live&seat=&seed=&speed=
                          │  (platform/web/src/pages/DevScenario.jsx)
        ┌─────────────────┼──────────────────────────┐
     view/animate                                   live
        │                                             │
  engineRunner.runScenario()                   liveSession.startLiveSession()
   replays the REAL engine with a               creates a real room, spawns N
   SEEDED rng → state frames                     scripted bot sockets, START_GAME,
   (real getStateForPlayer redaction)            seeds via DEV_SEED_STATE, then
        │                                         navigates to the real game route
  devChannel.injectInbound('GAME_STATE_UPDATED', frame)
   feeds frames to the component's OWN
   socket subscription (no server)
```

- **view** = inject the final frame once.
- **animate** = inject frames on a timer (and/or drive them by hand via `window.__dev`).
- **live** = the real socket path; bots react to `GAME_STATE_UPDATED` with deterministic presets.

Because `view`/`animate` replay through the **same engine the server runs** (seeded),
scenarios are valid by construction and can't silently drift; an anti-drift test
(`platform/web/src/lib/dev/devScenarios.drift.test.mjs`) replays every scenario in CI.

---

## The per-game contract: `games/<id>/frontend/devScenarios.js`

```js
export const presets = {                 // bot policies for live mode (optional)
    turn:    { minimal(state, botId) { /* → action | null */ } },
    trade:   { accept() {…}, reject() {…} },
    discard: { highest(state, botId) {…} },
    setup:   { 'first-legal'(state, botId) {…} },
};

export const scenarios = [
    {
        id: 'roll-production',                 // unique within this game
        label: '掷骰 · 资源飞行',
        description: 'Short tooltip',
        seats: [{ name: '玩家1 (你)' }, { name: 'Bot 2' }, …],   // N seats; index 0 = viewer/host

        seed: {                                // EXACTLY ONE of replay | state
            rngSeed: 7,
            replay: {                          // preferred: valid-by-construction, animatable
                settings: { /* roomData.settings */ },
                actions: [ { seat: 0, type: 'ROLL_DICE', payload: {} }, … ],
            },
            // state: ({ ids, seats }) => ({ …full gameState… }),   // escape hatch for unreachable boards
        },

        bots: { 1: { onMyTurn: 'minimal', onDiscard: 'highest' }, 2: {…} },  // per-seat (index); enables live mode
    },
];
```

**Rules**
- `seats.length` = N players. Every other field references a player **by seat index**.
- `seed.replay.actions[].seat` and `bots` keys are seat **indices** — never raw player ids.
  The platform maps index → real id per mode (view/animate: viewer id + `dev-seat-N`; live:
  host id + bot socket ids).
- A scenario has **either** `replay` **or** `state` (the registry validates this).
- `state` is a factory receiving `{ ids, seats }` (real ids, index-aligned) — use `ids[0]`,
  `ids[1]`, … wherever a player id appears, so literal states never hard-code placeholders.
- `replay` is preferred (drift-proof + the only thing `animate` can play). Use `state` for
  contrived/terminal boards that aren't reachable by legal play (winner banners, edge cases).

---

## URL & query params

```
/dev/:gameId/:scenarioId
```
| param | default | meaning |
|---|---|---|
| `mode` | `view` | `view` \| `animate` \| `live` |
| `seat` | `0` | which seat index is "you" (perspective; replaces the old A/B toggle) |
| `seed` | scenario `rngSeed` | RNG seed override |
| `speed` | `900` (animate) / `700` (live) | ms between frames / bot actions; `0` = instant |

`gameId` is the **registry id** (e.g. `battle_line`, `catan`). The page recomputes from the
URL, so refresh just re-runs it — no reliance on `location.state`.

---

## `window.__dev` — agent stepper (view / animate)

Exposed only in view/animate so a browser agent can drive frames deterministically instead
of racing the auto-play timer:

```js
window.__dev.frames        // array of state frames
window.__dev.index         // current frame index
window.__dev.getState()    // current frame (for assertions)
window.__dev.seek(i)       // jump to frame i (injects it)
window.__dev.step(n = 1)   // advance n frames
window.__dev.play(ms)      // start auto-advance
window.__dev.pause()       // stop auto-advance
```

Example — verify a transition: `window.__dev.seek(0)` → screenshot → `window.__dev.step(1)` → screenshot.

**Verifying dice → FlyingCards:** load `roll-production` in **live** mode, then click 掷骰 (ROLL_DICE)
at `TURN_START` to watch the real engine's production animation; or append a trailing
`{ seat: 0, type: 'ROLL_DICE' }` action to the replay to capture it as animate frames.

---

## Seedable RNG (battle-line + catan)

`view`/`animate` need reproducible decks/dice, so those engines accept an optional final
argument `{ rng = Math.random }` on `initializeGame` / `processAction` and route every
shuffle/dice/draw through it (`shared/rng.js#createRng(seed)` is a mulberry32 PRNG).

> **Invariant:** any *new* randomness added to the battle-line or catan engine MUST route
> through the injected `rng` (default `Math.random`) or it breaks dev-scenario determinism.
> The default (no-rng) path is unchanged, so the server and existing tests are unaffected.

Other engines get this seam only when they gain scenarios that need it.

---

## File map

| File | Role |
|---|---|
| `games/<id>/frontend/devScenarios.js` | Per-game `scenarios` + bot `presets` |
| `platform/web/src/lib/dev/devRegistry.js` | Glob discovery, `validateScenario`, `assignIds`, `listScenarios`/`getScenario` |
| `platform/web/src/lib/dev/engineRunner.js` | `replayScenario` (pure core) + `runScenario` (lazy engine loader) |
| `platform/web/src/lib/dev/devChannel.js` | `injectInbound` — feed states via the component's real subscription |
| `platform/web/src/lib/dev/liveSession.js` | `startLiveSession` — deterministic bots + `DEV_SEED_STATE` seeding |
| `platform/web/src/pages/DevScenario.jsx` | `/dev/...` route; `window.__dev` stepper |
| `platform/web/src/components/DevPanel.jsx` | Lobby panel linking to the three modes |
| `platform/web/src/components/GameMount.jsx` + `lib/lazyGameComponent.js` | Shared lazy game-component mount (also used by `Game.jsx`) |
| `shared/rng.js` | `createRng(seed)` deterministic PRNG |
| `platform/web/src/lib/dev/devScenarios.drift.test.mjs` | Anti-drift: replays every scenario through the real engine |
| `platform/server/src/index.js` (`DEV_SEED_STATE`) | Host-only, dev-only live-state seeding |

---

## Adding scenarios to a game

1. Create `games/<id>/frontend/devScenarios.js` exporting `scenarios` (and `presets` if you
   want live bots). Use `seed.replay` where the state is reachable by legal play; `seed.state`
   for contrived boards.
2. If you use `replay` for an engine that isn't battle-line/catan, add the `{ rng }` seam to
   that engine first (see above).
3. Add the game's engine + scenarios to `devScenarios.drift.test.mjs` so the anti-drift net
   covers it.
4. Restart the dev server — `DevPanel` auto-discovers the file; the `/dev/:gameId/:scenarioId`
   URLs work immediately. (Disabled games in the registry are skipped.)

---

## Existing scenarios (as of 2026-06)

| Game | Scenarios |
|---|---|
| Battle Line | `fresh-tactics` (replay) · `endgame-winner` (state) |
| Catan | `roll-production` (replay) · `mid-game` (state) · `end-game` (state) |
| Marrakech | `game-over-winner-bankrupt` (state) · `mid-game-bankrupt` (state) · `payment-phase` (state) |

### Marrakech UI checks

These are static `view` scenarios for the Marrakech UI:

| Check | URL |
|---|---|
| End-game modal with winner, normal player, and bankrupt player | `/dev/marrakech/game-over-winner-bankrupt?mode=view&seat=0` |
| In-game board with a bankrupt player | `/dev/marrakech/mid-game-bankrupt?mode=view&seat=0` |
| Payment phase with the pay button | `/dev/marrakech/payment-phase?mode=view&seat=0` |
