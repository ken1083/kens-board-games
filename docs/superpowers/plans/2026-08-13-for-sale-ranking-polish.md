# For Sale ranking polish Implementation Plan

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:subagent-driven-development (recommended) or superpowers:executing-plans to implement this plan task-by-task. Steps use checkbox (`- [ ]`) syntax for tracking.

**Goal:** Replace the final-ranking close text with the existing X icon, rename and reuse the shared money formatter for all monetary values, and center every ranking column except Player.

**Architecture:** Keep the existing `RankingModal` in `Board.jsx` and the existing `for-sale.css` table rules. Reuse the installed `lucide-react` icon and rename the existing `formatCheckValue()` helper to `formatMoney()` so its shared purpose is explicit; no new component, dependency, route, or state is needed.

**Tech Stack:** React + Vite, JSX, vanilla CSS, Lucide React, Vitest.

## Global Constraints

- Preserve React/Vite, routes, game rules, Socket.IO behavior, server authority, hidden-information redaction, and the existing For Sale theme.
- Preserve unrelated dirty-worktree changes in `Board.jsx` and `for-sale.css`.
- Use `formatMoney()` for the `$0` / `$15,000` display convention.
- Keep the close control semantic, keyboard-focusable, and at least 44px tall.
- Add no dependency or abstraction.

---

### Task 1: Add the ranking regression assertions

**Files:**
- Modify: `games/for-sale/frontend/Board.test.js:296-330`

**Interfaces:**
- Consumes: the existing `Board` server-rendered test harness and `propertyCardStyles` CSS fixture.
- Produces: assertions that fail until the X icon and centered ranking columns exist.

- [ ] **Step 1: Update the stale existing heading expectation**

In the existing `opens an authoritative ranking dialog at Game Over` test, change the final assertion from:

```js
expect(html).toContain('Total Points');
```

to:

```js
expect(html).toContain('>Total<');
```

This matches the already-present working-tree change in `Board.jsx` and does not alter the requested UI behavior.

- [ ] **Step 2: Add failing assertions for the requested ranking presentation**

In the same test after `const html = ...`, add:

```js
const closeButton = html.match(/<button[^>]*aria-label="Close rankings"[\s\S]*?<\/button>/)?.[0] ?? '';
expect(closeButton).toContain('lucide-x');
expect(closeButton).not.toContain('>Close<');
expect(html).toContain('$6,000');
expect(html).toContain('$58,000');
expect(html).toContain('class="fs-ranking-center">Rank</th>');
expect(html).toContain('class="fs-ranking-center">Checks</th>');
expect(html).toContain('class="fs-ranking-center">Bills</th>');
expect(html).toContain('class="fs-ranking-center">Total</th>');
expect(propertyCardStyles).toMatch(/\.fs-ranking-center\s*\{[^}]*text-align:\s*center;/);
```

The current implementation should fail because it still renders `Close` and has no `.fs-ranking-center` classes/rule.

- [ ] **Step 3: Run the focused test and verify the failure is feature-related**

Run:

```powershell
npm.cmd test -- games/for-sale/frontend/Board.test.js
```

Expected: the For Sale Board test fails on the missing `lucide-x` and/or centered-column assertions, not on a module-resolution or syntax error.

---

### Task 2: Rename the shared money formatter

**Files:**
- Modify: `games/for-sale/frontend/model.js:14-16`
- Modify: `games/for-sale/frontend/Board.jsx:11,61,311,591`
- Modify: `games/for-sale/frontend/model.test.js:2,16-18`

**Interfaces:**
- Consumes: all four existing `formatCheckValue()` call sites found by repository search.
- Produces: `formatMoney(value)` with the same output and no remaining `formatCheckValue` references.

- [ ] **Step 1: Add the failing rename assertion**

In `games/for-sale/frontend/model.test.js`, change the import and calls to `formatMoney` while leaving the expected strings unchanged:

```js
import { formatMoney, getBidLimits, getPropertyTier, withRanks } from './model.js';

expect(formatMoney(0)).toBe('$0');
expect(formatMoney(15)).toBe('$15,000');
expect(formatMoney(52)).toBe('$52,000');
```

- [ ] **Step 2: Run the focused model test and verify the rename fails**

Run:

```powershell
npm.cmd test -- games/for-sale/frontend/model.test.js
```

Expected: failure because `formatMoney` is not exported yet.

- [ ] **Step 3: Rename the production export and every Board caller**

Rename only the function/export and imports/calls:

```js
export function formatMoney(value) {
    return value === 0 ? '$0' : `$${value.toLocaleString('en-US')},000`;
}
```

Keep behavior unchanged for Check cards, hand totals, and ranking Checks until the ranking cells are updated in the next task.

- [ ] **Step 4: Run the focused model test and verify it passes**

Run:

```powershell
npm.cmd test -- games/for-sale/frontend/model.test.js
```

Expected: all model tests pass with no warnings.

---

### Task 3: Implement the minimal ranking UI change

**Files:**
- Modify: `games/for-sale/frontend/Board.jsx:1,286-315`
- Modify: `games/for-sale/frontend/for-sale.css:950-1000`

**Interfaces:**
- Consumes: `X` from the installed `lucide-react` package and `formatMoney()` from `./model.js`.
- Produces: an accessible icon-only close control, consistent monetary labels, and explicit center-alignment hooks for the four numeric columns.

- [ ] **Step 1: Import and render the existing X icon**

Change the import to include `X`:

```jsx
import { X } from 'lucide-react';
```

Replace the visible `Close` text while preserving the button label and handler:

```jsx
<button type="button" autoFocus onClick={onClose} aria-label="Close rankings">
    <X size={20} aria-hidden="true" />
</button>
```

- [ ] **Step 2: Reuse the existing money formatter**

Keep the Checks cell as-is and replace the hardcoded Bills/Total strings with:

```jsx
<td>{formatMoney(row.bills)}</td>
<td><strong>{formatMoney(row.total)}</strong></td>
```

This preserves `$0` handling and adds locale grouping when values need it.

- [ ] **Step 3: Mark the non-Player columns for alignment**

Add `className="fs-ranking-center"` to the Rank, Checks, Bills, and Total header cells and their corresponding body cells. Leave the Player header and row header without that class so the existing table-level `text-align: left` keeps them left-aligned.

- [ ] **Step 4: Add the smallest CSS rule for the icon and columns**

Inside the existing `.fs-ranking header button` rule, add:

```css
display: grid;
place-items: center;
```

Add this adjacent to the existing ranking table rules:

```css
.fs-ranking-center {
    text-align: center;
}
```

- [ ] **Step 5: Run the focused test and verify it passes**

Run:

```powershell
npm.cmd test -- games/for-sale/frontend/Board.test.js
```

Expected: all tests in `Board.test.js` pass with no warnings.

---

### Task 4: Verify the repository and browser scenario

**Files:**
- Inspect only: `games/for-sale/frontend/devScenarios.js`, `DEV_SCENARIOS.md`, and the final diff.

**Interfaces:**
- Consumes: the completed ranking modal and the existing `for-sale/game-over` dev scenario.
- Produces: fresh test, lint, build, and browser evidence without changing gameplay behavior.

- [ ] **Step 1: Run the full test suite**

Run:

```powershell
npm.cmd test
```

Expected: Vitest exits with code 0 and reports no failed tests.

- [ ] **Step 2: Run frontend lint**

Run:

```powershell
npm.cmd run lint --workspace platform/web
```

Expected: exit code 0 with zero warnings and zero errors.

- [ ] **Step 3: Run the production build**

Run:

```powershell
npm.cmd run build
```

Expected: exit code 0.

- [ ] **Step 4: Verify the existing game-over browser scenario**

Use the repository's dev scenario for For Sale game-over rankings. Confirm the dialog shows an X icon with the `Close rankings` accessible label, Checks/Bills/Total values with dollar/thousand formatting, Rank/Checks/Bills/Total centered, and Player left-aligned. If the scenario cannot be launched or inspected, report that verification gap explicitly.

- [ ] **Step 5: Review the final diff and working-tree scope**

Run:

```powershell
git -c safe.directory=D:/OnlineGames diff --check
git -c safe.directory=D:/OnlineGames status --short
```

Expected: no whitespace errors; only the requested Board/test/CSS changes remain unstaged alongside the already-existing user edits, with the committed design and plan docs tracked separately.
