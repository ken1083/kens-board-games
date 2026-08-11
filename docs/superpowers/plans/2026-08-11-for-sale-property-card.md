# For Sale Property Card Implementation Plan

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:subagent-driven-development (recommended) or superpowers:executing-plans to implement this plan task-by-task. Steps use checkbox (`- [ ]`) syntax for tracking.

**Goal:** Replace the floating white Property-number badge with the approved Printed-deed card footer while preserving all existing game behavior.

**Architecture:** Keep `PropertyCard` as the single renderer used by the board, hand, and submitted-card views. Add one semantic wrapper around the existing illustration, then use native CSS Grid to divide every face-up card into a 78% illustration row and a 22% number footer. No new component, asset, dependency, backend behavior, or responsive breakpoint is needed.

**Tech Stack:** React 19, Vite 8, vanilla game CSS, Vitest 4, existing For Sale dev scenarios.

## Global Constraints

- Implement only the approved Property-card work. Check-card redesign remains deferred.
- Preserve the card's existing `5 / 7` aspect ratio and use exact `78fr 22fr` face rows.
- The footer is a real layout row, never an overlay on the illustration.
- The footer contains only the centered number: no `PROPERTY` label, currency symbol, or rank.
- Use warm cream paper, a double top rule, tabular figures, and a symmetrical low-contrast CSS ornament. Hide the ornament on the tiny submitted card while keeping its footer and number.
- Keep the existing low/mid/high Property artwork selection and the current card back unchanged.
- Preserve selection, hover, focus-visible, disabled, click, `aria-label`, and `aria-pressed` behavior.
- Preserve the user's unrelated uncommitted honey-background work in `games/for-sale/frontend/for-sale.css` and `games/for-sale/frontend/assets/wood-grain-honey.svg`. Do not stage, revert, or fold it into this feature commit.
- Use `apply_patch` and preserve UTF-8.
- Do not change backend rules, shared contracts, events, routes, dependencies, theme tokens, or breakpoints.

---

### Task 1: Implement and verify the Printed-deed Property card

**Files:**

- Modify: `games/for-sale/frontend/Board.jsx`
- Modify: `games/for-sale/frontend/Board.test.js`
- Modify: `games/for-sale/frontend/for-sale.css`
- Modify: `docs/superpowers/specs/2026-08-11-for-sale-ui-follow-up-backlog.md`

- [ ] **Step 1: Isolate the task and confirm the starting state**

Use `superpowers:using-git-worktrees` to create a clean feature worktree from `HEAD`. Record the main checkout's dirty state first:

```powershell
git -c safe.directory=D:/OnlineGames status --short
```

Expected unrelated user work:

```text
 M games/for-sale/frontend/for-sale.css
?? games/for-sale/frontend/assets/wood-grain-honey.svg
```

Do not copy either change into the feature worktree. Before final integration, inspect both diffs and preserve the user's version alongside the Property-card patch.

- [ ] **Step 2: Add one focused failing structure test**

In `games/for-sale/frontend/Board.test.js`, render the existing buying board and verify each visible offer card separates its art and value into sibling rows:

```js
it('renders property art and value in separate printed-deed rows', () => {
    const html = renderToStaticMarkup(createElement(Board, props));

    for (const value of [3, 18, 30]) {
        expect(html).toMatch(new RegExp(
            `aria-label="Property ${value}"><span class="fs-property-art"><img[^>]+></span>`
            + `<strong class="fs-property-value">${value}</strong></div>`,
        ));
    }
});
```

Adjust only the `<img>` closing fragment if the installed React serializer emits `<img/>`; keep the assertion scoped to the public card markup and do not export `PropertyCard` or add test IDs.

- [ ] **Step 3: Run the focused test and confirm RED**

```powershell
npx.cmd vitest run games/for-sale/frontend/Board.test.js
```

Expected: the new test fails because `.fs-property-art` does not exist. Existing tests remain green.

- [ ] **Step 4: Add the minimum illustration-row markup**

In `PropertyCard` within `games/for-sale/frontend/Board.jsx`, replace only `content`:

```jsx
const content = (
    <>
        <span className="fs-property-art">
            <img src={PROPERTY_ART[getPropertyTier(value)]} alt="" draggable="false" />
        </span>
        <strong className="fs-property-value">{value}</strong>
    </>
);
```

Leave the hidden-card branch and both static/button return paths unchanged.

- [ ] **Step 5: Convert the card face to the approved two-row CSS**

In `games/for-sale/frontend/for-sale.css`, make `.fs-property` a grid, replace the full-card image rule with an art-wrapper rule, and replace the floating value badge:

```css
.fs-property {
    display: grid;
    grid-template-rows: 78fr 22fr;
}

.fs-property-art {
    min-height: 0;
    overflow: hidden;
}

.fs-property-art img {
    width: 100%;
    height: 100%;
    display: block;
    object-fit: cover;
}

.fs-property-value {
    position: relative;
    display: grid;
    place-items: center;
    min-width: 0;
    padding: 0 24%;
    border-top: 4px double rgb(111 75 39 / 58%);
    color: #563719;
    background: linear-gradient(180deg, #fff9e9, #ead5aa);
    font-size: clamp(1rem, 2.2vw, 1.45rem);
    font-variant-numeric: tabular-nums;
    line-height: 1;
    text-align: center;
}

.fs-property-value::before,
.fs-property-value::after {
    position: absolute;
    top: 50%;
    color: rgb(111 75 39 / 42%);
    content: "\25C6";
    font-size: 0.38em;
    transform: translateY(-50%);
}

.fs-property-value::before {
    left: 10%;
}

.fs-property-value::after {
    right: 10%;
}
```

Delete the old absolute badge declarations (`right`, `bottom`, white translucent fill, rounded badge, and badge border). Keep existing shared card sizing/border/shadow rules and interactive state rules.

Replace the submitted-card value override with only the small-card adaptations:

```css
.fs-submitted-card .fs-property-value {
    padding: 0;
    font-size: 0.7rem;
}

.fs-submitted-card .fs-property-value::before,
.fs-submitted-card .fs-property-value::after {
    content: none;
}
```

Do not change `.fs-property-back`; its background continues to cover the grid without face content.

- [ ] **Step 6: Run focused tests and confirm GREEN**

```powershell
npx.cmd vitest run games/for-sale/frontend/Board.test.js games/for-sale/frontend/model.test.js
```

Expected: all focused For Sale tests pass.

- [ ] **Step 7: Verify the real layouts in the browser**

Start the existing frontend dev server and inspect:

```text
/dev/for-sale/buying-turn?mode=view&seat=0
/dev/for-sale/selling-partial?mode=view&seat=0
```

Check both `1440 x 900` and `390 x 844`:

- Offer cards and hand cards keep a 5:7 silhouette and visibly use 78/22 rows.
- Values `3`, `18`, and `30` are centered, readable, and never touch the ornament.
- The selling view uses the same face structure.
- A submitted 48px card keeps the number footer but has no ornament.
- Selected, disabled, hover, and keyboard focus-visible states remain clear.
- No page or hand overflow and no browser-console errors.

Use the existing dev injector to check the maximum three-player hand without adding a scenario:

```js
window.__dev.inject('GAME_STATE_UPDATED', {
    ...window.__dev.state,
    self: {
        ...window.__dev.state.self,
        properties: [1, 4, 7, 10, 13, 16, 19, 22, 25, 30],
    },
});
```

If the injector exposes the current state under a different existing property, inspect `window.__dev` and use that property; do not add production code for browser verification.

- [ ] **Step 8: Update the follow-up backlog narrowly**

In `docs/superpowers/specs/2026-08-11-for-sale-ui-follow-up-backlog.md`, replace the combined asset item with:

```md
| FS-UI-06a | Redesign Property cards with the approved Printed-deed value footer. | Complete |
| FS-UI-06b | Redesign Check-card assets after their direction is approved. | Deferred: direction not yet approved |
```

Update any batching note that still treats Property and Check assets as one undecided task. Do not alter Player Intel or general visual-polish entries.

- [ ] **Step 9: Run the repository verification gate**

```powershell
npm.cmd test
npm.cmd run lint --workspace platform/web
npm.cmd run build
git -c safe.directory=D:/OnlineGames diff --check
git -c safe.directory=D:/OnlineGames status --short
```

Expected: tests pass, lint has zero warnings, build succeeds, diff check is clean, and only the four task files are modified in the isolated worktree.

- [ ] **Step 10: Review scope and commit exactly the task files**

Inspect the diff, verify the user-owned honey-background changes are absent, then stage exactly:

```powershell
git -c safe.directory=D:/OnlineGames add games/for-sale/frontend/Board.jsx games/for-sale/frontend/Board.test.js games/for-sale/frontend/for-sale.css docs/superpowers/specs/2026-08-11-for-sale-ui-follow-up-backlog.md
git -c safe.directory=D:/OnlineGames commit -m "feat(for-sale): redesign property cards"
```

Before integrating into the main checkout, compare the feature CSS hunk with the user's uncommitted honey-background CSS and combine them without discarding or staging the user's work.
