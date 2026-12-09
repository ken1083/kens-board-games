# No Thanks dev scenarios

[Dev scenarios guide](../dev-scenarios.md) · [Documentation index](../README.md)

## Scenario inventory

| Game | Scenarios |
|---|---|
| No Thanks | `fresh` · `mid-runs` · `mid-runs-public` · `big-pot` · `game-over` · `replay-motion` · `decision-guard` · `no-chips` · `bridge-runs` · `tie-last-card` · `tied-game-over` · `layout-3` … `layout-7` · `layout-7-long` |

## Three-language review scripts

For three-language board review, run `node platform/web/i18n-review/no-thanks/browser-check.mjs`
against the i18n review server (port 5197 by default). The script captures the
public and hidden score views, a zero-token turn, spectator and ranking views,
and Live submission feedback in all three languages. For example,
`/dev/no-thanks/no-chips?mode=view&seat=0&locale=en&capture=1` shows the disabled
pass button and the current player's instruction. The review server also
accepts `noThanksReview=pending`, `timeout`, or `disconnected` on the Live
`decision-guard` scenario. The first two drop the local submission so the
real pending and timeout UI appears. After eight seconds the pending view
becomes the timeout view.

Run `node platform/web/i18n-review/no-thanks/browser-check-feedback.mjs`
for the error and public-record comparison. The review server accepts
`noThanksFeedback` on the documented View scenarios. For example, open
`/dev/no-thanks/tie-last-card?mode=view&seat=spectator&locale=zh-TW&noThanksFeedback=tied&capture=1`
to inspect the two winners, their exact nicknames and their shared score.
The fixtures run the real engine and feed public output to chat and the
shared game-error toast. The game-over error preview closes the native
ranking dialog first so the toast can be dismissed. The Socket.IO
integration test covers the live record order and verifies that a stale
action carries its error code.

Run `node platform/web/i18n-review/for-sale-rules/browser-check.mjs --no-thanks`
to check all seven rules chapters, the PDF and language changes in both
the menu and the in-game reader. On the i18n review server, open
`/dev/no-thanks/fresh?mode=view&seat=0&locale=zh-TW&rulesChapter=end&capture=1`
to jump to the end-of-game chapter. The corresponding menu link is
`/no-thanks?locale=zh-TW&rulesChapter=end`.

## No Thanks production A layout

2026-10-09: the permanent player-count/settings strip is removed. More → 房间设置 opens the shared room panel directly on Settings; No Thanks offers Members and Settings only. Read-only values come from the player-projected settings; the icon matches Catan's two sliders. `GameTopNav.roomSettings` / `keyBindings` supply content; only available tabs and matching menu entries render. The layout browser check verifies hidden/public values, no editing controls and the 960/1280 boundaries. Outside phone-portrait, the earlier width-only layout still needs a short-landscape improvement: at 844×390 the 249px sticky dock obscures the public card area. This is a recorded design limitation, not a completed landscape acceptance.

The production Board uses fixed seat order including self in both stack/split layouts. Split places public cards and actions/status together on the right; stack retains its sticky controls. Use `/dev/no-thanks/layout-7?mode=view&seat=0` or `seat=spectator`; `layout-3` through `layout-7` cover all counts with complete artificial resources and scenario-owned identities. Live seat 0 can act while others wait. `layout-7-long` adds long names, public counts and waiting; `no-chips`, `bridge-runs` and `tied-game-over` cover boundaries. `layout-long-hand` supplies 23 consecutive cards for horizontal scrolling; `layout-many-runs` supplies eleven isolated groups and a legal 14 bridge for desktop wrapping budgets and same-size layout stability.

2026-10-10 phone-portrait iteration: at widths ≤599px with portrait orientation, the normal table is about 170px high (72px deck / 88px current card). The top turn and intel headings are removed. Avatar rings reuse public room colors; identity/role and right-aligned chip/card/score columns share one PlayerHeader, including the own dock. Current-player borders and the bottom “X 的回合” label replace the top prompt, including spectator views. The take button uses a 30×42px NumberCard with a complete accessible name. At 300px, keep at least 40px for names, wrap numeric groups when necessary, and reveal long names on focus. layout-3…layout-7 each has a seven-card, three-run seat 1; also check seat=1 for a dense own hand. First verify 390×844, then 300×650, 320×568 and 430×932. The 599/600px portrait boundary and other viewport geometry remain as before. Request item 9 (remove the two leading button emoji) was submitted and accepted on 2026-10-11: the 390×844 layout-7 seats 0/1 and no-chips checks retain labels, SVGs, 48px targets and correct enabled states.

Run `node games/no-thanks/frontend/layout.browser-check.mjs` with optional `NO_THANKS_DEV_URL`. It checks 3–7 players on phone/desktop in player and spectator views, 300px and responsive boundaries around 960/1280px, reachable final players above the mobile dock, waiting controls and absent taunt buttons, light/dark theme icon centering, Hub rules/collapse, and closing/reopening a tied ranking. It injects a real engine's terminal spectator projection while Hub is open to verify that ranking replaces the mobile Hub and retains Tab/Escape/focus behavior. The existing replay-motion frames verify chip flights and a take flight into the own dock. The shared Hub remains at one React position as layouts resize. Also run `actions.browser-check.mjs` for Live submission/timeout/disconnect and reduced-motion replay regression; View alone does not prove network behavior. Screenshots belong in ignored `.browser-check/`. Physical-device and multi-browser checks remain separate.

The player rail shares one information column and one collected-card column
when there is room for both. Card groups wrap within the card column and
keep the same left edge for every seat. When the rail stacks, every seat
places its cards under its player information. Check `layout-7-long` with
`seat=0` for the waiting player and `seat=1` for the current player at
844×390 and 568×320, and `layout-many-runs` at 470×844 for a multi-row
collection. In player information, token, card score and total each begin
at the same position across seats. Values start next to their label or
icon. For example, `layout-7-long` includes a negative total and a single-digit
card score. Check `mid-runs` for the hidden count and `mid-runs-public` for the
visible one.
The localized board check also verifies four distinct accessible card names
in `big-pot` and checks that `game-over` shows the localized engine result
in the desktop chat panel.

## Rankings

No Thanks rankings use a compact summary and score list. At 320×568,
`tied-game-over` shows the score explanation, tied winners and a 44×44px
close target. At 568×320, `game-over?mode=view&seat=spectator&players=7`
checks that the panel scrolls to its last row.

## Keyboard checks

2026-10-15 keyboard follow-up: No Thanks adds N (refuse/pay one chip) and T
(take the card/pot), with native focused Enter/Space and a shared-panel guide.
Run `node games/no-thanks/frontend/keyboard.browser-check.mjs` with optional
`NO_THANKS_DEV_URL`. The full flow runs at 390×844: Live tests pending/animation
locks, held T/Enter across unlock, native Enter/Space on Refuse, zero chips,
waiting after refusing, modifiers/IME, O/dialog/nav guards; View checks seat 1,
spectators and `tied-game-over`. Live always controls seat 0. Live N/T and guide
smoke checks also run at 844×390 and 1440×900, with real desktop-chat typing;
the guide is checked at 300×650. The runner limits repeated Live creation to
respect existing join rate limits. All 2,224 tests / 138 files, zero-warning
lint and build passed; screenshots were inspected at 300px. Hardware/Safari
and the full unrelated viewport matrix were not repeated.

## No Thanks layout mockups

Current unified policy (2026-10-13): all widths use normal stack → compact
stack spacing → usable split → scrolling stack. Tokens use actual game width
after the Hub and are passed unchanged to CSS. Stack spacing restores
continuously before public cards grow; collected-card/text sizes do not
shrink. The 1280px boundary selects chrome only.
Stack/split capacity now counts players, controls, gaps and reserve only;
the public cards/labels/winner text may scroll completely out of view.
`playersAndDockFits` reports core capacity, while `stackFits` still reports
whether the resolved complete stack needs no page scrolling.
Split checks minimum public/
control height. Actual terminal footers and wrapped labels have separate
budgets. Same-size actions stay latched; geometry/new-round/terminal changes
re-evaluate. Same-width height reductions while editing keep pre-edit geometry
until blur, including gradual steps at either chrome tier.

Formal `node games/no-thanks/frontend/viewport.browser-check.mjs` covers
91 paired/boundary dimensions, 3–7 players, Hub states and spectator stress
scenes: 549 combinations, plus gradual keyboard-like height changes and
draft/blur behavior at 1100/1440px. `layout.browser-check.mjs` covers full
portrait/Hub/ranking/animation; `landscape.browser-check.mjs` covers split
geometry, fixed-gap centering and bridge layout stability at 1352×566.
Compare auto/stack/split via the all-width “布局策略” select; forced splits
still require public/control height and column width. Only frozen development
previews accept the override.

Four players at 1000/1001/1002×750 use stack; 1002px uses normal spacing
even though the complete page scrolls. Four/five at 1440×900 also use normal
spacing; seven at 1920×1080 use stack. At 1280×1600 with expanded
Hub, game width is 940px and player/action width is 852px. The dated records
below describe superseded iterations. Latest verification is in the game
README; hardware/Safari/safe-area/soft-keyboard/actual zoom remain unchecked.

`/dev-ui/no-thanks/layouts` is a maintained **dev-only design preview**, separate from the production Board and the view/animate/live scenario system. It compares A (left player rail) and B (top player grid), reusing the actual card assets, GameTopNav, More/member list, and GameHub. Select 3–7 players, four screen sizes, player/spectator, active/waiting/zero-chip/tied-game-over, hidden/public information and long names. Both layouts use the same complete artificial fixture and real engine projection; the game-over fixture has two equal winners for every supported player count.

Examples: `/dev-ui/no-thanks/layouts?layout=A&players=7` and `/dev-ui/no-thanks/layouts?layout=B&players=3&device=phone`. The toolbar scales an iframe with the selected **actual viewport size**, so shared media queries and fixed dialogs respond to the preview screen rather than the outer browser. `canvas=1` opens the selected layout directly, without the toolbar, for browser verification. Changing toolbar options or resetting recreates the local fixture. Chat and take/pass actions only update this preview; no live room is joined and no game actions are sent.

Run `node games/no-thanks/frontend/layout-mockup.browser-check.mjs`; use `NO_THANKS_DEV_URL` if the dev server uses a different origin. Fixture tests check card/chip conservation, spectator privacy and equal winners. The browser check covers both layouts and all counts on phone/desktop, then long names, zero chips, waiting and close/reopen ranking at tablet and compact desktop widths, shared member/rule entries and toolbar interactions. It is design/browser verification, not live Socket or physical touch-device verification.

### Layout history

2026-10-14 main-sync verification: 1,878 tests / 124 files, zero-warning
lint, build and a zero-vulnerability production dependency audit passed.
The 91-size / 549-case formal matrix, portrait/animation/ranking/Hub,
landscape/bridge/resize/new-round, 76-canvas mockup, three-size Live and
cross-game More/RoomPanel/Hub checks passed. The shared rule reader passed
58 menu/game cases after retaining both sets of development routes and
No Thanks scoring/tie/privacy content. Independent integration review found
no actionable issue. No Thanks gameplay shortcuts remain deferred.

2026-10-12 overall viewport audit: [full report and proposed policy](../../games/no-thanks/RESPONSIVE_AUDIT.md)
covers 83 dimensions with rotation pairs, 3–7-player layouts, Hub states and
spectator stress/terminal scenes, totaling 509 completed combinations. No
recorded page JavaScript errors, whole-page horizontal overflow or action
targets below 44px; two blank-page load timeouts passed isolated retry.
Temporary DOM probes support normal/compact stack preference before split;
extremely short public/control columns need an additional height guard.
At that date this was an audit/recommendation, before the unified resolver
above; the desktop-only selection below describes that version.
Physical devices/Safari/keyboard/real zoom and Live were not tested here.

2026-10-12 all-viewport side-list follow-up: split rails center the player
list as one group with fixed 8px gaps at every width, using flex columns
and list `margin-block:auto`. Overflow resolves auto margins to zero so
lists start at the top and scroll. This supersedes desktop-only centering
and mobile top-alignment records below. Three-player 844×390 centering,
three-player 568×320 overflow and seven-player end reach passed, along with
1844 tests / 121 files, zero-warning lint and build. Physical devices/Safari
and Live were not repeated for this CSS-only change.

Historical desktop selection (2026-10-12): viewport width ≥1280px first uses a
candidate stack height budget from `responsiveLayout.js`: row heights
(including wrapped card runs), player gaps, controls/status, layout
padding/gaps and 24px reserve. Remaining height goes to the public region.
Stack if it accommodates the minimum public region (normally 170px); adapt
deck/current-card widths between 88 and 128px, keeping collected cards at
56px. A full-size normal public region needs 226px. Otherwise
split requires usable width ≥572px (520px for height <500px) and W/H≥1.2.
If neither fits, retain stack with scrolling. Width <1280px keeps the accepted
mobile rule. Short split lists at every viewport center vertically; overflowing lists start
at the top and scroll. Selection updates on viewport/Hub geometry, count,
viewer role, round ID and game-over changes, not same-size card actions.

Compare `/dev-ui/no-thanks/layouts?layout=play&players=3&device=desktop&seat=0&ntLayout=auto`:
“桌面布局” selects auto/stack/split in frozen development previews only.
Mobile ignores overrides. `laptop` is 1366×900; `layout-many-runs` contains
eleven isolated groups at seat 0. 1440×900/3 players budgets 787px≤820px
and stacks with 128px public cards; 4 players has a minimum budget of
852px>820px and splits. At 1440×960 it stacks with 108px public cards.
1920×1080/5 players stacks at 999px≤1000px with 107px public cards.
The many-runs laptop stacks at 820px with 88px public cards; at 1366×844
it splits because its minimum budget exceeds the available 764px.
The legal 14 bridge reduces needed rows, but cannot flip layout mid-action;
the next resize uses current cards and a new round recalculates immediately.
The landscape script covers these decisions, complete stacked-page fit,
short-list centering, overrides/mobile invariance, bridge stability and round
reset. Budget tokens must track CSS; hardware safe areas/fonts are unverified.

Remaining-height/presentation verification: 121 files / 1845 tests,
26 focused budget tests, zero-warning workspace and changed-file lint,
production build, full portrait/layout/animation and extended landscape
checks passed. Empty-hand text centers in both axes. Playing spectators use
the shared action row: centered `You are spectating` replaces both buttons,
with the unchanged turn text below. Checks cover 390×844, 844×390 and
1440×900, adaptive four/five-player stack fit and bridge stability at
1366×844. Phone spectator, four-player 108px and five-player 107px screenshots
were inspected. Live, physical devices and Safari were not repeated.
This supersedes the fixed 128px budget and separate active spectator dock.

Earlier desktop-fit verification: 121 files / 1844 tests, zero-warning workspace and
changed-file lint, production build, full portrait/layout/animation regression
and extended landscape checks passed. The latter verifies 3/4/5/7-player
fit, centered desktop lists, unchanged mobile top alignment, legal bridge
stability, resize/new-round recalculation and preview overrides. Three-player
stack/split and four-player large-screen screenshots inspected. Live and
physical-device/Safari checks were not repeated; the existing chunk warning
remains.

2026-10-12 refinement checks: `landscape.browser-check.mjs` additionally
checks transparent-at-rest name scrollbars and keyboard-focus visibility at
all nine sizes, scrollability, matching action-strip/button top radii, and
regular/large public-column width ≤480px with more width for players.
Shared Hub geometry uses
`node platform/web/src/components/game/gamehub-header.browser-check.mjs`:
seven games at 1280×900 and 1440×900 in their existing themes, including
No Thanks light/dark. It checks exact 44px targets, centered icons, reachable
chat/rules switching and header bounds. Catan retains its existing portrait
Hub contract; No Thanks portrait Hub is covered by its full layout script.

Refinement verification passed: 121 files / 1827 tests, zero-warning
workspace/changed-file lint, build, full No Thanks portrait/landscape checks
and the seven-game Hub header check. No Thanks phone/desktop and For Sale
desktop screenshots inspected. Live actions were not repeated for this
style-only refinement; physical devices/Safari remain untested.

No Thanks split public/action follow-up (2026-10-12): `nt-public` centers
public cards and controls/status as one vertical group. Buttons and turn text
sit directly below the card/pot grid (12px regular, 8px compact), with no dock
background/border. Spectator/result status follows the same grouping; stacked
layout retains its sticky strip. The landscape script checks the ≤24px gap,
transparent backing, reachable errors, fixed public group while the rail
scrolls, and full spectator card/pot visibility. Portrait/animation regression
checks the wrapper's `display:contents` behavior indirectly through geometry.

Public/action follow-up verification: 121 files / 1827 tests, zero-warning
workspace/changed-file lint, production build, nine-size landscape checks
and full portrait/layout/animation regression passed. Desktop and 568×320
seven-player long-name screenshots inspected. Live/physical-device/Safari
checks were not repeated for this layout-only change.

2026-10-11 landscape baseline (desktop selection superseded above): measure actual main width W
after the Hub, and height H after the 64/80px navigation. W ≥520px and
W/H ≥1.2 uses a left list containing every fixed seat, including self, and
public cards/actions on the right. Otherwise use the portrait stack. The
left list scrolls independently; self has no duplicate hand dock. Split
density is compact below H=500px, large at W≥1200px and H≥800px, otherwise
normal. Public/collected cards are 88/40px compact (80/36px below H=300px),
104/48px normal, and 128/56px large; action heights are at least 44/48/52px.
The rail container at ≤420px places metrics beside identity and cards below.
This supersedes the historical landscape dock/deferred notes below.

Production preview: `/dev-ui/no-thanks/layouts?layout=play&players=7&device=widePhone&seat=2`.
The “正式页面” choice loads actual frozen View scenarios inside an iframe:
3–7 players, any self seat or spectator, dense hands, long names, zero chips
and tied game-over. Actions do not submit; Hub/theme/More and scrolling work.
Canvas scaling preserves the selected internal viewport. Device keys include
`phoneLandscape` (568×320), `widePhone` (844×390), `compact` (1024×768),
`nearSquare` (1024×960), `hubSquare` (1280×1024), `desktop` (1440×900),
`largeDesktop` (1920×1080), `narrowLandscape` (480×320), and `ultrawide`
(2560×1440), alongside the existing portrait presets. Original A/B choices
remain local mockups and retain their previous interaction behavior.

Run `node games/no-thanks/frontend/landscape.browser-check.mjs` with
`NO_THANKS_DEV_URL` when needed. It checks those nine landscape/fallback sizes
as player and spectator, seven ordered seats, unique animation targets,
independent scrolling, fixed public area, equal card sizes, reachable errors,
44px actions, complete spectator public-card visibility, and no overflow.
At 1280×1024, collapsing Hub changes usable space from 940×944 (stack) to
1200×944 (split), retaining the chat draft. The production preview controls
are checked too. `actions.browser-check.mjs` adds 844×390 Live action coverage
to the existing phone portrait and desktop cases. Hardware/Safari acceptance
and user visual feedback remain pending.

2026-10-11 landscape verification: 121 files / 1827 tests, zero-warning web
lint, production build, full portrait/layout/animation checks, nine-size
landscape checks and production preview controls passed. Live checks passed
at 390×844, 844×390 and 1440×900. The existing server reached its 50-room
limit; Live verification used temporary isolated services without deleting
retained rooms. Compact spectator, near-square and desktop screenshots were
inspected. The build retains its existing large-chunk warning.

Current production portrait layout (2026-10-11): all `(orientation: portrait)`
viewports, including square ones, use one fixed-seat column containing self.
Below 600px, public/collected cards are 88/40px; at 600–1000px they are
104/48px; above 1000px they are 128/56px with 18px names and 36px avatars.
The centered main column caps at 900px, or 1100px above 1000px; the action
strip matches the player-list width. Below 390px, metrics sit to the right
of identity and collected cards occupy the next row. Height ≤700px reduces
vertical spacing, preserving card/font sizes and 48px actions (52px on large
portrait). Chrome follows width independently of orientation: below 1280px,
64px navigation and modal Hub; from 1280px, 80px navigation and a permanent
340px side Hub (80px collapsed). Portrait spectator/result status is sticky
at the viewport bottom, while the final player remains reachable above it.
The production layout check covers 3–7 players at 390×844, 768×1024,
1024×1366, 1280×1600 and 1440×900, plus 300×360, 390×650, 600×600,
600×700/701, 768×800, 389/390px and 1000/1001px boundaries, and 1280×1280.
It checks action/list width alignment, narrow metric placement, size tiers,
player/spectator ordering,
last-seat reachability, orientation changes retaining chat drafts and unique
own animation targets, and portrait/landscape pass/take/deal flights.
The portrait audit additionally checks 1279/1280/1281px with side Hub
expanded/collapsed, empty collections, 1920×2160, tablet/desktop terminal
rankings, 44px Hub-header targets and 4.5:1 small board-label contrast in
both themes against gradient endpoints and player surfaces. At 1280×1600,
expanded/collapsed Hub leaves 876/1036px for the player list and action strip.
The dated phone-only records below describe earlier iterations.
Verification: 120 files / 1812 tests, zero-warning workspace/changed-file
lint, production build, full expanded layout/animation checks and
390×844/1440×900 Live checks passed. Tablet/wide portrait screenshots were
inspected. The later full-width action / large-tier / narrow-metric refinement
also passed 120 files / 1812 tests, zero-warning lint/build and full layout,
animation and Live checks; narrow and large portrait screenshots inspected.
2026-10-11 final portrait audit: 120 files / 1812 tests, zero-warning lint,
production build, expanded layout/animation and mobile/desktop Live checks
passed. Stable light/dark tablet/desktop and spectator screenshots inspected.
Portrait is the accepted browser baseline for the next landscape pass; short
landscape dock occlusion remains deferred. Physical keyboards, touch safe
areas and Safari remain untested.

2026-10-11 production follow-up: portrait deck and current card widths both
measure 88px. Names center beside avatars and scroll horizontally;
focus no longer expands them into wrapped lines. Self uses name/YOU identity rows;
HOST is absent from player headers. The user's deck rotation removal exercise
is accepted; isolation retains the translated stack edges. The take button now
uses a text card value and preserves its pot-chip visual and accessible name.
Production layout checks cover equal card
widths, straight/equal-sized visible cards, avatar/name centering, absent HOST
and scrollable long names, plus self's name/YOU rows and text-only card values.
The approved portrait follow-up is implemented: widths ≤599px in portrait
use one column in fixed engine seat order, including self. P3 stays at P3 for
every player/spectator view. Each entry has identity/numbers left and cards
right, wrapping below when space is insufficient; the 390px fixtures use
86px entries and 300px fixtures use 150px. Chips/card score/total score share
one row below the avatar/name. Names are horizontally left-aligned
with vertical centering; self retains name/YOU rows. Portrait's own dock is
removed during play; only actions/turn feedback remain sticky (about 92px).
No Thanks taunt state, sender/listener, button and bubbles are removed.
Desktop 6–7-player spacing is compacted to accommodate the metric row.
Other viewports retain the previous own dock. Layout checks include
self at seats 0/1/2/6, target uniqueness, long runs, last-seat reachability,
spectator errors, rankings and the 599/600px boundary. Portrait Animate pass,
take and deal were checked; take lands in the fixed self seat. Full tests
passed 120 files / 1811 tests; zero-warning lint/build and layout/Live checks
passed. Physical devices remain untested.

Metric-row/taunt follow-up verification: 121 files / 1814 tests,
zero-warning lint, build and phone/desktop Live checks passed. 390px
three-digit metrics and 300px wrapping screenshots were inspected; the last
7-player desktop spectator entry ends at 890px in a 900px viewport.
The user waived the coding exercise; the maintainer supplied the taunt
zero-count assertion. The full layout script now passes, including waiting
viewports, long names/hands, Hub, rankings and animation. At 300px the wider
identity column fits the original long name, so the scroll stress check
explicitly lengthens it and verifies scrolling without page overflow.
