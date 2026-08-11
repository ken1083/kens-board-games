# For Sale Middle Board Implementation Plan

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:subagent-driven-development (recommended) or superpowers:executing-plans to implement this plan task-by-task. Steps use checkbox (`- [ ]`) syntax for tracking.

**Goal:** Apply the approved parchment-board visual treatment to the existing For Sale offer area while keeping game behavior and card components unchanged.

**Architecture:** Use the existing `OfferArea` DOM and add a CSS-only visual skin in `for-sale.css`. Add a focused stylesheet contract to the existing `Board.test.js`, then verify the rendered buying and selling views in the browser.

**Tech Stack:** React, Vite, vanilla CSS, Vitest, existing Playwright/browser verification flow.

## Global Constraints

- No changes to game state, socket events, routes, or card components.
- No redesign of Player Intel, the dock, or the page background.
- No inline SVG/template duplication in `Board.jsx`.
- Reuse the existing For Sale palette tokens instead of adding a new theme.
- Cards may scroll horizontally on narrow screens; phase plaque, deck pill, and bid status must stay inside the board without fixed-width overflow.
- Existing tests, frontend lint, and browser verification must remain clean.

---

### Task 1: Add the failing board-style CSS contract

**Files:**
- Modify: `games/for-sale/frontend/Board.test.js`
- Test: `games/for-sale/frontend/Board.test.js`

**Interfaces:**
- Consumes: the stylesheet loaded by `readFileSync(new URL('./for-sale.css', import.meta.url))`.
- Produces: assertions that describe the approved board frame, recessed card tray, phase/deck chrome, and two-line bid status.

- [ ] **Step 1: Add the failing contract test**

Add this test beside the existing stylesheet contracts:

```js
it('uses parchment board chrome and stacks the current bid metadata', () => {
    expect(propertyCardStyles).toContain('.fs-offer::before {');
    expect(propertyCardStyles).toContain('background: linear-gradient(180deg, #fffaf0 0%, #f8edd9 55%, #f2e3c8 100%);');
    expect(propertyCardStyles).toContain('.fs-section-heading::before {');
    expect(propertyCardStyles).toContain('.fs-cards {');
    expect(propertyCardStyles).toContain('background: linear-gradient(180deg, #f9eed9 0%, #eedbbb 100%);');
    expect(propertyCardStyles).toContain('.fs-current-bid-label {\n    flex-basis: 100%;');
});
```

- [ ] **Step 2: Run the focused test and verify it fails for the missing board contract**

Run:

```bash
npx vitest run games/for-sale/frontend/Board.test.js
```

Expected: the existing tests run, and the new test fails because the current stylesheet has no offer pseudo-frame, heading plaque pseudo-element, parchment gradient, or stacked bid label declaration.

- [ ] **Step 3: Commit the failing test**

```bash
git add games/for-sale/frontend/Board.test.js
git commit -m "test(for-sale): define middle board visual contract"
```

### Task 2: Implement the CSS-only middle board skin

**Files:**
- Modify: `games/for-sale/frontend/for-sale.css:209-285`

**Interfaces:**
- Consumes: the existing `.fs-offer`, `.fs-section-heading`, `.fs-cards`, and `.fs-current-bid` DOM emitted by `OfferArea`.
- Produces: a parchment board frame with a phase plaque, deck pill, recessed card tray, and stacked buying status.

- [ ] **Step 1: Replace the flat offer-panel treatment with the parchment frame**

Keep `.fs-dock` on the shared panel rule, then extend only `.fs-offer` with `position: relative`, `isolation: isolate`, `overflow: hidden`, the reference warm gradient, a 24px radius, a double inset frame, and the existing wood-toned shadow. Add `.fs-offer::before` for the engraved inner border and `.fs-offer::after` for the lighter inner rail. Put direct children above those layers with `position: relative; z-index: 1`.

- [ ] **Step 2: Turn the existing heading into phase/deck chrome**

Keep the current two-column grid. Add `.fs-section-heading::before` as an absolutely positioned plaque limited to the left side; keep the phase label and contextual heading above it. Style the existing `small` deck count as a right-aligned rounded pill with `white-space: nowrap`.

- [ ] **Step 3: Add a recessed tray without changing card markup**

Style `.fs-cards` with the template’s `#f9eed9` to `#eedbbb` gradient, a light border, rounded corners, inset shadow, and responsive padding. Preserve `overflow-x: auto`, `justify-content: safe center`, and all existing card widths.

- [ ] **Step 4: Stack the buying status while preserving accessible text**

Keep the existing live region and separators. Add `flex-basis: 100%` to `.fs-current-bid-label` so `Highest bid` occupies the first row; keep the amount and bidder on the next row, with the label uppercase and the amount/bidder visually heavier. Keep the empty state readable when there is no bid.

- [ ] **Step 5: Run the focused test and verify the contract passes**

Run:

```bash
npx vitest run games/for-sale/frontend/Board.test.js
```

Expected: all tests in the file pass.

- [ ] **Step 6: Commit the CSS implementation**

```bash
git add games/for-sale/frontend/for-sale.css
git commit -m "style(for-sale): apply parchment middle board"
```

### Task 3: Verify the visual result and repository checks

**Files:**
- Read: `games/for-sale/frontend/Board.jsx`
- Read: `games/for-sale/frontend/for-sale.css`
- Read: `games/for-sale/frontend/tmp/a.html`
- Read: `games/for-sale/frontend/tmp/a.css`

**Interfaces:**
- Consumes: the implemented offer CSS and the existing For Sale dev route.
- Produces: evidence that buying and selling states render without overflow and that no unrelated UI changed.

- [ ] **Step 1: Run frontend lint**

Run:

```bash
npm run lint --workspace platform/web
```

Expected: zero warnings and zero errors.

- [ ] **Step 2: Run the full test suite**

Run:

```bash
npm test
```

Expected: the suite passes, or any failure is reported with its exact pre-existing source rather than attributed to this CSS-only change.

- [ ] **Step 3: Start the existing dev scenario and inspect both phases**

Run the repository’s normal development command, open the existing For Sale route in the browser, and inspect:

```text
Buying: phase plaque + deck pill + property cards + HIGHEST BID above amount/bidder.
Selling: the same board frame with check cards and no buying-only bid status.
Mobile: cards remain scrollable and no plaque, deck pill, or status content leaves the board.
```

- [ ] **Step 4: Capture the visual comparison**

Capture a populated desktop buying view and a narrow viewport view, compare them with `for-sale-middle-board-populated.png`, and report any remaining spacing or contrast issue before making further changes.

## Self-review checklist

- The spec’s board frame, heading hierarchy, tray, responsive behavior, and non-goals are covered by Tasks 1–3.
- The plan contains no placeholder implementation steps or new abstractions.
- The only production file changed by the plan is the existing For Sale stylesheet; the existing React structure remains the interface.
