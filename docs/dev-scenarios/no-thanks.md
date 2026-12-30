# No Thanks dev notes

How to check the No Thanks board in the dev workbench. The scenario list lives at
`/dev?game=no-thanks`; ids, labels and modes come from
`games/no-thanks/frontend/devScenarios.js`. General rules: [Dev scenarios](../dev-scenarios.md) ·
[Documentation index](../README.md).

Layout sizes and tiers are specified in [`games/no-thanks/README.md`](../../games/no-thanks/README.md);
the viewport audit is in [`RESPONSIVE_AUDIT.md`](../../games/no-thanks/RESPONSIVE_AUDIT.md).

## Start here

| Task | URL |
|---|---|
| Any player count, own dock or spectator | `/dev/no-thanks/layout-7?mode=view&seat=0` (`layout-3` to `layout-7`; `seat=spectator` for spectator) |
| Long names, public counts, waiting player | `/dev/no-thanks/layout-7-long?mode=view&seat=0` (`seat=1` for the current player) |
| Many separate card groups (wrapping) | `/dev/no-thanks/layout-many-runs?mode=view&seat=0` |
| 23 consecutive cards (horizontal scroll) | `/dev/no-thanks/layout-long-hand?mode=view&seat=0` |
| Zero chips (pass button disabled) | `/dev/no-thanks/no-chips?mode=view&seat=0&locale=en` |
| Run bridging (take 14 joins runs) | `/dev/no-thanks/bridge-runs?mode=view&seat=0` |
| Tie and ranking panel | `/dev/no-thanks/tied-game-over?mode=view&seat=spectator` |
| Game over, 7 players | `/dev/no-thanks/game-over?mode=view&seat=spectator&players=7` |
| Chip and card flights | `/dev/no-thanks/replay-motion?mode=animate` |
| Double-click take guard | `/dev/no-thanks/decision-guard?mode=live` |

Other ids: `tie-last-card`, `fresh`, `mid-runs` (hidden card score), `mid-runs-public`
(visible card score), `big-pot`. Add `locale=en`, `locale=zh-TW` or `locale=zh-CN` to switch language.

## Forcing a layout

Add `ntLayout=stack` or `ntLayout=split` to a frozen preview (View or Animate) to override the
automatic choice, for example `/dev/no-thanks/layout-7?mode=view&seat=2&ntLayout=stack`. `stack`
always applies; `split` applies only when the game area is wide and tall enough, so a portrait
phone stays stacked. Live ignores it.

## What to check

- **Seat order**: seats keep fixed engine order, including self (P3 stays P3 for every
  player and spectator view). Check seats 0, 1, 2 and 6 on `layout-3` to `layout-7`.
- **Phone portrait (width up to 599px)**: one column; identity and chip/score/total on the left,
  collected cards on the right, wrapping below when tight. No own dock; only the sticky action
  strip and "X 的回合" label remain. The Take button shows the card value as text, plus any pot
  chips, with a full accessible name.
  Check 390×844 first, then 300×650, 320×568, 430×932 and the 599/600px boundary. At 300px names
  keep at least 40px and scroll on focus.
- **Chrome by width**: below 1280px a 64px nav and modal Hub; from 1280px an 80px nav and a
  340px side Hub (80px collapsed).
- **Metric alignment**: token, card score and total start at the same position in every seat.
  `layout-7-long` has a negative total and a single-digit card score. `mid-runs` hides the card
  score; `mid-runs-public` shows it.
- **Rail layout**: with room, the rail uses one information column and one card column; groups
  wrap in the card column. When it stacks, cards sit under the player information. Check
  `layout-7-long` at 844×390 and 568×320, and `layout-many-runs` at 470×844.
- **Landscape and desktop**: layout order is stack, compact stack, split, then scrolling stack.
  Split lists center with fixed 8px gaps and scroll from the top when they overflow. Split puts
  buttons and status directly under the public cards (12px gap, 8px compact) with no dock
  background. The 1280px line only changes chrome. 1280×1024 with the Hub expanded gives a
  940×944 game area (stack); collapsed it is 1200×944 (split) and keeps the chat draft.
- **Spectator**: a centered "You are spectating" replaces both action buttons; turn text stays below.
- **Rankings**: compact summary and score list. At 320×568 `tied-game-over` shows the score
  explanation, tied winners and a 44×44px close target. At 568×320 the `game-over` panel scrolls
  to its last row. Terminal ranking replaces the mobile Hub and keeps Tab, Escape and focus.
- **Localized text**: `big-pot` has four distinct accessible card names; `game-over` shows the
  localized engine result in the desktop chat panel.
- **Room settings**: More, then 房间设置 opens the shared panel on Settings. It has
  Members, Settings and Keyboard tabs; settings values are read-only and come from the player-projected settings.
- **Keyboard**: N refuses (pays a chip), T takes; Enter and Space on a focused button also work.
  Held keys across animation/pending locks, zero chips, modifiers, IME, dialogs and nav are guarded.
  The shared panel has a keyboard guide.
- **Hub header**: seven games at 1280×900 and 1440×900 have exact 44px targets and centered icons;
  No Thanks portrait Hub is covered by the layout script.

## Browser checks

All scripts live in `games/no-thanks/frontend/`. Run from the repository root with a dev server
running; set `NO_THANKS_DEV_URL` if it is not `http://localhost:5173`. Screenshots go in the ignored
`.browser-check/`.

| Script | Covers |
|---|---|
| `layout.browser-check.mjs` | 3-7 players, phone and desktop, player and spectator, 300px and the 960/1280px boundaries, last seat above the mobile dock, no taunt buttons, theme icon centering, Hub rules/collapse, ranking close/reopen, chip and take flights |
| `landscape.browser-check.mjs` | Nine landscape/fallback sizes, split geometry, 8px-gap centering, public/action grouping, independent scroll, 44px actions, bridge stability, resize and new-round recalculation, `ntLayout` overrides |
| `viewport.browser-check.mjs` | 91 paired/boundary sizes x 3-7 players, Hub states, spectator stress scenes (549 cases), gradual keyboard-like height changes and draft/blur at 1100/1440px |
| `actions.browser-check.mjs` | Live submission, timeout, disconnect and reduced-motion replay at 390×844, 844×390 and 1440×900 |
| `keyboard.browser-check.mjs` | N/T and Enter/Space flows at 390×844 (Live and View); smoke checks at 844×390, 1440×900 and the guide at 300×650; output dir `NO_THANKS_KEY_OUTPUT` (default `.browser-check/no-thanks-keyboard`) |
| `platform/web/src/components/game/gamehub-header.browser-check.mjs` | Shared Hub header across seven games |

Example: `NO_THANKS_DEV_URL=http://localhost:5174 node games/no-thanks/frontend/layout.browser-check.mjs`.
View alone does not prove network behavior; run `actions.browser-check.mjs` for Live.
Unit tests: `responsiveLayout.test.js`, `LayoutMockupState.test.js`, `keyboard-controls.test.js`,
`devScenarios.test.js`. The Socket.IO integration test covers live record order and the stale-action
error code.

## Gotchas and limits

- `viewport.browser-check.mjs` is occasionally flaky in long runs (the dev page stalls); it passes
  on rerun.
- Live always controls seat 0. The keyboard runner limits repeated Live room creation to stay inside
  join rate limits. The dev server has a 50-room limit; use a temporary isolated service if it is hit.
- `mid-runs`, `mid-runs-public`, `big-pot` and `game-over` are synthetic: card and chip totals are
  incomplete, so they are View only. `layout-N` scenarios use complete artificial resources.
- The layout is chosen by game width after the Hub and height after the nav. Same-size card actions
  do not flip it; a resize or a new round re-evaluates. While a field is being edited (soft keyboard),
  same-width height drops keep the pre-edit geometry until blur.
- Stack/split capacity counts players, controls, gaps and reserve only; public cards and labels may
  scroll out of view. Layout budget tokens in `responsiveLayout.js` must match the CSS.
- At 1000/1001/1002×750 four players use stack; four/five players at 1440×900 use normal spacing;
  seven players at 1920×1080 use stack.
- Language-review servers and review-only URL parameters no longer exist; see the
  [batch inventory](../i18n/inventory.md) and
  [combined review](../i18n/reviews/030-no-thanks-combined-review.md).

## Deferred

- Not verified: physical devices, Safari, hardware keyboards, safe areas, soft keyboard, real zoom.
