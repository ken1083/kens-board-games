# Dev Scenarios

[Documentation index](docs/README.md) · [Game development](docs/game-development.md) · [UI/UX](docs/ui-ux.md)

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
Run `npm run dev` from the repository root to supply both frontend and backend.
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

### Shared room-member checks

2026-10-07: open `/dev/for-sale/members?mode=view&seat=spectator` for four players, the unseated host Ken and offline observer Amy; More → `成员 · 6` appears above keyboard help. `/dev/for-sale/members-many?mode=view&seat=spectator` provides the room limit of 20 members and a 15-character name. Check filled avatar rings, player/observer groups, self/host/offline labels, list-only scrolling at 320×568 and 568×320, Tab/Shift+Tab cycling, Escape/backdrop/X close and return focus. These virtual presence fixtures do not simulate network delivery.

Member panels also drag by the title text area using Catan's shared hook: verify movement, clamping with an 8px overlay margin, resize recentering, list scrolling and close after dragging. Pointer cancellation/multiple-pointer isolation are covered by unit tests; these checks do not replace physical touch testing.

All seven existing scenarios (`for-sale/members`, `treasure_hunt/opening`, `marrakech/opening`, `battle_line/dense-battlefield`, `catan/mid-game`, `no-thanks/fresh`, `high-society/opening`) passed 320×568 spectator, 568×320 player and 1440×900 spectator checks: correct groups/counts, self labels, reachable close and no horizontal list overflow. Player previews without observer fixtures show `暂无观众`; spectator previews add the viewing identity to the virtual room. Separate real Socket.IO regressions cover observer disconnect/reconnect, retained counts and per-recipient hidden-state projection in all seven games. Physical-device and multi-browser acceptance remain separate.

### Catan panel keyboard checks

Disabled-action explanations and persistent panel rejection feedback reuse the existing keyboard fixtures:

```powershell
$env:CATAN_FEEDBACK_ONLY = '1'
node games/catan/frontend/keyboard.browser-check.mjs
Remove-Item Env:CATAN_FEEDBACK_ONLY
```

This checks non-submitting explanations at 320×568, 568×320 and 1280×900, plus rejection/retry inside discard, steal, player trade, Gold and bank panels. Errors must survive the four-second global toast and an unrelated state update. The bank message must not claim a partially successful batch wholly failed. Results are written to the OS temp directory as `catan-feedback-results.json`. The script hides the developer toolbar only in its own test page so it cannot intercept game controls.

`node games/catan/frontend/robber.browser-check.mjs` checks the unified player-status reminder (not the obsolete turn-banner breakpoint), screen-space touch targets and live pan/drag/confirm/steal behavior across nine portrait/landscape viewports. Resize assertions wait for the layout transition to settle. Both commands use `CATAN_DEV_URL` when provided.

`node games/catan/frontend/map-interaction.browser-check.mjs` uses the existing frozen `mid-game` scenario to check wheel zoom, single-finger map pan, page scrolling outside the map, two-finger map pan/pinch, four illegal robber-drop reasons and confirmation/cancel reachability at all four map edges across seven portrait/landscape viewports. It holds outbound game actions in its own page to prove invalid drops and cancel never submit. Results go to the OS temp directory as `catan-map-interaction-results.json`; set `CATAN_DEV_URL` to the dev origin. The live robber script uses one finger to pan the map and one finger to drag its independent robber handle. Simulated touch does not replace physical-device verification.

`node games/catan/frontend/spacious.browser-check.mjs` checks the existing frozen `asset-gallery` scenario across W/H=999/1000/1001 and H=1279/1280/1281, plus the formerly overflowing large-screen four-player rail. It waits for finite chrome transitions before comparing actual card, font, Bank and turn-control sizes; the intentional second dock row may redistribute a small amount of rail height. Results go to the OS temp directory as `catan-spacious-results.json`. This script, the responsive/portrait/intel checks and the map/robber checks accept `CATAN_DEV_URL` for isolated dev-server verification. Full gesture and physical-device acceptance remain separate.

`node games/catan/frontend/motion.browser-check.mjs` uses the existing frozen `asset-gallery` Board and browser `prefers-reduced-motion` emulation to check CSS/SVG static hints, fog masking, authoritative dice faces, queued/active resource-flight cancellation, runtime preference changes, initial reduced-motion loading and no stale production replay. It injects controlled dice/production and a fog tile through the documented dev channel, holds outbound game actions in its own page, and checks six small/large portrait/landscape viewports. Set `CATAN_DEV_URL` to the dev origin. OS preference settings and physical-device behavior still require manual acceptance; emulation does not establish keyboard-only map play.

Open-panel reflow checks reuse the same fixtures:

```powershell
$env:CATAN_PANEL_REFLOW_ONLY = '1'
node games/catan/frontend/keyboard.browser-check.mjs
Remove-Item Env:CATAN_PANEL_REFLOW_ONLY
```

This verifies mounted selection/draft, focus, scroll and control reachability across rotation, tablet/desktop changes, modeled 200% page zoom and doubled text. It writes `catan-panel-reflow-results.json` separately from the normal keyboard report. Device-specific rotation/font behavior still needs physical-device verification.

Shared More contents/positioning and the redesigned Catan help can also be checked with:

```powershell
node platform/web/src/components/game/more-menu.browser-check.mjs
```

This covers all seven games at 300×650, 568×320 and 1440×900: room copying in More, metadata absent from the nav identity, modes shown only for Battle Line (both CLASSIC and TACTICS), window resizing, Catan Hub collapse/expansion, right-edge alignment and three help viewports. Frozen scenarios use the platform-provided `DEV` room label; real rooms show their actual code.

The shipped bindings and per-condition results are in [KEYBOARD_TEST_REPORT.md](games/catan/KEYBOARD_TEST_REPORT.md).
Run the existing dev frontend/server first, then set `CATAN_DEV_URL` to its origin:

```powershell
$env:CATAN_DEV_URL = 'http://localhost:5174'
node games/catan/frontend/keyboard.browser-check.mjs
node games/catan/frontend/keyboard-live.browser-check.mjs
```

The first script checks actual panel components and Board against controlled states in existing frozen scenarios at 320×568, 568×320 and 1280×900. The second performs real engine-backed discard, steal, player/bank trades, Monopoly, Gold and Year of Plenty through existing live scenarios. It briefly holds outbound actions to verify busy behavior before sending them to the server. Reports are written to the OS temp directory as `catan-keyboard-results.json` and `catan-keyboard-live-results.json`. Both scripts require installed Edge. Native key presses are used; modifier/IME guards additionally use synthetic events.

### Special-state inspection

Catan special-state inspection: `/dev/catan/end-game?mode=view&seat=0` shows
the end-game overlay; `/dev/catan/discard?mode=view&seat=0` shows a required
5-of-11 discard. Use `seat=2` for the non-discarding player's waiting view.
The discard scenario also offers `live` mode for engine-backed submission.
`/dev/catan/waiting-discard?mode=view&seat=0` starts with your seven-card hand
and three opponents still owing discards, so the turn button shows disabled
`WAITING` without opening your discard panel. Use `mode=live`: the server's
30-second discard timeout resolves the opponents, then you can move the robber.
Reload / Restart resets the waiting state. No new progression controls are added.
`/dev/catan/resource-shortage?mode=live&seat=0` combines Gold and Year of Plenty
with bank stock WOOD 1, BRICK 0, SHEEP 2, WHEAT 4, ORE 0. Resolve the two initial
Gold picks by taking SHEEP twice, then play Year of Plenty: choose WOOD once
(the second WOOD becomes disabled), then WHEAT to succeed. Empty-stock resource
options are disabled. The server still rejects invalid payloads without mutation;
the picker stays open on rejection and allows retry.
`view` freezes the initial Gold panel; reload or restart the live scenario to
reset stock. This literal seed reuses the main-phase board, marks the existing
city's tile as Gold, and moves bank cards into an opponent's hand to preserve
19 cards of each resource. It tests shortage handling rather than replaying
the original production roll. Submissions wait for authoritative success before
closing; frozen `view` mode therefore keeps the busy panel open until reload/reset.
`/dev/catan/resource-last-card?mode=live&seat=0` starts with exactly one card in
the entire bank (WOOD 1; all other resources 0), two owed Gold picks, and Year
of Plenty in hand. Take WOOD with Gold: the bank becomes empty, the remaining
Gold pick is forfeited, and a visible notice explains this. Year of Plenty then
shows an empty-bank message with all choices disabled and keeps the card.
Use `plenty-last-card-public` to test Year of Plenty against the same one-card
bank without a pending Gold event: one WOOD click completes the card.
`view` freezes the initial Gold state.
The last-card scenario also has `resource-last-card-half-hidden` and
`resource-last-card-hidden` variants. Their pickers show the original `1-4`
range or `?`, without exact choice limits. Year of Plenty accepts two WOOD
selection intents and awards the single actual card, then reports the result.
When the bank has at least two cards, insufficient combinations still reject
atomically without consuming the development card.

`resource-workbench-public`, `resource-workbench-half-hidden`, and
`resource-workbench-hidden` combine six owed Gold picks and Year of Plenty
in each bank mode. Take SHEEP twice then WHEAT four times: the remaining count
decreases after each successful pick, the compact receipt records SHEEP ×2 /
WHEAT ×4, and one WOOD remains for Year of Plenty. All players must finish Gold
before other game actions resume; closing the picker only hides it.
Use `plenty-shortage-public/half-hidden/hidden` for independent shortage / retry
tests, and `plenty-last-card-public/half-hidden/hidden` for independent last-card
tests. These seeds reuse the same board and conserved stock, with no pending Gold.
Restart resets the seed; all variants offer `live` mode.
Year of Plenty's first pending resource appears beside Cancel using the shared
selected-card tray. Click that card to remove it and choose a different first
resource without closing the picker or consuming the development card. Hidden
bank labels remain unchanged by undo. The second choice still submits immediately;
Gold and Monopoly have no pending first selection to undo.
Gold receipts cover picks confirmed through this mounted UI; they are local
feedback, not a persisted action history.

The turn button now reopens Discard, Steal, Gold, or final stats using short
labels (`弃牌`, `偷牌`, `金矿`, `战绩`); waiting for other players shows disabled
`WAITING`. Trade reopens through the existing Trade card, whose red dot marks an
ongoing offer for either proposer or recipient. Year of Plenty / Monopoly cancel
local selection and do not create a reopen button. `turn-panel.browser-check.mjs`
checks seven viewport sizes, non-current-player discards, Gold waiting / recovery,
and final-stat reopens. `steal.browser-check.mjs` covers live Steal reopening;
`resource-shortage.browser-check.mjs` also verifies real multi-client Gold gating.

Run `CATAN_DEV_URL=http://localhost:5174 node games/catan/frontend/resource-shortage.browser-check.mjs`
with the local dev server (set the environment variable using your shell's syntax).
It also creates real clients to verify another player's stock update, stale-pick
rejection/retry, and two simultaneous intents for the last bank card in all modes.
See `games/catan/RESPONSIVE_UI.md` for implemented panel layouts and remaining
work; scenario availability is not visual sign-off.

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
- **live** = the real socket path; bots react to `GAME_STATE_UPDATED` with deterministic presets.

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
- `seats.length` = N players. Every other field references a player **by seat index**.
- Optional `observers: [{ name, online?, isHost? }]` supplies virtual room presence for View/Animate only. Engine seat IDs and room participant IDs match. In spectator perspective the first observer uses the viewing identity; without a fixture, a single online `You` observer is added. The first seated player is the default virtual host unless an observer explicitly has `isHost: true`. Live continues to use the real server roster.
- `seed.replay.actions[].seat` and `bots` keys are seat **indices** — never raw player ids.
  The platform maps index → real id per mode (view/animate: viewer id + `dev-seat-N`; live:
  host id + bot player ids).
- A scenario has **either** `replay` **or** `state` (the registry validates this).
- `state` is a factory receiving `{ ids, seats }` (real ids, index-aligned) — use `ids[0]`,
  `ids[1]`, … wherever a player id appears, so literal states never hard-code placeholders.
- `replay` is preferred (drift-proof + the only thing `animate` can play). Use `state` for
  contrived/terminal boards that aren't reachable by legal play (winner banners, edge cases).

---

## URL & query params

Catan timer 专属入口：`/dev/catan/timer-main?mode=live` 为 30 秒主阶段；`/dev/catan/timer-interrupt?mode=live` 为主阶段与修路共用 70 秒余额、被金矿 30 秒暂停的等待。领取后继续同一余额，两条免费路完成不会重置主阶段时间；余额耗尽则先完成剩余合法道路，再结束回合，途中金矿先领取。view 可检查显示，live 才验证服务器同步与超时。场景为显式 state fixture；计时规则和加时限制见 [Catan TIMER.md](games/catan/TIMER.md)。

```
/dev/:gameId/:scenarioId
```
| param | default | meaning |
|---|---|---|
| `mode` | `view` | `view` \| `animate` \| `live` |
| `seat` | `0` | seat index, or `spectator` for a read-only view/animate perspective; live still uses seat 0 |
| `seed` | scenario `rngSeed` | RNG seed override |
| `speed` | `900` (animate) / `700` (live) | ms between frames / bot actions; `0` = instant |

`gameId` is the **registry id** (e.g. `battle_line`, `catan`). The page recomputes from the
URL, so refresh just re-runs it — no reliance on `location.state`.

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

Catan spectator follow-up (2026-10-06): `mid-game` at 320×568, 568×320 and
1440×900 keeps the public bank, actual rolled dice and "You are spectating"
status, without personal resource/dev-card regions or game actions. Before the
first roll, no fabricated dice result is shown. `discard`, `waiting-discard`
and `resource-workbench-hidden` do not open participant prompts; `end-game`
stats can be dismissed and reopened from the dock. Seat 0 retains its player
dock. Targeted pendingTrade is filtered; proposal chat is public by design,
while stolen resource details go only to the thief and victim. Catan's 463
tests and the full 1,588-test suite passed, with zero-warning lint and build.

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

Local screenshots, mockups and verification copies stay in `.browser-check/`; Git ignores this directory and Vitest excludes it from test discovery. Keep maintained browser checks in the owning game's frontend directory, not inside local verification copies.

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

Battle Line spectator checks use `dense-battlefield`, `scout-nine-cards`,
`scout-eight-cards` and `endgame-winner` with `mode=view&seat=spectator`.
At 320×568, 568×320 and 1440×900, check the centered themed status in the
action-slot location (bottom: deck backs/counts left, text right; landscape H<=600px
side dock: decks above text, centered), no hand/game
controls and the existing winner banner. Both hands and decks are server-masked,
including Scout returns and the finished view. Compare seat 0 for the original
hand tray and enabled main action.

Marrakech spectator checks use `opening` (direction), `ready-to-roll` (roll),
`payment-phase` (tax), `mid-game-bankrupt` (rug placement) and `game-over`
with `mode=view&seat=spectator`. Check the centered status inside the existing
action dock, no game-action buttons or selectable cells, and the original
ranking trigger inside the finished dock. Use 320×568, 568×320 and 1440×900;
compare seat 0 to ensure participant controls remain available. The server
projection strips every player's `rugInventory`; public counts remain visible.

Treasure Hunt spectator checks use `opening`, `playing`, `moving` and
`game-over` with `mode=view&seat=spectator`. The new play/results scenarios
complete setup and turns through real engine actions. Verify the centered
"You are spectating" action-area panel, disabled board cells, public player
information and the final ranking trigger at 320×568, 568×320 and 1440×900.
Before game over, targets and pending setup choices remain server-redacted;
the final reveal is public. Participant action controls retain their layout.
Use `partial-setup?mode=view&seat=0` to check that the completed configurer
still sees the confirmed next-player start in the waiting instruction; seat 1
has not yet configured its choices. During setup, confirmed starts remain
visible only to their configurer in the server projection; all perspectives
hide board pawns until setup completes. Check `partial-setup` as seat 1 and
spectator too: no pawns or setup actions for spectators. In `playing`, both
starts and pawns become public while targets remain private.

For Sale layout checks use `/dev/for-sale/full-hand?mode=view&seat=0` for a
ten-card hand and `six-player-selling` for six checks, six submission slots
and long player names. `4-player-buying`, `5-player-buying` and
`6-player-buying` cover opening auctions at each capacity. These fixtures
initialize/replay the real engine and are covered by the For Sale drift tests.
Player intel uses an auto-fit grid in every viewport: it wraps when the next
100px player column does not fit, without scrolling the whole player strip.
At widths up to 768px, both portrait and landscape use compact player
names/spacing/line height and count labels with 48px rings. The public card tray
uses the user-adjusted 95% width and 14/12/16px top/side/bottom padding. Verify the
768/769px boundary, both orientations, horizontal scroll and unchanged card
and selling-slot styles. Selling slots and empty-hand states retain their
existing layout and breakpoints.
At 769–1279px, player names and spacing grow gradually. At all widths from
769px, counts use P/C when the individual player's content width is below
144px, otherwise full labels. At 1280px, verify six players with chat expanded
(P/C) and collapsed (full labels), then full labels at 1440px and wider.
Compare three and six players at 769px and six players at 900/1024/1279px;
check the 768/769 and 1279/1280 boundaries. Rings remain 48px, and the dock
keeps its 1024px stacked/side-by-side breakpoint.
At widths from 1280px, the public area grows with available height up to
520px; the dock follows the content and extra height remains as wood below.
Compare `buying-turn` at 1440x900/1400/2000 and `six-player-selling` at normal,
short and tall heights. Selling slots and card sizes remain unchanged;
content may still scroll vertically when it does not fit.
`opening-bid?mode=live&seat=0` lets you change the bid control from `$1,000` to
`$2,000` and submit, then verify that the server deducts two Bills ($2,000);
bots pause for inspection. Hand Bills, bid controls and labels use dollar
amounts; the action still sends `amount: 2`. `full-hand`
also supports live property submission. See
[For Sale current layout scope and dated verification](games/for-sale/RESPONSIVE_UI.md) for tested
sizes, menu/chat checks and the small-screen scroll fallback.

For Sale's `/dev/for-sale/manual-pass?mode=live&seat=0` replays a legal all-in
auction, leaving you as the penniless starter of the next round. Confirm that
Bid is disabled and Pass remains enabled, and that nothing advances until
you click Pass. Bots pause so you can inspect the normal `Passed` status and
property award; system chat must not disclose why you passed. `view` shows the
seeded state and `animate` replays the auction. Check desktop and mobile.
This scenario is covered by the existing For Sale anti-drift registration.

For Sale keyboard verification: in `opening-bid?mode=live&seat=0`, use `+`/`-`
to edit the amount and Enter from ordinary game content to submit; verify the
authoritative balance and chat. In `manual-pass`, Enter must not substitute
Pass, while `P` explicitly passes. In `full-hand?mode=live&seat=0`, arrows move
hand focus without selection, Space/Enter on a card selects, Esc clears only
the unsubmitted selection, and Enter on Play Card submits exactly once.
Submitted hands remain disabled. More → 快捷键 opens the shipped guide on
desktop/mobile; verify Tab/Shift+Tab containment, Esc return focus and local
scrolling at 320×568, 390×844, 844×390 and 1440×900. Apply the same focus checks
to `game-over` rankings. Typing in chat or opening a menu/dialog must suspend
gameplay shortcuts. See [the player/developer guide](games/for-sale/README.md#keyboard-controls-implemented).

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
the table below is a navigation aid, not a browser-verification status table.

| Game | Scenarios |
|---|---|
| Battle Line | `fresh-tactics` · `endgame-winner` · `scout-two-cards-left` · `scout-nine-cards` · `scout-eight-cards` · `dense-battlefield` · `redeploy-long-status` |
| Catan | `mid-game` · `discard` · `waiting-discard` · `panel-workbench` · `resource-shortage` · `resource-last-card` · `resource-last-card-half-hidden` · `resource-last-card-hidden` · `resource-workbench-public` · `resource-workbench-half-hidden` · `resource-workbench-hidden` · `plenty-shortage-{public,half-hidden,hidden}` · `plenty-last-card-{public,half-hidden,hidden}` · `city-upgrade` · `end-game` · `asset-gallery` · `road-building-low-stock` · `roll-production` · `malaysia-map` · `pond-map` |
| No Thanks | `fresh` · `mid-runs` · `mid-runs-public` · `big-pot` · `game-over` · `replay-motion` |
| High Society | `opening` · `normal-win` · `faux-pas-pending` |
| For Sale | `opening-bid` · `full-hand` · `six-player-selling` · `4-player-buying` · `5-player-buying` · `6-player-buying` · `manual-pass` · `resolution-motion` · `buying-turn` · `selling-partial` · `game-over` |
| Marrakech | `opening` · `game-over` · `player-intel-2p-bankrupt` · `player-intel-3p-bankrupt` · `player-intel-4p-bankrupt` · `dice-roll-animation` · `game-over-winner-bankrupt` · `mid-game-bankrupt` · `payment-phase` |
| Treasure Hunt | `opening` |
