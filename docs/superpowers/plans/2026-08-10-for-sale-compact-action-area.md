# For Sale Compact Action Area Implementation Plan

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:subagent-driven-development (recommended) or superpowers:executing-plans to implement this plan task-by-task. Steps use checkbox (`- [ ]`) syntax for tracking.

**Goal:** Compact the For Sale Hand/Play headers, simplify the bid stepper, keep Selling controls stable after submission, and make Hand cards enter from the left across screen sizes.

**Architecture:** Keep the existing `Board.jsx` component boundary and expose title/meta/status as direct semantic elements that CSS can arrange differently by breakpoint. Use the existing CSS Grid layout; change Hand tracks from `auto-fit` to `auto-fill`, render checks after properties during Selling, and remove only the MIN/MAX controls and their CSS.

**Tech Stack:** React 19, native CSS Grid, Vitest, `react-dom/server`, Vite dev scenarios.

## Global Constraints

- Preserve the user's current desktop Hand/Play ratio exactly as `minmax(0, 3fr) minmax(0, 1fr)`.
- Desktop title and meta/status are separate rows; at `max-width: 767px`, each title shares one compact row with its meta/status.
- Bid/Pass stay `1fr 1fr` at every viewport; Play Card remains one full-width column.
- After Selling submission, show only `Property <N> submitted` in Play status and keep Play Card visible but disabled.
- Hand uses `auto-fill`; Selling renders properties first and checks second, without pinning checks to every row's far-right edge.
- Keep `aria-live="polite"`, native buttons, focus-visible styles, action payloads, socket events, shared contracts, server rules, and redaction unchanged.
- Add no dependencies or speculative abstractions. Use `apply_patch` and do not rewrite or wholesale-format `for-sale.css`.
- Preserve all unrelated dirty-worktree changes; stage only files named by the active task.

---

### Task 1: Compact headers, controls, and Hand flow

**Files:**
- Modify: `games/for-sale/frontend/Board.jsx:151-245,434-490`
- Modify: `games/for-sale/frontend/Board.test.js:69-120`
- Modify: `games/for-sale/frontend/for-sale.css:202-213,363-535,661-755`

**Interfaces:**
- Consumes: `BidStepper({ value, min, max, disabled, onChange })`, existing redacted `me.properties`, `me.checks`, and `me.playedProperty`, `PHASES`, bid limits, pending state, and selected property.
- Produces: a two-button `BidStepper`; direct `.fs-hand-label`, `.fs-hand-meta`, `.fs-play-heading`, and `.fs-play-status` elements; Selling Hand checks after properties; persistent disabled Play Card after submission.

- [ ] **Step 1: Replace old selector/status assertions with failing behavior tests**

Update the existing BidStepper and waiting tests, then add submitted-Selling coverage:

```js
it('steps the bid down and up without MIN or MAX controls', () => {
    const changes = [];
    const stepper = BidStepper({
        value: 6,
        min: 4,
        max: 18,
        disabled: false,
        onChange: value => changes.push(value),
    });
    const buttons = stepper.props.children.filter(child => child.type === 'button');

    expect(buttons.map(button => button.props['aria-label']))
        .toEqual(['Decrease bid', 'Increase bid']);
    buttons[0].props.onClick();
    buttons[1].props.onClick();
    expect(changes).toEqual([5, 7]);
});

it('keeps four disabled buying controls visible while waiting', () => {
    harness.gameState.currentPlayerIndex = 1;
    const html = renderToStaticMarkup(createElement(Board, props));

    expect(html).not.toContain('Minimum bid');
    expect(html).not.toContain('Maximum bid');
    expect(html).toContain('aria-label="Decrease bid"');
    expect(html).toContain('aria-label="Increase bid"');
    expect(html).toContain('>Bid<');
    expect(html).toContain('>Pass<');
    expect(html.match(/disabled=""/g)).toHaveLength(4);
    expect(html).toContain('class="fs-play-status"');
    expect(html).toContain('Waiting for Mira');
});

it('keeps submitted Selling controls visible and renders checks after properties', () => {
    harness.gameState = {
        ...harness.gameState,
        phase: PHASES.SELLING,
        currentPlayerIndex: null,
        checksInPlay: [3, 10, 15],
        players: harness.gameState.players.map((player, index) => index === 0
            ? { ...player, properties: [3, 18], checks: [2, 8], playedProperty: 30 }
            : { ...player, hasPlayedProperty: true }),
    };
    const html = renderToStaticMarkup(createElement(Board, props));

    expect(html).toContain('Property 30 submitted');
    expect(html).not.toContain('Waiting for the other players.');
    expect(html).toMatch(/disabled="">Play Card<\/button>/);
    expect(html.match(/class="fs-check"/g)).toHaveLength(5);
    expect(html.indexOf('class="fs-hand-properties"'))
        .toBeLessThan(html.indexOf('class="fs-hand-checks"'));
});
```

- [ ] **Step 2: Run the focused tests and verify RED**

Run:

```powershell
npx.cmd vitest run games/for-sale/frontend/Board.test.js
```

Expected: failures show MIN/MAX still render, six controls are disabled off-turn, submitted Selling removes Play Card, and Hand does not render earned checks.

- [ ] **Step 3: Implement the minimal JSX behavior**

Reduce `BidStepper` to the three visual segments while retaining its boundary guards:

```jsx
<div className="fs-stepper" aria-label="Bid amount">
    <button type="button" aria-label="Decrease bid"
        disabled={disabled || value <= min}
        onClick={() => onChange(value - 1)}>-</button>
    <output aria-live="polite">{value}</output>
    <button type="button" aria-label="Increase bid"
        disabled={disabled || value >= max}
        onClick={() => onChange(value + 1)}>+</button>
</div>
```

Make each phase control return its status and action content as fragment siblings. For Selling, remove the submitted early return:

```jsx
const status = submitted !== null
    ? `Property ${submitted} submitted`
    : pending ? 'Waiting for server...'
        : selectedProperty === null ? 'Select one property.'
            : `Property ${selectedProperty} selected.`;

return (
    <>
        <p className="fs-play-status" aria-live="polite">{status}</p>
        <div className="fs-action-content fs-selling-action">
            <button
                type="button"
                className="fs-action fs-action-primary"
                disabled={disabled || submitted !== null || selectedProperty === null}
                onClick={onPlay}
            >
                Play Card
            </button>
        </div>
    </>
);
```

Give Hand title and counts separate elements, retain the submitted-property indicator, and append checks only in Selling:

```jsx
<span className="fs-hand-label">Your hand</span>
<div className="fs-hand-meta">
    <strong className="fs-hand-count fs-hand-properties">{me.properties?.length ?? 0}</strong>
    <span className="fs-hand-properties"> properties</span>
    <span className="fs-hand-separator" aria-hidden="true"> · </span>
    <strong className="fs-hand-count fs-hand-checks">{me.checks?.length ?? 0}</strong>
    <span className="fs-hand-checks"> checks</span>
</div>
```

Use the existing singular/plural expressions instead of hard-coding the plural labels from the abbreviated snippet. After the property map:

```jsx
{gameState.phase === PHASES.SELLING && (me.checks ?? []).map((check, index) => (
    <CheckCard key={`${check}-${index}`} value={check} />
))}
```

- [ ] **Step 4: Implement the minimal responsive CSS**

Change Hand flow and size both card types:

```css
.fs-hand {
    grid-template-columns: repeat(auto-fill, minmax(56px, 1fr));
}

.fs-hand > .fs-property,
.fs-hand > .fs-check {
    width: min(100%, 116px);
    justify-self: center;
}
```

Keep Hand and Play title/meta/status as independent rows in the base and desktop layouts:

```css
.fs-hand-heading {
    display: grid;
    grid-template-columns: minmax(0, 1fr) auto;
    grid-template-rows: auto auto;
    align-items: center;
    column-gap: 16px;
}

.fs-hand-label {
    grid-column: 1;
    grid-row: 1;
}

.fs-hand-meta {
    grid-column: 1;
    grid-row: 2;
    display: flex;
    align-items: baseline;
    flex-wrap: wrap;
    gap: 4px 6px;
}

.fs-submitted-card {
    grid-column: 2;
    grid-row: 1 / span 2;
}

.fs-controls {
    display: grid;
    grid-template-columns: minmax(0, 1fr);
    grid-template-rows: auto auto 1fr;
}

.fs-play-heading {
    grid-row: 1;
}

.fs-play-status {
    grid-row: 2;
}

.fs-action-content,
.fs-rankings-button {
    grid-row: 3;
}
```

Update the stepper and remove `.fs-stepper-limit`:

```css
.fs-stepper {
    grid-template-columns: 1fr 2fr 1fr;
}
```

Do not change the existing all-screen action-button rule:

```css
.fs-action-buttons {
    grid-template-columns: 1fr 1fr;
}
```

At `max-width: 767px`, arrange each header as a compact row and keep controls below it:

```css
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
```

Preserve the user's `3fr 1fr` desktop rule and the existing mobile `58px` action-content right padding.

- [ ] **Step 5: Run focused tests and frontend lint**

Run:

```powershell
npx.cmd vitest run games/for-sale/frontend/Board.test.js games/for-sale/frontend/model.test.js
npm.cmd run lint --workspace platform/web
git -c safe.directory=D:/OnlineGames diff --check -- games/for-sale/frontend/Board.jsx games/for-sale/frontend/Board.test.js games/for-sale/frontend/for-sale.css
```

Expected: focused tests pass, lint exits with zero warnings, and diff check reports no whitespace errors.

- [ ] **Step 6: Verify responsive behavior in existing dev scenarios**

Run `npm.cmd run dev`, then inspect:

- `http://127.0.0.1:<port>/dev/for-sale/buying-turn?mode=view&seat=0`
- `http://127.0.0.1:<port>/dev/for-sale/selling-partial?mode=view&seat=0`

Check 1440x900, 1024x768, and 390x844. Expected:

- 1440/1024: title and meta/status occupy separate aligned rows; the `3fr 1fr` split remains; the three-part stepper stays within Play.
- 390: each title shares one row with right-aligned meta/status; the action area stays below; Bid/Pass widths are equal.
- Buying off-turn: decrement, increment, Bid, and Pass remain visible and disabled.
- Selling: checks follow properties in Hand; submitted Play Card remains visible and disabled; status contains only `Property <N> submitted`.
- Hand cards start in the first retained `auto-fill` track and wrap without horizontal scrolling.
- Browser console contains no UI runtime errors.

- [ ] **Step 7: Commit the implementation files only**

```powershell
git add -- games/for-sale/frontend/Board.jsx games/for-sale/frontend/Board.test.js games/for-sale/frontend/for-sale.css
git commit -m "refactor(for-sale): compact the action area"
```

---

### Task 2: Full verification

**Files:**
- Verify only; no source file is required.

**Interfaces:**
- Consumes: the complete Task 1 implementation.
- Produces: final test, lint, build, browser, and scope evidence.

- [ ] **Step 1: Run repository verification**

```powershell
npm.cmd test
npm.cmd run lint --workspace platform/web
npm.cmd run build
```

Expected: all tests pass, frontend lint reports zero warnings, and the Vite production build succeeds.

- [ ] **Step 2: Confirm scope and preserved user changes**

```powershell
git -c safe.directory=D:/OnlineGames diff --check HEAD~1..HEAD
git -c safe.directory=D:/OnlineGames show --stat --oneline HEAD
git -c safe.directory=D:/OnlineGames status --short
```

Expected: the implementation commit contains only `Board.jsx`, `Board.test.js`, and `for-sale.css`; unrelated pre-existing dirty files remain untouched.

- [ ] **Step 3: Record final evidence**

Report exact test counts, lint/build exit status, checked viewport sizes, and any known visual limitation. Do not add a report file to the repository.
