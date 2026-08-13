# For Sale property-card back comparison

## Goal

Create two directly comparable hidden-property card backs from the supplied C-style reference. Both must read clearly at the 84px played-card size and fit the existing 5:7 property-card silhouette without exposing a property value.

## Shared composition

- Full-bleed 5:7 portrait artwork with rounded corners handled by the existing card component.
- A symmetrical double-line border inset far enough to survive the rounded crop.
- A centered property emblem: a simplified house or estate beneath a restrained sunburst, surrounded by architectural linework.
- Strong top-to-bottom and left-to-right symmetry so rotation does not imply card identity.
- No text, numerals, denomination, logos, watermark, photographic mockup, cast shadow, or background outside the card.
- Preserve the existing forest green, antique gold, parchment, and warm umber game palette.

## Variant A: screen-print

Retain the reference card's crisp graphic language: deep forest-green field, flat antique-gold and parchment inks, clean geometric linework, corner flourishes, and a bold central emblem. Use very light print-grain only; the silhouette and emblem must remain legible at hand size.

## Variant B: watercolor paper

Keep the same overall composition and emblem hierarchy, but translate the surfaces into the property faces' warm watercolor-and-ink language. Use parchment paper grain, softly imperfect green washes, ochre linework, and hand-painted architectural details. Maintain enough contrast that the hidden state is unmistakable beside face-up watercolor properties.

## Delivery and comparison

Generate both as new preview assets rather than replacing the current CSS back. Normalize each to the same 5:7 pixel dimensions and optimized WebP format, then compare them in the existing `selling-partial` dev scenario at desktop and mobile widths. The user will select one before integration.

## Verification

- Confirm exact 5:7 output dimensions and valid WebP decoding.
- Confirm neither preview contains text, numbers, or denomination cues.
- Inspect both at board size and 84px played-card size in `/dev/for-sale/selling-partial?mode=view`.
- Run the existing For Sale frontend test and zero-warning frontend lint only after the selected asset is integrated.
