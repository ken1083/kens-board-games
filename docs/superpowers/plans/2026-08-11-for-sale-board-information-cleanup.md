# For Sale Board Information Cleanup Implementation Plan

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:subagent-driven-development (recommended) or superpowers:executing-plans to implement this plan task-by-task. Steps use checkbox (`- [ ]`) syntax for tracking.

**Goal:** Remove redundant For Sale board panels while relocating money totals and phase guidance into the existing Hand and Offer surfaces.

**Architecture:** Keep the current `ForSaleBoard` structure and authoritative state flow. Delete `SaleRecap` and Phase Banner, pass one locally derived guidance string into `OfferArea`, and reuse the existing Hand meta layout and color tokens for Bills and formatted Check total.

**Tech Stack:** React 19, Vite 8, vanilla CSS, Vitest, `react-dom/server`, existing For Sale dev scenarios

## Global Constraints

- Do not change game rules, actions, Socket.IO events, server state, visibility rules, routes, or action-area status messages.
- Do not read the optional development-only `gameState.message` field.
- Preserve the existing desktop, medium, and mobile Hand-header layout.
- Preserve the Offer Area's semantic section, accessible label, phase label, deck count, and cards.
- Add no dependency, abstraction, animation, or breakpoint.
- Use `apply_patch` and preserve UTF-8.

---

### Task 1: Consolidate board information into Hand and Offer

**Files:**
- Modify: `games/for-sale/frontend/Board.test.js:57-169`
- Modify: `games/for-sale/frontend/Board.jsx:108-145, 389-426`
- Modify: `games/for-sale/frontend/for-sale.css:58-108, 166-167, 336-355, 396-406, 752-770`

**Interfaces:**
- Consumes: existing `gameState.phase`, `gameState.currentPlayerIndex`, local `me.bills`, local `me.checks`, and `formatCheckValue(value)`.
- Produces: `OfferArea({ gameState, heading })`, where `heading` is a rendered string; `.fs-hand-value` and `.fs-hand-bills` replace the obsolete count/property class names.

- [ ] **Step 1: Replace obsolete Hand-count tests and add removal/guidance coverage**

In `Board.test.js`, replace the two property/check Hand-count tests with these tests, and add the panel-removal and Offer-guidance tests before the BidStepper tests:

```js
it('shows Bills count and Check total in Hand meta', () => {
    harness.gameState.players[0] = {
        ...harness.gameState.players[0],
        bills: 21,
        properties: [3],
        checks: [2, 8],
    };

    const html = renderToStaticMarkup(createElement(Board, props));
    const handHeading = html.slice(
        html.indexOf('<div class="fs-hand-heading">'),
        html.indexOf('<div class="fs-hand">'),
    );

    expect(handHeading).toContain('class="fs-hand-value fs-hand-bills">21</strong><span class="fs-hand-bills">bills</span>');
    expect(handHeading).toContain('class="fs-hand-value fs-hand-checks">$10,000</strong><span class="fs-hand-checks">checks</span>');
    expect(handHeading).not.toContain('property');
});

it('removes the Phase Banner and Previous Sale section', () => {
    harness.gameState.lastSale = [
        { playerId: 'p1', property: 3, check: 2 },
        { playerId: 'p2', property: 18, check: 8 },
    ];

    const html = renderToStaticMarkup(createElement(Board, props));

    expect(html).not.toContain('fs-phase-banner');
    expect(html).not.toContain('fs-sale-recap');
    expect(html).not.toContain('Previous sale');
});

it('renders contextual phase guidance in the Offer Area', () => {
    const myTurn = renderToStaticMarkup(createElement(Board, props));
    expect(myTurn).toContain('>Your turn to bid</strong>');
    expect(myTurn).not.toContain('>Properties for sale</strong>');

    harness.gameState.currentPlayerIndex = 1;
    const otherTurn = renderToStaticMarkup(createElement(Board, props));
    expect(otherTurn).toContain('>Mira is bidding</strong>');

    harness.gameState = {
        ...harness.gameState,
        phase: PHASES.SELLING,
        currentPlayerIndex: null,
        checksInPlay: [2, 8, 15],
    };
    const selling = renderToStaticMarkup(createElement(Board, props));
    expect(selling).toContain('>Choose a property in secret</strong>');
    expect(selling).not.toContain('>Checks in play</strong>');
    expect(selling).toContain('aria-label="Checks in play"');
});
```

- [ ] **Step 2: Run the focused test and verify RED**

Run:

```powershell
npx.cmd vitest run games/for-sale/frontend/Board.test.js
```

Expected: the new tests fail because the Phase Banner and Previous Sale still render, Hand meta still reports property/check counts, and `OfferArea` still displays `Properties for sale` / `Checks in play` as its main heading. Existing unrelated tests remain passing.

- [ ] **Step 3: Delete redundant JSX and move the remaining information**

Delete the complete `SaleRecap` function and the `<header className="fs-phase-banner">...</header>` block.

Change `OfferArea` to accept and render a contextual heading while retaining its current phase label, deck count, cards, and `aria-label`:

```jsx
function OfferArea({ gameState, heading }) {
    const isBuying = gameState.phase === PHASES.BUYING;
    const values = isBuying ? gameState.propertiesInPlay ?? [] : gameState.checksInPlay ?? [];
    const remaining = isBuying ? gameState.propertyDeckRemaining : gameState.checkDeckRemaining;
    return (
        <section className="fs-offer" aria-label={isBuying ? 'Properties for sale' : 'Checks in play'}>
            <div className="fs-section-heading">
                <span>{isBuying ? 'Buying phase' : 'Selling phase'}</span>
                <strong>{heading}</strong>
                <small>{remaining ?? 0} left in deck</small>
            </div>
            <div className="fs-cards">
                {values.map((value, index) => isBuying
                    ? <PropertyCard key={value} value={value} />
                    : <CheckCard key={`${value}-${index}`} value={value} />)}
            </div>
        </section>
    );
}
```

After `submittedProperty`, derive the two display values from the already-redacted local view:

```js
const checkTotal = (me.checks ?? []).reduce((sum, value) => sum + value, 0);
const offerHeading = gameState.phase === PHASES.BUYING
    ? isMyTurn ? 'Your turn to bid' : `${currentPlayer?.name ?? 'Player'} is bidding`
    : 'Choose a property in secret';
```

Render only the existing Offer Area before the dock:

```jsx
{gameState.phase !== PHASES.GAME_OVER && (
    <OfferArea gameState={gameState} heading={offerHeading} />
)}
```

Replace the Hand meta's property/check counts with Bills and formatted Check total:

```jsx
<div className="fs-hand-meta">
    <strong className="fs-hand-value fs-hand-bills">{me.bills}</strong>
    <span className="fs-hand-bills">{me.bills === 1 ? 'bill' : 'bills'}</span>
    <span className="fs-hand-separator" aria-hidden="true">·</span>
    <strong className="fs-hand-value fs-hand-checks">{formatCheckValue(checkTotal)}</strong>
    <span className="fs-hand-checks">checks</span>
</div>
```

- [ ] **Step 4: Remove dead CSS and preserve the existing Hand colors**

Delete all selectors used only by the removed surfaces:

```css
.fs-phase-banner
.fs-phase-banner>div:first-child
.fs-phase-banner span
.fs-phase-banner strong
.fs-bank-summary
.fs-bank-summary span
.fs-sale-recap
.fs-recap-list
.fs-recap-item
.fs-recap-item strong
```

Remove `.fs-phase-banner` and `.fs-sale-recap` from shared selector groups, leaving the surviving groups equivalent to:

```css
.fs-player,
.fs-offer,
.fs-dock {
    /* retain the existing shared declarations unchanged */
}

.fs-offer {
    padding: 16px;
}

@media (max-width: 767px) {
    .fs-offer,
    .fs-dock {
        padding: 12px;
    }
}
```

Rename the obsolete Hand styling selectors without changing their declarations:

```css
.fs-hand-value {
    font-size: 1.05rem;
    font-weight: 900;
    line-height: 1;
}

.fs-hand-bills {
    color: var(--fs-wood-dark);
}

.fs-hand-checks {
    color: var(--fs-accent);
}
```

- [ ] **Step 5: Run focused GREEN checks**

Run:

```powershell
npx.cmd vitest run games/for-sale/frontend/Board.test.js games/for-sale/frontend/model.test.js
npm.cmd run lint --workspace platform/web
git -c safe.directory=D:/OnlineGames diff --check
```

Expected: all focused tests pass, ESLint exits with zero warnings/errors, and diff check prints no output.

- [ ] **Step 6: Browser-check the existing Buying and Selling scenarios**

Start the existing dev server with `npm.cmd run dev` if one is not already running. Use the browser automation skill to inspect these URLs at `1440x900` and `390x844`:

```text
http://127.0.0.1:<port>/dev/for-sale/buying-turn?mode=view&seat=0
http://127.0.0.1:<port>/dev/for-sale/selling-partial?mode=view&seat=0
```

For Buying, verify:

```text
No .fs-phase-banner or .fs-sale-recap exists.
Offer heading is "Your turn to bid".
Hand meta shows "18 bills" and "$0 checks" in the existing brown/green colors.
Properties, deck count, Hand cards, Bid/Pass controls, and player strip remain visible.
```

For Selling, verify:

```text
No .fs-phase-banner or .fs-sale-recap exists even though the scenario has lastSale data.
Offer heading is "Choose a property in secret".
Hand meta shows "8 bills" and "$0 checks" in the existing brown/green colors.
Checks, deck count, Hand cards, Play Card control, and player strip remain visible.
```

At both widths verify `document.documentElement.scrollWidth <= document.documentElement.clientWidth` and the browser console contains no errors or warnings.

- [ ] **Step 7: Run full verification**

Run:

```powershell
npm.cmd test
npm.cmd run lint --workspace platform/web
npm.cmd run build
git -c safe.directory=D:/OnlineGames diff --check
```

Expected: the full suite passes, lint reports zero warnings/errors, Vite production build succeeds, and diff check prints no output.

- [ ] **Step 8: Commit the implementation**

```powershell
git -c safe.directory=D:/OnlineGames add -- games/for-sale/frontend/Board.jsx games/for-sale/frontend/Board.test.js games/for-sale/frontend/for-sale.css
git -c safe.directory=D:/OnlineGames commit -m "refactor(for-sale): consolidate board information"
```
