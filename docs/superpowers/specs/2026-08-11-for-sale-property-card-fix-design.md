# For Sale Property Card Fix

**Status:** Approved direction; implementation pending review of this spec

## Goal

Fix the Property card's two current failure modes at the real sizes used by the
board:

- `object-fit: cover` crops the top and bottom of the House illustrations.
- The `22%` value footer becomes too short in dense hands, so the numeric value
  can be vertically clipped.

The implementation will use the approved A direction from the visual
comparison: preserve the complete illustration and give the value footer a
stable minimum height.

## Scope

Change only the For Sale frontend card implementation:

- rename the three tier illustration assets to semantic names;
- update the `PropertyCard` imports and tier map;
- adjust the existing Property card CSS;
- retain the existing card props, accessible labels, selection, disabled,
  hidden-card, and focus behavior;
- update focused frontend coverage if the rendered asset paths need explicit
  protection.

Do not redesign Check cards, card backs, game rules, state, actions, routes,
Socket.IO behavior, server visibility, or shared components.

## Asset names

The current files use example property numbers even though each file represents
a whole tier:

| Current | New | Meaning |
| --- | --- | --- |
| `property-3.png` | `property-low.png` | Houses 1–10 |
| `property-18.png` | `property-mid.png` | Houses 11–20 |
| `property-30.png` | `property-high.png` | Houses 21–30 |

The visible numeric value remains rendered by `PropertyCard`; the asset name is
not game data.

## Card structure

Keep the existing `5 / 7` card ratio and two internal regions:

1. `.fs-property-art` fills the remaining card height, uses the warm paper
   background, and renders the complete tier illustration with `object-fit:
   contain`.
2. `.fs-property-value` becomes a fixed/minimum-height printed footer rather
   than a percentage-only row. Its number remains centered, tabular, and fully
   readable for one- and two-digit values.

The footer keeps the current double divider and side ornaments at normal sizes.
The compact submitted preview keeps its smaller footer and hides decorative
ornaments as it does today.

At the dense-hand size, a card near `56 × 78px` must still reserve enough room
for the number and divider. The illustration may have more paper-colored
letterboxing; it must not crop the roof to fill the frame.

## Verification

- Render Property 3, 18, and 30 in the offer and local hand.
- Confirm the full roof and the full numeric value remain visible at desktop,
  mobile, dense-hand, and submitted-preview sizes.
- Preserve clickable-card `aria-pressed`, disabled, selected, and hidden-card
  behavior.
- Run the focused For Sale tests, full test suite, frontend lint, production
  build, and browser verification for Buying and Selling scenarios.

## Non-goals

- No new illustration generation or dependency.
- No per-number image assets.
- No Check-card direction or palette overhaul in this pass.
