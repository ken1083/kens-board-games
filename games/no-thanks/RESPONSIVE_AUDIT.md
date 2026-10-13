# No Thanks viewport audit and unified layout policy

Date: 2026-10-12. Scope: the real `frontend/Board.jsx` in the
`no-thanks-redesign` worktree, including participant/spectator controls and
the shared navigation/Hub. The approved policy was implemented on 2026-10-13
in `getResponsiveLayout` and Board's shared CSS tokens. Existing rules,
server authority, projection, action payloads and animation targets remain.
The findings and DOM-probe matrix below are historical audit evidence;
current implementation and verification are recorded next.

## Capacity refinement on 2026-10-13

The user accepted public cards scrolling entirely out of view. Structure and
spacing now compare normal/compact `playersAndDockHeight` against usable H;
the public stage is excluded from that decision. Only when compact players
and controls cannot fit does a usable split take priority over scrolling stack.
Column width/ratio/public-control height guards and same-size action latching
remain. No new CSS breakpoints or size tiers were added.

`playersAndDockFits` records compact core capacity; `stackFits` separately
checks the complete resolved stack including its public stage. For example,
1002×750 / four players has H=686, normal core budget 680 and complete stack
850: normal stack with page scrolling. The 1000/1001/1002px boundary now stays
stacked. 1920×1080 / seven players also stacks. Public winner text affects
complete-page height, not the stack/split trigger.

37 layout tests and all 1857 tests / 121 files passed. The expanded browser
matrix covers 91 dimensions / 549 combinations, including width boundaries,
rotation pairs, Hub states and spectators. It checks all core-fitting players
above controls after public-area scrolling and preserves the separate
complete-page-fit assertion. The legal bridge latch regression now uses
1352×566 (H=486, core budget 540 before / 452 after).
Physical devices/Safari/safe-area/actual zoom remain unchecked; Live actions
were not repeated for this capacity-only follow-up. The earlier implementation
and audit records below describe the previous full-board capacity rule.

## Initial implementation on 2026-10-13 (superseded capacity criterion)

All widths now use normal stack → compact-spacing stack → usable split →
scrolling stack. Tokens use measured game width; 1280px selects chrome only.
Eight bounded searches restore fitting spacing between minimum and normal
values before public cards grow. Compact stack preserves names/collected
cards and uses spacing metadata separate from the split compact-grid selector.
CSS reads the exact resolved tokens. Within a stack, public cards grow
monotonically with height; switching structure uses its established size tier.

Budgeting includes hand/header wrapping, turn/winner text, actual terminal
participant/spectator footers and reserve. Labels reserve one em per code
point. Split checks public/control height as well as width and ratio; the
1600×280 fallback now stacks and scrolls. Same-size card actions stay latched.
Same-width height reductions while editing preserve the previous geometry
until blur, including gradual steps and both chrome tiers. Real width/new
round/terminal changes retain their re-evaluation rules. This is browser
resize/editing verification, not a hardware keyboard test.

Final `viewport.browser-check.mjs` passed 83 dimensions / 509 scenario
combinations plus gradual shrink/blur and draft retention at 1100/1440px.
Portrait/ranking/Hub/animation, landscape bridge/resize/new-round and all-width
comparison checks passed. Live at 390×844, 844×390 and 1440×900 passed double
click protection, server rejection, take, error/timeout/disconnect recovery,
no-chips, bridge and spectator ties. Full tests passed 1854 cases / 121 files,
zero-warning lint and production build. Four-player desktop and seven-player
tablet screenshots were inspected. Review found and verified the fix for
gradual editing-height changes; latest viewport evidence is in the README.
Physical devices/Safari/safe-area hardware/actual zoom remain unchecked;
the existing build chunk-size warning remains.

The user wants one consistent policy that prefers stacked layout across
phones, tablets, desktops, portrait, landscape and near-square windows.
The existing two structures remain the design: public cards → fixed seat
list → sticky actions, or seat list left / public cards and actions right.

## Findings in the pre-unification implementation (2026-10-12)

1. **The selection policy changes at 1280px.** Below it, aspect ratio selects
   split before testing the content height. Above it, a desktop-only content
   budget prefers stack. Three players at 1024/1100/1200/1279 × 900 can fit
   a stack, but currently split. This produces the reported stack/split/stack
   sequence without a corresponding change in content capacity.
2. **Sizing and selection use different widths.** Selection measures the
   actual `.nt-main` after the Hub; typography, seat padding, header width
   and stack hand size still use viewport media queries. A 1280px viewport
   with an expanded Hub leaves 940px for the game but uses the >1000px
   18px-name / 56px-hand / 16px-padding tier. This does not prove an overflow,
   but it makes the budget harder to maintain and wastes space in some cases.
3. **The stack budget is desktop-specific.** It assumes 220px headers,
   56px hands, 32px outer padding and desktop footer sizes. Removing the
   1280 condition alone would miscalculate phone/tablet wrapping and height.
4. **Compact spacing is tied to viewport height, rather than capacity.**
   A 900px-high four-player page can fit a compact stack without smaller
   text or collected cards. The current selector never tries that candidate.
5. **Terminal controls are conservatively over-reserved.** The active
   spectator row correctly replaces the action buttons, but terminal
   budgets use a broad 176px footer allowance. A spectator tied-game-over
   stack probe at 1440×900 needs about 805px including reserve, below the
   available 820px; current selection still splits. Budget each actual
   control variant rather than one terminal constant.
6. **Extremely short screens need a height guard for split.** Minimum
   column width alone does not ensure the cards, labels and controls fit.
   Local scrolling currently preserves access, but the candidate must also
   test the public/control column's minimum usable height.

Relevant sources: `frontend/responsiveLayout.js`, `frontend/Board.jsx`,
`frontend/Board.css`, `frontend/assets.jsx`, `frontend/devScenarios.js`,
`platform/web/src/components/game/GameTopNav.jsx` and `GameHub.jsx`.
The public engine projection supplies visible cards and masked numeric
values; the layout must never require hidden chips/scores to choose a mode.

## Approved policy

### 1. Measure the game area, independently of chrome

- `W` is actual game width after the side Hub, not window width.
- `H` is the usable layout viewport height after the actual navigation and
  bottom safe-area allowance. Keep it consistent with the CSS `100dvh`
  shell; do not use the growing document height as available height.
- Keep the current 1280px chrome boundary: 64px nav/modal Hub below it,
  80px nav/side Hub above it. **1280px does not select stack versus split.**
- No mandatory layout is attached to `orientation`. Landscape may stack;
  portrait and near-square windows may use a scrollable stack. Rotation
  changes W/H and triggers the same calculation.

### 2. Resolve one set of size tokens for JS and CSS

Implemented stack tiers use W, preserving the existing visual sizes:

| Usable game width | Player name | Avatar | Collected card | Normal seat padding | Public card cap |
| --- | --- | --- | --- | --- | --- |
| <600px | 14px | 24–28px | 40px | 10px vertical / 8px horizontal | 88px |
| 600–1000px | 16px | 32px | 48px | 12px | 104px |
| >1000px | 18px | 36px | 56px | 16px | 128px |

The narrow <390px identity/numbers row and hand-below structure remains,
but is selected by actual row/container width. Normal outer spacing and
header width follow the same tokens. Public cards may reduce to 88px;
deck/current card stay equal. Changing player count never shrinks text.
Split retains its accepted compact/normal/large sizes, with column-width
and available-height checks rather than device names.

### 3. Prefer stack in a fixed order

```text
normal stack with the minimum public card fits
    → stack, normal spacing; grow public cards within the tier cap
else compact-spacing stack fits
    → stack, reduced spacing; keep text and collected-card sizes
else a usable split fits its width and public/control height requirements
    → split
else
    → compact stack with page scrolling
```

The compact probe uses 8px seat padding, 6px seat gaps, 8px layout gaps/top
padding and 8px control padding. These are spacing limits, not new small
font/card sizes. The production resolver should spend remaining height on
restoring spacing before growing the public cards: reducing viewport height
must not unexpectedly make the public cards larger when stack spacing changes.
Near a capacity boundary, resolve intermediate spacing from the same tokens
and verify the conservative budget, rather than filling arbitrary blank space.

The budget includes actual run wrapping, empty hands, wrapped headers,
control variant, labels, safe area and a 24px reserve. A long continuous run
continues to scroll horizontally; multiple runs wrap with a 220px hand-region
height cap. Use the candidate stack geometry, never the current split rail.

For split, retain W≥572px normally / W≥520px in the short-height tier and
W/H≥1.2 as eligibility guards **after both stack candidates fail**. Also
require enough height for readable public cards, labels, turn text and at
least 44px action targets. Derive that height from the selected tokens and
state, not another device breakpoint. Below that capacity, scrolling stack
is the fallback. Thus near-square/portrait pages may scroll rather than
being squeezed into two weak columns.

### 4. Preserve stable positions and scrolling

- All seats, including self, keep the same order in both structures.
- Stack controls match the player-list width and remain sticky at the
  bottom. Empty-hand text is centered; spectator text replaces the two
  buttons with unchanged turn text below.
- Split actions/status stay immediately beneath deck/current card with
  no dock backing. Short side lists center as one group with fixed gaps;
  overflowing lists begin at the top and scroll independently.
- Real size/Hub changes, player count/role, new round and terminal phase
  re-evaluate. Same-size takes/passes, chip changes and transient errors
  do not move the controls between structures; allow scrolling if a hand
  grows. Keep the existing observer guard against document-growth feedback.
- Soft keyboard handling must preserve the board structure while chat or
  another text field is being edited; the Hub's visual-viewport positioning
  remains separate. Verify this on hardware, not just a desktop resize.

## Implementation scope

Keep `getResponsiveLayout` as the single resolver, extend its budget to all
widths and expose the resolved tokens as CSS variables/data attributes to
Board. Replace conflicting board-size viewport queries, retaining viewport
queries for shared chrome only. Do not duplicate grouping, render a hidden
second Board, introduce player-count-specific layouts, or change game state.

Affected files are `responsiveLayout.js` and its tests, `Board.jsx`,
`Board.css`, the existing layout/landscape browser checks, and owning docs.
Keep action IDs, hand-flight IDs, React seat keys and Socket contracts.

Compact stack spacing must not blindly reuse `data-nt-density="compact"`:
the existing compact selectors also set split grid columns. Scope those rules
to split or keep a separate stack-spacing attribute, and drive the budget
and CSS from the same resolved spacing values.

Acceptance should include boundary sizes for each token and chrome tier,
rotation pairs, 3–7 players, participant/spectator, expanded/collapsed Hub,
empty/seven-card/eleven-run/23-card hands, long names and public three-digit
numbers, errors/pending/disconnection and terminal results. Verify the
unified 900px-height width sweep specifically. A stack marked as fitting
must place the last seat above controls without page overflow; a scrollable
fallback must keep that seat and every action reachable. Verify both themes,
focus/keyboard access, animation and same-round stability. Run the required
full test suite, zero-warning lint and browser regressions after implementation.

## Historical audit evidence and limits (2026-10-12)

This audit uses frozen existing View scenarios in Edge/Chromium. It records
the current automatic layout, browser geometry and two temporary DOM-only
stack probes: existing-size minimum and game-width-token minimum/compact.
The latter verifies feasibility and is not a production implementation.
Temporary decorative pool sizing is adjusted to match the stack's regular
chip-count row; it is not a proposed visual asset change.

The detailed matrix below distinguishes a normal stack, compact stack,
split, and stack requiring scrolling. Its candidate columns preserve the
1.2 ratio guard, existing role/state and sizing limits; exact pixel boundary
classification must be revalidated against the eventual shared-token code.
At audit time, split minimum-height guarding was only a proposed requirement
and was not included in those candidate classifications.

Physical devices, Safari, hardware safe areas, soft keyboard and actual
browser zoom are not verified here. Zoom-sized narrow windows are geometry
samples, not proof of text scaling or accessibility zoom. That audit changed
no frontend production source. Its measurements below are not the subsequent
2026-10-13 implementation verification.


### Recorded browser results

83 distinct viewport sizes, each with 3–7 players, plus expanded/collapsed
Hub and six spectator stress/terminal scenarios: 509 completed combinations.
No recorded page JavaScript errors, whole-page horizontal overflow or action
buttons below 44px. Two 650×300 pages timed out with a blank body during the
long batch; isolated reproduction and the fresh browser retries loaded normally
and completed their geometry probes. No product change was made for that
unreproduced loading issue.

The normal/compact candidate changed 34 current split selections to stack
in this matrix, before the new extreme-height guard. Examples include four
players at 1440×900 and six at 1920×1080. At 1600×280, actual split stage
height is 110px for a 112px card plus its labels: access currently needs local
scrolling. The proposed split height guard should use a scrolling stack there.
At 568×320 terminal spectator state the public/status region also requires
separate minimum-height handling; do not reuse the playing footer budget.

### Full sampled viewport matrix

Each cell is **current → candidate**. U = stacked and fitting (normal spacing
in the candidate); C = compact-spacing stack fitting; R = scrolling stack;
S = split. R† applies the proposed extreme-height fallback to the measured
200px usable-height case, while the remaining candidate cells are DOM probe
results. The general split height guard still requires production validation.
These are the existing `layout-N` fixtures, self seat 0, Hub expanded where
available. They are content-dependent examples, not hardcoded count rules.

| Viewport | 3 players | 4 players | 5 players | 6 players | 7 players |
| --- | --- | --- | --- | --- | --- |
| 300×650 | R→R | R→R | R→R | R→R | R→R |
| 320×568 | R→R | R→R | R→R | R→R | R→R |
| 360×640 | R→R | R→R | R→R | R→R | R→R |
| 390×844 | U→U | U→U | U→C | R→R | R→R |
| 430×932 | U→U | U→U | U→U | U→C | R→R |
| 480×320 | R→R | R→R | R→R | R→R | R→R |
| 568×320 | S→S | S→S | S→S | S→S | S→S |
| 667×375 | S→S | S→S | S→S | S→S | S→S |
| 844×390 | S→S | S→S | S→S | S→S | S→S |
| 932×430 | S→S | S→S | S→S | S→S | S→S |
| 600×900 | U→U | U→U | R→C | R→R | R→R |
| 700×1000 | U→U | U→U | U→U | R→C | R→R |
| 768×1024 | U→U | U→U | U→U | U→U | R→C |
| 820×1180 | U→U | U→U | U→U | U→U | U→U |
| 1024×1366 | U→U | U→U | U→U | U→U | U→U |
| 700×500 | S→S | S→S | S→S | S→S | S→S |
| 800×600 | S→S | S→S | S→S | S→S | S→S |
| 896×600 | S→S | S→S | S→S | S→S | S→S |
| 900×600 | S→S | S→S | S→S | S→S | S→S |
| 1024×768 | S→C | S→S | S→S | S→S | S→S |
| 1180×820 | S→U | S→C | S→S | S→S | S→S |
| 900×900 | U→U | U→U | R→C | R→R | R→R |
| 1000×900 | U→U | U→U | R→C | R→R | R→R |
| 1001×900 | U→U | R→C | R→C | R→R | R→R |
| 1024×900 | S→U | S→C | S→C | S→S | S→S |
| 1100×900 | S→U | S→C | S→C | S→S | S→S |
| 1200×900 | S→U | S→C | S→C | S→S | S→S |
| 1279×900 | S→U | S→C | S→C | S→S | S→S |
| 1280×900 | U→U | R→U | R→C | R→R | R→R |
| 1281×900 | U→U | R→U | R→C | R→R | R→R |
| 1280×1024 | U→U | U→U | U→U | R→C | R→C |
| 1366×900 | U→U | S→C | S→C | S→S | S→S |
| 1440×900 | U→U | S→C | S→C | S→S | S→S |
| 1440×960 | U→U | U→U | S→C | S→S | S→S |
| 1920×1080 | U→U | U→U | U→U | S→C | S→S |
| 2560×1440 | U→U | U→U | U→U | U→U | U→U |
| 1280×1600 | U→U | U→U | U→U | U→U | U→U |
| 1920×2160 | U→U | U→U | U→U | U→U | U→U |
| 1024×1024 | U→U | U→U | R→C | R→C | R→R |
| 1000×1001 | U→U | U→U | U→U | R→C | R→R |
| 1001×1000 | U→U | U→U | R→C | R→C | R→R |
| 1440×500 | S→S | S→S | S→S | S→S | S→S |
| 1600×400 | S→S | S→S | S→S | S→S | S→S |
| 320×320 | R→R | R→R | R→R | R→R | R→R |
| 389×900 | U→U | U→C | R→R | R→R | R→R |
| 391×900 | U→U | U→U | U→U | R→C | R→R |
| 599×900 | U→U | U→U | U→U | R→C | R→R |
| 601×900 | U→U | U→U | R→C | R→R | R→R |
| 960×540 | S→S | S→S | S→S | S→S | S→S |
| 1600×280 | S→R† | S→R† | S→R† | S→R† | S→R† |
| 650×300 | S→S | S→S | S→S | S→S | S→S |
| 640×360 | S→S | S→S | S→S | S→S | S→S |
| 320×480 | R→R | R→R | R→R | R→R | R→R |
| 375×667 | R→R | R→R | R→R | R→R | R→R |
| 1000×700 | S→C | S→S | S→S | S→S | S→S |
| 1366×1024 | U→U | U→U | U→C | R→C | R→R |
| 500×700 | U→U | U→R | R→R | R→R | R→R |
| 600×800 | U→U | R→C | R→R | R→R | R→R |
| 600×896 | U→U | U→U | R→C | R→R | R→R |
| 900×1000 | U→U | U→U | U→U | R→C | R→R |
| 900×1001 | U→U | U→U | U→U | R→C | R→R |
| 900×1024 | U→U | U→U | U→U | U→U | R→C |
| 900×1100 | U→U | U→U | U→U | U→U | R→C |
| 900×1200 | U→U | U→U | U→U | U→U | U→U |
| 900×1279 | U→U | U→U | U→U | U→U | U→U |
| 900×1280 | U→U | U→U | U→U | U→U | U→U |
| 900×1281 | U→U | U→U | U→U | U→U | U→U |
| 1024×1280 | U→U | U→U | U→U | U→U | R→U |
| 900×1366 | U→U | U→U | U→U | U→U | U→U |
| 900×1440 | U→U | U→U | U→U | U→U | U→U |
| 960×1440 | U→U | U→U | U→U | U→U | U→U |
| 1080×1920 | U→U | U→U | U→U | U→U | U→U |
| 1440×2560 | U→U | U→U | U→U | U→U | U→U |
| 1600×1280 | U→U | U→U | U→U | U→U | U→C |
| 2160×1920 | U→U | U→U | U→U | U→U | U→U |
| 500×1440 | U→U | U→U | U→U | U→U | U→U |
| 400×1600 | U→U | U→U | U→U | U→U | U→U |
| 900×389 | S→S | S→S | S→S | S→S | S→S |
| 900×391 | S→S | S→S | S→S | S→S | S→S |
| 900×599 | S→S | S→S | S→S | S→S | S→S |
| 900×601 | S→S | S→S | S→S | S→S | S→S |
| 540×960 | U→U | U→U | U→U | U→U | R→R |
| 280×1600 | U→U | U→U | U→U | U→U | U→U |
