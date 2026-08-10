# For Sale Offer Area Layout Implementation Plan

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:subagent-driven-development (recommended) or superpowers:executing-plans to implement this plan task-by-task. Steps use checkbox (`- [ ]`) syntax for tracking.

**Goal:** Keep Offer Area information at the top, center its cards, and show the current highest bid at the bottom during Buying.

**Architecture:** Extend the existing `OfferArea` component with one conditional, authoritative-state-derived footer. Use the existing CSS surface as a three-row grid and native safe alignment so fitting card groups center while overflowing groups remain reachable from the left.

**Tech Stack:** React 19, Vite 8, vanilla game CSS, Vitest 4

## Global Constraints

- Preserve game rules, server authority, hidden-information handling, Socket.IO events, routes, actions, action controls, and the current game theme.
- Do not add dependencies, client-owned bid state, animations, or breakpoints.
- Render the bid footer only during Buying; Selling must not reserve visible footer content.
- Keep horizontal card scrolling when the cards exceed the available width.
- Do not redesign Player Intel, card assets, backgrounds, ornaments, textures, or colors.
- Verify desktop and mobile Buying and Selling through the existing For Sale dev scenarios.
- Preserve the user-owned unstaged `.fs-player-heading { overflow-y: auto; }` change in the main worktree; do not stage or commit it with this task.

---

### Task 1: Build the three-region Offer Area

**Files:**
- Modify: `games/for-sale/frontend/Board.jsx:108-127`
- Modify: `games/for-sale/frontend/Board.test.js:91-110`
- Modify: `games/for-sale/frontend/for-sale.css:137-170, 628-631`

**Interfaces:**
- Consumes: `OfferArea({ gameState, heading })`, `gameState.phase`, and the player-visible authoritative `gameState.highestBid` number.
- Produces: the existing `.fs-section-heading` top row, the existing `.fs-cards` middle row, and a conditional `<p className="fs-current-bid" aria-live="polite">` Buying footer.

- [ ] **Step 1: Write the failing component test**

Add this test after the contextual phase-guidance test in `games/for-sale/frontend/Board.test.js`:

```js
it('shows the current bid below the Buying offer and omits it during Selling', () => {
    let html = renderToStaticMarkup(createElement(Board, props));
    expect(html).toContain('class="fs-current-bid" aria-live="polite">No bids yet</p>');

    harness.gameState.highestBid = 1;
    html = renderToStaticMarkup(createElement(Board, props));
    expect(html).toContain('Current highest bid · 1 bill');

    harness.gameState.highestBid = 5;
    html = renderToStaticMarkup(createElement(Board, props));
    expect(html).toContain('Current highest bid · 5 bills');

    harness.gameState = {
        ...harness.gameState,
        phase: PHASES.SELLING,
        currentPlayerIndex: null,
        checksInPlay: [2, 8, 15],
    };
    html = renderToStaticMarkup(createElement(Board, props));
    expect(html).not.toContain('fs-current-bid');
});
```

- [ ] **Step 2: Run the focused test to verify RED**

Run:

```powershell
npx.cmd vitest run games/for-sale/frontend/Board.test.js
```

Expected: FAIL because `fs-current-bid`, `No bids yet`, and the current-bid copy do not exist.

- [ ] **Step 3: Render the minimal authoritative bid footer**

In `OfferArea`, derive the visible value from the existing state and append the footer after `.fs-cards`:

```jsx
const highestBid = gameState.highestBid ?? 0;
```

```jsx
{isBuying && (
    <p className="fs-current-bid" aria-live="polite">
        {highestBid === 0
            ? 'No bids yet'
            : `Current highest bid · ${highestBid} ${highestBid === 1 ? 'bill' : 'bills'}`}
    </p>
)}
```

Do not introduce another component or local state; the server update already re-renders `OfferArea` with the new value.

- [ ] **Step 4: Convert the Offer Area to the approved three-row layout**

Update the base styles in `games/for-sale/frontend/for-sale.css`:

```css
.fs-offer {
    padding: 16px;
    display: grid;
    grid-template-rows: auto minmax(0, 1fr) auto;
}

.fs-cards {
    display: flex;
    align-items: center;
    align-self: center;
    justify-content: safe center;
    gap: 12px;
    overflow-x: auto;
    padding: 10px 4px 14px;
    scrollbar-width: thin;
}

.fs-current-bid {
    margin: 0;
    color: var(--fs-muted);
    font-size: 0.82rem;
    font-weight: 700;
    font-variant-numeric: tabular-nums;
    text-align: center;
}
```

Delete the desktop-only rule that currently centers the whole surface:

```css
.fs-offer {
    display: grid;
    align-content: center;
}
```

Do not change `.fs-section-heading`; as the first grid child, it now remains at the top.

- [ ] **Step 5: Run the focused test to verify GREEN**

Run:

```powershell
npx.cmd vitest run games/for-sale/frontend/Board.test.js games/for-sale/frontend/model.test.js
```

Expected: both files pass, including the new zero/singular/plural/Selling assertions.

- [ ] **Step 6: Run repository verification**

Run:

```powershell
npm.cmd test
npm.cmd run lint --workspace platform/web
npm.cmd run build
git -c safe.directory=D:/OnlineGames diff --check
```

Expected: all tests pass; frontend lint has zero warnings/errors; the production build and diff check exit `0`.

- [ ] **Step 7: Verify the existing browser scenarios**

Use `games/for-sale/frontend/devScenarios.js` and inspect `buying-turn` and `selling-partial` at `1440x900` and `390x844`:

- Buying heading/deck information remains at the Offer Area top.
- Buying cards are centered horizontally and vertically when they fit.
- Buying footer is centered below the cards and shows `Current highest bid · 5 bills` in `buying-turn`.
- Selling heading/deck information remains at the top, cards are centered, and no bid footer is rendered.
- At narrow widths, overflowing cards start at the left and remain horizontally scrollable; the viewport itself does not overflow.
- Browser console has no new runtime errors or warnings.

- [ ] **Step 8: Commit the implementation**

```powershell
git add games/for-sale/frontend/Board.jsx games/for-sale/frontend/Board.test.js games/for-sale/frontend/for-sale.css
git commit -m "feat(for-sale): structure offer information"
```
