# Catan dev scenarios

[Dev scenarios guide](../dev-scenarios.md) · [Documentation index](../README.md)

## Scenario inventory

| Game | Scenarios |
|---|---|
| Catan | `mid-game` · `discard` · `waiting-discard` · `panel-workbench` · `resource-shortage` · `resource-last-card` · `resource-last-card-half-hidden` · `resource-last-card-hidden` · `resource-workbench-public` · `resource-workbench-half-hidden` · `resource-workbench-hidden` · `plenty-shortage-{public,half-hidden,hidden}` · `plenty-last-card-{public,half-hidden,hidden}` · `city-upgrade` · `end-game` · `asset-gallery` · `road-building-low-stock` · `roll-production` · `timer-long-name` · `knight-victory-stat` · `malaysia-map` · `pond-map` |

## Three-language checks

The per-batch review servers and scripts that used to live in
`platform/web/i18n-review/` were removed on 2026-12-09 after every batch was
approved, together with their review-only URL parameters. Results are recorded in
the [batch inventory](../i18n/inventory.md) and [review records](../i18n/reviews/).
The checks below run on the regular dev server; add `locale=en`, `locale=zh-TW`
or `locale=zh-CN` to switch language.

2026-10-09 Catan copy follow-up: the 14 cards now lead with victory and turn flow, separate trade acceptance from confirmation, explain when trading resumes after a 7, and group current maps and timers under room settings. The Catan `mid-game` menu/game passed at four viewports, together with two No Thanks dark-theme regression cases (10 formal cases), four mockup cases and two format-guide cases. The mockup check selects Longest Road and Largest Army independently using their distinct titles. All 1,690 tests in 117 files, zero-warning frontend lint and the production build passed. This verification covers the rendered copy and existing reader interactions; no engine or Socket.IO behavior changed, and physical-device/production verification remains outstanding.

Catan variants copy acceptance (2026-10-17): reuse
`/dev/catan/mid-game?mode=view&seat=0`, open More → 房间设置, and expand
all eight variant descriptions at 300×650, 568×320 and 1440×900. Check
rendered bold text, four map items, three bank modes and five timing items;
the bank note must follow its list. Also create a local Catan lobby and check
the bank select labels are 公开 / 半公开 / 隐藏, with map / friendly robber /
bank / timing help wrapping within the viewport. Both surfaces passed at all
three sizes with no page errors. These are copy/layout checks, not new live
gameplay or physical-device acceptance.

Review records: [C1](../i18n/reviews/033-catan-c1-review.md), [C2](../i18n/reviews/034-catan-c2-review.md),
[C3](../i18n/reviews/035-catan-c3-review.md), [errors and records](../i18n/reviews/036-catan-errors-records-review.md),
[rules](../i18n/reviews/037-catan-rules-review.md), [map target labels](../i18n/reviews/038-catan-map-target-labels.md).

## Catan panel keyboard checks

Map placement keyboard checks: run `node games/catan/frontend/map-keyboard.browser-check.mjs`
with optional `CATAN_DEV_URL`. Existing `mid-game` view mode supplies controlled
setup, paid/free build, city and robber states; live mode confirms a real paid
road and exact resource deductions. The script covers Tab/arrows/Space/Enter/Esc,
pointer preview/cancel, duplicate submission, stale previews, rejection recovery,
inputs/overlays/modifiers/IME/repeat and spectator boundaries at 320×568, 568×320
and 1440×900. Screenshots go to the OS temp directory `catan-map-keyboard`.
Keep running `map-interaction.browser-check.mjs` for touch gestures and edge
confirmation placement; emulation does not establish physical-device support.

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

This covers all seven games at 300×650, 568×320 and 1440×900: room copying in More, metadata absent from the nav identity, no mode row in More, Battle Line CLASSIC and TACTICS in RoomPanel Settings, window resizing, Catan Hub collapse/expansion, right-edge alignment and three help viewports. Frozen scenarios use the platform-provided `DEV` room label; real rooms show their actual code.

The shipped bindings and per-condition results are in [KEYBOARD_TEST_REPORT.md](../../games/catan/KEYBOARD_TEST_REPORT.md).
Run the existing dev frontend/server first, then set `CATAN_DEV_URL` to its origin:

```powershell
$env:CATAN_DEV_URL = 'http://localhost:5174'
node games/catan/frontend/keyboard.browser-check.mjs
node games/catan/frontend/keyboard-live.browser-check.mjs
```

The first script checks actual panel components and Board against controlled states in existing frozen scenarios at 320×568, 568×320 and 1280×900. The second performs real engine-backed discard, steal, player/bank trades, Monopoly, Gold and Year of Plenty through existing live scenarios. It briefly holds outbound actions to verify busy behavior before sending them to the server. Reports are written to the OS temp directory as `catan-keyboard-results.json` and `catan-keyboard-live-results.json`. Both scripts require installed Edge. Native key presses are used; modifier/IME guards additionally use synthetic events.

Keyboard regression follow-up (2026-11-02): `keyboard.browser-check.mjs` now commits
injected snapshots with React `flushSync` before synthetic key presses. End-game
results restore focus to the real `.catan-end-turn` ranking entry; ordinary panel
fixtures still return to their test trigger. The complete matrix passes 404 checks.
These are fixture corrections, without changing gameplay shortcuts.

## HUD copy states (view only)

The `hud-*` scenarios reuse the four-player `mid-game` fixture and change one
state each, for checking Catan HUD copy in every language. Use `seat=1` for the
waiting player's view of the same state, and `locale=en` / `zh-TW` to switch language.
For example, `/dev/catan/hud-setup-settlement?locale=en&mode=view&seat=1` shows
the setup round while another player places a settlement.

- `hud-setup-settlement`, `hud-setup-road`: setup rounds 1 and 2 (map targets and prompts).
- `hud-turn-start`: not yet rolled; build and development cards explain “roll first”.
- `hud-robber`, `hud-steal`: moving the robber, then choosing whom to rob.
- `hud-dev-bought`, `hud-dev-played`: a Victory Point card plus a Knight bought this turn;
  a development card already played this turn.
- `hud-no-stock`: plenty of resources, but no pieces and an empty development deck.
- `hud-trade-sent`: your open offer with one accept, one decline and one reconsider.
- `hud-trade-received`: Player 2's offer to you, already accepted (the panel opens itself).
- `hud-monopoly`: a playable Monopoly card for the resource picker.
- `simultaneous-victory-result`: replays the joint-victory settlement to show both winners.
- `hud-robber-fog`, `hud-robber-protected`: a fog hex at (2, 0); Player 2 at 2 VP, so the friendly robber cannot use (-1, 1).
- `hud-trade-waiting`, `hud-trade-unaffordable`, `hud-trade-gold`: an offer nobody has answered; an offer asking for 5 Ore you do not have; an offer arriving while another player still takes gold.
- `hud-bank-empty`, `hud-gold-last`: an empty bank with Year of Plenty in hand; one gold pick owed against the last bank card (Live).
- `hud-timer-paused`: the main-phase timer paused at 25 seconds.

The `hud-*` scenarios have idle bots, so they also run in Live mode (`mode=live`) for actions such as rolling, answering a trade or taking gold.

The board turn banner, its room-settings summary and the phone player sheet were
hidden by CSS in every layout and were removed in batch C1. The C1 comparison is built with
`node .browser-check/catan-c1/capture.mjs` then `node .browser-check/catan-c1/build.mjs`
(after on Vite :5173, before checkout on :5175; both are local review tools, not committed).

## Special-state inspection

Catan special-state inspection: `/dev/catan/end-game?mode=view&seat=0` shows
the end-game overlay; `/dev/catan/discard?mode=view&seat=0` shows a required
5-of-11 discard. Use `seat=2` for the non-discarding player's waiting view.
The discard scenario also offers `live` mode for engine-backed submission.
`/dev/catan/waiting-discard?mode=view&seat=0` starts with your seven-card hand
and three opponents still owing discards, so the turn button shows disabled
`等待中` (en: `Waiting`) without opening your discard panel. Use `mode=live`: the server's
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
`等待中` (en: `Waiting`). Trade reopens through the existing Trade card, whose red dot marks an
ongoing offer for either proposer or recipient. Year of Plenty / Monopoly cancel
local selection and do not create a reopen button. `turn-panel.browser-check.mjs`
checks seven viewport sizes, non-current-player discards, Gold waiting / recovery,
and final-stat reopens. `steal.browser-check.mjs` covers live Steal reopening;
`resource-shortage.browser-check.mjs` also verifies real multi-client Gold gating.

Run `CATAN_DEV_URL=http://localhost:5174 node games/catan/frontend/resource-shortage.browser-check.mjs`
with the local dev server (set the environment variable using your shell's syntax).
It also creates real clients to verify another player's stock update and stale-pick
rejection/retry in all modes. A deterministic local-engine production replay with
two gold recipients and one remaining card cancels all gold before seeding the
real room; both clients' subsequent picks reject with `NO_PENDING_GOLD`, and
the retained bank stock stays redacted correctly. This replay is not a live-server
dice-roll check. The older last-card UI seeds deliberately retain two pending
choices to exercise empty-bank cleanup; real production now caps a sole recipient
to one choice before broadcasting.
See `games/catan/RESPONSIVE_UI.md` for implemented panel layouts and remaining
work; scenario availability is not visual sign-off.

2026-10-09 resource-stock change verification (rules-panel branch, now merged):
`npm test` passed 1,697 tests across 118 files; frontend lint had zero warnings,
and the production build passed with existing chunk-size/plugin timing notices.
The updated resource-shortage browser script passed real multi-client broadcasts,
stale-choice retry and replay-based shortage rejection in all three bank modes,
plus the picker checks at 280×568, 320×568, 568×320, 768×1024 and 1280×720
(15 mode/viewport combinations). The narrow last-card resource notice obstructs
the Hub trigger until dismissed; recorded as UX-CATAN-01, not fixed in this rule
change. The user's single-city shortage test exercise remains pending; this is
not a claim that the learning task or physical-device acceptance is complete.

2026-10-10 follow-up: the user's single-city test now checks the returned action
success and has a shorter title; the exercise is accepted. Full `npm test`
passed 1,698 tests / 118 files after an initial 5-second timeout in
`start.test.mjs`'s invalid-production-configuration test. That test passed
separately and the unchanged full suite passed on recheck. The user accepted
UX-CATAN-01 because the resource notice can be dismissed; no layout change or
new browser/device acceptance was performed in this follow-up.

## Timer scenarios

Catan timer 专属入口：`/dev/catan/timer-main?mode=live` 为 30 秒主阶段；`/dev/catan/timer-interrupt?mode=live` 为主阶段与修路共用 70 秒余额、被金矿 30 秒暂停的等待。领取后继续同一余额，两条免费路完成不会重置主阶段时间；余额耗尽则先完成剩余合法道路，再结束回合，途中金矿先领取。view 可检查显示，live 才验证服务器同步与超时。场景为显式 state fixture；计时规则和加时限制见 [Catan TIMER.md](../../games/catan/TIMER.md)。

2026-11-01: `node games/catan/frontend/timer-layout.browser-check.mjs`
(set `CATAN_DEV_URL` to the dev server) checks timer placement after status text,
status/header containment, long-name scrolling, player-list height capacity and
page overflow at 17 sizes, including 367/368/369px and 375/390px. All 17 pass
with the status-box timer. Scenario unit
tests derive IDs from the actual seat count and verify every seeded player ID.

## Development cards and P3 review scenarios (2026-10-30)

Development-card touch targets (2026-11-01): run `node games/catan/frontend/dev-cards.browser-check.mjs`
with `CATAN_DEV_URL` set to the dev origin. It reuses `asset-gallery` in View mode,
injects 1–5 owned card types through the preview channel, and checks 16 portrait/
landscape sizes for 44×44px targets, inline versus collapsed capacity, single-row
expansion, matching resource/development face dimensions, horizontal reachability,
keyboard toggling and no page overflow.
At 300×650/320×568, two types fit inline; at 390×844 three fit, at 430×932 four,
and at 600×900 five. Copies of one type share a button. Live/game rules are unchanged.

- `/dev/catan/knight-victory-stat?mode=live&seat=0`: play your third Knight.
  Its Largest Army award takes you from 8 to 10 VP and immediately ends the
  game. Open Ranking → Conflict; the Knight count should be 3. Refresh to reset.
- `/dev/catan/timer-long-name?mode=view&seat=0`: check the long player name
  and a fresh 15-minute timer at 300×650, 320×568 and 568×320. The timer follows
  the text on its own line inside the status box below the player card;
  the name, VP and role labels remain separate.
  Refresh for a fresh 15:00 preview.

The Knight fixture starts from real engine initialization and keeps the
development deck in sync with its two played Knights and one held Knight.
Scenario seed assertions are in `games/catan/frontend/devScenarios.test.js`.

`intel.browser-check.mjs` additionally checks 36 four-player discard combinations
with and without timers. The reserved height must match actual status heights;
resource icons and counts remain visible, and every player remains reachable.
When the readable minimum cannot fit, the list scrolls. Ordinary single-timer
desktop checks must fit without extra scrolling; portrait rows must contain
their tallest player and short landscape must allow reaching the last player.

## Catan P2 regression scenarios (2026-10-29)

All five support `?mode=live&seat=0` and `?mode=view&seat=0`. Refresh starts a
fresh room. For example: `/dev/catan/road-building-blocked?mode=live&seat=0`.

| Scenario | Manual check |
| --- | --- |
| `road-building-blocked` | Play the owned Road Building card. Eleven road pieces remain, but no legal positions; consume the card, show the reason, remain in main. |
| `road-building-last-space` | Play the card, preview/confirm the sole legal position. Place one free road, then return to main automatically. |
| `trade-confirm-insufficient` | Player 2 has already accepted. Press 1 and build a road to spend the last WOOD; open T, confirm the trade, observe insufficient resources, then cancel the preserved offer. |
| `turn-entry-victory` | Press 2, build on the central desert's lower-right vertex (index 2). Player 3's road is cut and Player 2 reaches 10 VP and immediately wins during your turn. The old route ID is retained. |
| `simultaneous-victory` | You have 9 VP and Player 2 has 8 VP. Build at the same vertex: the village and road transfer bring both to 10 VP. Both win; the header names both, both rows highlight, and the game stops immediately. |

Trade bots use `keep-stance`, so they do not overwrite the prepared acceptance.
These are controlled mid-game fixtures with real engine initialization, full
authoritative decks and per-player projection. The victory fixture gives Player
2 four cities for the initial eight points. Run
`node games/catan/frontend/transitions.browser-check.mjs` with `CATAN_DEV_URL`
pointing to the dev server to test the actual five live routes at 320×568 and
1440×900. Engine-level seed assertions live in `devScenarios.test.js`.

## Spectator and end-game checks

Catan spectator follow-up (2026-10-06): `mid-game` at 320×568, 568×320 and
1440×900 keeps the public bank, actual rolled dice and "You are spectating"
status, without personal resource/dev-card regions or game actions. Before the
first roll, no fabricated dice result is shown. `discard`, `waiting-discard`
and `resource-workbench-hidden` do not open participant prompts; `end-game`
stats can be dismissed and reopened from the dock. Seat 0 retains its player
dock. Targeted pendingTrade is filtered; proposal chat is public by design,
while stolen resource details go only to the thief and victim. Catan's 463
tests and the full 1,588-test suite passed, with zero-warning lint and build.

Catan tab-size follow-up (2026-10-17): run
`CATAN_ENDGAME_ONLY=1 node games/catan/frontend/modal.browser-check.mjs`
(PowerShell: set `$env:CATAN_ENDGAME_ONLY='1'` first). The existing `end-game`
scenario covers 280×480, 320×568, 390×844, 430×900, 480×900, 568×320,
700×900, 768×1024, 1024×900 and 1280×720. All three tabs must retain the
same panel dimensions and position; tables and names keep local scrolling.
At 1280×720, verify name scrollbars are transparent idle, themed on hover,
keyboard focus and scroll, then hide after inactivity without changing row
height. The regression first failed on the old conflict-tab height at
320×568; the repaired implementation passes all ten viewports. Actual touch
events at 320px verify name swiping does not drag the modal. These checks do
not replace physical-device or Safari verification.
