# For Sale Check Card Redesign

## Status

Design approved by the user on 2026-08-12. Card-back work is explicitly out of scope.

## Goal

Replace the current CSS-only Check face with a compact WebP card asset and live value text that remains readable in both places where Checks appear:

- the central Selling offer;
- the local hand during Selling.

The value is the primary visual job of the card. The asset supplies the printed identity; it must not bake in a denomination.

## Approved direction

Use the revised D face from the approved visual preview:

- engraved property-deed language;
- warm ivory paper and dark forest-green linework;
- continuous lot engraving through the center;
- house imagery below the value area;
- no white value plate, medallion, or rectangular value box.

The live value sits in the open upper field, slightly above the card midpoint, over the artwork. It is one complete line:

```text
$15,000
```

The `$` stays on the same line as the number. Do not split it into separate rows or add a second currency mark. The existing `formatCheckValue(value)` helper remains the source of truth, so the examples are:

- `0` → `$0`
- `2` → `$2,000`
- `15` → `$15,000`

## Component behavior

Update `CheckCard` in `games/for-sale/frontend/Board.jsx` without changing its callers or game behavior.

The rendered card should retain an accessible full-value label and use one live-text value element over the image. The visible value may be `aria-hidden` when the parent card owns the accessible label; do not create duplicate announcements.

The same component and same asset must work in both board and hand contexts. The hand version is smaller because of the existing `.fs-hand` grid, not because it uses a different face or abbreviated value.

## Asset and styling

- Add an optimized project asset under `games/for-sale/frontend/assets/`.
- Prefer WebP; target roughly 512×716 px and keep the compressed face around the current visual-preview budget (about 150 KB or less when quality allows).
- Keep all denomination text out of the bitmap.
- Replace the current `.fs-check-medallion`, `.fs-check-ornament`, currency, and suffix treatment in `games/for-sale/frontend/for-sale.css`.
- Render the asset as the full card face with `object-fit: cover` or an equivalent full-bleed treatment.
- Position the live value around the approved upper blank field, approximately 32% from the top of the card.
- Use a heavy tabular numeral style with a subtle text-only outline/shadow for contrast. The value must have no background fill, border, or plate.
- Keep the existing 5:7 aspect ratio and existing responsive sizing rules.
- Ensure `$15,000` fits within the smallest current hand card without clipping or wrapping.

## Non-goals

- No changes to Check values, deck order, scoring, server authority, visibility, Socket.IO events, or routes.
- No changes to `formatCheckValue`.
- No abbreviations such as `$15K` or `15k`.
- No baked-in `$`, numbers, labels, or other denomination-specific text in the bitmap.
- No white value box or CSS medallion recreated around the live text.

## Acceptance criteria

1. The central Selling offer renders the revised engraved face and live values `$0`, `$2,000`, and `$15,000` when present.
2. The local Selling hand renders the same face and full values at its smaller size.
3. The value is one line, with `$` attached to the number, and sits in the upper open field.
4. The value has no background rectangle, border, or opaque panel added by the UI.
5. The accessible card labels remain exact; for example, a check value of `15` exposes `$15,000`.
6. Existing Check count/order tests continue to pass, with markup assertions updated only for the new value element and image.
7. Browser verification covers both `selling-partial` and a central Selling offer at desktop and narrow viewport sizes.
8. The final production asset is a WebP (or a demonstrably smaller equivalent) and does not contain denomination text.

## Verification examples

Valid render:

```jsx
<div className="fs-check" aria-label="$15,000">
    <img className="fs-check-art" src={checkFaceArt} alt="" />
    <span className="fs-check-value" aria-hidden="true">$15,000</span>
</div>
```

Invalid render:

```jsx
<span className="fs-check-value">$15K</span>
```

The invalid example loses the exact denomination and would make the hand card ambiguous.

## Self-review

- Value readability is explicit for both actual card contexts, including the narrow hand case.
- The approved visual feedback is captured: D face, no white box, one-line `$15,000`, higher placement.
- Existing game state and accessibility responsibilities stay in the current component/model path.
- Card-back design and hidden Check rendering are intentionally excluded from this change.
- The spec names the likely frontend files, asset budget, visual constraints, acceptance checks, and a concrete valid/invalid example.
