# For Sale Property Card Design

**Status:** Approved design

## Goal

Replace the Property card's small white value badge with a dedicated, designed bottom row that reads like part of a printed tabletop card.

## Scope

This design covers the visible face of every For Sale Property card in the board offer, the player's hand, and the compact submitted-card preview.

It does not redesign Check cards, card backs, Property illustrations, the table background, section ornaments, colors outside the card, game rules, state, actions, or networking. The existing low/mid/high illustration mapping remains unchanged for this pass.

## Current Baseline

`PropertyCard` currently renders one full-card image and an absolutely positioned value badge at the lower-right. The badge uses a translucent white surface, border, and rounded corners. It keeps values legible but reads as an overlay rather than a designed part of the physical card.

## Approved Direction: Printed Deed

The card keeps its existing `5 / 7` aspect ratio and becomes a two-row composition:

- Illustration: 78% of the card height.
- Value footer: 22% of the card height.

The footer is part of the card's layout, not an overlay on the illustration. It uses a warm cream paper surface, a double-line divider at its top edge, and restrained symmetrical ornament on both sides of the centered value.

The footer displays only the numeric Property value. It does not include `PROPERTY`, a currency symbol, rank, tier, or other copy.

## Typography and Ornament

- Center the value horizontally and vertically in the footer.
- Use the existing game typography, a strong weight, compact line height, and tabular figures.
- Scale the value with the card so one- and two-digit values remain balanced from Property 1 through Property 30.
- Keep the ornament lower contrast than the number so it frames rather than competes with the value.
- Produce the divider and ornament with CSS; add no image asset or dependency for them.

## Component Structure

Keep the existing `PropertyCard` component and its public props. Its face contains two internal regions:

1. An illustration region that clips the existing image with `object-fit: cover`.
2. The existing value element, restyled as the second grid row.

Do not introduce another React component or duplicate card markup. Static cards and clickable cards share the same face structure.

Hidden submitted cards continue to render the existing card back and expose no value.

## Responsive Behavior

- Board-offer and hand cards show the full Printed-deed footer.
- The compact submitted-card preview keeps the footer and readable number but hides the side ornament when there is insufficient room.
- The footer remains a stable percentage of the card at all existing breakpoints.
- The card must not introduce horizontal overflow or reduce the number of hand cards that fit under the current responsive hand layout.

## Interaction and Accessibility

Preserve the existing whole-card hover, selected, disabled, pressed, and focus-visible behavior.

The card or button retains its accessible name `Property N`. The illustration remains decorative because the accessible value already identifies the card. Decorative divider and ornament are not exposed to assistive technology.

## Verification

Focused rendering coverage must confirm that visible cards retain their Property value and accessible label, clickable cards retain selection/disabled semantics, and hidden cards do not expose a value.

Browser verification must cover Buying and Selling scenarios at desktop and mobile sizes, including a ten-card hand and the compact submitted-card preview. Confirm footer alignment, value readability for one- and two-digit cards, selection/focus clarity, and absence of page or hand overflow.

## Non-goals

- No per-value Property art.
- No Check-card redesign.
- No card-back redesign.
- No new animation, breakpoint, dependency, or theme token.
- No backend, shared-state, rules, route, persistence, or Socket.IO change.
