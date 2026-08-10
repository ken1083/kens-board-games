# For Sale Offer Area layout

## Goal

Make the Offer Area read as three stable regions: phase information at the top, cards centered in the playable middle, and the current bid at the bottom during Buying.

## Layout

- Use the existing `OfferArea` component and CSS classes.
- Make `.fs-offer` a three-row grid: `auto / 1fr / auto`.
- Keep the existing phase label, contextual guidance, and deck count in the first row at the top of the board.
- Center the card row horizontally and vertically in the middle region.
- When cards are wider than the available space, fall back to start alignment and preserve the existing horizontal scrolling so the first card remains reachable.
- Do not add a breakpoint; desktop and mobile use the same structure.

## Bid footer

- Render the footer only during Buying.
- When `highestBid` is `0`, show `No bids yet`.
- When `highestBid` is positive, show `Current highest bid · N bill(s)` with correct singular/plural text.
- Center-align the footer below the cards and mark it `aria-live="polite"` so bid updates are announced without interrupting the player.
- Read `highestBid` from the existing player-visible authoritative game state. Do not add client-owned state or change the server payload.

## Scope

- Change only the Offer Area markup, its existing CSS, and focused frontend tests.
- Preserve game rules, server authority, hidden-information handling, Socket.IO events, routes, actions, action controls, and the current game theme.
- Do not redesign Player Intel, card assets, backgrounds, ornaments, textures, or colors in this task.

## Verification

- Component tests cover the zero-bid message, a positive current bid, and the absence of the footer during Selling.
- Existing Buying and Selling rendering tests remain green.
- Run the focused For Sale frontend tests, full test suite, frontend lint, production build, and the existing Buying/Selling browser scenarios at desktop and mobile widths.
