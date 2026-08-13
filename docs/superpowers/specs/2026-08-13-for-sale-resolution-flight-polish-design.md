# For Sale Resolution Flight Polish Design

**Date:** 2026-08-13

## Goal

Make property and check awards visibly arrive at the corresponding player's ring, and remove each awarded check from the frozen offer table as its flight begins.

## Decisions

- Keep `RESOLUTION_FLIGHT_MS = 1000` and `RESOLUTION_STEP_GAP_MS = 150`.
- Keep the destination at the geometric center of `.fs-player-ring`.
- Fly directly from the source center to the ring center with no raised midpoint or overshoot.
- Spend the first 900 ms reaching the ring with `ease-in-out`, then remain at the ring and fade linearly for the final 100 ms.
- When a sale check starts flying, hide its offer-table source immediately and retain its layout slot with `visibility: hidden`.
- When a property starts flying, hide its offer-table source in the same way.
- Keep previously flown checks hidden until local resolution presentation releases to the newest authoritative state.
- Do not add device-specific duration branches, dependencies, server waits, or new socket behavior.

## State And Data Flow

`buildResolutionSteps()` adds `sourceIndex` to sale steps only. `Board` stores the check indexes and property values whose flights have started. At each step it hides the matching source through `OfferArea`.

The hidden source remains in the DOM so all check positions captured before playback stay valid. Clearing or cancelling resolution playback clears the hidden-index state together with the flyer and sale emphasis.

## Motion

The ring center remains the final transform coordinate. The motion interpolates directly from source to destination for 900 ms with no midpoint, then fades at that unchanged destination for 100 ms. This makes the arrival visible without extending the authoritative presentation window beyond 1000 ms per flight.

## Accessibility And Failure Behavior

- A hidden offer source is also `aria-hidden`; the flying card remains the visible explanation.
- Reduced-motion behavior remains unchanged: skip cosmetic playback and show the latest authoritative state immediately.
- Missing anchors, reconnects, hidden documents, stale timers, and the watchdog keep their current release behavior.
- Modern Safari uses the same Web Animations duration and keyframes as other browsers; there is no iOS-specific timing fork.

## Verification

- Unit-test sale step `sourceIndex` values and the watchdog values derived from 1000 ms flights plus 150 ms gaps.
- Render-test that hidden property and check sources keep their DOM nodes/ids while receiving the hidden class and accessibility state.
- Unit-test the direct flight keyframes, 0.9 arrival offset, and final fade at the same ring coordinate.
- Run focused For Sale tests, frontend lint, the full repository suite, production build, and the existing resolution-motion dev scenario at desktop and 390 px widths.

## Non-Goals

- No server `RESOLVING` phase or acknowledgement.
- No removal/reflow of offer-table check nodes.
- No mobile-only duration multiplier.
- No change to the user's 1.25 played-property enlargement.
