# Marrakech UI Improvement Design

Date: 2026-08-15

## Goal

Bring Marrakech to the same responsive and interaction quality as Treasure
Hunt while preserving Marrakech's 7x7 board, rug artwork, dice, Assam model,
warm material language, game rules, server authority, and existing socket
payloads.

The result should make the board the primary surface, keep essential player
state visible on small screens, show only legal rug-placement candidates as
interactive, and keep every phase's next action obvious.

## Approved approach

Use the full-parity approach:

- Reuse the existing opt-in `GameLayout` board-first behavior introduced for
  Treasure Hunt.
- Promote board-first layout-only CSS from Treasure Hunt-specific selectors to
  `[data-layout="board-first"]` selectors, because both games now use the same
  layout contract.
- Keep Marrakech-specific player data, rug visuals, dice, Assam rendering,
  and phase actions inside the Marrakech frontend.
- Make the action panel the only interactive Assam direction control. The
  board may retain a non-interactive direction ring/model, but it must not
  dispatch a second copy of `TURN_ASSAM`.
- Use the shared Marrakech validator for client-side candidate hints. The
  server remains authoritative for every action.

## Current comparison

| Surface | Treasure Hunt | Marrakech baseline | Design decision |
| --- | --- | --- | --- |
| Layout | Supplies `compactIntelSlot`, enabling board-first layout | Supplies only full `intelSlot`, so legacy fixed sidebars remain active | Add compact Intel and `theme="marrakech"` |
| Mobile chrome | Chat action plus More menu; Intel is already visible | Several top-nav controls plus separate Intel drawer/FAB | Reuse the existing board-first `GameTopNav` and `GameHub` path |
| Compact Intel | Color, name, turn, setup/current position, redacted target | Full cards with dirhams, rug inventory, score, and bankrupt state | Add a Marrakech-specific compact representation |
| Board cells | Semantic buttons with legal-cell filtering and selection state | Clickable `div` elements; every cell gets active styling while it is a player's turn | Add legal candidate filtering and semantic controls |
| Action state | Stable task and confirmation region | Four phase-specific layouts with large conditional panel shifts | Reserve stable action space and define each phase explicitly |
| Assam controls | No duplicated board/action controls | Direction buttons exist in both the action panel and Assam halo | Keep action panel controls; make halo visual-only |
| Motion | State feedback without continuous bounce/ping | Dice, compass, halo, and prompts contain overlapping animation | Keep dice and movement animation; reduce decorative loops |
| Game over | Game-specific leaderboard modal | Winner banner above the board | Move the existing result message into the action region; defer a leaderboard |

## Responsive shell

`GameLayout` already derives `boardFirst` from `compactIntelSlot`. Marrakech
will opt into that path without changing the shared component API.

### Below 1280px

The stage uses the existing board-first vertical order:

1. compact Player Intel;
2. 7x7 board;
3. phase action panel.

The stage scrolls vertically when the board and action panel cannot fit in the
viewport. The board remains centered and must not create page-level horizontal
overflow. Chat and Rules open through the bounded board-first Hub panel rather
than covering the confirmation controls with a full-screen FAB.

### 1280px and above

The full Player Intel column, board, and Hub use the existing fluid board-first
grid. The Hub starts collapsed so the board keeps priority; the user can
expand it. The full desktop Player Intel remains available and the compact
version is hidden.

### Short landscape

For viewports at or below 600px height, the Marrakech board width is bounded by
available viewport height so the board does not force the action region far
below the fold. The stage remains scrollable if the phase action still needs
more space. Assam's compass is positioned as a normal block below the mobile
navigation rather than using desktop `right-full` positioning before the
`xl` breakpoint.

## Marrakech compact Player Intel

Modify `games/marrakech/frontend/components/PlayerIntel.jsx` to accept
`compact`. The compact representation must use only fields already present in
the redacted public game state.

Each player entry contains:

- player color and horizontally scrollable single-line name;
- `YOU` and `HOST` badges where applicable;
- an unambiguous active-turn treatment;
- current dirhams;
- remaining rug count;
- current rug color as a small existing rug asset preview;
- bankrupt state with text and reduced visual emphasis;
- final score only when `phase === GAME_OVER`.

The full desktop representation keeps the existing per-color rug counts from
`rugCountsRemaining`. The compact representation may show the same public
per-color counts when space allows, but it must not read `rugInventory`, since
the engine intentionally removes that private draw order from the wire.

Responsive entry counts:

- two players: two columns;
- three players: three columns when readable;
- four players: two-by-two on phones, with a wider arrangement allowed on
  tablets.

Compact Intel owns per-player progress. It must not repeat the full phase
instruction that belongs in the action panel.

## Board interaction

Modify `games/marrakech/frontend/components/GridBoard.jsx` without changing
the 7x7 board, rug overlay geometry, track SVG, Assam position model, or
coordinates.

### Candidate rules

The frontend will expose a cell as interactive only when all of these are
true:

- the viewer is the active player;
- `gameState.phase === GAME_PHASES.PLACE_RUG`;
- the game is not over;
- Assam exists and the candidate is not Assam's current cell;
- with no first selection, the cell can form at least one valid adjacent pair;
- with one selected cell, the candidate forms a valid pair with that cell.

The candidate check must reuse
`games/marrakech/shared/validator.js#isValidRugPlacement` and its adjacency
rules instead of inventing a second authoritative rule set. This is a client
hint only: the emitted action and server rejection path remain unchanged.

Example: after selecting `{ r: 3, c: 3 }`, a non-adjacent `{ r: 5, c: 5 }`
cell is disabled, a cell containing Assam is disabled, and a pair that would
completely cover one existing rug is disabled. A valid pair still emits the
existing payload shape:

```js
{
    type: 'PLACE_RUG',
    payload: {
        rugC1: { r: 3, c: 3 },
        rugC2: { r: 3, c: 4 }
    }
}
```

### Semantic cell behavior

Replace the clickable base `div` with a button-shaped semantic control:

- `type="button"`;
- `disabled` for non-candidates;
- an accessible name containing coordinates, visible rug/owner information,
  Assam presence where applicable, and selection state;
- `aria-pressed` for a selected cell;
- visible keyboard focus ring;
- selected border/highlight independent from hover styling.

The existing rug overlays remain `pointer-events-none`. The Assam model and
direction ring remain visually layered above the board, but the ring's three
direction buttons are removed as action controls. Direction selection is
handled only by the action panel.

## Phase action area

Modify `games/marrakech/frontend/components/PlayerAction.jsx` so the action
slot has stable vertical space, `aria-live="polite"`, and one primary task for
each phase.

| Phase | Persistent task copy | Interactive controls | Existing payload |
| --- | --- | --- | --- |
| `MOVE_ASSAM_TURN` | Current player chooses Assam's turn | Left, forward, right, confirm; selected option exposes `aria-pressed` | `TURN_ASSAM { direction }` |
| `MOVE_ASSAM_ROLL` | Current player rolls | Keyboard and pointer-accessible Dice; disabled while rolling | `ROLL_DICE` |
| `PAY_TAX` | Amount and receiving player are prominent | Confirm payment | `CONFIRM_PAYMENT` |
| `PLACE_RUG` | `0/2`, `1/2`, or `2/2` selected cells plus current rug | Reselect and confirm placement | `PLACE_RUG { rugC1, rugC2 }` |
| `GAME_OVER` | Winner and final server message | View result or return through existing chrome | No game action |

The action area must:

- keep confirmation controls reachable below the board on narrow screens;
- avoid negative-margin positioning that moves Dice or tax content out of the
  visual flow;
- keep server error presentation unchanged;
- clear `inGameSelection` and `tempAssamDir` when the authoritative phase or
  turn changes;
- clear rolling state if the component unmounts or the phase changes before
  the dice delay completes;
- keep the existing 800ms dice dispatch delay and 600ms Assam path animation
  for normal motion;
- when reduced motion is active, skip the visual dice wait and path stepping,
  dispatch the same `ROLL_DICE` action immediately, and render the final Assam
  position without animation.

## Visual and motion treatment

Marrakech keeps its existing material language:

- terracotta and sand background;
- wood board base;
- existing rug SVG assets;
- 2.5D Assam figure;
- wood-textured dice.

The new chrome rules are scoped under `data-chrome="marrakech"` and use a
small set of Marrakech tokens for readable chrome surfaces, borders, ink, and
amber action states. They must not recolor Treasure Hunt or the default games.

Do not copy Treasure Hunt's accepted low-contrast emerald CTA exception.
Marrakech action text must remain readable against amber, cream, and
terracotta surfaces.

Keep meaningful motion:

- Dice tumble while a roll is in progress;
- Assam moves along its recorded path;
- short selection/confirmation transitions.

Remove or reduce decorative motion:

- continuous direction-ring spin;
- pulsing halo that does not communicate a state change;
- bouncing instruction text;
- hover-only rotations that provide no action feedback.

Under `prefers-reduced-motion: reduce`, disable non-essential animation and
transition effects while preserving readable state and selected styling.

## Game-over result

The existing winner banner currently occupies space above the board. Move the
existing winner and server message into the action slot so the board remains
the primary surface. Keep the current `winner` and `message` state as the
source of truth and preserve line breaks.

A per-player Marrakech leaderboard is explicitly deferred from this pass.
If added later, it must rank by Marrakech's public score rule—dirhams plus
owned rug cells—and must not reuse Treasure Hunt's path-to-treasure ranking.

## Files and boundaries

Expected implementation files:

- Modify `platform/web/src/components/game/chromeTheme.css` for generic
  board-first layout selectors and scoped Marrakech chrome.
- Modify `games/marrakech/frontend/Board.jsx` for board-first opt-in and
  authoritative phase/turn selection cleanup.
- Modify `games/marrakech/frontend/components/PlayerIntel.jsx` for compact
  Intel and name overflow behavior.
- Modify `games/marrakech/frontend/components/GridBoard.jsx` for candidate
  filtering, semantic cells, compass breakpoint, and visual-only Assam ring.
- Modify `games/marrakech/frontend/components/PlayerAction.jsx` for stable
  phase-specific actions.
- Modify `games/marrakech/frontend/components/Dice.jsx` only as needed to
  make the interactive Dice keyboard-accessible and lifecycle-safe.
- Create `games/marrakech/frontend/ui.test.js`.
- Create `games/marrakech/frontend/Board.lifecycle.test.js`.
- Update `platform/web/src/components/game/GameLayout.test.js` only if the
  board-first CSS selectors are generalized.

No new shared game component, dependency, asset set, route, event, backend
field, engine rule, or socket payload is needed.

## Verification

Focused tests must cover:

- compact Intel for 2, 3, and 4 players;
- long names remaining on one scrollable line;
- bankrupt, active-turn, and game-over Intel states;
- legal and illegal rug candidate states;
- unchanged `PLACE_RUG`, `TURN_ASSAM`, `ROLL_DICE`, and
  `CONFIRM_PAYMENT` payloads;
- semantic cell labels, disabled state, pressed state, and keyboard focus;
- direction, dice, tax, and rug-placement action states;
- selection clearing on phase and turn changes;
- removal of duplicate interactive Assam direction controls.

Run:

```text
npx.cmd vitest run games/marrakech/frontend/ui.test.js games/marrakech/frontend/Board.lifecycle.test.js platform/web/src/components/game/GameLayout.test.js --reporter=verbose
npm.cmd run lint --workspace platform/web
npm.cmd test
npm.cmd run build
```

Browser verification must cover at least:

- 320x568;
- 390x844;
- 667x375 landscape;
- 844x390 landscape;
- 1024x768;
- 1366x768.

The repository currently has no Marrakech entry in `DEV_SCENARIOS.md`. Until
one exists, browser verification uses a real development room and reports the
scenario gap explicitly. No browser scenario coverage will be claimed from
unit tests alone.

Acceptance criteria:

- no target viewport has page-level horizontal overflow;
- at 1024px the board is not compressed by two fixed 370px sidebars;
- compact Intel is visible without opening a drawer below desktop;
- only valid rug-placement candidates look interactive;
- all non-board controls are keyboard-accessible and have visible focus;
- Assam has one interactive direction control surface;
- action controls remain reachable after selecting one or two rug cells;
- server authority, hidden rug inventory, rules, events, and payloads are
  unchanged;
- reduced-motion users receive the same information without continuous
  animation.

## Explicit non-goals

- No backend or engine changes.
- No change to Marrakech rules or validator behavior.
- No change to the 7x7 coordinate system or rug asset geometry.
- No new leaderboard in the first pass.
- No new design dependency or animation library.
- No lobby, room, menu, or other game's redesign.
- No automatic addition of a permanent dev scenario unless separately
  requested.
