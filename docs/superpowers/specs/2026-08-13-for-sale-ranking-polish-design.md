# For Sale ranking polish

## Goal

Polish the final-ranking dialog in `games/for-sale/frontend/Board.jsx` without changing game rules, state flow, routes, or server behavior.

## Design

- Replace the close button's visible `Close` text with the existing `lucide-react` `X` icon. Keep the semantic `aria-label` and existing button sizing/focus treatment.
- Reuse the existing `formatCheckValue()` formatter for Checks, Bills, and Total so values consistently render as `$0` or `$15,000`.
- Keep the Player column left-aligned and center Rank, Checks, Bills, and Total in the existing table. Use the current CSS file and no new dependency or component.

## Alternatives considered

- A custom SVG or new raster asset would duplicate the existing icon system, so the installed Lucide icon is preferred.
- A new money-formatting helper would duplicate `formatCheckValue()`, so the existing formatter is reused.

## Verification

- Add focused render assertions for the icon, formatted ranking values, and column alignment rules if the existing tests do not already cover them.
- Run the For Sale frontend test, the repository test suite, frontend lint, production build, and the available For Sale browser scenario.
