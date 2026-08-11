# For Sale Middle Board — A Design

Status: proposed

## Goal

Apply the visual language from `games/for-sale/frontend/tmp/a.html` and
`a.css` to the existing middle offer area without changing game behavior.

## Design

- Keep `OfferArea`, `PropertyCard`, `CheckCard`, bid state, accessibility text,
  and responsive scrolling unchanged.
- Skin the existing `.fs-offer` as the parchment board: warm gradient,
  engraved double border, soft shadow, and lightweight corner ornaments using
  CSS only.
- Style `.fs-section-heading` as the upper-left phase plaque. Keep the deck
  count in the upper-right as a compact rounded pill.
- Give `.fs-cards` a shallow recessed tray treatment; cards remain the current
  components and keep their existing dimensions.
- Stack the buying status into two visual rows: `HIGHEST BID` first, then the
  existing amount and bidder values below it. The existing `aria-label` and
  live region remain the source of accessible status.
- Reuse the existing For Sale palette tokens instead of adding a new theme.

## Responsive behavior

The board keeps its current grid sizing. Cards may scroll horizontally on
narrow screens; the phase plaque, deck pill, and bid status must stay inside
the board without fixed-width overflow.

## Non-goals

- No changes to game state, socket events, routes, or card components.
- No redesign of Player Intel, the dock, or the page background.
- No inline SVG/template duplication in `Board.jsx`.

## Acceptance

1. The offer area reads as the parchment board from the supplied reference.
2. The buying view shows `HIGHEST BID` above the amount and bidder.
3. The selling view keeps its existing check-card behavior.
4. Existing tests, frontend lint, and browser verification remain clean.
