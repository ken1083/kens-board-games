# Catan panel keyboard verification

## 2026-10-03 action shortcut update

- Added `1` Road / `2` Settlement / `3` City, `D` Buy Dev Card and `T` Trade. Number keys toggle local placement; actual builds still require a map click. Button and shortcut legality share phase, resource, stock and deck checks; an incoming offer also permits `T` outside your turn.
- The existing `keyboard.browser-check.mjs` matrix passed **404 conditions**, extending dialog, input, modifier, repeat, IME, menu and Gold guards to the new keys. The expanded help remains scrollable in its existing dialog.
- `action-shortcuts.browser-check.mjs` passed at **1440×900 and 320×568** in Edge. It reuses a `mid-game` live room, seeds the existing `asset-gallery` board with six of each resource and two Knights, and verifies real server purchase/build costs, number-key select/cancel, `D` / `Shift+D` / held D / empty-deck blocking, `T` / `Shift+T`, and typing/modal guards. This is browser viewport emulation, not physical-device acceptance.
- Unit regression: 29 shortcut cases passed, including incoming-offer reopening, unavailable resources/pieces/deck, special phases and input guards. Historical checks below retain their original scope and results.
- Final full suite: **1420 tests passed**; workspace lint and direct lint of the changed Catan components/tests passed with zero warnings; production build passed.

Verified: 2026-10-02 · Node 22.22.0 · headless Microsoft Edge · local dev frontend 5175 / server 3002.

## Results and limits

- Controlled component/Board checks: **394 PASS**. Initial panel/focus/Tab/Escape matrix runs at 320×568, 568×320 and 1280×900; subsequent activation, busy and phase guards use controlled states. These are real components and native key presses, with captured actions rather than server execution. IME/modifier guards include synthetic events.
- Real server flow checks: **23 PASS**. Discard, steal, player/bank trades, Monopoly, Gold and Year of Plenty use existing live scenarios and assert actual resource/card/task changes after authoritative broadcasts. Outbound actions are temporarily held to test busy guards, then sent normally.
- Screenshots inspected: shortcut help at 320×568, 568×320 and 1280×900; desktop host More menu. Help scrolls vertically in short viewports. Host restart/end and lobby keep their existing confirmation; live checks cancel those confirmations to preserve the scenario.
- Resource regression: public/half-hidden/hidden modes, six sequential Gold picks, multi-client stale-pick retry and last-card contention, last-card Plenty, empty bank and 15 viewport layouts passed. Turn-slot reopen/waiting regression passed.
- Existing `modal.browser-check.mjs` regression passed: discard/picker/trade layout, end-game tables and long-name scrolling, desktop drag boundary, plus live discard → robber → steal → player trade → bank trade. Its old div selectors now target native dialogs, and frozen submission correctly requires a disabled Cancel button and blocked Escape.
- Lint: zero warnings. Production build passed. Latest full unit suite: **1370 passed / 1 existing failure** in Treasure Hunt's letter-size CSS assertion (`games/treasure-hunt/frontend/ui.test.js:345`). Catan and shared navigation tests passed.
- More/help redesign regression: all seven game desktop scenarios passed, with menu 8px below the trigger and right edges aligned. Catan expanded/collapsed Hub, open-menu resize and help bounds/scroll access at 320×568, 568×320 and 1280×900 passed. The complete 394-condition keyboard matrix passed again after redesign.

This verifies panel keyboard behavior in Edge, not all gameplay by keyboard. Map/robber placement still used drag at the time (keyboard map placement was added on 2026-10-17). Real-device IME, touch/external keyboard and Safari/Firefox have not been verified.


## Open-panel rotation and enlargement verification

**227 checks passed (2026-10-02).** No product change was required by this verification. The checks reuse actual panel components in existing frozen scenarios. An additional actual Board trade test preserves WOOD ×2 / ORE ×1 through six viewport changes, then confirms the captured outgoing proposal has exactly those quantities. Actions are captured, not submitted to a live engine in this reflow mode.

Each of 20 panel states remains mounted through: 320×568 portrait → 568×320 landscape → portrait → 768×1024 tablet → 1440×900 desktop → 200% page-zoom model → zoom reset → double text at desktop → double text at portrait → text reset. Assertions cover local selected cards/counters, chosen tab, busy/disabled state, same focused DOM control, panel bounds, no whole-panel horizontal overflow, scroll preservation when overflow remains, enabled controls reachable through scrolling, and no accidental submission.

Page zoom is modeled by halving the CSS viewport to 720×450 and doubling device pixel ratio to 2; text-only stress doubles the computed HTML font sizes and then restores them. This is an automated layout test, not a claim of physical-device rotation, OS accessibility text settings, or browser-toolbar zoom testing. Native name/table horizontal scrolling and vertical panel scrolling remain intentional.

Screenshots inspected at 320px with double text: player trade, Plenty, end-game economy and shortcut help. Names remain single-line scrollable; resource labels may wrap and tall content scrolls.

| State | Passed checks |
| --- | --- |
| trade-compose | 11 |
| trade-bank | 11 |
| trade-own | 11 |
| trade-own:accept | 11 |
| trade-recipient | 11 |
| trade-recipient:accept | 11 |
| trade-recipient:reject | 11 |
| trade-recipient:reconsider | 11 |
| discard | 11 |
| steal | 11 |
| monopoly | 11 |
| plenty-two | 11 |
| plenty-one | 11 |
| gold | 11 |
| empty-bank | 11 |
| end-game | 11 |
| help | 11 |
| trade-dragged | 11 |
| discard-busy | 11 |
| gold-busy | 11 |
| actual Board trade | 7 |

Reproduce after starting the dev frontend/server:

```powershell
$env:CATAN_DEV_URL = 'http://localhost:5175'
$env:CATAN_PANEL_REFLOW_ONLY = '1'
node games/catan/frontend/keyboard.browser-check.mjs
Remove-Item Env:CATAN_PANEL_REFLOW_ONLY
```

Output: OS temp directory `catan-panel-reflow-results.json` and `catan-reflow-text-*.png`.

## Shipped keys

Help scroll-region regression (2026-10-02): the new check first failed because Tab only reached Close. The content region now has explicit `tabIndex=0` and an accessible name. At all three help viewports, Tab reaches content; native ArrowDown/PageDown reveals hidden text; Home returns to the top; Shift+Tab returns to Close; Enter on the region leaves the panel open. Existing modal containment checks also include this region.

| Key | Action / condition |
| --- | --- |
| R | Own TURN_START; no Gold debt; dice animation finished |
| E | Own MAIN_PHASE; no Gold debt; turn control is normal End turn |
| Tab / Shift+Tab | Enabled panel controls in order / reverse, wrapping within the modal |
| Enter / Space | Activate focused buttons; title/name/table never submits |
| Escape | Topmost panel only; busy prevents dismissal. Monopoly/Plenty cancel local choices; discard/steal/Gold preserve tasks; sent trades preserve offers/responses; end-game preserves results |
| ← / → | Scroll focused overflowing name/table |

Typing, editable descendants, IME, Ctrl/Alt/Meta, repeats, handled events, dialogs and popovers suppress background R/E. Missing/hidden/disabled close triggers fall back to a usable turn control or game phase focus.

## Reproduce

Start the existing dev frontend/server with development sessions enabled. See [docs/dev-scenarios.md](../../docs/dev-scenarios.md).

```powershell
$env:CATAN_DEV_URL = 'http://localhost:5175'
node games/catan/frontend/keyboard.browser-check.mjs
node games/catan/frontend/keyboard-live.browser-check.mjs
node games/catan/frontend/modal.browser-check.mjs
node games/catan/frontend/turn-panel.browser-check.mjs
node games/catan/frontend/resource-shortage.browser-check.mjs
```

JSON reports and screenshots are written to the OS temp directory. `CATAN_KEYBOARD_ACTIONS_ONLY=1` is a debugging subset; the results below used the full run.

## Controlled per-condition checks

| # | Scope | Condition | Result |
| --- | --- | --- | --- |
| 1 | trade-compose 320x568 | native modal, initial title focus, viewport bounds | PASS |
| 2 | trade-compose 320x568 | Tab: all enabled controls in order and wrap | PASS |
| 3 | trade-compose 320x568 | Shift+Tab: all enabled controls in reverse and wrap | PASS |
| 4 | trade-compose 320x568 | background inert; title Enter/Space and R/E do nothing | PASS |
| 5 | trade-compose 320x568 | Escape hides/cancels once without action and returns focus | PASS |
| 6 | trade-bank 320x568 | native modal, initial title focus, viewport bounds | PASS |
| 7 | trade-bank 320x568 | Tab: all enabled controls in order and wrap | PASS |
| 8 | trade-bank 320x568 | Shift+Tab: all enabled controls in reverse and wrap | PASS |
| 9 | trade-bank 320x568 | background inert; title Enter/Space and R/E do nothing | PASS |
| 10 | trade-bank 320x568 | Escape hides/cancels once without action and returns focus | PASS |
| 11 | trade-own 320x568 | native modal, initial title focus, viewport bounds | PASS |
| 12 | trade-own 320x568 | Tab: all enabled controls in order and wrap | PASS |
| 13 | trade-own 320x568 | Shift+Tab: all enabled controls in reverse and wrap | PASS |
| 14 | trade-own 320x568 | background inert; title Enter/Space and R/E do nothing | PASS |
| 15 | trade-own 320x568 | name Enter/Space do nothing; ArrowRight scrolls | PASS |
| 16 | trade-own 320x568 | Escape hides/cancels once without action and returns focus | PASS |
| 17 | trade-own:accept 320x568 | native modal, initial title focus, viewport bounds | PASS |
| 18 | trade-own:accept 320x568 | Tab: all enabled controls in order and wrap | PASS |
| 19 | trade-own:accept 320x568 | Shift+Tab: all enabled controls in reverse and wrap | PASS |
| 20 | trade-own:accept 320x568 | background inert; title Enter/Space and R/E do nothing | PASS |
| 21 | trade-own:accept 320x568 | name Enter/Space do nothing; ArrowRight scrolls | PASS |
| 22 | trade-own:accept 320x568 | Escape hides/cancels once without action and returns focus | PASS |
| 23 | trade-recipient 320x568 | native modal, initial title focus, viewport bounds | PASS |
| 24 | trade-recipient 320x568 | Tab: all enabled controls in order and wrap | PASS |
| 25 | trade-recipient 320x568 | Shift+Tab: all enabled controls in reverse and wrap | PASS |
| 26 | trade-recipient 320x568 | background inert; title Enter/Space and R/E do nothing | PASS |
| 27 | trade-recipient 320x568 | name Enter/Space do nothing; ArrowRight scrolls | PASS |
| 28 | trade-recipient 320x568 | Escape hides/cancels once without action and returns focus | PASS |
| 29 | trade-recipient:accept 320x568 | native modal, initial title focus, viewport bounds | PASS |
| 30 | trade-recipient:accept 320x568 | Tab: all enabled controls in order and wrap | PASS |
| 31 | trade-recipient:accept 320x568 | Shift+Tab: all enabled controls in reverse and wrap | PASS |
| 32 | trade-recipient:accept 320x568 | background inert; title Enter/Space and R/E do nothing | PASS |
| 33 | trade-recipient:accept 320x568 | name Enter/Space do nothing; ArrowRight scrolls | PASS |
| 34 | trade-recipient:accept 320x568 | Escape hides/cancels once without action and returns focus | PASS |
| 35 | trade-recipient:reject 320x568 | native modal, initial title focus, viewport bounds | PASS |
| 36 | trade-recipient:reject 320x568 | Tab: all enabled controls in order and wrap | PASS |
| 37 | trade-recipient:reject 320x568 | Shift+Tab: all enabled controls in reverse and wrap | PASS |
| 38 | trade-recipient:reject 320x568 | background inert; title Enter/Space and R/E do nothing | PASS |
| 39 | trade-recipient:reject 320x568 | name Enter/Space do nothing; ArrowRight scrolls | PASS |
| 40 | trade-recipient:reject 320x568 | Escape hides/cancels once without action and returns focus | PASS |
| 41 | trade-recipient:reconsider 320x568 | native modal, initial title focus, viewport bounds | PASS |
| 42 | trade-recipient:reconsider 320x568 | Tab: all enabled controls in order and wrap | PASS |
| 43 | trade-recipient:reconsider 320x568 | Shift+Tab: all enabled controls in reverse and wrap | PASS |
| 44 | trade-recipient:reconsider 320x568 | background inert; title Enter/Space and R/E do nothing | PASS |
| 45 | trade-recipient:reconsider 320x568 | name Enter/Space do nothing; ArrowRight scrolls | PASS |
| 46 | trade-recipient:reconsider 320x568 | Escape hides/cancels once without action and returns focus | PASS |
| 47 | discard 320x568 | native modal, initial title focus, viewport bounds | PASS |
| 48 | discard 320x568 | Tab: all enabled controls in order and wrap | PASS |
| 49 | discard 320x568 | Shift+Tab: all enabled controls in reverse and wrap | PASS |
| 50 | discard 320x568 | background inert; title Enter/Space and R/E do nothing | PASS |
| 51 | discard 320x568 | Escape hides/cancels once without action and returns focus | PASS |
| 52 | steal 320x568 | native modal, initial title focus, viewport bounds | PASS |
| 53 | steal 320x568 | Tab: all enabled controls in order and wrap | PASS |
| 54 | steal 320x568 | Shift+Tab: all enabled controls in reverse and wrap | PASS |
| 55 | steal 320x568 | background inert; title Enter/Space and R/E do nothing | PASS |
| 56 | steal 320x568 | Escape hides/cancels once without action and returns focus | PASS |
| 57 | monopoly 320x568 | native modal, initial title focus, viewport bounds | PASS |
| 58 | monopoly 320x568 | Tab: all enabled controls in order and wrap | PASS |
| 59 | monopoly 320x568 | Shift+Tab: all enabled controls in reverse and wrap | PASS |
| 60 | monopoly 320x568 | background inert; title Enter/Space and R/E do nothing | PASS |
| 61 | monopoly 320x568 | Escape hides/cancels once without action and returns focus | PASS |
| 62 | plenty-two 320x568 | native modal, initial title focus, viewport bounds | PASS |
| 63 | plenty-two 320x568 | Tab: all enabled controls in order and wrap | PASS |
| 64 | plenty-two 320x568 | Shift+Tab: all enabled controls in reverse and wrap | PASS |
| 65 | plenty-two 320x568 | background inert; title Enter/Space and R/E do nothing | PASS |
| 66 | plenty-two 320x568 | Escape hides/cancels once without action and returns focus | PASS |
| 67 | plenty-one 320x568 | native modal, initial title focus, viewport bounds | PASS |
| 68 | plenty-one 320x568 | Tab: all enabled controls in order and wrap | PASS |
| 69 | plenty-one 320x568 | Shift+Tab: all enabled controls in reverse and wrap | PASS |
| 70 | plenty-one 320x568 | background inert; title Enter/Space and R/E do nothing | PASS |
| 71 | plenty-one 320x568 | Escape hides/cancels once without action and returns focus | PASS |
| 72 | gold 320x568 | native modal, initial title focus, viewport bounds | PASS |
| 73 | gold 320x568 | Tab: all enabled controls in order and wrap | PASS |
| 74 | gold 320x568 | Shift+Tab: all enabled controls in reverse and wrap | PASS |
| 75 | gold 320x568 | background inert; title Enter/Space and R/E do nothing | PASS |
| 76 | gold 320x568 | Escape hides/cancels once without action and returns focus | PASS |
| 77 | empty-bank 320x568 | native modal, initial title focus, viewport bounds | PASS |
| 78 | empty-bank 320x568 | Tab: all enabled controls in order and wrap | PASS |
| 79 | empty-bank 320x568 | Shift+Tab: all enabled controls in reverse and wrap | PASS |
| 80 | empty-bank 320x568 | background inert; title Enter/Space and R/E do nothing | PASS |
| 81 | empty-bank 320x568 | Escape hides/cancels once without action and returns focus | PASS |
| 82 | end-game 320x568 | native modal, initial title focus, viewport bounds | PASS |
| 83 | end-game 320x568 | Tab: all enabled controls in order and wrap | PASS |
| 84 | end-game 320x568 | Shift+Tab: all enabled controls in reverse and wrap | PASS |
| 85 | end-game 320x568 | background inert; title Enter/Space and R/E do nothing | PASS |
| 86 | end-game 320x568 | name Enter/Space do nothing; ArrowRight scrolls | PASS |
| 87 | end-game 320x568 | Escape hides/cancels once without action and returns focus | PASS |
| 88 | help 320x568 | native modal, initial title focus, viewport bounds | PASS |
| 89 | help 320x568 | Tab: all enabled controls in order and wrap | PASS |
| 90 | help 320x568 | Shift+Tab: all enabled controls in reverse and wrap | PASS |
| 91 | help 320x568 | background inert; title Enter/Space and R/E do nothing | PASS |
| 92 | help 320x568 | Escape hides/cancels once without action and returns focus | PASS |
| 93 | trade-compose 568x320 | native modal, initial title focus, viewport bounds | PASS |
| 94 | trade-compose 568x320 | Tab: all enabled controls in order and wrap | PASS |
| 95 | trade-compose 568x320 | Shift+Tab: all enabled controls in reverse and wrap | PASS |
| 96 | trade-compose 568x320 | background inert; title Enter/Space and R/E do nothing | PASS |
| 97 | trade-compose 568x320 | Escape hides/cancels once without action and returns focus | PASS |
| 98 | trade-bank 568x320 | native modal, initial title focus, viewport bounds | PASS |
| 99 | trade-bank 568x320 | Tab: all enabled controls in order and wrap | PASS |
| 100 | trade-bank 568x320 | Shift+Tab: all enabled controls in reverse and wrap | PASS |
| 101 | trade-bank 568x320 | background inert; title Enter/Space and R/E do nothing | PASS |
| 102 | trade-bank 568x320 | Escape hides/cancels once without action and returns focus | PASS |
| 103 | trade-own 568x320 | native modal, initial title focus, viewport bounds | PASS |
| 104 | trade-own 568x320 | Tab: all enabled controls in order and wrap | PASS |
| 105 | trade-own 568x320 | Shift+Tab: all enabled controls in reverse and wrap | PASS |
| 106 | trade-own 568x320 | background inert; title Enter/Space and R/E do nothing | PASS |
| 107 | trade-own 568x320 | name Enter/Space do nothing; ArrowRight scrolls | PASS |
| 108 | trade-own 568x320 | Escape hides/cancels once without action and returns focus | PASS |
| 109 | trade-own:accept 568x320 | native modal, initial title focus, viewport bounds | PASS |
| 110 | trade-own:accept 568x320 | Tab: all enabled controls in order and wrap | PASS |
| 111 | trade-own:accept 568x320 | Shift+Tab: all enabled controls in reverse and wrap | PASS |
| 112 | trade-own:accept 568x320 | background inert; title Enter/Space and R/E do nothing | PASS |
| 113 | trade-own:accept 568x320 | name Enter/Space do nothing; ArrowRight scrolls | PASS |
| 114 | trade-own:accept 568x320 | Escape hides/cancels once without action and returns focus | PASS |
| 115 | trade-recipient 568x320 | native modal, initial title focus, viewport bounds | PASS |
| 116 | trade-recipient 568x320 | Tab: all enabled controls in order and wrap | PASS |
| 117 | trade-recipient 568x320 | Shift+Tab: all enabled controls in reverse and wrap | PASS |
| 118 | trade-recipient 568x320 | background inert; title Enter/Space and R/E do nothing | PASS |
| 119 | trade-recipient 568x320 | name Enter/Space do nothing; ArrowRight scrolls | PASS |
| 120 | trade-recipient 568x320 | Escape hides/cancels once without action and returns focus | PASS |
| 121 | trade-recipient:accept 568x320 | native modal, initial title focus, viewport bounds | PASS |
| 122 | trade-recipient:accept 568x320 | Tab: all enabled controls in order and wrap | PASS |
| 123 | trade-recipient:accept 568x320 | Shift+Tab: all enabled controls in reverse and wrap | PASS |
| 124 | trade-recipient:accept 568x320 | background inert; title Enter/Space and R/E do nothing | PASS |
| 125 | trade-recipient:accept 568x320 | name Enter/Space do nothing; ArrowRight scrolls | PASS |
| 126 | trade-recipient:accept 568x320 | Escape hides/cancels once without action and returns focus | PASS |
| 127 | trade-recipient:reject 568x320 | native modal, initial title focus, viewport bounds | PASS |
| 128 | trade-recipient:reject 568x320 | Tab: all enabled controls in order and wrap | PASS |
| 129 | trade-recipient:reject 568x320 | Shift+Tab: all enabled controls in reverse and wrap | PASS |
| 130 | trade-recipient:reject 568x320 | background inert; title Enter/Space and R/E do nothing | PASS |
| 131 | trade-recipient:reject 568x320 | name Enter/Space do nothing; ArrowRight scrolls | PASS |
| 132 | trade-recipient:reject 568x320 | Escape hides/cancels once without action and returns focus | PASS |
| 133 | trade-recipient:reconsider 568x320 | native modal, initial title focus, viewport bounds | PASS |
| 134 | trade-recipient:reconsider 568x320 | Tab: all enabled controls in order and wrap | PASS |
| 135 | trade-recipient:reconsider 568x320 | Shift+Tab: all enabled controls in reverse and wrap | PASS |
| 136 | trade-recipient:reconsider 568x320 | background inert; title Enter/Space and R/E do nothing | PASS |
| 137 | trade-recipient:reconsider 568x320 | name Enter/Space do nothing; ArrowRight scrolls | PASS |
| 138 | trade-recipient:reconsider 568x320 | Escape hides/cancels once without action and returns focus | PASS |
| 139 | discard 568x320 | native modal, initial title focus, viewport bounds | PASS |
| 140 | discard 568x320 | Tab: all enabled controls in order and wrap | PASS |
| 141 | discard 568x320 | Shift+Tab: all enabled controls in reverse and wrap | PASS |
| 142 | discard 568x320 | background inert; title Enter/Space and R/E do nothing | PASS |
| 143 | discard 568x320 | Escape hides/cancels once without action and returns focus | PASS |
| 144 | steal 568x320 | native modal, initial title focus, viewport bounds | PASS |
| 145 | steal 568x320 | Tab: all enabled controls in order and wrap | PASS |
| 146 | steal 568x320 | Shift+Tab: all enabled controls in reverse and wrap | PASS |
| 147 | steal 568x320 | background inert; title Enter/Space and R/E do nothing | PASS |
| 148 | steal 568x320 | Escape hides/cancels once without action and returns focus | PASS |
| 149 | monopoly 568x320 | native modal, initial title focus, viewport bounds | PASS |
| 150 | monopoly 568x320 | Tab: all enabled controls in order and wrap | PASS |
| 151 | monopoly 568x320 | Shift+Tab: all enabled controls in reverse and wrap | PASS |
| 152 | monopoly 568x320 | background inert; title Enter/Space and R/E do nothing | PASS |
| 153 | monopoly 568x320 | Escape hides/cancels once without action and returns focus | PASS |
| 154 | plenty-two 568x320 | native modal, initial title focus, viewport bounds | PASS |
| 155 | plenty-two 568x320 | Tab: all enabled controls in order and wrap | PASS |
| 156 | plenty-two 568x320 | Shift+Tab: all enabled controls in reverse and wrap | PASS |
| 157 | plenty-two 568x320 | background inert; title Enter/Space and R/E do nothing | PASS |
| 158 | plenty-two 568x320 | Escape hides/cancels once without action and returns focus | PASS |
| 159 | plenty-one 568x320 | native modal, initial title focus, viewport bounds | PASS |
| 160 | plenty-one 568x320 | Tab: all enabled controls in order and wrap | PASS |
| 161 | plenty-one 568x320 | Shift+Tab: all enabled controls in reverse and wrap | PASS |
| 162 | plenty-one 568x320 | background inert; title Enter/Space and R/E do nothing | PASS |
| 163 | plenty-one 568x320 | Escape hides/cancels once without action and returns focus | PASS |
| 164 | gold 568x320 | native modal, initial title focus, viewport bounds | PASS |
| 165 | gold 568x320 | Tab: all enabled controls in order and wrap | PASS |
| 166 | gold 568x320 | Shift+Tab: all enabled controls in reverse and wrap | PASS |
| 167 | gold 568x320 | background inert; title Enter/Space and R/E do nothing | PASS |
| 168 | gold 568x320 | Escape hides/cancels once without action and returns focus | PASS |
| 169 | empty-bank 568x320 | native modal, initial title focus, viewport bounds | PASS |
| 170 | empty-bank 568x320 | Tab: all enabled controls in order and wrap | PASS |
| 171 | empty-bank 568x320 | Shift+Tab: all enabled controls in reverse and wrap | PASS |
| 172 | empty-bank 568x320 | background inert; title Enter/Space and R/E do nothing | PASS |
| 173 | empty-bank 568x320 | Escape hides/cancels once without action and returns focus | PASS |
| 174 | end-game 568x320 | native modal, initial title focus, viewport bounds | PASS |
| 175 | end-game 568x320 | Tab: all enabled controls in order and wrap | PASS |
| 176 | end-game 568x320 | Shift+Tab: all enabled controls in reverse and wrap | PASS |
| 177 | end-game 568x320 | background inert; title Enter/Space and R/E do nothing | PASS |
| 178 | end-game 568x320 | name Enter/Space do nothing; ArrowRight scrolls | PASS |
| 179 | end-game 568x320 | Escape hides/cancels once without action and returns focus | PASS |
| 180 | help 568x320 | native modal, initial title focus, viewport bounds | PASS |
| 181 | help 568x320 | Tab: all enabled controls in order and wrap | PASS |
| 182 | help 568x320 | Shift+Tab: all enabled controls in reverse and wrap | PASS |
| 183 | help 568x320 | background inert; title Enter/Space and R/E do nothing | PASS |
| 184 | help 568x320 | Escape hides/cancels once without action and returns focus | PASS |
| 185 | trade-compose 1280x900 | native modal, initial title focus, viewport bounds | PASS |
| 186 | trade-compose 1280x900 | Tab: all enabled controls in order and wrap | PASS |
| 187 | trade-compose 1280x900 | Shift+Tab: all enabled controls in reverse and wrap | PASS |
| 188 | trade-compose 1280x900 | background inert; title Enter/Space and R/E do nothing | PASS |
| 189 | trade-compose 1280x900 | Escape hides/cancels once without action and returns focus | PASS |
| 190 | trade-bank 1280x900 | native modal, initial title focus, viewport bounds | PASS |
| 191 | trade-bank 1280x900 | Tab: all enabled controls in order and wrap | PASS |
| 192 | trade-bank 1280x900 | Shift+Tab: all enabled controls in reverse and wrap | PASS |
| 193 | trade-bank 1280x900 | background inert; title Enter/Space and R/E do nothing | PASS |
| 194 | trade-bank 1280x900 | Escape hides/cancels once without action and returns focus | PASS |
| 195 | trade-own 1280x900 | native modal, initial title focus, viewport bounds | PASS |
| 196 | trade-own 1280x900 | Tab: all enabled controls in order and wrap | PASS |
| 197 | trade-own 1280x900 | Shift+Tab: all enabled controls in reverse and wrap | PASS |
| 198 | trade-own 1280x900 | background inert; title Enter/Space and R/E do nothing | PASS |
| 199 | trade-own 1280x900 | name Enter/Space do nothing; ArrowRight scrolls | PASS |
| 200 | trade-own 1280x900 | Escape hides/cancels once without action and returns focus | PASS |
| 201 | trade-own:accept 1280x900 | native modal, initial title focus, viewport bounds | PASS |
| 202 | trade-own:accept 1280x900 | Tab: all enabled controls in order and wrap | PASS |
| 203 | trade-own:accept 1280x900 | Shift+Tab: all enabled controls in reverse and wrap | PASS |
| 204 | trade-own:accept 1280x900 | background inert; title Enter/Space and R/E do nothing | PASS |
| 205 | trade-own:accept 1280x900 | name Enter/Space do nothing; ArrowRight scrolls | PASS |
| 206 | trade-own:accept 1280x900 | Escape hides/cancels once without action and returns focus | PASS |
| 207 | trade-recipient 1280x900 | native modal, initial title focus, viewport bounds | PASS |
| 208 | trade-recipient 1280x900 | Tab: all enabled controls in order and wrap | PASS |
| 209 | trade-recipient 1280x900 | Shift+Tab: all enabled controls in reverse and wrap | PASS |
| 210 | trade-recipient 1280x900 | background inert; title Enter/Space and R/E do nothing | PASS |
| 211 | trade-recipient 1280x900 | name Enter/Space do nothing; ArrowRight scrolls | PASS |
| 212 | trade-recipient 1280x900 | Escape hides/cancels once without action and returns focus | PASS |
| 213 | trade-recipient:accept 1280x900 | native modal, initial title focus, viewport bounds | PASS |
| 214 | trade-recipient:accept 1280x900 | Tab: all enabled controls in order and wrap | PASS |
| 215 | trade-recipient:accept 1280x900 | Shift+Tab: all enabled controls in reverse and wrap | PASS |
| 216 | trade-recipient:accept 1280x900 | background inert; title Enter/Space and R/E do nothing | PASS |
| 217 | trade-recipient:accept 1280x900 | name Enter/Space do nothing; ArrowRight scrolls | PASS |
| 218 | trade-recipient:accept 1280x900 | Escape hides/cancels once without action and returns focus | PASS |
| 219 | trade-recipient:reject 1280x900 | native modal, initial title focus, viewport bounds | PASS |
| 220 | trade-recipient:reject 1280x900 | Tab: all enabled controls in order and wrap | PASS |
| 221 | trade-recipient:reject 1280x900 | Shift+Tab: all enabled controls in reverse and wrap | PASS |
| 222 | trade-recipient:reject 1280x900 | background inert; title Enter/Space and R/E do nothing | PASS |
| 223 | trade-recipient:reject 1280x900 | name Enter/Space do nothing; ArrowRight scrolls | PASS |
| 224 | trade-recipient:reject 1280x900 | Escape hides/cancels once without action and returns focus | PASS |
| 225 | trade-recipient:reconsider 1280x900 | native modal, initial title focus, viewport bounds | PASS |
| 226 | trade-recipient:reconsider 1280x900 | Tab: all enabled controls in order and wrap | PASS |
| 227 | trade-recipient:reconsider 1280x900 | Shift+Tab: all enabled controls in reverse and wrap | PASS |
| 228 | trade-recipient:reconsider 1280x900 | background inert; title Enter/Space and R/E do nothing | PASS |
| 229 | trade-recipient:reconsider 1280x900 | name Enter/Space do nothing; ArrowRight scrolls | PASS |
| 230 | trade-recipient:reconsider 1280x900 | Escape hides/cancels once without action and returns focus | PASS |
| 231 | discard 1280x900 | native modal, initial title focus, viewport bounds | PASS |
| 232 | discard 1280x900 | Tab: all enabled controls in order and wrap | PASS |
| 233 | discard 1280x900 | Shift+Tab: all enabled controls in reverse and wrap | PASS |
| 234 | discard 1280x900 | background inert; title Enter/Space and R/E do nothing | PASS |
| 235 | discard 1280x900 | Escape hides/cancels once without action and returns focus | PASS |
| 236 | steal 1280x900 | native modal, initial title focus, viewport bounds | PASS |
| 237 | steal 1280x900 | Tab: all enabled controls in order and wrap | PASS |
| 238 | steal 1280x900 | Shift+Tab: all enabled controls in reverse and wrap | PASS |
| 239 | steal 1280x900 | background inert; title Enter/Space and R/E do nothing | PASS |
| 240 | steal 1280x900 | Escape hides/cancels once without action and returns focus | PASS |
| 241 | monopoly 1280x900 | native modal, initial title focus, viewport bounds | PASS |
| 242 | monopoly 1280x900 | Tab: all enabled controls in order and wrap | PASS |
| 243 | monopoly 1280x900 | Shift+Tab: all enabled controls in reverse and wrap | PASS |
| 244 | monopoly 1280x900 | background inert; title Enter/Space and R/E do nothing | PASS |
| 245 | monopoly 1280x900 | Escape hides/cancels once without action and returns focus | PASS |
| 246 | plenty-two 1280x900 | native modal, initial title focus, viewport bounds | PASS |
| 247 | plenty-two 1280x900 | Tab: all enabled controls in order and wrap | PASS |
| 248 | plenty-two 1280x900 | Shift+Tab: all enabled controls in reverse and wrap | PASS |
| 249 | plenty-two 1280x900 | background inert; title Enter/Space and R/E do nothing | PASS |
| 250 | plenty-two 1280x900 | Escape hides/cancels once without action and returns focus | PASS |
| 251 | plenty-one 1280x900 | native modal, initial title focus, viewport bounds | PASS |
| 252 | plenty-one 1280x900 | Tab: all enabled controls in order and wrap | PASS |
| 253 | plenty-one 1280x900 | Shift+Tab: all enabled controls in reverse and wrap | PASS |
| 254 | plenty-one 1280x900 | background inert; title Enter/Space and R/E do nothing | PASS |
| 255 | plenty-one 1280x900 | Escape hides/cancels once without action and returns focus | PASS |
| 256 | gold 1280x900 | native modal, initial title focus, viewport bounds | PASS |
| 257 | gold 1280x900 | Tab: all enabled controls in order and wrap | PASS |
| 258 | gold 1280x900 | Shift+Tab: all enabled controls in reverse and wrap | PASS |
| 259 | gold 1280x900 | background inert; title Enter/Space and R/E do nothing | PASS |
| 260 | gold 1280x900 | Escape hides/cancels once without action and returns focus | PASS |
| 261 | empty-bank 1280x900 | native modal, initial title focus, viewport bounds | PASS |
| 262 | empty-bank 1280x900 | Tab: all enabled controls in order and wrap | PASS |
| 263 | empty-bank 1280x900 | Shift+Tab: all enabled controls in reverse and wrap | PASS |
| 264 | empty-bank 1280x900 | background inert; title Enter/Space and R/E do nothing | PASS |
| 265 | empty-bank 1280x900 | Escape hides/cancels once without action and returns focus | PASS |
| 266 | end-game 1280x900 | native modal, initial title focus, viewport bounds | PASS |
| 267 | end-game 1280x900 | Tab: all enabled controls in order and wrap | PASS |
| 268 | end-game 1280x900 | Shift+Tab: all enabled controls in reverse and wrap | PASS |
| 269 | end-game 1280x900 | background inert; title Enter/Space and R/E do nothing | PASS |
| 270 | end-game 1280x900 | name Enter/Space do nothing; ArrowRight scrolls | PASS |
| 271 | end-game 1280x900 | Escape hides/cancels once without action and returns focus | PASS |
| 272 | help 1280x900 | native modal, initial title focus, viewport bounds | PASS |
| 273 | help 1280x900 | Tab: all enabled controls in order and wrap | PASS |
| 274 | help 1280x900 | Shift+Tab: all enabled controls in reverse and wrap | PASS |
| 275 | help 1280x900 | background inert; title Enter/Space and R/E do nothing | PASS |
| 276 | help 1280x900 | Escape hides/cancels once without action and returns focus | PASS |
| 277 | trade-compose Enter | focused controls add/remove/submit exact action; disabled choices inert | PASS |
| 278 | trade-bank Enter | focused controls add/remove/submit exact action; disabled choices inert | PASS |
| 279 | discard Enter | focused controls add/remove/submit exact action; disabled choices inert | PASS |
| 280 | steal Enter | focused controls add/remove/submit exact action; disabled choices inert | PASS |
| 281 | monopoly Enter | focused controls add/remove/submit exact action; disabled choices inert | PASS |
| 282 | plenty-two Enter | focused controls add/remove/submit exact action; disabled choices inert | PASS |
| 283 | plenty-one Enter | focused controls add/remove/submit exact action; disabled choices inert | PASS |
| 284 | gold Enter | focused controls add/remove/submit exact action; disabled choices inert | PASS |
| 285 | trade-own Enter | 撤销方案 sends exact action | PASS |
| 286 | trade-own:accept Enter | 成交 sends exact action | PASS |
| 287 | trade-recipient Enter | 接受 sends exact action | PASS |
| 288 | trade-recipient Enter | 拒绝 sends exact action | PASS |
| 289 | trade-recipient:accept Enter | 我再想想 sends exact action | PASS |
| 290 | trade-compose Space | focused controls add/remove/submit exact action; disabled choices inert | PASS |
| 291 | trade-bank Space | focused controls add/remove/submit exact action; disabled choices inert | PASS |
| 292 | discard Space | focused controls add/remove/submit exact action; disabled choices inert | PASS |
| 293 | steal Space | focused controls add/remove/submit exact action; disabled choices inert | PASS |
| 294 | monopoly Space | focused controls add/remove/submit exact action; disabled choices inert | PASS |
| 295 | plenty-two Space | focused controls add/remove/submit exact action; disabled choices inert | PASS |
| 296 | plenty-one Space | focused controls add/remove/submit exact action; disabled choices inert | PASS |
| 297 | gold Space | focused controls add/remove/submit exact action; disabled choices inert | PASS |
| 298 | trade-own Space | 撤销方案 sends exact action | PASS |
| 299 | trade-own:accept Space | 成交 sends exact action | PASS |
| 300 | trade-recipient Space | 接受 sends exact action | PASS |
| 301 | trade-recipient Space | 拒绝 sends exact action | PASS |
| 302 | trade-recipient:accept Space | 我再想想 sends exact action | PASS |
| 303 | gold held Enter | held selection key sends one action | PASS |
| 304 | gold held Space | held selection key sends one action | PASS |
| 305 | plenty-one held Enter | held selection key sends one action | PASS |
| 306 | plenty-one held Space | held selection key sends one action | PASS |
| 307 | trade-compose | busy Escape/close blocked, Tab contained, no duplicate action | PASS |
| 308 | trade-bank | busy Escape/close blocked, Tab contained, no duplicate action | PASS |
| 309 | trade-own | busy Escape/close blocked, Tab contained, no duplicate action | PASS |
| 310 | trade-recipient | busy Escape/close blocked, Tab contained, no duplicate action | PASS |
| 311 | discard | busy Escape/close blocked, Tab contained, no duplicate action | PASS |
| 312 | steal | busy Escape/close blocked, Tab contained, no duplicate action | PASS |
| 313 | monopoly | busy Escape/close blocked, Tab contained, no duplicate action | PASS |
| 314 | plenty-two | busy Escape/close blocked, Tab contained, no duplicate action | PASS |
| 315 | gold | busy Escape/close blocked, Tab contained, no duplicate action | PASS |
| 316 | plenty-two | closing clears local selection on reopen | PASS |
| 317 | discard | closing clears local selection on reopen | PASS |
| 318 | focus restoration | removed trigger falls back to available reopen button | PASS |
| 319 | focus restoration | disabled trigger falls back to available reopen button | PASS |
| 320 | focus restoration | hidden trigger falls back to available reopen button | PASS |
| 321 | trade-compose Enter | close/cancel button closes once without action | PASS |
| 322 | trade-bank Enter | close/cancel button closes once without action | PASS |
| 323 | trade-own Enter | close/cancel button closes once without action | PASS |
| 324 | trade-own:accept Enter | close/cancel button closes once without action | PASS |
| 325 | trade-recipient Enter | close/cancel button closes once without action | PASS |
| 326 | trade-recipient:accept Enter | close/cancel button closes once without action | PASS |
| 327 | trade-recipient:reject Enter | close/cancel button closes once without action | PASS |
| 328 | trade-recipient:reconsider Enter | close/cancel button closes once without action | PASS |
| 329 | discard Enter | close/cancel button closes once without action | PASS |
| 330 | steal Enter | close/cancel button closes once without action | PASS |
| 331 | monopoly Enter | close/cancel button closes once without action | PASS |
| 332 | plenty-two Enter | close/cancel button closes once without action | PASS |
| 333 | plenty-one Enter | close/cancel button closes once without action | PASS |
| 334 | gold Enter | close/cancel button closes once without action | PASS |
| 335 | empty-bank Enter | close/cancel button closes once without action | PASS |
| 336 | end-game Enter | close/cancel button closes once without action | PASS |
| 337 | help Enter | close/cancel button closes once without action | PASS |
| 338 | trade-compose Space | close/cancel button closes once without action | PASS |
| 339 | trade-bank Space | close/cancel button closes once without action | PASS |
| 340 | trade-own Space | close/cancel button closes once without action | PASS |
| 341 | trade-own:accept Space | close/cancel button closes once without action | PASS |
| 342 | trade-recipient Space | close/cancel button closes once without action | PASS |
| 343 | trade-recipient:accept Space | close/cancel button closes once without action | PASS |
| 344 | trade-recipient:reject Space | close/cancel button closes once without action | PASS |
| 345 | trade-recipient:reconsider Space | close/cancel button closes once without action | PASS |
| 346 | discard Space | close/cancel button closes once without action | PASS |
| 347 | steal Space | close/cancel button closes once without action | PASS |
| 348 | monopoly Space | close/cancel button closes once without action | PASS |
| 349 | plenty-two Space | close/cancel button closes once without action | PASS |
| 350 | plenty-one Space | close/cancel button closes once without action | PASS |
| 351 | gold Space | close/cancel button closes once without action | PASS |
| 352 | empty-bank Space | close/cancel button closes once without action | PASS |
| 353 | end-game Space | close/cancel button closes once without action | PASS |
| 354 | help Space | close/cancel button closes once without action | PASS |
| 355 | end-game Enter | 总览 tab switches without action | PASS |
| 356 | end-game Enter | 经济 tab switches without action | PASS |
| 357 | end-game Enter | 冲突 tab switches without action | PASS |
| 358 | end-game Space | 总览 tab switches without action | PASS |
| 359 | end-game Space | 经济 tab switches without action | PASS |
| 360 | end-game Space | 冲突 tab switches without action | PASS |
| 361 | modal stacking | Escape closes only the topmost panel and preserves underlying task | PASS |
| 362 | MAIN_PHASE own | e phase legality | PASS |
| 363 | MAIN_PHASE own | r phase legality | PASS |
| 364 | TURN_START own | r phase legality | PASS |
| 365 | TURN_START own | e phase legality | PASS |
| 366 | MAIN_PHASE other | r phase legality | PASS |
| 367 | MAIN_PHASE other | e phase legality | PASS |
| 368 | TURN_START other | r phase legality | PASS |
| 369 | TURN_START other | e phase legality | PASS |
| 370 | WAIT_DISCARD | r phase legality | PASS |
| 371 | WAIT_DISCARD | e phase legality | PASS |
| 372 | MOVE_ROBBER | r phase legality | PASS |
| 373 | MOVE_ROBBER | e phase legality | PASS |
| 374 | ROAD_BUILDING | r phase legality | PASS |
| 375 | ROAD_BUILDING | e phase legality | PASS |
| 376 | MAIN_PHASE uppercase | Shift+e phase legality | PASS |
| 377 | TURN_START uppercase | Shift+r phase legality | PASS |
| 378 | dice animation | R blocked during animation then allowed after it settles | PASS |
| 379 | held key | e sends exactly one End turn | PASS |
| 380 | held key | Enter sends exactly one End turn | PASS |
| 381 | held key | Space sends exactly one End turn | PASS |
| 382 | gold self | r cannot bypass pending gold | PASS |
| 383 | gold self | e cannot bypass pending gold | PASS |
| 384 | gold other | r cannot bypass pending gold | PASS |
| 385 | gold other | e cannot bypass pending gold | PASS |
| 386 | input guards MAIN_PHASE | input/textarea/select/editable descendant ignore R/E | PASS |
| 387 | input guards MAIN_PHASE | modifiers/repeat/IME/229/handled events ignore R/E | PASS |
| 388 | input guards TURN_START | input/textarea/select/editable descendant ignore R/E | PASS |
| 389 | input guards TURN_START | modifiers/repeat/IME/229/handled events ignore R/E | PASS |
| 390 | More 320 | shared desktop/phone menu, help, Escape and focus return | PASS |
| 391 | More 568 | shared desktop/phone menu, help, Escape and focus return | PASS |
| 392 | More 1280 | shared desktop/phone menu, help, Escape and focus return | PASS |
| 393 | end-game reopen Enter | Escape preserves results; turn button reopens by keyboard | PASS |
| 394 | end-game reopen Space | Escape preserves results; turn button reopens by keyboard | PASS |

## Actual server per-condition checks

| # | Scope | Condition | Result |
| --- | --- | --- | --- |
| 1 | discard live | Escape preserves obligation; Space reopens with reset selection | PASS |
| 2 | discard live | submitted action: Escape/close blocked and no duplicate; unchanged hand until acknowledgement | PASS |
| 3 | discard live | authoritative hand loses exactly five cards | PASS |
| 4 | steal live | Escape preserves candidates; Enter reopens | PASS |
| 5 | steal live | submitted action: Escape/close blocked and no duplicate; unchanged hand until acknowledgement | PASS |
| 6 | steal live | authoritative hand gains exactly one card; task resolves | PASS |
| 7 | proposal live | submitted action: Escape/close blocked and no duplicate; unchanged hand until acknowledgement | PASS |
| 8 | proposal live | Escape preserves server offer and red dot; keyboard reopens | PASS |
| 9 | confirm live | submitted action: Escape/close blocked and no duplicate; unchanged hand until acknowledgement | PASS |
| 10 | confirm live | server exchanges exactly the offered resources | PASS |
| 11 | bank live | submitted action: Escape/close blocked and no duplicate; unchanged hand until acknowledgement | PASS |
| 12 | bank live | server debits actual port/bank rate and gives one chosen card | PASS |
| 13 | Monopoly live | submitted action: Escape/close blocked and no duplicate; unchanged hand until acknowledgement | PASS |
| 14 | Monopoly live | cancel preserves card; successful keyboard choice consumes one | PASS |
| 15 | desktop More live | 重开一局 appears only in More and requires confirmation | PASS |
| 16 | desktop More live | 终止游戏 appears only in More and requires confirmation | PASS |
| 17 | desktop More live | 回到大厅 appears only in More and requires confirmation | PASS |
| 18 | Gold live | submitted action: Escape/close blocked and no duplicate; unchanged hand until acknowledgement | PASS |
| 19 | Gold live | one confirmed resource per click, remaining count and receipt update | PASS |
| 20 | Plenty rejected live | submitted action: Escape/close blocked and no duplicate; unchanged hand until acknowledgement | PASS |
| 21 | Plenty rejected live | insufficient hidden-bank combination consumes nothing; error unlocks retry | PASS |
| 22 | Plenty successful live | submitted action: Escape/close blocked and no duplicate; unchanged hand until acknowledgement | PASS |
| 23 | Plenty successful live | retry grants exactly the valid combination and consumes one card | PASS |
