# For Sale Player Intel redesign

**Status:** Approved for implementation  
**Scope:** FS-UI-05 only

## Goal

Replace the individual Player Intel cards with compact tabletop-style player rings. The surface should answer “who is acting and what have they done?” before showing secondary card counts, while keeping every player readable across 3–6 player games.

## Non-goals

- Do not redesign Property or Check assets (FS-UI-06).
- Do not finalize background textures, ornament, color tuning, shadows, or other visual polish (FS-UI-07).
- Do not change rules, actions, Socket.IO behavior, routes, server authority, or hidden-information redaction.
- Do not expose opponents' Bills, Properties, Checks, or submitted Property values.
- Do not add player avatars, dependencies, or a new responsive breakpoint.

## Player Intel anatomy

Each player is a borderless, centered information cluster in this order:

1. A circular player ring containing the first visible character of the player's name.
2. The player name.
3. Public counts for Properties and Checks.
4. The phase-specific player status.

Individual players do not receive card backgrounds or card borders. The surrounding Players region remains a semantic section and supplies only layout spacing; visual treatment of that region belongs to FS-UI-07.

The local player's `YOU` pill attaches to the ring's top-left corner. During Selling, a submitted player's check badge attaches to the ring's bottom-right corner. These positions are independent, so the local submitted player displays both badges at once.

## Layout and responsive behavior

Use one CSS Grid for every player count and viewport:

```css
grid-template-columns: repeat(auto-fit, minmax(100px, 1fr));
```

The browser determines the number of columns from the available width. Do not add fixed 2×3, 3×2, or player-count-specific layouts. Player order remains stable and follows `gameState.players`; players are never reordered around the current actor.

Examples:

- A wide six-player surface can fit all six rings on one row.
- A roughly 390px game surface can wrap the same six players into three columns.
- A narrower surface can naturally wrap them into two columns.

The grid must not create page-level horizontal overflow. Unlike the former card rail, the Players region itself does not scroll horizontally.

On the existing compact breakpoint, counts may use the approved concise form (`2 P · 1 C`). Wider layouts retain the full form (`2 Properties · 1 Check`). This text change may reuse the existing breakpoint; it does not introduce a new one.

## Name handling

Keep the current long-name behavior:

- one line;
- `min-width: 0` and `max-width: 100%` within the player cluster;
- horizontal scrolling inside the name line;
- no wrapping and no outward overflow.

For example, `Alexandria Montgomery` stays inside a 100px grid cell and can be scrolled horizontally without widening the grid or covering adjacent players.

## Buying states

The current actor receives the existing accent treatment as a halo around the ring. Status copy follows this precedence:

| Player state | Status text |
| --- | --- |
| Passed | `Passed` |
| Current actor with `bid > 0` | `Bidding · Bid N` |
| Current actor with no prior bid | `Bidding` |
| Other active player with `bid > 0` | `Bid N` |
| Other active player with no bid | `Waiting` |

Every positive `player.bid` remains visible, even when it is not the highest bid and even when it is that player's turn again. The main board remains the authoritative visual location for `Current highest bid · N bills`.

Concrete example: if Ken previously bid 3, Mira bid 5, Marcus bid 7, and the turn returns to Ken, Player Intel shows `Bidding · Bid 3` for Ken, `Bid 5` for Mira, and `Bid 7` for Marcus. Passing resets the player's bid in authoritative state, so a passed player shows only `Passed`.

## Selling and game-over states

During Selling:

- `Choosing`: no check badge; status text is `Choosing`.
- `Submitted`: retain the player's initial, add a bottom-right check badge, and show `Submitted`.
- A local submitted player keeps the top-left `YOU` pill and bottom-right check badge simultaneously.

The check badge is redundant with the visible status text and therefore does not carry meaning by color or icon alone.

During Game Over, rings use the neutral state and status text `Finished`. Winner identity remains in the ranking modal and is not duplicated in Player Intel.

## Data and authority

The redesign consumes the existing redacted `gameState.players` view only:

- the local player can use `properties.length` and `checks.length`;
- opponents use `propertyCount` and `checkCount`;
- Buying uses the existing public `bid`, `currentPlayerIndex`, and `passedSeatIndexes` fields;
- Selling uses local `playedProperty` or opponent `hasPlayedProperty`.

No server, visibility, persistence, event, or game-rule change is required. Opponent Bills and card values remain absent from the client view.

## Accessibility

- Keep the existing semantic Players `<section>` and one `<article>` per player.
- The ring initial and decorative badges are `aria-hidden` because the full name and text status are visible.
- Do not rely on the halo, opacity, color, or check icon alone; `Bidding`, `Bid N`, `Passed`, `Choosing`, and `Submitted` remain readable text.
- Preserve readable contrast and reduced-motion behavior. No animation is required for this structural pass.

## Implementation surface

Keep the change inside the current For Sale frontend:

- `games/for-sale/frontend/Board.jsx`
- `games/for-sale/frontend/Board.test.js`
- `games/for-sale/frontend/for-sale.css`

Reuse `PlayerStrip` and `playerStatus`; do not create a new component abstraction or dependency unless implementation proves the existing functions cannot express the approved design.

## Verification

- Add focused rendering coverage for Buying current-player bids, non-highest bids, Passed precedence, Selling badges, local dual badges, and long-name structure.
- Run the For Sale Board/model focused tests, full repository tests, frontend lint, production build, and `diff --check`.
- Browser-check the existing `buying-turn` and `selling-partial` scenarios at desktop and mobile widths.
- Supplement browser verification with a temporary six-player stress state to confirm auto wrapping and absence of viewport overflow; no permanent new dev scenario is required.

## Acceptance criteria

- No individual Player Intel cards remain.
- Player rings auto-wrap without fixed player-count layouts or horizontal player-strip scrolling.
- `YOU` appears at the ring's top-left and Submitted check at bottom-right.
- All positive active-round bids remain visible, including the current actor's prior bid.
- Long names stay within their own scrollable name line.
- Buying, Selling, and Game Over retain explicit text states.
- Hidden information and all game behavior remain unchanged.
