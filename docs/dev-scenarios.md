# Dev Scenarios

Start here (read only the section your task needs):

- [How it works](#how-it-works) and [URL & query params](#url--query-params)
- [Browser verification workflow](#browser-verification-workflow)
- [Per-game scenario contract](#the-per-game-contract-gamesidfrontenddevscenariosjs) and [Adding scenarios to a game](#adding-scenarios-to-a-game)
- [Existing scenarios](#existing-scenarios-inventory-reviewed-2026-09-24)
- Per-game scenario notes, three-language checks and inventories:
  [Battle Line](dev-scenarios/battle-line.md) · [Catan](dev-scenarios/catan.md) ·
  [For Sale](dev-scenarios/for-sale.md) · [High Society](dev-scenarios/high-society.md) ·
  [Marrakech](dev-scenarios/marrakech.md) · [No Thanks](dev-scenarios/no-thanks.md) ·
  [Treasure Hunt](dev-scenarios/treasure-hunt.md)
- [Platform and shared UI](dev-scenarios/platform.md): three-language review records
  (room, typography, chat, rules reader), room panel, GameHub, chat, rules
  and terminal ranking checks

[Documentation index](README.md) · [Game development](game-development.md) · [UI/UX](ui-ux.md)

A **dev-only** system for inspecting any game's UI in a specific, reproducible
situation — without finding players and grinding to that state. Built for a
**browser agent** (deterministic, URL-addressable, no-flake) and equally usable
by a human from the lobby.

> Client dev routes use `import.meta.env.DEV` and are excluded from production
> builds. Server seeding/teardown handlers reject production use at runtime;
> live bots also need the explicitly enabled development-session endpoint.

One scenario definition can feed **up to three modes**:

| Mode | Live game server? | What it's for |
|---|---|---|
| **view** | No | Static layout / typography / spacing of one frozen state |
| **animate** | No | Play a deterministic state sequence → animations (dice, FlyingCards, card deals) |
| **live** | **Yes** | Real engine + scripted bots actually executing — backend run-through |

All modes still require the app's `/api/session` bootstrap on a fresh page load.
Run `npm run dev` from the repository root to supply both frontend and backend:
Vite serves `http://localhost:5173` and proxies `/api` and `/socket.io` to the
backend on `http://localhost:3000`. Reuse a dev server that is already running
instead of starting a second one.
“No” means no live game room/socket action processing, not an offline application.

Fixed 2026-10-06: changing **Perspective seat** or **Mode** stays on the
scenario route. Preview protection is set before game socket subscriptions and
remains active across replay reloads; changing parameters immediately unmounts
the previous game until its new frame/session is ready. This prevents real
`REJOIN_ROOM` requests for the virtual `DEV` room and the resulting `/dev`
redirect. Swallowed preview emits also consume Socket.IO's timeout/volatile
modifiers, so the next live request uses its normal acknowledgement signature.

2026-10-06 verification: all seven games' controls kept the scenario URL for
seat 0 → spectator → seat 1; For Sale also passed View ↔ Animate and
View → Live → View (including spectator normalization to live seat 0).
Lifecycle and transport-modifier regression tests are included; this is not
multi-browser production acceptance.

Every scenario has **view**. **animate** appears when a replay has actions; **live** appears
when bot policies are configured.

---

## How it works

```
Lobby ─ <DevPanel/> ─ compact link to /dev
                          │
   /dev ─ searchable/filterable Scenario Workbench
                          │
   /dev/:gameId/:scenarioId?mode=view|animate|live&seat=&seed=&speed=
                          │  (DevScenario + edge control dock)
        ┌─────────────────┼──────────────────────────┐
     view/animate                                   live
        │                                             │
  engineRunner.runScenario()                   liveSession.startLiveSession()
   replays the REAL engine with a               creates a real room, spawns N
   SEEDED rng → state frames                     scripted bot sockets, START_GAME,
   (real getStateForPlayer redaction)            seeds via DEV_SEED_STATE, then
        │                                         stays inside the /dev route
  devChannel.injectInbound('GAME_STATE_UPDATED', frame)
   feeds frames to the component's OWN
   socket subscription (no server)
```

- **view** = inject the final frame once.
- **animate** = inject frames on a timer (and/or drive them by hand via `window.__dev`).
- **live** = the real socket path; bots react to `GAME_STATE_UPDATED` with deterministic presets. Replay settings are also passed through the real room's settings validation before start, so registered variants and modes remain consistent on restart. Use the game's namespaced settings bag for variants. Live rooms are tagged `devScenario` (ignored in production): they are destroyed as soon as the host leaves the scenario, closes the tab or disconnects, and are never written to the room snapshot.

The `/dev` workbench searches both English and Chinese game names. Its game filter uses
English names and includes every registered game, even before that game has a scenario.
Game headings show both names and use a native disclosure toggle to collapse each group.

Because `view`/`animate` replay through the **same engine the server runs** (seeded),
replay actions are checked against the engine. The anti-drift test
(`platform/web/src/lib/dev/devScenarios.drift.test.mjs`) covers explicitly registered
scenario modules in CI. Literal state factories do not prove legal reachability,
and newly discovered files must be added to the test before they are covered.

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
- Without `playerCount`, `seats.length` is the fixed player count. Variable fixtures opt in with `playerCount: { min, max, default?, reason? }`, within the registered game's limits; `seats` must supply `max` templates. `default` is an integer within that range and preserves the original fixture count when more templates are added; when omitted it remains `seats.length`. Fixed or narrower regression fixtures explain their constraint in `reason`, shown below the Players control. The control resolves selected seats **before** IDs and seeding. Factories must build a coherent state for those IDs, including ownership, decks and per-player records; adding count metadata alone does not adapt a hard-coded replay or state. Player references in replay actions and bot configuration use seat indices.
- Optional `observers: [{ name, online?, isHost? }]` supplies spectator templates. The DEV Spectators control selects 0–`MAX_ROOM_MEMBERS - players` (currently 20 total room members), with at least one when viewing as a spectator. Extra spectators receive generated names. Engine seat IDs and room participant IDs match. In View/Animate the first observer uses the spectator viewer's identity; without a template, that viewer is named `You`. The first seated player is the default virtual host unless an observer has `isHost: true`. Live creates authenticated, online development sessions for observers, without seats or bot reactors; simulated `online`/`isHost` flags only apply to preview. Restart/count changes dispose of all created guest sockets and the old room.
- `seed.replay.actions[].seat` and `bots` keys are seat **indices** — never raw player ids.
  The platform maps index → real id per mode (view/animate: viewer id + `dev-seat-N`; live:
  host id + bot player ids).
- `seed.replay.actions` accepts an array or a synchronous `({ ids, seats, seed }) => actions`
  factory. `seed` is the effective RNG seed after the URL override and scenario default
  are resolved. The factory runs once for the selected roster before replay. For example,
  Treasure Hunt adds the third player's configuration actions only when three players
  are selected; its default remains two. Factories expose Animate without being invoked
  during scenario discovery; an empty array remains View-only.
- Optional synchronous `seed.replay.prepare(state)` sets up a controlled fixture
  after real engine initialization, before the first frame and replay actions.
  Per-viewer projection still runs afterward. High Society uses it to fix the
  demonstration starter while production games choose a random first player.
- `seed.replay.actions[].payload` may be a literal object or a synchronous factory
  receiving the current authoritative state. Factories must only read state and return
  the action payload; this lets guarded actions use the current decision version.
  No Thanks uses `state => ({ roundId: state.roundId, actionSeq: state.actionSeq })`.
  Its shuffled cards and turns remain seed-deterministic; `roundId` is a fresh public
  identity on every initialization so prior-round requests cannot apply to a new round.
- A scenario has **either** `replay` **or** `state` (the registry validates this).
- `state` is a factory receiving `{ ids, seats }` (real ids, index-aligned) — use `ids[0]`,
  `ids[1]`, … wherever a player id appears, so literal states never hard-code placeholders.
- `replay` is preferred (drift-proof + the only thing `animate` can play). Use `state` for
  contrived/terminal boards that aren't reachable by legal play (winner banners, edge cases).
- Distinguish synthetic visual fixtures from playable fixtures. A visual asset gallery
  may intentionally show more copies than a physical deck contains; describe that limit
  and keep it out of Live. Playable fixtures need complete authoritative inventories,
  valid actors and engine-valid actions for every supported player count. A passing
  rendered preview alone does not establish those properties.

---

## URL & query params

```
/dev/:gameId/:scenarioId
```
| param | default | meaning |
|---|---|---|
| `mode` | `view` | `view` \| `animate` \| `live` |
| `seat` | `0` | seat index, or `spectator` for a read-only view/animate perspective; live still uses seat 0 |
| `players` | `playerCount.default ?? seats.length` | selected player count, clamped to the fixture's supported range; missing/invalid values use the default; fixed fixtures show a disabled control |
| `observers` | declared observer count, at least 1 for spectator perspective | spectator count within the shared room-member limit; includes the viewer in spectator perspective |
| `seed` | scenario `rngSeed` | RNG seed override |
| `speed` | `900` (animate) / `700` (live) | ms between frames / bot actions; `0` = instant |
| `holdLoading` | — | `game` keeps the board loading screen up, `state` mounts the board without game state; see [loading screens](dev-scenarios/platform.md#loading-screens) for `boot` and `page` |

`gameId` is the **registry id** (e.g. `battle-line`, `catan`). The page recomputes from the
URL, so refresh just re-runs it — no reliance on `location.state`.

Catan `timer-main`, `timer-long-name` and `timer-interrupt` support 2–4 players.
For example, `/dev/catan/timer-long-name?mode=view&seat=0&players=2&observers=3`
shows two actual engine players plus three room spectators. Use the Players/Spectators
controls inside the expandable DEV dock; changing a count rebuilds the scenario and saves
it in the URL. A removed perspective resets to seat 0. Live uses the same counts with
real room membership. Existing fixed fixtures retain their player count. The workbench
shows an allowed range and default separately, such as `2–4 seats · default 2`;
the number of supplied templates is not the default roster size.

### Player ranges across games (2026-11-02)

| Game | Ordinary scenes | Preserved defaults and focused exceptions |
|---|---|---|
| Treasure Hunt | 2–3 | Default 2; exact terminal replay stays at 2. |
| Marrakech | 2–4 | Default 2, or original 4 for the final board; bankruptcy comparisons require 3–4. Numbered Player Intel presets keep their stated counts. |
| Battle Line | 2 | Two-player game; every fixture explains its fixed count. |
| Catan | 2–4 | Original defaults 3 or 4; road-transfer/simultaneous-victory and the two-crown asset gallery require 3–4. Low-road-stock supports 2–4. |
| No Thanks | 3–7 | Default 3; numbered layout presets keep their stated counts, exact tie fixtures keep 3. |
| High Society | 3–5 | Generic auctions default to 3; exact card-sequence, special-result and five-player display replays keep their original 3 or 5. |
| For Sale | 3–6 | Default 3, room-members preview 4; numbered buying, six-player selling and the 20-member room preset retain their stated counts. |

No Thanks `mid-runs`, `mid-runs-public`, `big-pot`, `game-over` and For Sale's
synthetic display boards preserve their original visible numbers rather than
repairing incomplete inventories or inventing a legal match history. Their descriptions
identify that limit; they remain View-only. Catan's asset gallery and its derived
low-stock scene likewise keep illustrative card counts and expose View only.
Changing player counts does not add Live capability to any scene.

Run `node platform/web/src/lib/dev/scenario-rosters.browser-check.mjs` against an
existing dev server (`DEV_SCENARIOS_URL`, default `http://127.0.0.1:5191`).
`ROSTER_GAMES` optionally selects comma-separated game IDs. The check visits each
scene's default and range endpoints, tests Animate where present, spectator limits,
reload and narrow/short controls, and opens endpoint Live rooms only for games
with an existing variable Live scene. Live checks require the development-session
backend. Engine-level roster/supply/privacy assertions live in each game's fixture tests.

### Spectator verification (2026-10-05)

Use `seat=spectator` in **view** or **animate**. Every seated player gets a
synthetic ID; the actual viewer ID remains outside the engine participant list.
The real engine then produces its spectator projection. For example,
`/dev/for-sale/selling-partial?mode=view&seat=spectator` shows public Checks,
submission slots and card backs, with no Your Hand / Bid / Pass / Play Card.
Perspective can be changed in the scenario controls without a full URL load.
Live mode still requires its host at seat 0 and does not simulate an unseated host.

Representative checks: For Sale `selling-partial` and `6-player-buying`, Battle
Line `dense-battlefield`, Catan `mid-game`, Treasure Hunt `opening`, No Thanks
`fresh`, Marrakech `opening`, High Society `opening`. Test at 390×844 and
1440×900 with `mode=view&seat=spectator`; public boards remain visible,
participant-only prompts/hand controls remain absent or disabled, and More /
chat / rules remain available. For Sale retains the separate selling slots and
horizontal public-card scrolling. Catan retains public bank stock and dice,
without another player's private inventory. A separate real-Socket integration
test covers all seven games' start/rejoin/refresh, forged spectator actions,
chat and unseated-host administration; it is not a multi-browser live test.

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

## Seedable RNG

`view`/`animate` need reproducible decks/dice. Engines using this seam accept an optional final
argument `{ rng = Math.random }` on `initializeGame` / `processAction` and route every
shuffle/dice/draw through it (`shared/rng.js#createRng(seed)` is a mulberry32 PRNG).

> **Invariant:** any *new* randomness added to an engine with seeded scenarios MUST route
> through the injected `rng` (default `Math.random`) or it breaks dev-scenario determinism.
> The default (no-rng) path is unchanged, so the server and existing tests are unaffected.

Other engines get this seam only when they gain scenarios that need it.

---

## File map

Local screenshots, throwaway mockups and verification copies stay in `.browser-check/`; Git ignores this directory and Vitest excludes it from test discovery. Keep maintained dev-only previews and browser checks in the owning game's frontend directory, not inside local verification copies.

| File | Role |
|---|---|
| `games/<id>/frontend/devScenarios.js` | Per-game `scenarios` + bot `presets` |
| `platform/web/src/lib/dev/devRegistry.js` | Glob discovery, `validateScenario`, `assignIds`, `listScenarios`/`getScenario` |
| `platform/web/src/lib/dev/engineRunner.js` | `replayScenario` (pure core) + `runScenario` (lazy engine loader) |
| `platform/web/src/lib/dev/devChannel.js` | `injectInbound` — feed states via the component's real subscription |
| `platform/web/src/lib/dev/liveSession.js` | `startLiveSession` — deterministic bots + `DEV_SEED_STATE` seeding |
| `platform/web/src/pages/DevWorkbench.jsx` | `/dev` searchable catalog grouped by game and capability |
| `platform/web/src/pages/DevScenario.jsx` | `/dev/...` route; visible playback state + `window.__dev` stepper |
| `platform/web/src/components/DevScenarioControls.jsx` | Collapsible mode, seat, seed, speed, restart, and frame controls |
| `platform/web/src/components/DevPanel.jsx` | Compact lobby launcher for the workbench |
| `platform/web/src/components/GameMount.jsx` + `lib/lazyGameComponent.js` | Shared lazy game-component mount (also used by `Game.jsx`) |
| `shared/rng.js` | `createRng(seed)` deterministic PRNG |
| `platform/web/src/lib/dev/devScenarios.drift.test.mjs` | Anti-drift: replays every scenario through the real engine |
| `platform/server/src/handlers/devHandlers.js` | Host-only, dev-only live-state seeding and teardown |

---

## Adding scenarios to a game

1. Create `games/<id>/frontend/devScenarios.js` exporting `scenarios` (and `presets` if you
   want live bots). Use `seed.replay` where the state is reachable by legal play; `seed.state`
   for contrived boards.
2. If the engine uses randomness, route it through the optional `{ rng }` seam (see above).
3. Add the game's engine + scenarios to `devScenarios.drift.test.mjs` so the anti-drift net
   covers it.
4. Restart the dev server — the `/dev` workbench auto-discovers the file and generates
   only the modes supported by each scenario. (Disabled games in the registry are skipped.)

---

## Browser verification workflow

1. Reuse an existing `npm run dev` server, or run it from the repository root.
   This supplies `/api/session` for all modes and development sessions for **live**.
2. Open `/dev`, select the affected game and scenario, then use the relevant mode:
   **view** for the final layout, **animate** or `window.__dev` for transitions, and **live**
   for real socket and bot behavior.
3. Check the relevant desktop and mobile sizes, browser console, dark mode when supported,
   and reduced motion for animation changes. If no relevant scenario exists, report that
   verification gap instead of claiming browser verification.

---

## Existing scenarios (inventory reviewed 2026-09-24)

The `/dev` workbench and each game's `devScenarios.js` are the live inventory;
the Scenario inventory table in each per-game file is a navigation aid, not a
browser-verification status table.
