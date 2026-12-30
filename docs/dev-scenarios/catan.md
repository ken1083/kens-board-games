# Catan dev notes

[Dev scenarios guide](../dev-scenarios.md) · [Documentation index](../README.md)

The scenario list lives at `/dev?game=catan` (source: `games/catan/frontend/devScenarios.js`).
Add `locale=en`, `zh-CN` or `zh-TW` to any URL to switch language. Seat counts are 2–4; road-transfer
and simultaneous-victory scenarios need 3–4, and `asset-gallery` needs 3–4.

Related docs: [timer rules](../../games/catan/TIMER.md), [responsive layout](../../games/catan/RESPONSIVE_UI.md),
[keyboard report](../../games/catan/KEYBOARD_TEST_REPORT.md).

## Start here

| Task | URL |
|---|---|
| Main board, HUD, panels | `/dev/catan/mid-game?mode=view&seat=0` |
| Waiting player's view | `/dev/catan/mid-game?mode=view&seat=1` |
| Spectator view | `/dev/catan/mid-game?mode=view&seat=spectator` |
| Dice and resource flight (bots roll first) | `/dev/catan/roll-production?mode=live&seat=0` |
| Card, crown and asset sizes (View only) | `/dev/catan/asset-gallery?mode=view&seat=0` |
| End-game overlay and stats | `/dev/catan/end-game?mode=view&seat=0` |
| Discard 5 of 11 | `/dev/catan/discard?mode=view&seat=0` (`seat=2` = waiting view; Live submits) |
| Waiting for others to discard | `/dev/catan/waiting-discard?mode=live&seat=0` |
| HUD copy for one state | `/dev/catan/hud-setup-settlement?mode=view&seat=1` |
| Timer with a long name | `/dev/catan/timer-long-name?mode=view&seat=0` |
| Alternative maps | `/dev/catan/malaysia-map`, `/dev/catan/pond-map` |

## What to check

**HUD copy (`hud-*`, View or Live).** Each reuses the four-player `mid-game` fixture and changes one state:
setup settlement/road, turn start (build and dev cards say "roll first"), robber, steal, dev card
bought/played, no stock, trade sent/received/waiting/unaffordable/with gold pending, Monopoly,
robber with fog (hex 2, 0), friendly-robber protection (Player 2 at 2 VP; hex -1, 1 is illegal),
empty bank with Year of Plenty, last gold pick, paused timer (25 s). Use `seat=1` for the waiting view.
The bots are idle, so Live also works.

**Turn button.** It reopens Discard, Steal, Gold or final stats (`弃牌`, `偷牌`, `金矿`, `战绩`; en labels
differ). While others are still acting it shows a disabled `等待中` (en: `Waiting`). Trade reopens through the
Trade card; its red dot marks an open offer for the proposer or the recipient. Year of Plenty and Monopoly
cancel the local selection and add no reopen button.

**Resources (Live).**
- `resource-shortage`: bank WOOD 1, BRICK 0, SHEEP 2, WHEAT 4, ORE 0. Take SHEEP twice for the two Gold picks,
  then play Year of Plenty: WOOD once (second WOOD is disabled), then WHEAT. Empty-stock options are disabled;
  the picker stays open on rejection and allows retry. `view` freezes the initial Gold panel.
- `resource-last-card`: one card in the whole bank (WOOD 1), two Gold picks owed, Year of Plenty in hand.
  Taking WOOD empties the bank, forfeits the second pick and shows a notice; Year of Plenty then shows an
  empty-bank message and keeps the card.
- Variants: `resource-workbench-*` (six Gold picks plus Year of Plenty), `plenty-shortage-*`,
  `plenty-last-card-*`, and `resource-last-card-*`, each in `public`, `half-hidden` and `hidden` bank mode
  (`resource-last-card` itself is the public one). Hidden/half-hidden pickers show `1-4` or `?` with no exact
  limit; Year of Plenty then accepts two WOOD intents and awards the one real card.
- Year of Plenty's first pick shows beside Cancel; click it to undo without closing the picker. Gold receipts
  are local feedback, not action history. Everyone must finish Gold before other actions resume.

**Rules fixtures.** All support `?mode=live&seat=0` and `view`; refresh gives a fresh room. Trade bots use
`keep-stance`, so the prepared acceptance stays.

| Scenario | Check |
|---|---|
| `road-building-blocked` | Road Building with no legal spot: card is consumed, reason shown, stay in main |
| `road-building-last-space` | One legal spot; place one free road, then back to main |
| `trade-confirm-insufficient` | Spend the last WOOD (key 1, build a road), then confirm the trade (T): insufficient resources; cancel keeps the offer |
| `turn-entry-victory` | Press 2, build at the desert's lower-right vertex (index 2): road cut, Player 2 reaches 10 VP and wins on your turn |
| `simultaneous-victory` | You 9 VP, Player 2 8 VP; one build brings both to 10. Header names both, both rows highlight, game stops |
| `simultaneous-victory-result` | View-only replay of the joint-victory result |
| `knight-victory-stat` | Play the third Knight: Largest Army, 8 to 10 VP, game ends; Ranking > Conflict shows Knights = 3 |
| `road-building-low-stock` | View-only low road stock |

**Timers.** `timer-main` (30 s main phase) and `timer-interrupt` (70 s shared balance for main and road
building, paused by a 30 s Gold wait; free roads never reset it) are Live checks. `timer-long-name` at
300×650, 320×568 and 568×320: the timer sits on its own line in the status box under the player card; name,
VP and role stay separate. See TIMER.md for the rules.

**Layout.** Dev-card buttons are at least 44×44 px; inline capacity is 2 types at 300–320 px, 3 at 390, 4 at 430,
5 at 600. All three end-game tabs keep the same panel size and position at all widths; tables
and names scroll locally; name swipes must not drag the modal. Spectators see the public bank and actual dice,
the "You are spectating" status, and no personal hand or action controls; before the first roll no dice result
is shown.

**Motion.** With `prefers-reduced-motion`, hints are static, fog stays masked, dice faces are authoritative,
queued resource flights cancel, and a runtime preference change applies without a stale replay.

## Browser checks

Start the dev server, set `CATAN_DEV_URL` (default `http://localhost:5173`; `dev-cards` defaults to
`http://127.0.0.1:5191`), then run `node games/catan/frontend/<script>`. All scripts use Playwright with Edge.
Results go to the OS temp directory.

| Script | Covers | Notes |
|---|---|---|
| `keyboard.browser-check.mjs` | Real panels and Board on frozen scenarios at 320×568, 568×320, 1280×900 | `CATAN_FEEDBACK_ONLY=1`: disabled-action text and rejection feedback; `CATAN_PANEL_REFLOW_ONLY=1`: rotation, zoom, doubled text; `CATAN_KEYBOARD_ACTIONS_ONLY` skips the viewport loop |
| `keyboard-live.browser-check.mjs` | Real discard, steal, trades, Monopoly, Gold, Year of Plenty | Needs live server |
| `map-keyboard.browser-check.mjs` | Map placement by keyboard, preview/cancel, stale preview, spectator | Uses `mid-game` |
| `map-interaction.browser-check.mjs` | Wheel zoom, touch pan/pinch, four illegal robber drops, edge confirm/cancel | Holds outbound actions |
| `robber.browser-check.mjs` | Robber reminder, touch targets, live pan/drag/confirm/steal | Nine viewports |
| `steal.browser-check.mjs`, `turn-panel.browser-check.mjs` | Steal and turn-button reopen, Gold waiting | Seven viewports (turn-panel) |
| `resource-shortage.browser-check.mjs` | Multi-client Gold gating, stale pick retry, all bank modes | Needs live server |
| `spacious.browser-check.mjs` | `asset-gallery` at W/H 999-1001 and H 1279-1281 | `catan-spacious-results.json` |
| `responsive`, `portrait`, `landscape`, `phone-landscape` `.browser-check.mjs` | Layout across viewports on `asset-gallery` and `city-upgrade` | See Gotchas: portrait fails |
| `intel.browser-check.mjs` | 36 four-player discard combinations with/without timers; player list reachable | |
| `timer-layout.browser-check.mjs` | Timer after status text, containment, long names, 17 sizes | |
| `dev-cards.browser-check.mjs` | 44 px dev-card targets, 16 sizes | `asset-gallery` |
| `motion.browser-check.mjs` | Reduced-motion, fog, dice, flight cancel at six viewports | |
| `modal.browser-check.mjs` | End-game modal at ten viewports | `CATAN_ENDGAME_ONLY=1` |
| `transitions.browser-check.mjs` | The five P2 rules fixtures, Live, at 320×568 and 1440×900 | |
| `road-building`, `trade-states`, `action-shortcuts` `.browser-check.mjs` | Road Building (live), trade states (view), action keys (live room) on `mid-game` | |
| `platform/web/src/components/game/more-menu.browser-check.mjs` | More menu and Hub across all seven games at 300×650, 568×320, 1440×900 | Frozen scenarios show the `DEV` room label |

## Gotchas and limits

- View mode freezes the state: submissions wait for the server, so the busy panel stays open until reload.
- Refresh or Restart resets any Live scenario; `waiting-discard` Live resolves opponents after the server's
  30-second discard timeout.
- The `resource-*`, `plenty-*` and `hud-gold-last` seeds are literal states that conserve 19 cards per resource;
  they test shortage handling, not the original dice roll. Last-card seeds keep two pending Gold picks
  to test empty-bank cleanup; real play caps a sole recipient at one.
- Narrow last-card resource notice covers the Hub trigger until dismissed (UX-CATAN-01, accepted).
- Targeted `pendingTrade` is filtered per player; proposal chat is public; stolen-card details go only to the
  thief and victim.
- Emulation does not replace physical-device, Safari or OS-setting checks. Scenario availability is not visual sign-off.
- Copy review records: [C1](../i18n/reviews/033-catan-c1-review.md), [C2](../i18n/reviews/034-catan-c2-review.md),
  [C3](../i18n/reviews/035-catan-c3-review.md), [errors](../i18n/reviews/036-catan-errors-records-review.md),
  [rules](../i18n/reviews/037-catan-rules-review.md), [map labels](../i18n/reviews/038-catan-map-target-labels.md).

## Deferred

- Physical-device and Safari acceptance for touch, rotation and font scaling.
- Fix the portrait intel-rail header height (30-31 px vs 28 px).
