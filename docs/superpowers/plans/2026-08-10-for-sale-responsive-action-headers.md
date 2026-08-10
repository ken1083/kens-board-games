# For Sale Responsive Action Headers Implementation Plan

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:subagent-driven-development (recommended) or superpowers:executing-plans to implement this plan task-by-task. Steps use checkbox (`- [ ]`) syntax for tracking.

**Goal:** Make stacked Hand and Play headings compact through the medium breakpoint, right-align their metadata/status, and restore the full action-control width on mobile.

**Architecture:** Keep the existing React DOM unchanged and move the shared compact-heading CSS from the mobile-only breakpoint into a new stacked-layout breakpoint ending at 1023px. Leave card sizing and other small-screen adjustments at 767px, and rely on the existing centered `.fs-table-inner` container instead of adding another width constraint.

**Tech Stack:** React 19, Vite 8, vanilla CSS, Vitest, existing For Sale dev scenarios

## Global Constraints

- Desktop (`>= 1024px`) keeps the existing side-by-side `3fr / 1fr` layout and two-row headings.
- Stacked layouts (`< 1024px`) place labels and metadata/status on one row with metadata/status at the far right.
- Mobile-only sizing remains limited to `<= 767px`.
- Remove `.fs-action-content { padding-right: 58px; }`; do not add another max-width.
- Preserve the user's existing uncommitted changes in `Board.jsx` and `for-sale.css`.
- Add no dependencies, abstractions, React behavior, game-rule changes, or Socket.IO changes.

---

### Task 1: Align stacked action headers and restore action width

**Files:**
- Modify: `games/for-sale/frontend/for-sale.css:716-776`
- Verify: `games/for-sale/frontend/Board.test.js`
- Scenario: `http://localhost:5173/dev/for-sale/buying-turn?mode=view&seat=0`

**Interfaces:**
- Consumes: existing `.fs-hand-heading`, `.fs-hand-label`, `.fs-hand-meta`, `.fs-controls`, `.fs-play-heading`, `.fs-play-status`, `.fs-action-content`, `.fs-rankings-button`, and `.fs-submitted-card` DOM classes.
- Produces: responsive CSS behavior only; no JavaScript interface changes.

- [ ] **Step 1: Record the failing browser behavior before editing CSS**

Run `npm run dev`, open the Buying scenario, and inspect computed layout at 768px and 390px.

At 768px, confirm the current failure:

```js
getComputedStyle(document.querySelector('.fs-hand-meta')).gridRowStart
// Current: "2"; required: "1"
```

At 390px, confirm the width and alignment failures:

```js
({
  paddingRight: getComputedStyle(document.querySelector('.fs-action-content')).paddingRight,
  metaRight: document.querySelector('.fs-hand-meta').lastElementChild.getBoundingClientRect().right,
  headingRight: document.querySelector('.fs-hand-heading').getBoundingClientRect().right,
})
// Current paddingRight: "58px"; required: "0px"
// Current metaRight is visibly left of headingRight; required delta <= 1px.
```

- [ ] **Step 2: Apply the minimal responsive CSS change**

Insert this block immediately before the existing `@media (max-width: 767px)` block:

```css
@media (max-width: 1023px) {
    .fs-hand-heading,
    .fs-controls {
        grid-template-columns: auto minmax(0, 1fr);
        grid-template-rows: auto auto;
        align-items: center;
        column-gap: 10px;
    }

    .fs-hand-label,
    .fs-play-heading {
        grid-column: 1;
        grid-row: 1;
    }

    .fs-hand-meta,
    .fs-play-status {
        grid-column: 2;
        grid-row: 1;
        min-width: 0;
        justify-self: end;
        text-align: right;
    }

    .fs-action-content,
    .fs-rankings-button {
        grid-column: 1 / -1;
        grid-row: 2;
    }

    .fs-submitted-card {
        grid-column: 1 / -1;
        grid-row: 2;
    }
}
```

From `@media (max-width: 767px)`, delete the duplicate compact-heading selectors moved above and delete:

```css
.fs-action-content {
    padding-right: 58px;
}
```

Keep the user's `26px` heading/meta/status heights and every unrelated mobile rule unchanged.

- [ ] **Step 3: Re-run focused component tests**

Run:

```powershell
npx.cmd vitest run games/for-sale/frontend/Board.test.js games/for-sale/frontend/model.test.js
```

Expected: all focused tests pass with zero failures.

- [ ] **Step 4: Verify responsive behavior in the existing browser scenario**

At 390px, 768px, and 1023px, verify:

```js
const meta = document.querySelector('.fs-hand-meta');
const heading = document.querySelector('.fs-hand-heading');
const action = document.querySelector('.fs-action-content');
({
  metaRow: getComputedStyle(meta).gridRowStart,
  metaRightDelta: Math.abs(heading.getBoundingClientRect().right - meta.lastElementChild.getBoundingClientRect().right),
  actionPaddingRight: getComputedStyle(action).paddingRight,
  horizontalOverflow: document.documentElement.scrollWidth > document.documentElement.clientWidth,
})
```

Expected: `metaRow === "1"`, `metaRightDelta <= 1`, `actionPaddingRight === "0px"`, and `horizontalOverflow === false`.

At 1024px, verify desktop remains side-by-side and `.fs-hand-meta` reports `gridRowStart === "2"`.

- [ ] **Step 5: Run repository verification**

Run:

```powershell
npm.cmd test
npm.cmd run lint --workspace platform/web
npm.cmd run build
git -c safe.directory=D:/OnlineGames diff --check
```

Expected: full tests, zero-warning frontend lint, production build, and diff check all exit 0. Confirm the browser console has no errors or warnings.

- [ ] **Step 6: Commit only the responsive task files**

Preserve unrelated dirty files and stage only the CSS plus any user-approved existing edits that belong to this For Sale action-area task:

```powershell
git -c safe.directory=D:/OnlineGames add -- games/for-sale/frontend/for-sale.css
git -c safe.directory=D:/OnlineGames commit -m "fix(for-sale): align stacked action headers"
```
