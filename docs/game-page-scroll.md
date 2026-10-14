# Whole-game page scrolling — 2026-09-12

[Documentation index](README.md) · [Current UI/UX requirements](ui-ux.md)

Status: implemented. Verification numbers below describe the dated rollout,
not a new cross-game browser check on every subsequent documentation edit.

All seven registered games use document scrolling for the main page. Pages fill
at least the viewport, then grow with content; navigation remains in document
flow without a new visibility breakpoint. Individual games can retain local
scrollers and sticky action controls, as described below. This applies in
portrait and landscape. Themes, game rules and socket behavior are unchanged.

## Implementation

- GameLayout: min-height viewport, no fixed-height main column/stage scroller.
- GameHub: shared `sticky top-0` rail with `100dvh` height. Both expanded and
  collapsed rails stay at the viewport's top during document scrolling; chat
  and rules scroll inside. No Thanks and For Sale no longer duplicate this rule.
  Catan's shell uses natural height and horizontal `clip`, which does not create
  an ancestor scroll container that would trap sticky positioning.
- Battle Line: battlefield no longer owns vertical scrolling. Sidebar stretches
  to the battlefield row, with minimum height max(216px, 100dvh - 84px).
  Dock fills this row; the hand uses remaining space and retains independent
  scrolling and 12px vertical tray gutters for overflow hints. It is not sticky or viewport-fixed.
- For Sale: shell/table grow naturally; hand lists retain their scrolling.
- No Thanks: stacked layouts use document scrolling with a sticky action strip;
  the public cards can scroll out of view. Split layouts place all seats in an
  independently scrolling left rail, with public cards and actions on the right.
  This structure is chosen from available space, not the desktop breakpoint;
  see [No Thanks's current layout](../games/no-thanks/README.md).
- Catan: page grows; canvas has a 600px minimum height so its measured map and
  action grid do not collapse. Map drag/pinch/wheel zoom remains independent.
- High Society: remove duplicated 100%-minimum-height board/action roots.

## Verification at rollout

2026-10-14 follow-up: `node platform/web/src/components/game/hub-viewport.browser-check.mjs`
checks all seven existing scenarios at 1440×900, 1440×700 and 1920×1080, both
rail states, document scroll offsets 0/150/400, and bounded rule content.
The fixture's existing shell is deliberately grown to exercise overflow even
when its opening board fits. Phone 390×844 and short landscape 568×320 retain
the hidden desktop rail. This does not claim a full seven-game gameplay review.

- All seven games' sampled view scenarios checked at 844×390 and 1920×1080.
- All seven also checked at 390×844: pages that fit do not scroll; overflowing
  content moves the navigation with the document.
- Main page scrolling moves nav above viewport; local Battle Line hand/discard
  scrolling remains separate. Catan map wheel still zooms instead of scrolling
  the page; scrolling outside the map moves the entire page.
- At 1920×1080, sampled Marrakech, Treasure Hunt, For Sale, No Thanks, Catan and
  Battle Line fit without document vertical scrolling. High Society opening
  naturally exceeds the viewport (~1131px); this is content, not double 100% height.
- At that rollout, the full suite passed 1214 tests; frontend lint passed.
- Browser automation is not iPhone Safari hardware verification. User should
  recheck toolbar-expanded and toolbar-collapsed states on their phone.

Previous Battle Line measurements of *internal vertical battlefield scrolling*
are historical: that overflow is now document scrolling. Card size breakpoints
remain unchanged. Current Battle Line details: [responsive UI](../games/battle-line/RESPONSIVE_UI.md).
