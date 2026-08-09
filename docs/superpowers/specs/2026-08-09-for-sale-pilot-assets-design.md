# For Sale Pilot Asset Integration Design

## Scope

Integrate the approved visual language into the standalone `games/for-sale/layout-draft.html` before generating the complete deck or building the React frontend.

This pilot will test representative game pieces at real computer and mobile UI sizes. It will not change the game engine, check values, Socket.IO flow, or production frontend registration.

## Property Cards

Use the approved warm hand-painted storybook architectural direction with cream paper, warm brown linework, watercolor/gouache texture, and light beige/wood colors.

Generate three standalone illustration assets:

- Property 3: a humble weathered cottage.
- Property 18: a charming townhouse.
- Property 30: a grand hilltop estate.

The image assets contain only the illustration. The card frame and property number remain HTML/CSS so numbers are exact and responsive.

The draft may reuse these three illustrations for nearby property values solely to test the table layout. The full deck will require unique illustrations only after the pilot is approved.

## Check Cards

Checks remain code-native HTML/CSS rather than raster images so every denomination has identical typography.

- Preserve the pale sage paper, dark green ink, perimeter floral ornament, and central cream circle.
- Place a medium `$` inside the circle to the left of the value.
- Display `0` as `$0` with no suffix.
- Display values 2 through 15 as a large leading value followed by a smaller `,000` suffix.
- The `,000` suffix is approximately 40% of the leading value's height and baseline-aligned.

This is a display transformation only. For example, authoritative check value `15` is displayed as `$15,000`; scoring continues to use `15`.

## Card Backs and Coin

- Property back: cream field, thin terracotta double border, one centered house emblem.
- Check back: pale sage field, thin green double border, one centered money emblem.
- Coin: a small honey-brass circular token with a centered house emblem.

These pieces use CSS shapes and text in the pilot. No additional raster assets are needed.

## Draft Integration

- Keep the existing Computer/Mobile and Buying/Selling toggles.
- Replace plain property-number blocks with illustrated card frames using the three pilot images.
- Replace plain selling checks with the approved `$0` and `$2,000`-to-`$15,000` structure.
- Keep selection, direct-submit, and pending-button behavior unchanged.
- Keep submitted opponents represented by the simple property back.
- Add the CSS coin beside the local player's available-coin count.

Example: the existing state value `7` appears as `$7,000`, while selecting property 18 still raises the full illustrated card and enables `Play Card`.

## Asset Location

Store the three generated pilot illustrations under `games/for-sale/frontend/assets/` so the eventual game UI can reuse approved assets without relocation.

The untracked `games/for-sale/Fram.png` is not part of this pilot because it is a photographic tent image and does not match the approved storybook direction. Preserve it unchanged.

## Verification

- Confirm exact property and check values remain readable at computer and mobile preview sizes.
- Confirm the mobile hand still scrolls horizontally and selection remains visible.
- Confirm `Bid`, `Pass`, and `Play Card` still submit directly and lock while pending.
- Confirm no page-level horizontal overflow.
- Run inline-script parsing, frontend lint, the repository test suite, and browser verification.
