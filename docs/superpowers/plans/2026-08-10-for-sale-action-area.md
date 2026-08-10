# For Sale Action Area Implementation Plan

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:subagent-driven-development (recommended) or superpowers:executing-plans to implement this plan task-by-task. Steps use checkbox (`- [ ]`) syntax for tracking.

**Goal:** Make the For Sale action dock a stable Hand/Play layout with semantic hand counts, five-part bid selection, persistent off-turn controls, and a three-row mobile buying layout.

**Architecture:** Keep the existing `ForSaleBoard`, `BuyingControls`, and CSS dock; do not add components, dependencies, or shared contracts. Render one Buying control tree for both active and waiting turns, drive its disabled/status state through props, and use the existing CSS Grid layout for all responsive behavior.

**Tech Stack:** React 19, Vite, native CSS Grid, Vitest, server-rendered React test markup.

## Global Constraints

- The server remains authoritative; this work changes presentation and local bid selection only.
- Desktop Hand/Play remains `7fr 3fr`.
- Mobile buying has three rows below `Your play`: selector, Bid/Pass, status.
- Ten property cards remain visible without horizontal hand scrolling.
- Pending and off-turn buying controls stay visible and use native `disabled` behavior.
- Reuse the existing wood, sage, paper, and line color variables; add no dependency or abstraction.
- Preserve unrelated dirty-worktree changes.

## File Structure

- Modify `games/for-sale/frontend/Board.jsx`: bid selector buttons, stable buying controls, aligned section headings, count markup, and waiting copy.
- Modify `games/for-sale/frontend/for-sale.css`: semantic count styling, Play heading alignment, five-column selector, and responsive three-row layout.
- Modify `games/for-sale/frontend/Board.test.js`: focused behavior and render-state checks.
- No new production file is needed.

---

### Task 1: Stable buying controls and semantic headings

**Files:**
- Modify: `games/for-sale/frontend/Board.jsx:151-203, 419-485`
- Test: `games/for-sale/frontend/Board.test.js`

**Interfaces:**
- Consumes: `getBidLimits(gameState, me)` returning `{ min: number, max: number }`.
- Produces: named export `BidStepper({ value, min, max, disabled, onChange })`; `BuyingControls` receives `waitingFor: string | null` in addition to its current props.

- [ ] **Step 1: Add focused failing tests**

Import the selector for direct event-prop testing:

```js
import Board, { BidStepper } from './Board.jsx';
```

Add one check for limit actions:

```js
it('jumps the bid selector to the legal minimum and maximum', () => {
    const changes = [];
    const stepper = BidStepper({
        value: 6,
        min: 4,
        max: 18,
        disabled: false,
        onChange: value => changes.push(value),
    });
    const buttons = stepper.props.children.filter(child => child.type === 'button');

    buttons[0].props.onClick();
    buttons.at(-1).props.onClick();

    expect(changes).toEqual([4, 18]);
});
```

Add one off-turn render check:

```js
it('keeps disabled buying controls visible while waiting', () => {
    harness.gameState.currentPlayerIndex = 1;
    harness.gameState.players[0] = {
        ...harness.gameState.players[0],
        properties: [3],
        checks: [2, 8],
    };

    const html = renderToStaticMarkup(createElement(Board, props));

    expect(html).toContain('aria-label="Minimum bid"');
    expect(html).toContain('aria-label="Maximum bid"');
    expect(html).toContain('>Bid<');
    expect(html).toContain('>Pass<');
    expect(html.match(/disabled=""/g)).toHaveLength(7);
    expect(html).toContain('Waiting for Mira');
    expect(html).toContain('Your hand');
    expect(html).toContain('fs-hand-properties');
    expect(html).toContain('fs-hand-checks');
});
```

- [ ] **Step 2: Run the focused test to verify RED**

Run:

```powershell
npx.cmd vitest run games/for-sale/frontend/Board.test.js
```

Expected: the named export is missing and the new selector/waiting markup is absent.

- [ ] **Step 3: Add MIN/MAX and one stable Buying control tree**

Export `BidStepper` and place symmetric limit buttons around the existing decrement/output/increment controls:

```jsx
export function BidStepper({ value, min, max, disabled, onChange }) {
    return (
        <div className="fs-stepper" aria-label="Bid amount">
            <button
                type="button"
                className="fs-stepper-limit"
                aria-label="Minimum bid"
                disabled={disabled || value <= min}
                onClick={() => onChange(min)}
            >
                MIN
            </button>
            <button
                type="button"
                aria-label="Decrease bid"
                disabled={disabled || value <= min}
                onClick={() => onChange(value - 1)}
            >
                −
            </button>
            <output aria-live="polite">{value}</output>
            <button
                type="button"
                aria-label="Increase bid"
                disabled={disabled || value >= max}
                onClick={() => onChange(value + 1)}
            >
                +
            </button>
            <button
                type="button"
                className="fs-stepper-limit"
                aria-label="Maximum bid"
                disabled={disabled || value >= max}
                onClick={() => onChange(max)}
            >
                MAX
            </button>
        </div>
    );
}
```

Remove the nested `Your bid` label from `BuyingControls`, pass `waitingFor`, and keep status priority deterministic:

```jsx
function BuyingControls({ bidAmount, limits, disabled, pending, waitingFor, onChange, onBid, onPass }) {
    // existing canBid calculation
    return (
        <div className="fs-action-content">
            <BidStepper
                value={bidAmount}
                min={limits.min}
                max={limits.max}
                disabled={disabled}
                onChange={onChange}
            />
            <div className="fs-action-buttons">{/* existing Bid and Pass buttons */}</div>
            <p className="fs-action-status" aria-live="polite">
                {pending ? 'Waiting for server…' : waitingFor ? `Waiting for ${waitingFor}…`
                    : limits.max < limits.min
                        ? 'You cannot raise this bid. Pass to take the lowest property.'
                        : `Valid bid: ${limits.min} to ${limits.max}`}
            </p>
        </div>
    );
}
```

Render `BuyingControls` for every buying turn instead of replacing it with `.fs-waiting`:

```jsx
{gameState.phase === PHASES.BUYING && (
    <BuyingControls
        bidAmount={bidAmount}
        limits={bidLimits}
        disabled={pending || !isMyTurn}
        pending={pending}
        waitingFor={isMyTurn ? null : currentPlayer?.name ?? 'the current bidder'}
        onChange={setBidAmount}
        onBid={() => sendAction(ACTIONS.BID, { amount: bidAmount })}
        onPass={() => sendAction(ACTIONS.PASS)}
    />
)}
```

- [ ] **Step 4: Replace the Hand heading and add the Play heading**

Use semantic spans in the Hand section and pluralize inline:

```jsx
<div className="fs-hand-summary">
    <span className="fs-hand-label">Your hand</span>
    <span className="fs-hand-separator" aria-hidden="true">·</span>
    <strong className="fs-hand-count fs-hand-properties">{me.properties?.length ?? 0}</strong>
    <span className="fs-hand-properties">{(me.properties?.length ?? 0) === 1 ? 'property' : 'properties'}</span>
    <span className="fs-hand-separator" aria-hidden="true">·</span>
    <strong className="fs-hand-count fs-hand-checks">{me.checks?.length ?? 0}</strong>
    <span className="fs-hand-checks">{(me.checks?.length ?? 0) === 1 ? 'check' : 'checks'}</span>
</div>
```

Keep the submitted-card block beside that summary and add this first child inside `.fs-controls`:

```jsx
<div className="fs-play-heading">Your play</div>
```

- [ ] **Step 5: Run the focused test to verify GREEN**

Run:

```powershell
npx.cmd vitest run games/for-sale/frontend/Board.test.js games/for-sale/frontend/model.test.js
```

Expected: all For Sale frontend tests pass.

- [ ] **Step 6: Commit the functional markup**

```powershell
git add -- games/for-sale/frontend/Board.jsx games/for-sale/frontend/Board.test.js
git commit -m "feat(for-sale): stabilize action controls"
```

---

### Task 2: Responsive action-area styling

**Files:**
- Modify: `games/for-sale/frontend/for-sale.css:77-94, 358-492, 636-721`

**Interfaces:**
- Consumes: `.fs-hand-summary`, `.fs-hand-label`, `.fs-hand-count`, `.fs-hand-properties`, `.fs-hand-checks`, `.fs-hand-separator`, `.fs-play-heading`, and `.fs-stepper-limit` from Task 1.
- Produces: desktop aligned section headings, symmetric five-column selector, and mobile three-row Play layout.

- [ ] **Step 1: Separate generic heading typography from Hand count typography**

Remove `.fs-hand-heading > div:first-child` from the generic grid-heading selector and replace `.fs-hand-heading span` in the generic uppercase selector with `.fs-hand-label, .fs-play-heading`.

Add:

```css
.fs-hand-heading,
.fs-play-heading {
    min-height: 36px;
}

.fs-hand-summary {
    display: flex;
    align-items: baseline;
    flex-wrap: wrap;
    gap: 4px 6px;
}

.fs-hand-separator { color: var(--fs-line); }
.fs-hand-count { font-size: 1.05rem; font-weight: 900; line-height: 1; }
.fs-hand-properties { color: var(--fs-wood-dark); }
.fs-hand-checks { color: var(--fs-accent); }

.fs-play-heading {
    display: flex;
    align-items: center;
    color: var(--fs-muted);
    font-size: 0.72rem;
    font-weight: 700;
    letter-spacing: 0.08em;
    text-transform: uppercase;
}
```

- [ ] **Step 2: Make Play controls one stable vertical grid**

Use one column at every width so the selector, actions, and status are the three buying rows:

```css
.fs-action-content {
    display: grid;
    grid-template-columns: 1fr;
    align-items: center;
    gap: 10px;
}

.fs-action-status,
.fs-selling-action .fs-action-status {
    grid-column: 1;
}
```

Delete the now-redundant desktop one-column overrides and the mobile first-child flex rule. Preserve the existing mobile right padding used to leave room for the GameHub control.

- [ ] **Step 3: Style the symmetric five-part selector**

Replace the three-column definition with:

```css
.fs-stepper {
    display: grid;
    grid-template-columns: 44px 42px minmax(56px, 1fr) 42px 44px;
    border: 1px solid var(--fs-line);
    border-radius: 10px;
    overflow: hidden;
}

.fs-stepper-limit {
    font-size: 0.68rem;
    letter-spacing: 0.04em;
}

.fs-stepper button + button {
    border-left: 1px solid var(--fs-line);
}
```

Keep the existing output centering, disabled styles, focus-visible outline, and button dividers.

- [ ] **Step 4: Align the desktop Play heading with the Hand heading**

Change the desktop `.fs-controls` grid to reserve a heading row and center only its action content:

```css
.fs-controls {
    grid-column: 2;
    grid-row: 1 / span 2;
    align-self: stretch;
    display: grid;
    grid-template-rows: auto 1fr;
    border-top: 0;
    border-left: 1px solid rgb(139 101 68 / 0.25);
    padding-top: 0;
    padding-left: 18px;
}

.fs-controls > :not(.fs-play-heading) {
    align-self: center;
}
```

- [ ] **Step 5: Run focused verification**

Run:

```powershell
npx.cmd vitest run games/for-sale/frontend/Board.test.js games/for-sale/frontend/model.test.js
npm.cmd run lint --workspace platform/web
```

Expected: tests pass and lint exits with zero warnings.

- [ ] **Step 6: Browser-check the existing dev scenario**

Run the existing dev server and inspect:

```text
/dev/for-sale/buying-turn?mode=view&seat=0
/dev/for-sale/selling-partial?mode=view&seat=0
```

At 1440px, verify Hand/Play remains 70/30, headings align, amount is centered, and all five selector controls fit. At 390px, inject or clone ten hand cards and verify five-by-two cards without horizontal scrolling and three Play rows. Inject an off-turn buying state and verify all controls remain visible, disabled, with `Waiting for Mira…` at the bottom.

- [ ] **Step 7: Commit the styling**

```powershell
git add -- games/for-sale/frontend/for-sale.css
git commit -m "style(for-sale): refine action area"
```

---

### Task 3: Full verification and customization handoff

**Files:**
- Verify only; no source file is required.

**Interfaces:**
- Consumes: the complete Task 1 and Task 2 implementation.
- Produces: test/build evidence and a user-facing manual customization map.

- [ ] **Step 1: Run repository verification**

```powershell
npm.cmd test
npm.cmd run lint --workspace platform/web
npm.cmd run build
```

Expected: all tests pass, lint reports zero warnings, and Vite production build exits successfully.

- [ ] **Step 2: Check repository scope**

```powershell
git diff --check HEAD~2..HEAD
git status --short
```

Expected: no whitespace errors; only the user's pre-existing unrelated dirty files remain outside the committed change.

- [ ] **Step 3: Provide the requested customization guide**

In the final handoff, link to the relevant lines and explain:

- `Board.jsx`: where Hand counts, Play heading, MIN/MAX, waiting text, and control disabled state are rendered.
- `for-sale.css`: `grid-template-columns` controls Hand/Play width and selector segment widths; `gap`/`padding` control spacing; `min-height` controls row/button height; `font-size`/`font-weight` control count emphasis; `color` variables control wood/sage semantics; media queries control desktop/mobile layout.
- Include one concrete example, such as changing desktop Hand/Play from `7fr 3fr` to `3fr 1fr`, and warn that the Play column still needs enough width for the five-part selector.
