# For Sale Light Wood Mockup Design

**Status:** Approved design

## Goal

Create a reversible in-game mockup of the downloaded `wood-grain-final.html` visual direction so the light horizontal wood grain can be judged in the real For Sale playfield.

## Scope

This pass changes only the For Sale table background. It does not change cards, panels, player information, controls, game rules, state, routes, or Socket.IO behavior. The existing honey wood asset remains available for rollback and comparison.

## Approved Direction

- Extract the HTML sample's inline SVG texture into a project-owned external SVG asset.
- Apply the new asset to `.fs-table` with a pale oak base color and `background-size: cover`.
- Keep the existing offer panel, hand panel, and action panel styles unchanged so their real contrast against the new texture is visible.
- Use the existing `buying-turn` dev scenario for the first review.
- Treat this as a visual mockup; later discussion can adjust grain contrast, color, repeat behavior, and natural irregularity.

## Implementation Boundaries

- Create one new asset at `games/for-sale/frontend/assets/wood-grain-light.svg`.
- Modify only the `.fs-table` background declaration in `games/for-sale/frontend/for-sale.css`.
- Do not add a dependency, React component, state flag, query parameter, or production route.
- Keep the asset external rather than inlining it in React, so filter IDs remain isolated and the mockup can be removed as one CSS change plus one asset.

## Verification

- Run the existing `buying-turn` browser scenario at desktop and mobile widths.
- Confirm the light horizontal grain fills the playfield without changing panel layout or introducing page overflow.
- Confirm offer cards, highest-bid text, hand cards, and action controls remain readable.
- Run frontend lint, the full test suite, and the production build.

## Non-goals

- No attempt to make the downloaded filter seamlessly tileable in this pass.
- No texture performance optimization beyond using the external SVG.
- No edits to the downloaded HTML file.
