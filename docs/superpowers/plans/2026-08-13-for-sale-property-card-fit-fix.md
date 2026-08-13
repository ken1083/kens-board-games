# For Sale Property Card Fit Fix Implementation Plan

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:subagent-driven-development (recommended) or superpowers:executing-plans to implement this plan task-by-task. Steps use checkbox (`- [ ]`) syntax for tracking.

**Goal:** Stop played Property values from clipping and make the selected Property-back WebP conform to the established 16px card shape.

**Architecture:** Keep the existing 5:7 slot/card sizing and 16px CSS radius. Reuse the compact value typography already used by hand cards for played cards, then apply an equivalent transparent rounded-corner mask directly to the existing WebP without regenerating its artwork.

**Tech Stack:** React, CSS, Vitest, WebP/ImageMagick, Vite browser dev scenarios

## Global Constraints

- Preserve the existing React/Vite stack, game behavior, and For Sale theme.
- Keep the Property card and played slot radius at exactly `16px`.
- Preserve unrelated dirty-worktree changes.
- Add no dependencies or abstractions.

---

### Task 1: Prevent played Property values from clipping

**Files:**
- Modify: `games/for-sale/frontend/Board.test.js`
- Modify: `games/for-sale/frontend/for-sale.css`

**Interfaces:**
- Consumes: `.fs-played-slot > .fs-property` and `.fs-property-value`
- Produces: compact value typography for Property cards rendered in played slots

- [ ] **Step 1: Write the failing test**

Add an assertion that the compact value rule targets both `.fs-hand` and `.fs-played-slot` Property values.

- [ ] **Step 2: Run test to verify it fails**

Run: `npx vitest run games/for-sale/frontend/Board.test.js`

Expected: FAIL because the compact rule currently targets only `.fs-hand`.

- [ ] **Step 3: Write minimal implementation**

Extend the existing compact value selector to `.fs-played-slot > .fs-property .fs-property-value` without changing the current `clamp(0.78rem, 1.5vw, 1.05rem)` declaration.

- [ ] **Step 4: Run test to verify it passes**

Run: `npx vitest run games/for-sale/frontend/Board.test.js`

Expected: PASS for the new assertion. Any unrelated pre-existing failure must be reported separately.

### Task 2: Round the Property-back bitmap corners

**Files:**
- Modify: `games/for-sale/frontend/assets/property-back.webp`

**Interfaces:**
- Consumes: the existing `1080x1512` WebP artwork
- Produces: the same artwork and dimensions with an alpha channel and transparent corners equivalent to a 16px radius at the card's 116px maximum display width

- [ ] **Step 1: Apply the mask**

Apply a rounded alpha mask with source-space radius `149px` (`16 / 116 * 1080`, rounded), preserving RGB pixels and `1080x1512` dimensions.

- [ ] **Step 2: Validate the asset**

Run ImageMagick identify/pixel checks and confirm: geometry is `1080x1512`, alpha exists, corner alpha is `0`, and center alpha is opaque.

### Task 3: Verify and integrate locally

**Files:**
- Test: `games/for-sale/frontend/Board.test.js`
- Verify: `games/for-sale/frontend/for-sale.css`
- Verify: `games/for-sale/frontend/assets/property-back.webp`

**Interfaces:**
- Consumes: the updated CSS and WebP
- Produces: desktop/mobile evidence and a local-main commit containing only this fix

- [ ] **Step 1: Run repository checks**

Run `npm test`, `npm run lint --workspace platform/web`, and `npm run build`.

- [ ] **Step 2: Verify browser scenarios**

Use `/dev/for-sale/resolution-motion?mode=animate&speed=100000` at `1440x900` and `390x844`; seek frame 21 and confirm the value footer does not overflow. Use `/dev/for-sale/selling-partial?mode=view` to confirm the hidden back follows the 16px slot/card silhouette.

- [ ] **Step 3: Commit only the fix**

Commit the test hunk, CSS hunk, WebP, and this plan while leaving unrelated dirty changes unstaged and untouched.
