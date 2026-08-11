# For Sale Property Card Fix Implementation Plan

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:subagent-driven-development (recommended) or superpowers:executing-plans to implement this plan task-by-task. Steps use checkbox (`- [ ]`) syntax for tracking.

**Goal:** Preserve the complete Property illustration, keep one- and two-digit values readable at dense-hand sizes, and rename tier artwork assets semantically.

**Architecture:** Keep `PropertyCard` and the existing `getPropertyTier()` mapping. Rename only the three imported tier artwork files, update the import map, and change the existing CSS grid so the art uses `contain` while the value footer has a `clamp()` minimum footprint. No new component, state, dependency, or shared abstraction.

**Tech Stack:** React, Vite, vanilla CSS, Vitest, existing Playwright/browser verification, PNG assets.

## Global Constraints

- Preserve React/Vite/Tailwind, routes, game rules, Socket.IO behavior, server authority, hidden-information redaction, and game-specific themes.
- Do not redesign Check cards, card backs, shared components, or the table palette in this pass.
- Use semantic asset names: `property-low.png`, `property-mid.png`, and `property-high.png`.
- Keep the existing `5 / 7` card ratio and `PropertyCard` props and accessibility behavior.
- Do not stage or overwrite the user's unrelated dirty files, including the existing preview PNGs.

---

### Task 1: Rename tier artwork and protect the tier mapping

**Files:**
- Rename: `games/for-sale/frontend/assets/property-3.png` → `games/for-sale/frontend/assets/property-low.png`
- Rename: `games/for-sale/frontend/assets/property-18.png` → `games/for-sale/frontend/assets/property-mid.png`
- Rename: `games/for-sale/frontend/assets/property-30.png` → `games/for-sale/frontend/assets/property-high.png`
- Modify: `games/for-sale/frontend/Board.jsx:12-22`
- Test: `games/for-sale/frontend/Board.test.js`

**Interfaces:**
- Consumes: `getPropertyTier(value)` from `games/for-sale/frontend/model.js`.
- Produces: `PROPERTY_ART` entries keyed by `low`, `mid`, and `high`, pointing at the semantic PNG imports.

- [ ] **Step 1: Write the failing rendering assertion**

Add this focused test beside the existing Property card rendering test:

```js
it('uses semantic tier artwork names instead of example property numbers', () => {
    const html = renderToStaticMarkup(createElement(Board, props));

    expect(html).toContain('property-low.png');
    expect(html).toContain('property-mid.png');
    expect(html).toContain('property-high.png');
});
```

- [ ] **Step 2: Run the focused test and verify it fails**

Run:

```bash
npx vitest run games/for-sale/frontend/Board.test.js -t "semantic tier artwork"
```

Expected: FAIL because the current rendered imports still contain
`property-3.png`, `property-18.png`, and `property-30.png`.

- [ ] **Step 3: Rename the binary assets and update the import map**

Use explicit moves within `games/for-sale/frontend/assets`, then change the
imports to:

```js
import lowPropertyArt from './assets/property-low.png';
import midPropertyArt from './assets/property-mid.png';
import highPropertyArt from './assets/property-high.png';
```

Keep the existing `PROPERTY_ART` object and `getPropertyTier(value)` call; the
number shown on the card remains the `value` prop, not an asset filename.

- [ ] **Step 4: Run the focused test and verify it passes**

Run:

```bash
npx vitest run games/for-sale/frontend/Board.test.js -t "semantic tier artwork"
```

Expected: PASS.

- [ ] **Step 5: Commit the isolated asset/import change when staging can exclude existing dirty hunks**

Stage only the three renames, the import hunk, and the new assertion. Do not
stage the user's existing Board, CSS, or preview-image changes. Commit with:

```bash
git commit -m "refactor(for-sale): name property tier assets"
```

If the shared dirty hunks cannot be isolated safely, leave the changes
uncommitted and report that rather than staging unrelated work.

### Task 2: Make the card geometry resilient at hand size

**Files:**
- Modify: `games/for-sale/frontend/for-sale.css:292-352`
- Modify: `games/for-sale/frontend/for-sale.css:510-518` only if the compact submitted-card override needs to keep its existing behavior
- Test: `games/for-sale/frontend/Board.test.js` existing semantic and accessibility coverage

**Interfaces:**
- Consumes: the existing `.fs-property`, `.fs-property-art`, and `.fs-property-value` markup from `PropertyCard`.
- Produces: a `5 / 7` card with a complete contained illustration and a footer that remains readable when the card is near `56 × 78px`.

- [ ] **Step 1: Add the CSS contract comments/checkpoint before editing**

Record the intended geometry in the existing card rules without adding a new
class or component:

```css
.fs-property {
    display: grid;
    grid-template-rows: minmax(0, 1fr) clamp(24px, 22%, 34px);
}

.fs-property-art {
    display: grid;
    place-items: center;
    min-height: 0;
    overflow: hidden;
    background: #f8efd9;
}

.fs-property-art img {
    width: 100%;
    height: 100%;
    display: block;
    object-fit: contain;
}
```

Keep the value footer centered, tabular, and `white-space: nowrap`; retain the
double divider and normal-size ornaments. The existing submitted-card rules
continue to remove the ornaments and use the compact font size.

- [ ] **Step 2: Run the existing focused rendering/accessibility tests**

Run:

```bash
npx vitest run games/for-sale/frontend/Board.test.js
```

Expected: PASS; the CSS change does not alter the server state, accessible
Property labels, button semantics, or hidden-card markup.

- [ ] **Step 3: Inspect the diff for scope and formatting**

Run:

```bash
git diff --check
git diff -- games/for-sale/frontend/Board.jsx games/for-sale/frontend/Board.test.js games/for-sale/frontend/for-sale.css
```

Confirm there is no Check-card, backend, shared-contract, or Socket.IO change.

- [ ] **Step 4: Commit the CSS change only if its hunks can be isolated from existing dirty work**

Use the same staging rule as Task 1. Commit with:

```bash
git commit -m "fix(for-sale): preserve property card artwork"
```

### Task 3: Verify the real card states and repository health

**Files:**
- No production files created.
- Read-only verification of `games/for-sale/frontend/devScenarios.js` and the existing browser scenario tooling.

**Interfaces:**
- Consumes: `buying-turn`, `selling-partial`, and the updated semantic image imports.
- Produces: verified desktop/mobile card rendering with no new page or hand overflow.

- [ ] **Step 1: Run the For Sale model and frontend tests**

Run:

```bash
npx vitest run games/for-sale
```

Expected: all For Sale tests pass.

- [ ] **Step 2: Run the frontend lint and production build**

Run:

```bash
npm run lint --workspace platform/web
npm run build
```

Expected: zero lint warnings and a successful Vite production build.

- [ ] **Step 3: Browser-check Buying and Selling at desktop and mobile sizes**

Use the existing dev scenarios and verify:

- Buying: Properties 3, 18, and 30 retain their complete roofs and readable values in the offer.
- Selling: selected hand Properties retain their complete illustrations and readable values.
- Dense hands: two-digit values such as 18 and 30 remain fully visible when cards approach the minimum grid width.
- Submitted preview: the compact card retains its readable value and no longer crops the main illustration unexpectedly.
- No page-level horizontal overflow is introduced.

- [ ] **Step 4: Run final repository checks**

Run:

```bash
npm test
git diff --check
git status --short
```

Expected: tests pass, no whitespace errors, and any remaining dirty files are
the user's pre-existing changes or the intended For Sale card changes.
