# For Sale responsive action headers

## Goal

Keep the stacked Hand and Play sections compact on medium and mobile screens without reducing the usable action-control width.

## Responsive behavior

- Desktop (`>= 1024px`) keeps the existing side-by-side `3fr / 1fr` Hand and Play layout with two-row headings.
- Stacked layouts (`< 1024px`) place each section label and its metadata/status on the same row.
- Hand metadata and Play status align to the far right of their respective rows.
- Mobile-only spacing and card-size adjustments remain limited to `<= 767px`.

## Width handling

- Remove the mobile-only `padding-right: 58px` from `.fs-action-content`.
- Do not add another centered max-width: `.fs-table-inner` already provides `width: min(1180px, 100%)` and `margin: 0 auto`.

## Implementation scope

- CSS-only change in `games/for-sale/frontend/for-sale.css`.
- Reuse the existing Hand and Play DOM structure.
- Preserve game behavior, action states, React components, Socket.IO behavior, and the existing visual theme.

## Verification

- Add a focused stylesheet regression check for the breakpoint and removed padding.
- Verify at 390px, 768px, 1023px, and 1024px with no horizontal overflow.
- Run the full test suite, frontend lint, production build, and a browser scenario.
