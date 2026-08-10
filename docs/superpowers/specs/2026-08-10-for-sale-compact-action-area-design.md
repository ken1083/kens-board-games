# For Sale Compact Action Area Design

## Goal

Make the Hand and Play sections denser and more stable on medium and mobile screens without changing game actions or server authority. Preserve the user's current desktop Hand/Play ratio of `3fr 1fr`.

## Header hierarchy

Hand and Play each use independently styled title and information elements:

- Hand title: `Your hand`.
- Hand meta: `<N> properties · <M> checks`.
- Play title: `Your play`.
- Play status: the current Buying or Selling message, retaining `aria-live="polite"`.

At desktop widths, each title occupies the first row and its meta/status occupies the second row. The title rows align with each other, and the second rows align with each other. Title alignment and second-row typography are controlled separately.

At mobile widths (`max-width: 767px`), each header becomes one compact row with two columns: title on the left and meta/status on the right. The right column is allowed to shrink and wrap instead of overflowing. No duplicate mobile JSX is introduced.

## Buying controls

The bid stepper contains only decrement, amount, and increment:

```text
[-] [amount] [+]
```

Its columns are `1fr 2fr 1fr`. MIN and MAX buttons, labels, styles, and tests are removed. Existing minimum/maximum validation still disables decrement or increment at the applicable boundary.

Bid and Pass remain visible in every turn state and use `1fr 1fr` at every viewport width. When it is not the player's turn or an action is pending, the existing disabled-state rules remain authoritative. The Play status contains waiting, valid-range, and cannot-raise messages.

## Selling controls

Play Card remains a single full-width grid item, which is equivalent to one `1fr` column. All Selling status messages move to the Play status row.

After submission:

- Play status shows only `Property <N> submitted`.
- Play Card remains visible and becomes disabled.
- The previous `Waiting for the other players.` message is not shown in the Play section.
- The existing submitted-property indicator in the Hand section remains unchanged.

Before submission, the status continues to show pending, selection-required, or selected-property feedback. Property selection and action payloads do not change.

## Hand card flow

The Hand grid changes from `auto-fit` to `auto-fill`:

```css
grid-template-columns: repeat(auto-fill, minmax(56px, 1fr));
```

Unlike `auto-fit`, `auto-fill` retains empty tracks. Cards therefore enter the next available position from left to right instead of redistributing across the full width whenever the hand size changes. Existing gaps, maximum card width, aspect ratio, and automatic wrapping remain.

During Selling, the UI renders the player's property cards first and check cards second. Checks therefore follow properties in visual order. On narrow screens this ordering continues across wrapped rows; checks do not need to remain pinned to the far-right edge of every row. Hand-specific sizing applies equally to property and check cards so checks cannot overflow narrow grid tracks.

No JavaScript mapping for 3/4/5/6-player hand sizes is added. CSS adapts slot count to available width.

## Data and behavior

This is a presentation-only change. It consumes the existing redacted player view (`me.properties`, `me.checks`, `me.playedProperty`, turn state, pending state, and bid limits). It adds no socket events, action payloads, shared contracts, engine rules, or server state.

## Verification

- Component tests confirm MIN/MAX are absent and decrement/increment boundaries still work.
- Off-turn Buying tests confirm decrement, increment, Bid, and Pass remain visible and disabled.
- Selling tests confirm submitted status is exactly `Property <N> submitted` and Play Card remains disabled and visible.
- Rendering tests confirm Hand and Play titles, meta, and status remain present.
- Frontend lint, full repository tests, and production build pass.
- Browser checks cover desktop, a medium-width screen that previously overflowed, and mobile; verify the three-part stepper stays inside Play, mobile headers are compact, Bid/Pass remain equal width, cards insert from the left, and Selling checks follow properties.
