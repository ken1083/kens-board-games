# For Sale board information cleanup

## Goal

Reduce duplicated board chrome while keeping phase guidance and the local player's useful money information visible.

## UI changes

- Remove the entire Previous Sale section. Sale outcomes remain available through the existing chat log.
- Remove the Phase Banner.
- Replace the Hand meta's property/check counts with the local player's Bills count and total Check value.
  - Example: `21 bills · $10,000 checks`.
  - Keep the existing Hand meta colors: Bills use the current brown property color and Check value uses the current green check color.
- Keep the Offer Area's phase label, deck count, and cards.
- Replace the Offer Area's current main heading with phase guidance:
  - Buying, local turn: `Your turn to bid`.
  - Buying, another player's turn: `<Player name> is bidding`.
  - Selling: `Choose a property in secret`.

## Data and behavior

- Derive the Buying guidance from `currentPlayerIndex` and the local player ID, as the current UI already does.
- Derive Bills and Check total from the local player's redacted-safe view. Check total is the sum of the local player's Checks and is formatted with the existing `formatCheckValue` helper.
- Do not depend on the optional development-scenario `gameState.message` field.
- Do not change game rules, actions, Socket.IO events, server state, visibility rules, routes, or the action-area waiting/submitted messages.
- Game Over continues to use the existing rankings modal; the Offer Area remains hidden in that phase.

## Responsive and accessibility requirements

- The replacement Hand meta follows the current desktop/medium/mobile header layout and alignment.
- The Offer Area keeps its existing semantic section and accessible label even though its visible heading becomes contextual.
- No new persistent panel, dependency, animation, or breakpoint is introduced.

## Verification

- Component tests cover removal of Previous Sale and Phase Banner, Bills/Check-total formatting, and Buying/Selling guidance.
- Run the focused For Sale frontend tests, full test suite, frontend lint, production build, and browser checks for Buying and Selling at desktop and mobile widths.
