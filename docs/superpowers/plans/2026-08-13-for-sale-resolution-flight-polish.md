# For Sale Resolution Flight Polish Implementation Plan

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:subagent-driven-development (recommended) or superpowers:executing-plans to implement this plan task-by-task. Steps use checkbox (`- [ ]`) syntax for tracking.

**Goal:** Make award flyers visibly land on player rings and hide each sale check source at takeoff without shifting the offer table.

**Architecture:** Keep server state and the existing local presentation freeze unchanged. Add the sale source index to existing resolution steps, track only the indexes whose flights have begun, and use native CSS visibility plus Web Animations keyframes.

**Tech Stack:** React, Vite, native Web Animations API, CSS, Vitest

## Global Constraints

- Keep `RESOLUTION_FLIGHT_MS = 1000` and `RESOLUTION_STEP_GAP_MS = 150`.
- Keep `.fs-player-ring` center as the destination; use a direct path with no raised midpoint.
- Hide source checks without layout reflow.
- Do not add dependencies, server waits, socket events, or device-specific duration branches.
- Preserve reduced-motion, cancellation, reconnect, and watchdog behavior.

---

### Task 1: Describe The Sale Source And Landing Keyframes

**Files:**
- Modify: `games/for-sale/frontend/resolution-motion.test.js`
- Modify: `games/for-sale/frontend/resolution-motion.js`
- Create: `games/for-sale/frontend/ResolutionFlyLayer.test.js`
- Modify: `games/for-sale/frontend/ResolutionFlyLayer.jsx`

**Interfaces:**
- Consumes: existing `buildResolutionSteps(resolution, anchors)` and `{ from, to }` points.
- Produces: sale steps with numeric `sourceIndex`; exported `buildFlightKeyframes(from, to)` used by `ResolutionFlyer`.

- [ ] **Step 1: Write failing motion tests**

Assert that the three sorted sale steps contain `sourceIndex: 0`, `1`, and `2`; update watchdog expectations to `3700` and `7150`. Add a keyframe test that requires a direct 900 ms arrival followed by a 100 ms fade:

```js
const frames = buildFlightKeyframes({ x: 10, y: 100 }, { x: 90, y: 20 });
expect(frames).toEqual([
  { transform: 'translate(10px, 100px) translate(-50%, -50%)', opacity: 1, easing: 'ease-in-out' },
  {
    transform: 'translate(90px, 20px) translate(-50%, -50%)',
    opacity: 1,
    offset: 0.9,
    easing: 'linear',
  },
  {
    transform: 'translate(90px, 20px) translate(-50%, -50%)',
    opacity: 0,
  },
]);
```

- [ ] **Step 2: Run the focused tests and confirm RED**

Run: `npx vitest run games/for-sale/frontend/resolution-motion.test.js games/for-sale/frontend/ResolutionFlyLayer.test.js`

Expected: failures for missing `sourceIndex`, stale watchdog expectations, and missing `buildFlightKeyframes`.

- [ ] **Step 3: Implement the minimum motion data and keyframes**

In `buildResolutionSteps`, add this property only to sale steps:

```js
...(resolution.kind === RESOLUTION_KINDS.SALE ? { sourceIndex: index } : {}),
```

In `ResolutionFlyLayer.jsx`, export a pure `buildFlightKeyframes(from, to)` helper. Return only the source, visible ring arrival at offset `0.9`, and transparent ring frames. Apply `ease-in-out` to the flight segment and `linear` to the final fade.

- [ ] **Step 4: Run the focused tests and confirm GREEN**

Run: `npx vitest run games/for-sale/frontend/resolution-motion.test.js games/for-sale/frontend/ResolutionFlyLayer.test.js`

Expected: both files pass.

### Task 2: Hide Each Check Source Without Reflow

**Files:**
- Modify: `games/for-sale/frontend/Board.test.js`
- Modify: `games/for-sale/frontend/Board.jsx`
- Modify: `games/for-sale/frontend/for-sale.css`

**Interfaces:**
- Consumes: sale-step `sourceIndex` from Task 1.
- Produces: `OfferArea({ gameState, heading, hiddenPropertyValues, hiddenCheckIndexes })`; source-hidden property and check cards.

- [ ] **Step 1: Write the failing render test**

Export `OfferArea` for focused rendering. Assert that `hiddenCheckIndexes={[1]}` and `hiddenPropertyValues={[18]}` keep the corresponding source nodes in the markup while adding `is-flight-source` and `aria-hidden="true"`; neighboring cards remain visible.

- [ ] **Step 2: Run the focused Board test and confirm RED**

Run: `npx vitest run games/for-sale/frontend/Board.test.js`

Expected: failure because `OfferArea` does not yet accept or render hidden source indexes.

- [ ] **Step 3: Implement hidden-source state and CSS**

Add hidden check-index and property-value state to `Board`. At each step, append the matching source identifier; pass both arrays to `OfferArea`; clear both in `clearResolutionPlayback`.

Render the matching source as:

```jsx
<CheckCard
    id={`fs-offer-check-${index}`}
    value={value}
    sourceHidden={hiddenCheckIndexes.includes(index)}
/>
```

Add native layout-preserving CSS:

```css
.fs-property.is-flight-source,
.fs-check.is-flight-source {
    visibility: hidden;
}
```

- [ ] **Step 4: Run focused tests and confirm GREEN**

Run: `npx vitest run games/for-sale/frontend/Board.test.js games/for-sale/frontend/resolution-motion.test.js games/for-sale/frontend/ResolutionFlyLayer.test.js`

Expected: all focused tests pass.

### Task 3: Regression And Browser Verification

**Files:**
- Verify only: `games/for-sale/frontend/*`

**Interfaces:**
- Consumes: completed Tasks 1 and 2.
- Produces: verification evidence; no new production interface.

- [ ] **Step 1: Run static checks**

Run in order:

```powershell
npm run lint --workspace platform/web
npm test
npm run build
```

Expected: zero-warning frontend lint, full suite passes, production build succeeds.

- [ ] **Step 2: Verify the existing dev scenario**

Use the `resolution-motion` scenario described in `DEV_SCENARIOS.md`. At desktop and 390 px widths verify that property and check sources disappear at takeoff without shifting neighboring cards, each flyer travels directly for 900 ms, fades at the exact ring center for 100 ms, and the next authoritative state releases normally.

- [ ] **Step 3: Inspect the final diff**

Run:

```powershell
git diff --check
git status --short
```

Expected: no whitespace errors and only the intended files plus the user's pre-existing changes.

## Self-Review

- Spec coverage: ring landing, balanced timing, source hiding, cancellation cleanup, accessibility, watchdog timing, and browser verification are each assigned above.
- Placeholder scan: no deferred implementation placeholders remain.
- Type consistency: `sourceIndex`, `hiddenSaleCheckIndexes`, `hiddenCheckIndexes`, `sourceHidden`, and `buildFlightKeyframes(from, to)` are used consistently.
