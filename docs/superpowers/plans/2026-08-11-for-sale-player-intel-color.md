# For Sale Player Intel Color Implementation Plan

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:subagent-driven-development (recommended) or superpowers:executing-plans to implement this plan task-by-task. Steps use checkbox (`- [ ]`) syntax for tracking.

**Goal:** Apply the approved B sage tabletop palette to the existing For Sale player intel and make Property/Check counts visibly heavier without changing the component's form.

**Architecture:** Keep `PlayerStrip` and its current semantic markup unchanged. Add player-intel-specific color tokens beside the existing For Sale CSS variables, then use those tokens for rings, initials, names, counts, statuses, current-player emphasis, and existing badges. The only typography change is `font-weight: 650` on `.fs-player-counts`.

**Tech Stack:** React, Vite, vanilla CSS, Vitest, existing dev scenarios/browser verification.

## Global Constraints

- Preserve current ring geometry, player order, spacing, labels, counts/status markup, responsive behavior, accessibility attributes, game rules, and server state.
- Do not redesign the main board or Check card form.
- Use the approved B palette from `docs/superpowers/specs/2026-08-11-for-sale-player-intel-color-design.md`.
- Keep count font size and compact mobile text; only set `.fs-player-counts` to `font-weight: 650`.
- Do not stage or overwrite existing preview PNGs or unrelated dirty files.

---

### Task 1: Add the player-intel regression contract

**Files:**

- Modify `games/for-sale/frontend/Board.test.js`
- Read `games/for-sale/frontend/for-sale.css`

**Interfaces:** The test consumes the existing `propertyCardStyles` fixture/string and should fail until the approved player-intel tokens and weight exist.

**Step 1: Write the failing test**

Add one focused test beside the existing CSS contract tests:

```js
it('uses the approved sage player-intel palette and heavier counts', () => {
    expect(propertyCardStyles).toContain('--fs-player-ring: #7f9a83;');
    expect(propertyCardStyles).toContain('--fs-player-ring-ink: #365947;');
    expect(propertyCardStyles).toContain('--fs-player-name: #2b352f;');
    expect(propertyCardStyles).toContain('--fs-player-counts: #617063;');
    expect(propertyCardStyles).toContain('--fs-player-status: #365947;');
    expect(propertyCardStyles).toContain('--fs-player-active: #244a3a;');
    expect(propertyCardStyles).toContain('--fs-player-active-glow: rgb(36 74 58 / 0.2);');
    expect(propertyCardStyles).toContain('--fs-player-badge: #365947;');
    expect(propertyCardStyles).toContain('font-weight: 650;');
});
```

**Step 2: Run the focused test and confirm it fails**

```text
npx vitest run games/for-sale/frontend/Board.test.js -t "approved sage player-intel"
```

Expected result: fail because the new player-intel variables and `650` weight are not yet present.

---

### Task 2: Apply the approved colors without changing form

**Files:**

- Modify `games/for-sale/frontend/for-sale.css`
- Do not modify `games/for-sale/frontend/Board.jsx`

**Step 1: Add the minimal player-intel tokens to `.fs-shell`**

```css
--fs-player-ring: #7f9a83;
--fs-player-ring-ink: #365947;
--fs-player-name: #2b352f;
--fs-player-counts: #617063;
--fs-player-status: #365947;
--fs-player-active: #244a3a;
--fs-player-active-glow: rgb(36 74 58 / 0.2);
--fs-player-badge: #365947;
```

**Step 2: Route only existing player-intel selectors through those tokens**

Update the existing declarations while preserving their dimensions, layout, font sizes, and responsive rules:

```css
.fs-player-ring {
    border-color: var(--fs-player-ring);
    color: var(--fs-player-ring-ink);
}

.fs-player.is-current .fs-player-ring {
    border-color: var(--fs-player-active);
    box-shadow: 0 0 0 4px var(--fs-player-active-glow);
}

.fs-player-you,
.fs-player-submitted {
    background: var(--fs-player-badge);
}

.fs-player-name {
    color: var(--fs-player-name);
}

.fs-player-counts {
    color: var(--fs-player-counts);
    font-weight: 650;
}

.fs-player-status {
    color: var(--fs-player-status);
}

.fs-player.is-current .fs-player-name,
.fs-player.is-current .fs-player-status {
    color: var(--fs-player-active);
}
```

**Step 3: Run the focused test**

```text
npx vitest run games/for-sale/frontend/Board.test.js -t "approved sage player-intel"
```

Expected result: pass.

---

### Task 3: Verify scope and real player-intel states

**Files:** Verify the changed CSS/test and the unchanged `Board.jsx`; do not add unrelated production files.

**Step 1: Run focused and game tests plus frontend lint**

```text
npx vitest run games/for-sale
npm run lint --workspace platform/web
```

Expected result: all For Sale tests pass and lint completes with zero warnings.

**Step 2: Run the production build**

```text
npm run build
```

Expected result: the Vite build completes successfully.

**Step 3: Verify the existing browser scenarios at desktop and mobile widths**

Use the existing local dev setup and inspect:

```text
http://localhost:5173/dev/for-sale/buying-turn?mode=view&seat=0
http://localhost:5173/dev/for-sale/selling-partial?mode=view&seat=0
```

Check that:

- ring size, positions, player order, and alignment are unchanged;
- count text is heavier but remains secondary to names/status;
- active ring/status use the darker sage treatment;
- YOU/submitted markers retain their existing shape and readable contrast;
- compact mobile counts still appear at mobile widths;
- there is no horizontal overflow;
- main board, property cards, Check card, and controls are unchanged.

**Step 4: Inspect the final scope**

```text
git diff --check
git diff -- games/for-sale/frontend/Board.jsx games/for-sale/frontend/for-sale.css games/for-sale/frontend/Board.test.js
```

Expected result: only `for-sale.css` and the focused test change; no `Board.jsx`, backend, shared contract, Check form, or socket changes.

**Step 5: Commit only the implementation files**

```text
git add games/for-sale/frontend/for-sale.css games/for-sale/frontend/Board.test.js
git commit -m "fix(for-sale): improve player intel contrast"
```

Do not stage preview PNGs, other plans/specs, or unrelated worktree files.
