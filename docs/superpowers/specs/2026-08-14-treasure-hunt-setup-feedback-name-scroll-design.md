# Treasure Hunt setup feedback and player-name scrolling

Date: 2026-08-14

## Scope

Refine the existing Treasure Hunt in-game UI only. Preserve the React/Vite/Tailwind stack, 11×11 board, `[r,c]` coordinates, game rules, Socket.IO events, server authority, redaction, and action payloads. Do not modify backend, engine, shared contracts, lobby, GameMenu, or room UI.

## Setup selection feedback

- During `SETUP_POSITIONS`, the selected letter cell keeps its existing selection semantics but becomes more visible: use the theme's deep brown `#5D4037` border plus a restrained pale-gold ring.
- The stronger treatment applies only to setup temporary selection. In-game movement/obstacle selection keeps the existing `#a89574` border.
- Do not add motion or change the board's selected coordinate representation.

## Setup confirmation action

- Keep confirmation green, but replace the dark `emerald-700` surface with a brighter `emerald-400` surface and dark `emerald-950` text. Use a darker green border and a simple hover state while retaining visible focus and a minimum 44px touch target.
- The setup CTA includes the selected board letter:
  - first setup step: `确认藏宝点 C`
  - second setup step: `确认出发点 H`
- Derive the letter for presentation from the existing redacted client board at `gameState.board[r][c]`, using the current viewer's `setupTempSelection[playerId]` coordinates.
- Confirmation continues to emit `CLIENT_EVENTS.GAME_ACTION` with `{ type: 'CONFIRM_SETUP_SELECTION', payload: {} }`. The displayed letter must not be added to the payload.
- The normal play confirmation button is not part of this color/copy change.

## Player-name overflow

- Reuse main's For Sale pattern: `min-width: 0`, `max-width: 100%`, horizontal auto overflow, hidden vertical overflow, `white-space: nowrap`, and a thin scrollbar.
- Apply the shared Treasure Hunt name class to compact setup/play Intel and the full desktop setup/play Intel.
- Long names remain on one line and scroll horizontally; they must never wrap to a second row or be truncated.
- Keep the player color dot and setup progress/status readable beside the scrollable name.

## Verification

- TDD regression: setup cell receives the stronger setup-only selection treatment while in-game selection keeps `#a89574`.
- TDD regression: setup CTA renders the selected letter for both configuration steps and still emits the unchanged empty payload.
- TDD regression: compact and full Intel names use the reusable single-line scroll behavior and no longer use wrapping/truncation.
- Run focused Treasure Hunt frontend tests, frontend zero-warning lint, production build, and full test suite.
- Browser-verify an existing Treasure Hunt dev scenario if one exists. The current `DEV_SCENARIOS.md` registry has no Treasure Hunt scenario, so if that remains true, verify through the existing real-room development flow and report the scenario gap explicitly.

## Final human-decision addendum (2026-08-14)

The human partner made the following final choices after reviewing the implemented branch. These decisions supersede conflicting guidance above while preserving the original history:

- Setup and play selections use no ring and keep the deep `#5D4037` selected border.
- Setup and play CTAs keep `bg-emerald-500` with white text. The measured 2.54:1 contrast is an explicitly accepted exception.
- Setup guidance and confirmation remain sentence-style copy, including the selected visible letter.
- The play flow has one coordinate-bearing confirm button. It has no Cancel action and no standalone coordinate chip.
- The complete 11×11 board remains visible at 320px and 390px. Board cells measuring about 21–29px are an explicitly accepted exception to the 44px touch-target guideline; do not add scrolling, zoom, coordinate controls, or change `[r,c]`.
- Every affected non-board mobile top-nav, overflow, and Hub control is at least 44×44 CSS px.
- Cell accessible names include only already-redacted visible state: `[r,c]`, any visible letter, occupant names, visible treasure marker, and selected state. Selectable cells expose semantic selected state.
- The bounded board-first Hub is a labelled non-modal dialog: opening moves focus inside, Escape closes it, and closing restores focus to the connected trigger. It does not trap focus or make the action region inert. The default full-screen Hub behavior remains intact.
- The obsolete `onCancelInGameAction` frontend prop/wiring is removed without changing authoritative-state selection clearing.
