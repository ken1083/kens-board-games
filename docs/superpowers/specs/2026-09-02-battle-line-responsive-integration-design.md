# Battle Line Responsive Integration Design

Historical integration proposal. The accepted layout and current verification
limits are maintained in [RESPONSIVE_UI.md](../../../games/battle-line/RESPONSIVE_UI.md).
Temporary mockups and screenshots were removed during the 2026-09-14 cleanup.

## Goal

Integrate the approved Battle Line mobile and tablet mockup into the real game page without changing the desktop game rules, Socket.IO behavior, or authoritative server flow.

## Decisions

- Ignore the legacy Battle Line mobile layout as a design constraint.
- Reuse the existing `GameTopNav`, `GameHub`, board, cards, flags, hand, decks, and action controls so the integration is visually comparable to the current page.
- Opt Battle Line into the shared board-first chrome explicitly. Chat and Rules open from the top navigation; the legacy floating Chat Hub trigger and Player Intel button are absent.
- Do not add a player ring or compact player-intel strip because Battle Line is fixed at two players and the battlefield already identifies both sides.
- Keep the nine flags horizontally navigable on phones. Use a compact three-region action dock for phone landscape and tablet widths, while phone portrait uses a two-row dock.
- Preserve all existing gameplay states: placement, claiming, drawing, Scout, Redeploy, Deserter, and Traitor.
- Keep the production work isolated on branch `battle-line-responsive-integration` in its git worktree. Keep the standalone mockup until the user finalizes the integrated result.

## Responsive Targets

- Phone portrait: compact cards and lanes, horizontal battlefield, hand above deck/action controls.
- Phone landscape: reduced vertical chrome, battlefield centered between top navigation and a single-row action dock.
- Tablet portrait: all ten battlefield columns visible where space allows, with hand and actions in a compact bottom rail.
- Tablet landscape: wider battlefield and action rail, while the shared Hub remains available from the top navigation below the desktop breakpoint.
- Desktop: retain the current Battle Line presentation and shared desktop Hub sidebar.

## Acceptance Criteria

- Battle Line uses `data-layout="board-first"` without rendering a compact-intel region.
- No Player Intel button or floating Chat Hub trigger is rendered on phone or tablet.
- Chat remains reachable from `GameTopNav`; host and room actions remain reachable from its More menu.
- The playfield, hand, decks, and active action remain usable at phone portrait, phone landscape, tablet portrait, and tablet landscape sizes.
- Existing automated tests and frontend lint pass, and the real Battle Line dev scenario is browser-verified in the isolated worktree.
