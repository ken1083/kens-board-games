# For Sale Property Card Fit Design

## Approved direction

Keep the existing Property card and played-slot radius at `16px`.

The slot and card already fit: desktop uses an `84×117.6px` slot with an `80×112px` card; mobile uses a `72×100.8px` slot with a `68×95.2px` card. The clipped value is caused by the played card inheriting a font larger than its footer, so played cards will reuse the compact value typography already used by hand cards.

The selected `property-back.webp` artwork remains unchanged. Its opaque rectangular corners will be replaced by transparency using a rounded alpha mask equivalent to the established 16px radius at the card's maximum display width.

## Verification

- A focused regression check covers the played-card compact value selector.
- Image metadata confirms the WebP remains `1080×1512` and gains transparent corners.
- The existing For Sale resolution and partial-selling dev scenarios verify desktop and mobile layout.
