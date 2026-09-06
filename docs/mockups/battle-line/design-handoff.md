# Battle Line responsive design handoff

## Workspace and authority

- Main workspace: D:/OnlineGames. All integration work is isolated in
  D:/OnlineGames/.worktrees/battle-line-responsive-integration on branch
  battle-line-responsive-integration. Do not merge into or edit main unless asked.
- User runs the dev server: http://127.0.0.1:5173. Do not start another server.
- User requested a checkpoint commit of ALL uncommitted integration-worktree work,
  including their changes and existing mockup image deletions. No push requested.
- Follow AGENTS.md, project-local board-game-uiux workflow, and existing stack.
  No game-rule, server-authority, Socket.IO or hidden-information changes for UI work.

## Design preferences and working order

- Use the actual game page/components, including top nav and shared Hub. User
  does not want image-only mockups or unrelated new page designs.
- Modern Hub pattern: reference for-sale, marrakech and treasure-hunt. No old
  floating chat hub, no obsolete player-intel button, no player ring (fixed 2 players).
- Optimize one layout at a time, from desktop down. Within a layout, settle grid
  structure first, then sizes, alignment, padding and detail. Do not keep polishing
  a finished viewport endlessly. Report concrete dimensions every layout pass.
- Desktop review priority: 1280x900 WITH HUB EXPANDED; also short 1280x720 and
  large 1920x1080. Expanded Hub is the constrained case.
- Fluid component sizes within structural breakpoints; preserve themes. User
  accepts a denser layout than main in exchange for responsiveness.
- Nav must not cap inner content width: left/right items stay at padded edges.
- Hand background hugs max(7, hand count) slots, not the entire allocated column.
- Preserve selected-card animation: lift 16px, scale 110%. Do not reduce either.
- Partial next card is sufficient to hint at horizontal hand scrolling; no new
  indicator needed by default. Scout 9 and 8 cards MUST be reviewed.
- Button itself is centered; explanatory text sits beneath, not part of centering.
- Deck count is 14px; gap below deck is 8px. Native discard scrollbar is thin,
  brown #8a6a49, transparent track; scroll only when necessary.
- Update layout-status.md after EVERY completed layout pass, including problems
  that reopen a previously completed pass. Do not imply all game states verified.
- Temporary mockups should be removed after final design integration; do not
  delete current reference material prematurely. Final game UI belongs in games/.

## Current desktop implementation

- Main files: games/battle-line/frontend/Board.jsx, components/Battlefield.jsx,
  battle-line.css; shared platform/web/src/components/game/GameLayout.jsx.
- >=1280 dock: max width 1440px; grid minmax(176px,1fr) / minmax(0,3.5fr) /
  minmax(176px,1fr); padding 20px top/bottom, 12px sides.
- Hand width clamp(68px, 6cqw + 14px, cap default 76px), height ratio 106/76.
  Cap 68px only at viewport height <=800. cqw follows dock content width.
- Hand padding 16px vertically (8px at height <=800), 16px horizontally
  (14px with Hub expanded); gap clamp(8px, 8cqw - 69px, 17px).
- Outer .hand-slot-inner owns background/border and overflow:visible; inner
  .hand-slot-scroll owns horizontal scrolling. Extra top padding24px and
  margin-top:-24px reserve transparent lift space without moving resting cards
  or increasing dock/background height. Below1280 wrapper is display:contents.
- Battlefield computes --my-extra-cards and --opp-extra-cards = max(3, side's
  lane counts)-3. Desktop zones add extraCount * card-stack-gap to base height
  uniformly across all nine lanes per side, preserving flag alignment. This fixes
  Mud four-card stacks overlapping TACTICS banners, exposed on flag7 (not flag1).
- Discard region: absolute inset 92px 0 16px in its column, overflow hidden/auto,
  overscroll-behavior-y:contain, nonshrinking card slots, enough bottom padding
  to reveal last full card. Focusable labeled region. Does not grow board height.
- Dense short desktop needs about44px board vertical scrolling; dock unaffected.
- Rules/engine behavior unchanged; discarded troops are not duplicated in fixtures.

## Scenarios and verification

Use /dev/battle_line/<scenario>?mode=view:
- fresh-tactics: 7-card start; seeded replay42 (may be opponent turn).
- scout-nine-cards: seeded replay25, actual Scout play/draw, RETURNING_FIRST.
- scout-eight-cards: same replay + first return, RETURNING_SECOND.
- dense-battlefield: labeled synthetic layout stress fixture, not legal-match
  replay. Flag7 Mud4/4, flag2 Fog red-claimed3/3, flag3 blue-claimed3/3 with B
  completing first, flags4/5 one-side3, partial/empty lanes,18 discards,7-card hands.
  Flag1 and flag7 were swapped at user request to expose banner collisions.
- Existing endgame-winner and scout-two-cards-left remain available.
- Anti-drift tests in platform/web/src/lib/dev/devScenarios.drift.test.mjs check
  Scout return phases/counts and dense composition, claims and60 unique troops.
- Latest checkpoint:1206 tests pass; frontend lint zero warnings. Previous full
  build passed (slow-plugin timing warning only). Run required verification again
  after subsequent implementation.
- Browser control fallback is Playwright MCP: in-app browser Node execution tool
  unavailable. Use existing server. After resize/reload, let layout settle; use
  separate calls for Hub toggle then screenshot/measurement (same-call measurements
  sometimes captured stale geometry). Verify actual Hub width, not just data-hub.

## Next step (not implemented yet)

Tablet landscape width900–<1280, start1024x768, then1180x820 and boundary widths.
Current baseline dimensions and complete viewport table are in layout-status.md.
Priorities: grid/space allocation first; tiny28x39 Deck; hidden action explanation;
apply/test stack clearance, selected-card lift clearance and bounded discard scroll
for tablet; use dense+Scout fixtures. Preserve tablet shared Hub behavior and keep
all nine flags aligned. Introduce proposal before changing sizes. Remaining order:
small/short landscape, tablet portrait, narrow tablet portrait, phone portrait.
