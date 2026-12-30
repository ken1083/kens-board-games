# Dev Scenarios

[Documentation index](README.md) · [Game development](game-development.md) · [UI/UX](ui-ux.md)

Per-game notes: [Battle Line](dev-scenarios/battle-line.md) · [Catan](dev-scenarios/catan.md) ·
[For Sale](dev-scenarios/for-sale.md) · [High Society](dev-scenarios/high-society.md) ·
[Marrakech](dev-scenarios/marrakech.md) · [No Thanks](dev-scenarios/no-thanks.md) ·
[Treasure Hunt](dev-scenarios/treasure-hunt.md) · [Platform and shared UI](dev-scenarios/platform.md)

A **dev-only** way to open any game in a fixed, reproducible state, without real players.
The URLs are deterministic, so browser agents and humans get the same screen.

> Dev routes use `import.meta.env.DEV` and are not in production builds. Server seeding and
> teardown handlers reject production use; live bots also need the development-session endpoint.

## Contents

1. [Quick start](#quick-start)
2. [Modes](#modes)
3. [The `/dev` workbench](#the-dev-workbench)
4. [The scenario page and dock](#the-scenario-page-and-dock)
5. [URL parameters](#url-parameters)
6. [Scenario contract](#scenario-contract)
7. [Player counts and spectators](#player-counts-and-spectators)
8. [`window.__dev`](#window__dev)
9. [Seeded RNG](#seeded-rng)
10. [Adding scenarios](#adding-scenarios)
11. [File map](#file-map)

---

## Quick start

1. Run `npm run dev` from the repository root, or reuse a running one instead of starting
   a second. Vite serves `http://localhost:5173` and proxies `/api` and `/socket.io` to the
   backend on `http://localhost:3000`, which supplies `/api/session` for every mode and
   development sessions for **live**.
2. Open `/dev`, or use the DEV link in the lobby. Filter by game, mode, stage, topic or
   source, or search by name.
3. Pick a mode on the scenario card. **view** checks the final layout, **animate** or
   `window.__dev` checks transitions, and **live** checks real sockets and bots.
4. Check the desktop and mobile sizes that matter, the browser console, dark mode when
   supported, and reduced motion for animation changes.

If no relevant scenario exists, report that verification gap instead of claiming browser
verification. `/dev` is the scenario inventory; there is no separate list to keep in sync.

## Modes

| Mode | Game server? | Use it for |
|---|---|---|
| **view** | No | One frozen state: layout, typography, spacing |
| **animate** | No | A deterministic sequence of states: dice, flying cards, deals |
| **live** | **Yes** | Real engine plus scripted bots: backend run-through |

"No" means no live room or socket action processing; a fresh page still calls `/api/session`.
Every scenario has **view**. **animate** appears when a replay has actions, and **live**
appears when bot policies are configured.

```
/dev/:gameId/:scenarioId?mode=view|animate|live
   view/animate                                  live
   engineRunner.runScenario()                    liveSession.startLiveSession()
   replays the real engine with a seeded rng     creates a real room, bot sockets,
   → frames, redacted by getStateForPlayer       START_GAME, seeds via DEV_SEED_STATE
   devChannel.injectInbound(frame) feeds the
   game's own socket subscription (no server)
```

- **view** injects the final frame once.
- **animate** opens **paused on frame 0**. Use the dock's Previous / Play / Next buttons or
  `window.__dev` to move.
- **live** runs the real socket path; bots react to `GAME_STATE_UPDATED` with deterministic
  presets. Replay settings go through the room's settings validation before start. Live
  rooms are tagged `devScenario`: they are destroyed when the host leaves, closes the tab or
  disconnects, and they are never written to the room snapshot. A frozen browser is noticed after
  about 45 seconds. After a dropped connection the page returns to the workbench and says why.

## The `/dev` workbench

The lobby has one entry, **Development tools**. It leads to two equal tools, **Scenarios** (`/dev`,
which opens first) and **Server logs** (`/dev/logs`). Both show the same header
(`platform/web/src/components/DevHeader.jsx`): back to the lobby, the two tools, language, theme.
Design pages are one level lower: static previews, linked from Scenarios only. Their back link
goes to `/dev`.

- **Filters live in the URL**: `q`, `game`, `mode`, `stage`, `topic`, `source`. Unknown
  values count as "all". Example: `/dev?game=marrakech&topic=layout`.
- **The filter bar scrolls away** with the page. Once it is above the screen, a Back to
  filters button (an arrow at bottom right on phones, bottom centre from 640px, clear of the mode
  buttons) returns to it and moves keyboard focus there.
- **Search** covers game names, labels and descriptions in all three languages. Game names
  come from `games.json`, as in the lobby, so a zh-TW page shows 卡坦島.
  Simplified and Traditional Chinese are matched as written.
- **Language**: the select next to the theme toggle switches labels, tags and page text
  between English, 简体中文 and 繁體中文. The modes are named
  View / Animate / Live, 查看 / 逐帧 / 实战 and 檢視 / 逐格 / 實戰; the URL values stay `view`, `animate` and
  `live`. Chinese scenario text uses the Chinese names, which a test checks. Page text lives in
  `platform/web/src/pages/devWorkbenchCopy.js`.
- **Design pages**: a row of links below the filters opens the standalone
  preview pages (`/dev-ui/...`). They have no game state, so they are not scenarios. The list
  is `platform/web/src/pages/devDesignPages.js`; a test fails when `App.jsx` adds a `/dev-ui`
  route that the list misses.
- **Server logs** (`/dev/logs`): what the server did, as sentences in the page language.
  - **Local** shows the running `npm run dev` server live. The server keeps its latest 2000 lines in
    memory and streams them from `/api/dev/logs`; the page reconnects after a restart. The list
    stays still while it is paused or scrolled down, and a button shows how many lines are new.
  - **Paste** reads lines copied from Render's Logs page or a terminal. They stay in the browser and
    are not saved. Production logs start at `info`. Moves that break a rule are in them; `debug`
    lines, such as a move while no game runs, are not. An error that the terminal prints over
    several lines is read as one line with its stack. Terminal lines have only the time of day, so
    the page counts the days back from today.
    Six examples load with one click: a full game, a game error, a server crash, a failed start,
    blocked requests and rare errors. They were recorded from a real server with faults put in on
    purpose. To add one, save `platform/web/src/lib/dev/logSamples/<name>.txt` and name it under
    `samples` in `devLogsCopy.js`; a test checks that the page knows every line in it.
  - **All logs** filters by text, problems, time, type, level, room, player and game. Time takes a
    start, an end or both, to the minute; a bar of the chart fills it in. Type, level, room, player
    and game take several values: a line needs one of them in each filter. It groups by room, player,
    game, type or level. Export saves the shown lines as JSON or CSV, or copies them as text.
    **Table** shows one row per line and one column per field. A column title sorts, filters by
    value or hides the column, and **Columns** picks which ones to show. The filters are shared with
    the list. CSV exported from the table has its fields and order; JSON always has every field.
  - **Problems** puts the same problem on one card: what needs a fix (errors), what is worth a look
    (blocked requests, malformed requests and rooms that no longer exist) and normal refusals.
    A card opens to the error stack and the lines around it. Errors with another message or from
    another game get their own card. A server crash is one card, although Node and npm print it
    again as plain lines. After a fix, reload the page: old errors go away with the old
    server process.
  - **Rooms** shows one room from its first line to its last, with a column per player for up to six
    players. Moves in a row are folded. Lines outside a room, such as connections and links to rooms
    that no longer exist, have their own entry.
  - Click a line for its reason, error stack and every field. Click a field value to see only the
    lines that have it, then its chip to see all the others. Players are named A, B, C… in the order
    they appear. **Code names** shows the raw event names.
  - **Guide** explains the features, every type, event, field and reason, and the values a field can
    have. It has a search. Click a field name in a line to open the guide at that field.
  - The endpoint exists only with `--enable-development-sessions`, like the development sessions.
    Page text lives in `platform/web/src/pages/devLogsCopy.js`, and the guide in
    `devLogsManualCopy.js`. A test fails when the server logs an event, reason, field or value, or an
    engine has an action, without text there.
- **Order**: games follow the registry order (the same as the game filter and the lobby).
  Inside a game, scenarios go opening → mid → end → other and keep their written order within
  a stage.
- **Tags**: Stage is violet, Topic rose and Source grey. The View / Animate / Live badges keep
  sky, amber and green. Hovering a chip or badge shows a one-line explanation, and the Tag
  guide below the filters lists them all for touch screens. The explanations live beside the
  vocabulary in `devRegistry.js` (`SCENARIO_TAG_HINTS`).
- **Coming back** restores the filters, collapsed games and scroll position, through browser Back or the
  scenario page's Workbench / Back to workbench links. Scroll is restored once per visit, so
  later filter changes never jump the page.

## The scenario page and dock

The dock is **one row**, so it covers as little of the game as possible (about 4% of a phone and 3% of a
desktop screen). What does not fit in the row opens in a pop-up and closes again after use.

| Screen | In the bar | Behind the seat button | Behind the wrench |
|---|---|---|---|
| Phone, below 672px | Previous, Play with the frame count, Next, seat | Every seat by name, Spectator | Description, frame slider, mode, Restart and the shared items below |
| Landscape phone or tablet, from 672px | The same, plus mode and Restart | Every seat by name, Spectator | Description, frame slider and the shared items |
| Desktop with a mouse, from 1024px | Everything: frame slider, every seat, mode, Restart | – | Description and the shared items |

The **shared items** are player count, seed, speed, the four dock position buttons and the Workbench link.

The **wrench** changes the size: minimised (only the wrench) → one row → full → minimised. Escape or a click
on the game goes from full back to one row, and closes the seat list. Controls that would do nothing for the scenario are left out. Hover a button for its full name; the
wrench shows the scenario's title. Buttons are at least 44px, or 32px on a desktop with a mouse.

- **Perspective** is a button per seat plus **Spectator** (the eye). Switching keeps the current
  frame, so you can compare what each player sees at the same moment. Live always plays
  as seat 1.
- **Player count** shows only when the scenario supports a range. The spectator count has no
  control; use the `observers` URL parameter, or For Sale's `members-many` for a full room.
- **Mode** shows only when the scenario has more than one.
- **Seed** shows only for [`seedable` scenarios](#seeded-rng), or when the URL already carries a
  `seed`, so you can clear it. **Speed** shows when there are frames to play or bots to pace.
- Both apply on Enter or when the field loses focus. A new seed reloads the scenario; in view
  and animate a new speed only changes playback. The dock stays on screen during a reload, so clicks
  and keyboard focus in it are kept.
- The visible frame is kept in the URL as `frame`, written when playback pauses and left out
  when it is the mode's default. Restart, or a new mode, player count or seed, returns to the
  default.
- The panel follows the page language (en, zh-CN, zh-TW). Its text lives with the workbench copy in
  `platform/web/src/pages/devWorkbenchCopy.js`, which stays out of production. Mode names are
  `SCENARIO_MODES` in `devRegistry.js`.
- The corner and whether the dock is minimised are saved per game in `localStorage` (`dev-dock:<gameId>`).
  Below 384px wide the bar would cover the game's own header buttons, so it starts minimised there.
- The default is **top left**, where every game shows only its title. Bottom corners can
  cover turn buttons on phones; the bottom-right position sits above the mobile GameHub
  button.
- The dock stays above game side panels (z-80) and hides while the GameHub dialog (chat,
  rules) is open. Native `<dialog>` modals always render above it.
- Browser checks hide or find the dock with `[data-dev-dock]`, `#dev-scenario-panel` (wrench) and
  `#dev-scenario-seats`.

Changing perspective or mode stays on the scenario route. Preview protection is set before
game socket subscriptions, and the previous game unmounts until its new frames or session
are ready, so no real `REJOIN_ROOM` is sent for the virtual `DEV` room.

## URL parameters

`/dev/:gameId/:scenarioId`, where `gameId` is the registry id (`battle-line`, `catan`). The
page recomputes from the URL, so a refresh re-runs the scenario.

| Param | Default | Meaning |
|---|---|---|
| `mode` | `view` | `view` \| `animate` \| `live` |
| `seat` | `0` | Seat index, or `spectator` for a read-only view/animate perspective; live always uses seat 0 |
| `players` | `playerCount.default ?? seats.length` | Player count, clamped to the scenario's range |
| `observers` | declared observer count, at least 1 for a spectator | Spectators within the 20-member room limit |
| `seed` | scenario `rngSeed` | RNG seed override |
| `speed` | `900` (animate) / `700` (live) | ms between frames or bot actions; `0` = instant |
| `frame` | last (view) / `0` (animate) | Frame index to open on, counted from 0: `frame=19` shows 20 / 38 |
| `holdLoading` | — | `game` keeps the board loading screen, `state` mounts the board without state; see [loading screens](dev-scenarios/platform.md#loading-screens) |

Example: `/dev/catan/timer-long-name?mode=view&seat=0&players=2&observers=3` shows two
engine players plus three spectators.

## Scenario contract

Each game exports scenarios from `games/<id>/frontend/devScenarios.js`:

```js
export const presets = {                 // bot policies for live mode (optional)
    turn: { minimal(state, botId) { /* → action | null */ } },
};

export const scenarios = [{
    id: 'roll-production',               // unique in the game; never renamed (URLs use it)
    label: { en: 'Dice · resource flight', 'zh-CN': '掷骰 · 资源飞行', 'zh-TW': '擲骰 · 資源飛行' },
    description: { en: 'Short note', 'zh-CN': '简短说明', 'zh-TW': '簡短說明' },
    stage: 'mid',                        // opening | mid | end | other
    topics: ['motion'],                  // 1–2 of: layout rules motion timer assets shared
    seedable: true,                      // optional; replay only, see Seeded RNG
    seats: [{ name: '玩家1 (你)' }, { name: 'Bot 2' }],      // index 0 = viewer/host
    seed: {                              // exactly one of replay | state
        rngSeed: 7,
        replay: { settings: {}, actions: [{ seat: 0, type: 'ROLL_DICE', payload: {} }] },
        // state: ({ ids, seats }) => ({ …full gameState… }),
    },
    bots: { 1: { onMyTurn: 'minimal' } },   // per seat index; enables live mode
}];
```

### Catalog rules

`validateScenario` enforces these for every scenario, and the drift test fails on any breach.

- `label` is `{ en, 'zh-CN', 'zh-TW' }`, all non-empty, written `Area · state`
  (`Buying · opening bid` / `购买 · 开局出价` / `購買 · 開局出價`).
- `description` has the same three locales, all required. Say what the scenario opens on and what to
  check there, in the words the game itself uses. Refer to players by seat number, as the panel does.
- `stage` and `topics` come from the fixed vocabulary in `platform/web/src/lib/dev/devRegistry.js`:
  - stage (required): opening, mid, end, or other for scenarios outside the game flow, such
    as shared room UI
  - topics: layout, rules, motion, timer, assets, shared
- Source (Replay or Constructed) is derived from `seed`, never written by hand.
- Scenario text stays in `devScenarios.js` (dev-only). It must not go into
  `platform/web/src/i18n/locales`, which ships to production.

### Fixture rules

- `seed.replay.actions[].seat` and `bots` keys are seat **indices**, never raw player ids.
  The platform maps index → id per mode (view/animate: viewer id + `dev-seat-N`; live: host
  id + bot ids).
- `seed.replay.actions` is an array or a synchronous `({ ids, seats, seed }) => actions`
  factory, run once for the selected roster. `seed` is the effective seed after the URL
  override. Example: Treasure Hunt adds the third player's setup only when three play.
- Optional `seed.replay.prepare(state)` adjusts the fixture after engine initialization,
  before the first frame. High Society uses it to fix the starting player.
- An action `payload` may be an object or a read-only `state => payload` factory, so guarded
  actions can use the current decision version. No Thanks uses
  `state => ({ roundId: state.roundId, actionSeq: state.actionSeq })`.
- `state` factories receive `{ ids, seats }` and must use `ids[n]` wherever a player id
  appears.
- Prefer `replay`: it is drift-proof and is the only thing **animate** can play. Use `state`
  for boards that legal play cannot reach (winner banners, edge cases).
- A visual gallery may show more copies than a real deck; say so in the description and keep
  it out of Live. Playable fixtures need complete inventories, valid actors and engine-valid
  actions for every supported player count.

## Player counts and spectators

- Without `playerCount`, `seats.length` is fixed. Variable fixtures add
  `playerCount: { min, max, default?, reason? }` within the game's limits, and `seats` must
  supply `max` templates. `reason` documents a fixed or narrow range. With a range, the panel shows it
  under the player count buttons, so it needs all three locales; a fixed count can use a plain note.
  The selected seats are resolved before ids and seeding; factories must build a coherent state
  for them.
- Optional `observers: [{ name, online?, isHost? }]` supplies spectator templates. `observers=` in the
  URL allows 0 to `20 - players`, and at least 1 when viewing as a spectator. In Live, observers are
  authenticated development sessions without seats.
- `seat=spectator` (view/animate) gives every seated player a synthetic id, so the real engine
  produces its spectator projection. Example: `/dev/for-sale/selling-partial?mode=view&seat=spectator`
  shows public checks and card backs, with no hand, bid or pass controls.

| Game | Ordinary scenes | Exceptions |
|---|---|---|
| Treasure Hunt | 2–3 | Default 2; the terminal replay stays at 2 |
| Marrakech | 2–4 | Bankruptcy comparisons need 3–4; numbered Player Intel presets keep their counts |
| Battle Line | 2 | Two-player game |
| Catan | 2–4 | Road-transfer, simultaneous-victory and the asset gallery need 3–4 |
| No Thanks | 3–7 | Numbered layout presets and tie fixtures keep their counts |
| High Society | 3–5 | Exact card-sequence and five-player display replays keep 3 or 5 |
| For Sale | 3–6 | Numbered buying, six-player selling and the 20-member room preset keep their counts |

Synthetic display boards (No Thanks `mid-runs`, `big-pot`, `game-over`; For Sale display
boards; Catan's asset gallery) keep their visible numbers and stay View-only. Changing player
counts never adds Live.

`node platform/web/src/lib/dev/scenario-rosters.browser-check.mjs` checks every scenario's
default and range endpoints, Animate, spectator limits, reload and narrow screens against a
running dev server (`DEV_SCENARIOS_URL`, default `http://127.0.0.1:5191`; `ROSTER_GAMES`
selects games). A full run takes about 10 minutes; it opens a fresh page for every game and every 20 visits.
`node platform/web/src/lib/dev/dock.browser-check.mjs` (same `DEV_SCENARIOS_URL`, under a minute) checks the
dock itself: bad `speed` values, a typed number followed by a click, keyboard focus, Back, and that the bar and
its pop-ups fit six screen sizes in every corner.

## `window.__dev`

Exposed in view/animate so an agent can drive frames without racing a timer:

```js
window.__dev.frames        // all state frames
window.__dev.index         // current frame index
window.__dev.getState()    // current frame
window.__dev.seek(i)       // jump to frame i
window.__dev.step(n = 1)   // advance n frames
window.__dev.play(ms)      // start auto-advance (animate opens paused)
window.__dev.pause()       // stop auto-advance
```

Example: `seek(0)` → screenshot → `step(1)` → screenshot. To capture Catan's dice →
FlyingCards, load `roll-production` in **live** and roll, or append
`{ seat: 1, type: 'ROLL_DICE' }` (the starting player) to the replay and use **animate**.

## Seeded RNG

Engines with seeded scenarios accept an optional final `{ rng = Math.random }` argument on
`initializeGame` / `processAction` and route every shuffle, die and draw through it
(`shared/rng.js#createRng(seed)`, a mulberry32 PRNG).

> **Invariant:** new randomness in such an engine must use the injected `rng`, or scenarios
> stop being deterministic. The default path is unchanged for the server.

Set `seedable: true` on a replay scenario when any seed still produces what its label promises, such
as For Sale's `opening-bid`. Leave it off when the scenario needs its exact cards: High Society's
`faux-pas-lowest` fails with some seeds, and `reverse-faux-pas` would open on another card. The drift
test runs each seedable scenario with ten seeds at its smallest and largest player count, and fails if
one throws or if every seed gives the same result.

## Adding scenarios

1. Create or extend `games/<id>/frontend/devScenarios.js` following the contract and catalog
   rules above. Use `seed.replay` when legal play reaches the state.
2. Route any engine randomness through the `{ rng }` seam.
3. Run `npx vitest run platform/web/src/lib/dev/devScenarios.drift.test.mjs`. The drift test
   discovers every `games/*/frontend/devScenarios.js` by itself and replays each scenario with
   `games/<id>/backend/engine.js`; a scenario file without an engine fails the run.
4. Restart the dev server; `/dev` discovers the file and offers only the modes each scenario
   supports. Disabled games in the registry are skipped.

## File map

| File | Role |
|---|---|
| `games/<id>/frontend/devScenarios.js` | Scenarios and bot presets |
| `platform/web/src/lib/dev/devRegistry.js` | Discovery, validation, vocabulary, filters, dock and return-path helpers |
| `platform/web/src/lib/dev/engineRunner.js` | `replayScenario` (pure) and `runScenario` (lazy engine loader) |
| `platform/web/src/lib/dev/devChannel.js` | `injectInbound`: feeds frames to the game's real subscription |
| `platform/web/src/lib/dev/liveSession.js` | `startLiveSession`: bots and `DEV_SEED_STATE` seeding |
| `platform/web/src/lib/dev/devScenarios.drift.test.mjs` | Replays every scenario through its real engine |
| `platform/web/src/pages/DevWorkbench.jsx` + `devWorkbenchCopy.js` | `/dev` catalog and its trilingual page text |
| `platform/web/src/pages/DevLogs.jsx` + `devLogsCopy.js` + `lib/dev/serverLogs.js` | `/dev/logs` page, its text, log parsing, filters, problems, rooms and export |
| `platform/web/src/pages/DevLogsManual.jsx` + `devLogsManualCopy.js` | Guide of `/dev/logs`: features, fields and values |
| `platform/server/src/utils/devLogs.js` | Keeps and streams the local server's latest log lines (development only) |
| `platform/web/src/components/DevHeader.jsx` | Header of `/dev` and `/dev/logs`; its `tools` list holds the tabs |
| `platform/web/src/pages/devDesignPages.js` | Design pages listed on `/dev` |
| `platform/web/src/pages/DevScenario.jsx` | Scenario route and `window.__dev` |
| `platform/web/src/components/DevScenarioControls.jsx` | The dock |
| `platform/web/src/components/DevPanel.jsx` | Lobby launcher |
| `platform/web/src/components/GameMount.jsx` + `lib/lazyGameComponent.js` | Shared lazy game mount |
| `shared/rng.js` | `createRng(seed)` |
| `platform/server/src/handlers/devHandlers.js` | Host-only, dev-only live seeding and teardown |

Local screenshots and throwaway copies go in `.browser-check/` (ignored by Git and Vitest).
Maintained browser checks live in the owning game's frontend directory.
