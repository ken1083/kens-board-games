# Marrakech UI Improvement Implementation Plan

> **For agentic workers:** REQUIRED SUB-SKILL: Use `superpowers:subagent-driven-development` (recommended) or `superpowers:executing-plans` to implement this plan task-by-task. Steps use checkbox (`- [ ]`) syntax for tracking.

**Goal:** Bring Marrakech to Treasure Hunt's board-first responsive and interaction quality while preserving Marrakech's board, artwork, rules, server authority, socket events, and existing action payloads.

**Architecture:** Opt Marrakech into the existing `GameLayout` board-first contract with a compact Player Intel slot. Generalize only the shared board-first layout CSS, keep Marrakech visual rules under `data-chrome="marrakech"`, and keep rug candidate hints in `GridBoard.jsx` backed by the existing Marrakech validator. Move no game rules or authoritative validation to the client.

**Tech Stack:** React, Vite, Tailwind utility classes, scoped CSS, Vitest, existing `GameLayout`/`GameHub`/`GameTopNav`, existing Marrakech assets and `lucide-react` icons.

## Global Constraints

- Preserve the current React/Vite/Tailwind stack, routes, game theme, Socket.IO flow, server authority, hidden-information redaction, and game rules.
- Do not change `games/marrakech/backend/engine.js`, shared events, shared payloads, validator behavior, board coordinates, rug assets, or the 7x7 geometry.
- Reuse `GameLayout`'s existing `compactIntelSlot` and `theme` props. Do not change `GameLayout.jsx` unless a focused test proves the existing contract is insufficient.
- Use `isValidRugPlacement` only for client-side affordance hints. The server remains the authority and all socket emissions keep their current shapes.
- Use public `rugCountsRemaining`; never read or expose private `rugInventory` in the UI.
- Keep the action slot below the board in board-first layouts. Do not use negative margins to pull dice or tax content out of normal flow.
- Keep normal-motion timings: 800ms before `ROLL_DICE` emission and 600ms per Assam path step. Reduced-motion users receive the same state and actions without those visual waits.
- Make interactive controls keyboard-operable, provide visible focus, and keep touch targets at least 44px where practical.
- Keep changes minimal: no new dependency, shared game component, asset set, route, permanent dev scenario, or leaderboard in this pass.
- Preserve unrelated dirty-worktree changes. Use `apply_patch` for source edits and preserve UTF-8.
- Before claiming completion, run focused tests, frontend lint, the full test suite, the production build, and browser checks at the listed viewport sizes. Because `DEV_SCENARIOS.md` has no Marrakech scenario, report that coverage gap explicitly and use a real development room for the manual check.

## Existing Interfaces To Preserve

These are the contracts the implementation consumes and produces; the plan must not broaden them.

| Interface | Consumes | Produces / invariant |
| --- | --- | --- |
| `GameLayout` | `compactIntelSlot`, `intelSlot`, `boardSlot`, `actionSlot`, `theme` | `data-layout="board-first"` when compact Intel is supplied; no event or state contract change |
| `PlayerIntel` | `gameState`, `playerId`, `initialRoomData`, new boolean `compact` | compact and full views use only redacted public player fields |
| `GridBoard` | current Marrakech `gameState`, `isMyTurn`, `inGameSelection`, `tempAssamDir` | emits only the existing cell callback; no direct socket action from cells or compass |
| `isRugCellSelectable` | `{ gameState, isMyTurn, selection, r, c }` | boolean client affordance derived from `isValidRugPlacement`; never replaces server validation |
| `PlayerAction` | existing state and setter props | existing `TURN_ASSAM`, `ROLL_DICE`, `CONFIRM_PAYMENT`, and `PLACE_RUG` payloads |
| `Dice` | `value`, `isRolling`, optional `onClick`, `size`, `className` | an interactive button only when it can roll; a display-only element otherwise |

## Execution Order

1. Generalize shared board-first chrome and lock it with CSS tests.
2. Add Marrakech's compact/full shell wiring and selection lifecycle cleanup.
3. Add compact Marrakech Intel and its responsive/public-state tests.
4. Add legal rug candidates, semantic cells, visual-only Assam halo, and reduced-motion board behavior.
5. Stabilize all phase actions, make Dice accessible, and cover unchanged payloads/timers.
6. Run the full verification matrix and browser smoke check.

Each implementation task ends with a focused test run, `git diff --check`, and a small commit containing only that task's files.

---

## Task 1: Generalize board-first chrome without changing the layout API

**Files:**

- Modify `platform/web/src/components/game/chromeTheme.css`.
- Modify `platform/web/src/components/game/GameLayout.test.js`.
- Do not modify `platform/web/src/components/game/GameLayout.jsx`; its existing opt-in API already supplies the required layout state.

**Interfaces:**

- Consume the existing `data-layout="board-first"` and `data-chrome` attributes emitted by `GameLayout`.
- Produce the same stacked stage order (`intel`, `board`, `action`) below `xl`, fluid board-first desktop columns at `xl`, and scoped per-game styling.

### Steps

- [ ] Add failing CSS assertions in `GameLayout.test.js` that the board-first stage rule is not scoped to Treasure Hunt and that the generic `.gl-compact-intel`, `.gl-board-slot`, and `.gl-action-slot` hooks work for a Marrakech root. Keep the existing assertions that non-board-first games retain the `lg` shell and Treasure Hunt names remain scoped.
- [ ] Add a focused `GameLayout` invocation with `theme: 'marrakech'` and `compactIntelSlot`, then assert `data-chrome === 'marrakech'`, `data-layout === 'board-first'`, and the existing `xl:grid`/slot structure.
- [ ] Replace only the layout-only Treasure Hunt selectors in `chromeTheme.css` with `[data-layout="board-first"]` equivalents: stage stacking, compact Intel area, board area, action area, and short-landscape stage rows. Leave `.th-player-intel`, `.th-player-name`, and Treasure Hunt-specific border/ring rules scoped to Treasure Hunt.
- [ ] Add a Marrakech-scoped short-landscape board hook using `[data-chrome="marrakech"] [data-board="marrakech"]`; the hook will be supplied by Task 4 and will bound board width by available viewport height without changing board geometry.
- [ ] Add only small Marrakech chrome tokens/selectors under `[data-chrome="marrakech"]` for readable bars, columns, action surfaces, borders, and focus-visible states. Keep terracotta/sand/wood/rug colors intact and do not copy Treasure Hunt's emerald exception.
- [ ] Add a scoped reduced-motion rule for Marrakech board-first surfaces that disables non-essential animation/transition loops while leaving selected/focus styling visible. Keep the generic shared rule limited to board-first behavior and avoid recoloring other games.
- [ ] Run the focused test file and confirm the new assertions fail before the CSS patch and pass after it.
- [ ] Run `git diff --check`.
- [ ] Commit with `git add platform/web/src/components/game/chromeTheme.css platform/web/src/components/game/GameLayout.test.js && git commit -m "style: generalize board-first game chrome"`.

**Test cases:**

- The board-first CSS contains `grid-template-areas: "intel" "board" "action"` but not the old Treasure Hunt-only stage selector.
- A Marrakech `GameLayout` has the same board-first DOM hooks as Treasure Hunt.
- A legacy layout still uses `lg:grid` and does not receive board-first attributes.
- Treasure Hunt name scrolling and winner-board slot rules remain scoped to Treasure Hunt.

---

## Task 2: Opt Marrakech into the shell and clear transient selection state safely

**Files:**

- Modify `games/marrakech/frontend/Board.jsx`.
- Create `games/marrakech/frontend/Board.lifecycle.test.js`.

**Interfaces:**

- `Board.jsx` continues to receive the existing `gameDef`, room data, initial state, and navigation callbacks.
- `GameLayout` receives the existing full `intelSlot` plus a new `<PlayerIntel compact />` slot, `theme="marrakech"`, and unchanged board/action slots.
- `PlayerAction` remains the owner of action rendering; Board remains the owner of the two transient selections and their setters.

### Steps

- [ ] Create `Board.lifecycle.test.js` using the repository's existing pure-component harness style: mock router identity, socket, `useGameState`, `GameLayout`, and child components; capture `GameLayout` props instead of mounting a browser DOM.
- [ ] Write a failing test that renders a valid Marrakech state and expects `GameLayout` to receive `theme: 'marrakech'`, a non-null `compactIntelSlot`, the existing full `intelSlot`, and the same board/action slots.
- [ ] Write a failing lifecycle test that captures the `useEffect` registered by Board, invokes it for an authoritative phase/turn update, and expects both `setInGameSelection(null)` and `setTempAssamDir(null)`.
- [ ] Move the phase/turn cleanup effect before the `gameState` early-return branches so hook ordering remains stable when loading or malformed state transitions into a valid state. Depend on `gameState?.phase` and `gameState?.turnIndex` and reset both transient states on either change.
- [ ] Pass `compactIntelSlot={<PlayerIntel compact ... />}` and `theme="marrakech"` to `GameLayout`; keep full Intel in `intelSlot` for the desktop column.
- [ ] Remove the winner banner from `boardSlot` so the board remains the primary surface. Leave `winner` and `message` in `gameState` for `PlayerAction` to render in the action slot in Task 5.
- [ ] Keep `handleCellClick`'s existing active-player/phase/game-over guard and selection shape. Do not add a second socket emission or client-authoritative placement check in Board.
- [ ] Run `npx.cmd vitest run games/marrakech/frontend/Board.lifecycle.test.js --reporter=verbose`.
- [ ] Run `git diff --check`.
- [ ] Commit with `git add games/marrakech/frontend/Board.jsx games/marrakech/frontend/Board.lifecycle.test.js && git commit -m "feat: add Marrakech board-first shell wiring"`.

**Test cases:**

- The board-first root is explicitly themed as Marrakech and receives compact Intel.
- The full Intel slot is still present for `xl` desktop.
- A transition from `PLACE_RUG` to another phase clears rug selection.
- A turn-index transition clears both rug selection and temporary Assam direction.
- Winner markup is no longer placed in `boardSlot`.

---

## Task 3: Add compact Marrakech Player Intel using public state only

**Files:**

- Modify `games/marrakech/frontend/components/PlayerIntel.jsx`.
- Create `games/marrakech/frontend/ui.test.js`.

**Interfaces:**

- Add `compact = false` to `PlayerIntel` without changing the existing full-view call sites.
- Compact entries consume `id`, `name`, `color`, `dirhams`, `rugsRemaining`, `currentRugColor`, `rugCountsRemaining`, `isBankrupt`, and the public board for final score.
- Compact entries must not access `rugInventory`.

### Steps

- [ ] Create `ui.test.js` with the existing Treasure Hunt test-harness conventions (`vi`, mocked `cn`, mocked icon components, pure JSX tree traversal) so the game-specific tests do not require a new renderer or dependency.
- [ ] Add failing tests for compact Intel with 2, 3, and 4 players. Assert the layout class/attributes produce two columns for two players, three columns for three players, and two-by-two phone layout for four players with a wider tablet arrangement.
- [ ] Add a failing test with a deliberately long name and assert the compact name element is single-line, horizontally scrollable, and not rendered as a multi-line wrap. Check the CSS hook rather than truncating the player name in JSX.
- [ ] Add failing state tests for `YOU`, `HOST`, current-turn emphasis, dirham count, remaining rugs, current rug asset preview, bankrupt text/reduced emphasis, and final score only when `phase === GAME_OVER`.
- [ ] Add a source-level assertion that the compact implementation does not read `rugInventory`; the existing full view must continue to calculate per-color display counts from `rugCountsRemaining` plus `currentRugColor`.
- [ ] Add a compact branch to `PlayerIntel` with a small responsive grid and `data-current-turn` markers. Keep the existing full desktop card structure and full per-color rug counts intact.
- [ ] Render compact player names with a dedicated `.marrakech-player-name` hook, `white-space: nowrap`, horizontal overflow, and a visible thin scrollbar where supported. Use the existing rug asset URLs for the current-rug preview.
- [ ] Make active turn and bankrupt state distinguishable by text and border/color treatment, not color alone. Do not repeat the full phase instruction in Intel; that remains in the action slot.
- [ ] Add `[data-chrome="marrakech"]` CSS for the compact Intel width, grid, name scrolling, active-turn border/ring, bankrupt text, and compact card spacing. Keep the full desktop Intel available and hide only the compact slot at `xl` through the existing `GameLayout` class.
- [ ] Run the focused UI test file and `npx.cmd vitest run games/marrakech/frontend/ui.test.js --reporter=verbose`.
- [ ] Run `git diff --check`.
- [ ] Commit with `git add games/marrakech/frontend/components/PlayerIntel.jsx games/marrakech/frontend/ui.test.js platform/web/src/components/game/chromeTheme.css && git commit -m "feat: add compact Marrakech player intel"`.

**Test cases:**

- 2/3/4-player compact arrangements match the approved phone/tablet rules.
- Long names remain on one horizontal line and remain inspectable by scrolling.
- Active turn, `YOU`, `HOST`, bankrupt, dirham, rug count, current rug, and game-over score are all represented.
- A non-game-over player does not display a final score value.
- Private `rugInventory` is neither read nor rendered.

---

## Task 4: Make rug candidates legal-looking and remove duplicate Assam controls

**Files:**

- Modify `games/marrakech/frontend/components/GridBoard.jsx`.
- Modify `games/marrakech/frontend/ui.test.js`.

**Interfaces:**

- Add and export this local pure helper for focused tests:

  ```js
  isRugCellSelectable({ gameState, isMyTurn, selection, r, c }) => boolean
  ```

- The helper calls `isValidRugPlacement(board, gameState.assam, first, candidate)` and never emits a socket event.
- `GridBoard` keeps its existing `onCellClick(r, c)` callback and `onSelectDir` prop compatibility, but the board no longer renders direction buttons or calls `onSelectDir`.

### Steps

- [ ] Add failing pure-helper tests for these exact cases: wrong player, wrong phase, missing Assam, Assam's own cell, out-of-range coordinate, isolated cell with no valid adjacent partner, valid no-selection candidate, valid candidate after one selection, non-adjacent candidate after one selection, and a pair that would fully cover one existing rug ID.
- [ ] Define `isRugCellSelectable` locally in `GridBoard.jsx` using the existing `GAME_PHASES` and `isValidRugPlacement` imports. With no selection, inspect the four orthogonal neighbors and return true if any pair validates. With one selection, validate the selected cell and candidate. With two selections, allow only the selected cells to remain clickable for deselection; disable all other cells.
- [ ] Keep the server's current placement payload unchanged. The helper must only control affordance and disabled styling; it must not change `Board`'s selection state shape or add a new validator rule.
- [ ] Replace each clickable base-cell `div` with a `button type="button"`. Add `disabled={!isSelectable}`, `aria-pressed={isSelected}`, a coordinate/occupancy/owner/Assam/selection accessible label, a visible focus ring, and a stable `data-marrakech-cell="r-c"` test hook. Apply `THEME.activeCell` only to selectable cells, not to every cell during a player's turn.
- [ ] Preserve rug overlay geometry and `pointer-events-none`; preserve the selected overlay but make its highlight independent of hover. Keep the board cell grid at 7x7 and keep coordinate mapping unchanged.
- [ ] Give the board root `data-board="marrakech"` for the scoped short-landscape CSS hook and adjust the compass breakpoint from `lg:right-full` to `xl:right-full`, so it is a normal block below `xl` and cannot push or cover the action area on tablet/mobile.
- [ ] Remove the three Assam halo direction buttons and their click handlers. Keep only the non-interactive compass/model visuals. Remove continuous spin/pulse decorative classes; retain the current direction/preview text and model rotation as state feedback.
- [ ] In the existing Assam path effect, detect `prefers-reduced-motion: reduce`. For reduced motion, skip the interval and set the final authoritative Assam position immediately; for normal motion, preserve the existing 600ms path-step interval and cleanup.
- [ ] Add failing component-tree tests for button semantics, disabled state, pressed state, accessible label content, focus-ring class, selectable styling, and exactly one interactive surface: the 49 board-cell buttons, with no separate Assam-direction buttons.
- [ ] Run `npx.cmd vitest run games/marrakech/frontend/ui.test.js --reporter=verbose`.
- [ ] Run `git diff --check`.
- [ ] Commit with `git add games/marrakech/frontend/components/GridBoard.jsx games/marrakech/frontend/ui.test.js platform/web/src/components/game/chromeTheme.css && git commit -m "feat: add legal Marrakech rug candidates"`.

**Test fixtures and examples:**

- Use a 7x7 null board with Assam at `{ r: 3, c: 3 }`. `{ r: 3, c: 2 }` is a candidate because it can pair with `{ r: 3, c: 1 }` and touches Assam; `{ r: 0, c: 0 }` is not.
- After selecting `{ r: 3, c: 2 }`, `{ r: 3, c: 1 }` remains selectable and `{ r: 5, c: 5 }` is disabled.
- If both `{ r: 3, c: 1 }` and `{ r: 3, c: 2 }` contain the same existing rug ID, the pair is disabled by `isValidRugPlacement`.
- A valid click still reaches Board as `{ r, c }`; the eventual socket payload remains `{ type: 'PLACE_RUG', payload: { rugC1, rugC2 } }`.

---

## Task 5: Stabilize phase actions, preserve payloads, and make Dice accessible

**Files:**

- Modify `games/marrakech/frontend/components/PlayerAction.jsx`.
- Modify `games/marrakech/frontend/components/Dice.jsx`.
- Modify `games/marrakech/frontend/ui.test.js`.

**Interfaces:**

- Preserve the current phase-to-action mapping and exact socket payloads:

  ```js
  TURN_ASSAM: { type: 'TURN_ASSAM', payload: { direction } }
  ROLL_DICE: { type: 'ROLL_DICE' }
  CONFIRM_PAYMENT: { type: 'CONFIRM_PAYMENT' }
  PLACE_RUG: { type: 'PLACE_RUG', payload: { rugC1, rugC2 } }
  ```

- `Dice` remains reusable for display-only latest rolls and interactive current-player rolls; only the root semantics change.

### Steps

- [ ] Add failing action tests for all phase views: three direction choices plus confirm, roll control, tax amount/server message plus payment, rug `0/2`/`1/2`/`2/2` selection states plus reselect/confirm, and game-over winner/message.
- [ ] Add failing payload tests that invoke each action control and assert the exact existing `CLIENT_EVENTS.GAME_ACTION` event and payload. Do not assert or introduce a new event name.
- [ ] Add failing lifecycle/timer tests with fake timers: normal roll emits only after 800ms; a phase change/unmount before 800ms clears the timer and emits nothing; reduced-motion `matchMedia` emits immediately and does not wait.
- [ ] Add failing accessibility tests for `aria-live="polite"` on the stable action root, `aria-pressed` on direction choices, visible focus classes on action buttons, and a 44px minimum sizing class on primary controls.
- [ ] Add failing `Dice` tests that interactive Dice renders as `button type="button"`, is disabled while rolling, and has a useful accessible label; display-only Dice remains non-interactive and does not create a fake control.
- [ ] Add a `rollTimerRef` in `PlayerAction` and clear it when the component unmounts or `gameState.phase`/turn changes. Clear `isRolling` in the same lifecycle path. Keep the normal 800ms timer and emit exactly once.
- [ ] Add a small reduced-motion check using `window.matchMedia?.('(prefers-reduced-motion: reduce)')`; in reduced motion emit `ROLL_DICE` immediately and leave the visual state readable. Do not add a motion library or global listener.
- [ ] Put the action root on a stable `min-height`, add `aria-live="polite"`, remove `-mt-[65px]` and `-mt-[25px]`, and keep Dice/tax content in ordinary flex flow. Remove bouncing instruction text and retain only short state-feedback transitions.
- [ ] Add an explicit `GAME_OVER` action view that renders the existing `winner` and line-broken `message`. Do not create a leaderboard or recompute ranking in this pass.
- [ ] Keep direction, payment, reselect, and confirm controls in the action panel only. Direction buttons must expose selected state and remain reachable after one or two cell selections.
- [ ] Change `Dice.jsx` to render a button root only when an `onClick` action is supplied; apply `disabled={isRolling}`, `type="button"`, an accessible roll/result label, and button reset styles. Render display-only dice as the existing non-interactive container.
- [ ] Remove decorative `animate-bounce`, excessive hover-only rotation, and unstable scale changes from the action prompt while preserving the existing wood dice, rug preview, Assam action controls, and meaningful roll/movement animation.
- [ ] Run the focused UI test file with verbose output and confirm all four payloads, timer paths, action phases, and accessibility assertions pass.
- [ ] Run `git diff --check`.
- [ ] Commit with `git add games/marrakech/frontend/components/PlayerAction.jsx games/marrakech/frontend/components/Dice.jsx games/marrakech/frontend/ui.test.js && git commit -m "feat: stabilize Marrakech phase actions"`.

**Test cases:**

- Direction confirm emits the selected `direction` and clears the temporary choice.
- Normal Dice roll waits 800ms; reduced-motion Dice roll emits immediately; cancelled/unmounted roll emits nothing.
- Payment emits no payload beyond the existing action type.
- Rug confirm preserves the selected coordinate order and payload keys.
- Game over shows the server winner/message in the action region, while the board slot contains only the board.
- No negative-margin class remains on the Dice/tax layout path.

---

## Task 6: Full verification and browser smoke check

**Files:**

- No source changes are expected in this task. If verification reveals a defect, return to the smallest preceding task, add a regression test first, then patch only the root cause.

### Steps

- [ ] Run focused regression tests:

  ```text
  npx.cmd vitest run games/marrakech/frontend/ui.test.js games/marrakech/frontend/Board.lifecycle.test.js platform/web/src/components/game/GameLayout.test.js --reporter=verbose
  ```

- [ ] Run frontend lint and require zero warnings/errors:

  ```text
  npm.cmd run lint --workspace platform/web
  ```

- [ ] Run the full repository test suite:

  ```text
  npm.cmd test
  ```

- [ ] Run the production build:

  ```text
  npm.cmd run build
  ```

- [ ] Start the existing development scenario or development server according to `DEV_SCENARIOS.md`, create a real Marrakech room, and inspect both a current player and a spectator/non-current player. Do not add a permanent scenario entry during this pass.
- [ ] Check these viewport sizes in the browser: `320x568`, `390x844`, `667x375`, `844x390`, `1024x768`, and `1366x768`.
- [ ] At each viewport, verify no page-level horizontal overflow, compact Intel visibility below `xl`, board-first order, reachable action controls, and readable Marrakech chrome. At `1024x768`, verify the board is not squeezed by two fixed 370px sidebars.
- [ ] Exercise each phase in a real room: turn Assam, roll, pay tax, select one/two rug cells, reselect, confirm placement, and game over. Verify only legal-looking candidates are enabled and Assam has no duplicate interactive direction ring.
- [ ] Toggle reduced motion in browser or via emulation and verify roll dispatch is immediate, Assam jumps to its final position without path stepping, selected/focus styling remains visible, and information is unchanged.
- [ ] Record the browser verification result and explicitly state that the repository has no Marrakech `DEV_SCENARIOS.md` entry, so this is a real-room smoke check rather than a named automated scenario.
- [ ] Run `git status --short` and `git diff --check`; confirm no unrelated files changed and no uncommitted generated artifacts remain.

**Acceptance criteria:**

- Treasure Hunt remains behaviorally and visually scoped; generic board-first layout rules now serve both games.
- Marrakech compact Intel is visible below `xl` and full Intel remains on desktop.
- Only legal rug candidates look interactive, with semantic disabled/pressed/focus behavior.
- Assam direction is interactive only in the action panel.
- Action content stays in normal flow below the board and preserves all existing payloads.
- Server authority, private rug inventory, rules, events, and backend state are unchanged.
- Reduced-motion users receive the same information and actions without continuous decorative animation.
