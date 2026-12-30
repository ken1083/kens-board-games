# Battle Line responsive UI

Current baseline: 2026-09-14. Replaces the discarded mobile plan and accumulated
mockup handoffs. Implementation lives in this game's frontend, not a mockup route.
Approved visual decisions are retained; verification is sampled, not certification
of every device or complete keyboard accessibility. Minimum target width: 300 CSS px.

## Layout status and decision order

W/H mean CSS viewport dimensions, not physical display resolution. Landscape is
W>H; square viewports use portrait rules. Evaluate landscape height before width.

| Layout | Range | Structure | Status |
| --- | --- | --- | --- |
| Ultra-short landscape | H<=350 | 152px left/right dock; decks / two-column hand / action | Accepted constrained fallback |
| Short landscape | 350<H<=500 | 152px left/right dock | Accepted baseline |
| Roomier short landscape | 500<H<=600 | 164px left/right dock | Accepted baseline |
| Narrow landscape bottom | H>600, W<900 | Decks / hand / action; local field X scroll if needed | Accepted baseline |
| Tablet landscape bottom | H>600, 900<=W<1280 | Same three columns, popup Hub | Accepted baseline |
| Short desktop landscape | 600<H<=800, W>=1280 | Bottom dock, expandable desktop Hub | Accepted baseline |
| Desktop landscape | H>800, W>=1280 | Bottom dock, expandable desktop Hub | Accepted baseline |
| Large override | W>=1600, H>=900 | Desktop-derived layout with larger field cards | Accepted baseline |
| Phone portrait | 300<=W<700 | Hand row above decks / guidance / button | Accepted baseline |
| Wide phone portrait | 700<=W<768 | Single row: decks / hand / button with guidance below | Accepted baseline |
| Tablet portrait | 768<=W<1280 | Ten field columns fit; single-row dock | Accepted baseline |
| Large portrait | W>=1280 | Desktop-derived layout | Retained; less extensively sampled |

The 600px sidebar boundary is a readability/space compromise, not a promise of no
scrolling. At 300–350px landscape height, page and field scrolling remain expected.
Portrait W>=768 fits all nine flags plus discard column; overflowing hands may
still scroll locally. A seven-card hand is not a universal no-scroll guarantee.

## Component sizes

Sizes below are widths unless stated otherwise. Card height follows 106/76 except
rounded field dimensions. `cqw` is relative to the dock container, not the viewport.
Hub expansion can therefore reduce hand width at the same screen dimensions.

| Range | Field / hand / deck | Guidance | Navigation |
| --- | --- | --- | --- |
| Landscape H<=350 | Field/hand clamp(40px, 2.5vh + 31.5px, 44px); deck target44x44 | 9px, line11px | 64px |
| Landscape 350<H<=500 | Same fluid field/hand formula; deck follows hand | 9px, line11px | 64px |
| Landscape 500<H<=600 | Field48x67; hand/deck48x66.9 | 10px, line12px | 64px |
| Landscape H>600, W<1280 | Field54x75; hand/deck clamp(54px, 6cqw + 14px, 68px) | 12px | 64px |
| Desktop 600<H<=800 | Field68x95; hand/deck68px | 12px | 68px |
| Desktop H>800 | Field76x106; hand/deck clamp(68px, 6cqw + 14px, 76px) | 12px | 72px |
| W>=1600, H>=900 | Field84x117; hand/deck still capped76px | 12px | 72px |
| Portrait300<=W<700 | Field/hand46x64; deck44x61.4 | 11px below390;12px below540;13px from540 | 64px |
| Portrait700<=W<768 | Field/hand46x64; deck44x61.4 | 12px | 64px |
| Portrait768<=W<1280 | Field/hand/deck clamp(54px, 4.3vw + 21px, 76px) | 12px | 64px |

Sidebar button is128x44; font11px through500h and12px above500h. Phone button
font12px with minimum44px height. Bottom tablet/desktop button sizes also respond
to available dock width; inspect computed CSS with Hub expanded before tuning.
Banner text, pips, tactics count and stack gaps scale with the field, not just cards.

## Representative viewport checklist

These are samples of continuous ranges, not a list of supported device models.
Recheck both dense and Scout-nine states after any size change. Do not reuse old
fixed-nav/internal-field-scroll measurements as current document-scroll dimensions.

| Layout group | Representative viewports |
| --- | --- |
| Ultra-short landscape | 533x300,568x320,640x350,1920x350 |
| Short landscape | 740x360,844x390,896x414,900x450,1280x400,700x500,900x500,1280x500,1920x500 |
| Roomier short landscape | 700x501,700x550,700x600,740x550,800x600,896x600,900x501,900x550,900x600,1280x550,1280x600,1920x600 |
| Narrow/tablet landscape bottom | 700x601,896x650,900x601,1024x768,1180x820,1279x900 |
| Short desktop landscape | 1280x601,1280x720,1366x768 |
| Desktop landscape | 1280x900,1440x900,1920x1080,2560x1440;1280x900 with Hub expanded |
| Phone portrait | 300x650,320x568,390x844,450x900,540x960,699x1000 |
| Wide phone portrait | 700x1000,767x1024 |
| Tablet portrait | 768x1024,800x1280,820x1180,834x1194,1024x1366,1279x1600 |
| Large portrait | 1280x1700,1600x2000; retained-layout regression targets |

## Fixed visual and interaction decisions

- Player names, the tactics label and its count use 35% of the player's colour mixed
  with black: at least 4.6:1 for the two colours this game assigns (red `#ff3b30`, blue
  `#007aff`) on either side, measured down to 300px wide. The bottom badge is the darkest.
  White was too faint. The label is 12px at every size; names shrink to 12px only in short landscape.
- Keep the existing brown dock, dark tray and gold active state; no per-breakpoint
  palette changes. Navigation content stays at padded edges without a width cap.
- Entire game page scrolls, including navigation, field and dock. Local hand,
  discard and chat scrolling remains separate. See [shared scrolling](../../docs/game-page-scroll.md).
- Bottom dock fills the bottom of a short page; field centers in remaining space.
  Long content grows the document. Sidebar defaults right, can switch left from
  navigation, and stretches with its battlefield row; it is not sticky.
- Bottom desktop grid: minmax(176px,1fr) / minmax(0,3.5fr) / minmax(176px,1fr).
  Compact landscape flank minima144px and gap4px. Phone<700 uses96px / flexible
  guidance / clamp(96px,24vw,144px) below the hand;700–767 uses104px / hand /128px.
- Tablet portrait uses max(144px, two deck widths +8px) / hand /144px, gap8px.
- Phone portrait hand trays fill their available hand column regardless of card
  count; at 700–767px this is the middle column between decks and actions.
  The inner row retains centering and horizontal scrolling. Other layouts keep
  their existing sizing. Empty trays retain one card-height row; no placeholder
  cards or focus stops are added. The hand-tray browser checker covers every
  structural layout group and 450–750×750, including square portrait matching.
- Selected cards retain -16px lift and1.1 scale. Transparent24px headroom protects
  the lift without enlarging the resting tray. Rounded edges clip scrolling cards.
- Bottom tray has16px horizontal gutters and4px inner scroll padding. Sidebar has
 12px top/bottom gutters and8px sides. Solid parchment arrows appear only in
  directions containing hidden cards:12px bottom-dock arrows,10px sidebar arrows.
- Hand/discard scrollbars are thin #8a6a49 with transparent tracks. Last cards must
  remain reachable, including Scout-nine and the18-discard stress fixture.
- Four-card Mud stacks expand each side's shared card zone by a stack gap, keeping
  flags aligned and preventing cards from covering the player banner.
- Quick review is above the opponent banner on phone portrait; defaults shown,
  toggled by the navigation Search icon. Counts are opaque11px dark text. Discard
  count jumps to discard; flag clicks pan the field, not the page.
- Fog/Mud are static12px circles behind opaque numbers within16px claim-colored
  squares: Fog #d3e0e5, Mud #c39a69, number #24190f. Titles/accessibility names
  include environment, ownership and both counts. No extra rows or pulsing.
- Guidance remains visible, wraps, and is separate from the action button. Side
  guidance uses9–10px by height; extra lines consume hand space, not hidden text.
- Sidebar deck hints appear below decks; two-row bottom hints paint above the tray.
- English game name stays in navigation. Mode/room metadata hides when identity
  space is insufficient, remains in More; room-code copy supports Safari LAN HTTP.
- Enter uses the enabled main button only outside interactive controls/overlays;
  further keyboard work is deferred to the [cross-game roadmap](../../docs/keyboard-controls-roadmap.md).

## Editing map and dev scenarios

| File | Responsibility |
| --- | --- |
| frontend/battle-line.css | Breakpoints, card variables, dock grids, tray clipping and indicators |
| frontend/Board.jsx | Selection/action flow, nav toggles, deck hints, dock and main-button ref |
| frontend/components/Battlefield.jsx | Lanes, banners, Mud clearance, overview and discard |
| frontend/components/HandScroll.jsx | Native scroll area and direction-dependent overflow hints |
| frontend/mainActionEnter.js | Existing Enter shortcut guard, not a general binding framework |
| frontend/devScenarios.js | Repeatable layout and real-engine replay fixtures |

Use `/dev/battle-line/<id>?mode=view` on the existing development server:

| Scenario | Coverage |
| --- | --- |
| fresh-tactics | Normal initial hand and turn display |
| scout-nine-cards / scout-eight-cards | Real Scout replay; first/second return, hidden-hand hints |
| scout-two-cards-left | Depleted draw decks |
| dense-battlefield | Synthetic stress fixture: Mud4/4 at7, Fog and red claim at2, blue claim at3,18 discards |
| redeploy-long-status | Synthetic dense fixture with long source/destination guidance |
| endgame-winner | Finished-state presentation |

Keep dev scenarios; they are verification tools, not disposable mockup screens.
Synthetic fixtures are not evidence of a legally played complete match.

## Acceptance and remaining limits

Spectators retain the public battlefield orientation and winner banner. The
action-slot location uses the existing wood background, border and shadow;
read-only deck backs and public counts sit on the left, with `You are spectating`
on the right in bottom docks. It has no hand or game controls. In landscape at
H<=600px, the existing left/right side dock stacks the decks above the text,
with both centered as one group. Deck sizes and text scale with the dock width.
Spectator content has its own class so the
participant's three-region dock grid does not reposition spectator content.
Check `dense-battlefield`, `scout-nine-cards`, `scout-eight-cards` and
`endgame-winner` with `mode=view&seat=spectator`.

2026-10-06 side-dock correction: `dense-battlefield` at 568×320, 844×390
(left and right) and 900×600 stacks decks above text. At 900×601, 320×568
and 1440×900, the bottom dock retains decks left/text right. No page/dock
horizontal overflow or spectator game controls; Battle Line's 87 tests,
the full 1,593-test suite and zero-warning frontend lint passed.

2026-10-06: these four spectator scenarios were checked at 320×568, 568×320
and 1440×900; no hand or game buttons, centered status, deck counts and winner
banner retained, no whole-page horizontal overflow. Seat 0 Scout still shows
nine cards and enables return confirmation after selection. All 1582 tests,
zero-warning lint and production build passed. Static previews do not verify
live multiplayer round trips.

The user accepted current layout direction, overflow arrows and Fog/Mud indicators;
iPhone14Pro Safari portrait and clipboard were user-checked. Ultra-short landscape
scrolling/readability limitations remain accepted. Broader keyboard accessibility
is deferred, not complete. Large portrait has less browser coverage than tablet.
Before merging, a two-player full-turn smoke test remains recommended; static view
checks do not verify live socket round trips. Run tests, zero-warning frontend lint,
production build and representative browser checks after changes.

Design process: use real page/components; work desktop to smaller layouts, grid
first then sizes/padding/alignment. Report full range tables after layout changes.
Do not introduce player rings, legacy floating Hub or duplicate intel controls for
this fixed-two-player game. No rules, payloads or server authority changes belong
in a responsive-layout cleanup.
