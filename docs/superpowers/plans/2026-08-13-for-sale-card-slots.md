# For Sale Card Slots Implementation Plan

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:subagent-driven-development (recommended) or superpowers:executing-plans to implement this plan task-by-task. Steps use checkbox (`- [ ]`) syntax for tracking.

**Goal:** Simplify the Selling played-card strip to centered player names above independent dashed card slots, with no surrounding panel, heading, or visible empty-state text.

**Architecture:** Keep `SellingPlayStrip` and its redaction logic in `Board.jsx`; change only its presentational markup and the matching For Sale CSS. Preserve the existing section and holder accessible names so an empty visual slot still exposes submission state to assistive technology.

**Tech Stack:** React, Vite, vanilla CSS, Vitest, native browser layout and scrolling.

## Global Constraints

- Preserve server authority, opponent redaction, Socket.IO behavior, routes, actions, animation order, and animation timing.
- Do not add dependencies or new component abstractions.
- Preserve unrelated dirty-worktree changes, including the current 600 ms resolution-motion edits.
- Keep `SellingPlayStrip({ players, meId, resolutionAwards, activePlayerId })` and its current position between the offer board and hand/action dock.
- Player-name overflow scrolls inside the name only; the holder grid does not become a second horizontal scroller.

---

### Task 1: Simplify the played-card holders

**Files:**
- Modify: `games/for-sale/frontend/Board.jsx:163`
- Modify: `games/for-sale/frontend/for-sale.css:66`
- Test: `games/for-sale/frontend/Board.test.js:334`

**Interfaces:**
- Consumes: existing `SellingPlayStrip({ players, meId, resolutionAwards = null, activePlayerId = null })` props and redacted player view fields.
- Produces: unchanged `SellingPlayStrip` API with `.fs-played-player` labels and `.fs-played-slot` card containers.

- [ ] **Step 1: Write failing markup and CSS tests**

Extend `renders the selling played strip with redaction-safe labels and stable ids` after its existing redaction assertions:

```js
expect(html).not.toContain('class="fs-played-heading"');
expect(html).not.toContain('>Waiting<');
expect(html).toContain('class="fs-played-slot"></div>');
```

Add one focused CSS contract test near the existing For Sale style assertions:

```js
it('styles played property borders on slots only and scrolls long names', () => {
    expect(propertyCardStyles).toMatch(/\.fs-played-slot\s*\{[^}]*border: 1px dashed var\(--fs-line\);/s);
    expect(propertyCardStyles).toMatch(/\.fs-player-name,\s*\.fs-played-player\s*\{[^}]*overflow-x: auto;[^}]*text-align: center;/s);

    const holderRule = propertyCardStyles.match(/\.fs-played-holder\s*\{([^}]*)\}/)?.[1] ?? '';
    expect(holderRule).not.toContain('border:');
    expect(holderRule).not.toContain('background:');
});
```

- [ ] **Step 2: Run the focused test and verify RED**

Run:

```powershell
npx.cmd vitest run games/for-sale/frontend/Board.test.js
```

Expected: FAIL because the heading and `Waiting` text still render, no `.fs-played-slot` exists, and the dashed border still belongs to `.fs-played-holder`.

- [ ] **Step 3: Implement the minimal markup change**

In `SellingPlayStrip`, remove the heading and render a slot wrapper for every player:

```jsx
<section className="fs-played" aria-label="Properties played">
    <div className="fs-played-holders">
        {players.map(player => {
            const property = resolved.get(player.id) ?? (player.id === meId ? player.playedProperty : null);
            const submitted = property !== null || (player.id !== meId && player.hasPlayedProperty);
            const active = player.id === activePlayerId;
            const holderLabel = property !== null
                ? `${player.name} played Property ${property}`
                : submitted
                    ? `${player.name} submitted a hidden property`
                    : `${player.name} has not submitted a property`;

            return (
                <article
                    className={`fs-played-holder${active ? ' is-resolving' : ''}`}
                    key={player.id}
                    aria-label={holderLabel}
                >
                    <span className="fs-played-player">{player.name}</span>
                    <div className="fs-played-slot">
                        {property !== null ? <PropertyCard value={property} />
                            : submitted ? <PropertyCard hidden />
                                : null}
                    </div>
                </article>
            );
        })}
    </div>
</section>
```

- [ ] **Step 4: Implement the minimal CSS change**

Remove `.fs-played` from the shared panel selector and the mobile shared-padding selector. Delete `.fs-played` panel styling, `.fs-played-heading`, and `.fs-played-empty` rules.

Share the established player-name scrolling contract:

```css
.fs-player-name,
.fs-played-player {
    min-width: 0;
    max-width: 100%;
    overflow-x: auto;
    overflow-y: hidden;
    white-space: nowrap;
    scrollbar-width: thin;
    text-align: center;
}
```

Keep the holder structural only, and move the slot visuals to a new element:

```css
.fs-played-holder {
    min-width: 0;
    display: grid;
    justify-items: center;
    gap: 8px;
}

.fs-played-slot {
    width: min(100%, 84px);
    aspect-ratio: 5 / 7;
    padding: 2px;
    display: grid;
    place-items: center;
    border: 1px dashed var(--fs-line);
    border-radius: 14px;
}

.fs-played-slot > .fs-property,
.fs-played-slot > .fs-check {
    width: 100%;
}
```

At the existing mobile breakpoint, replace the holder-child sizing selector with:

```css
.fs-played-slot {
    width: min(100%, 72px);
}
```

Keep `.fs-played-holder.is-resolving .fs-property` unchanged so sale-resolution emphasis still works.

- [ ] **Step 5: Run focused tests and verify GREEN**

Run:

```powershell
npx.cmd vitest run games/for-sale/frontend/Board.test.js games/for-sale/frontend/resolution-motion.test.js
```

Expected: PASS with no warnings.

- [ ] **Step 6: Run repository verification**

Run:

```powershell
npm.cmd test
npm.cmd run lint --workspace platform/web
npm.cmd run build
```

Expected: every command exits 0 and lint emits no warnings.

- [ ] **Step 7: Verify the existing browser scenario**

Open:

```text
http://127.0.0.1:5173/dev/for-sale/resolution-motion?mode=view&seat=0
```

Use `window.__dev.seek(22)` then `window.__dev.step()`.

Verify at desktop and 390 px width:

- No heading, outer panel background, outer border, or visible `Waiting` text.
- Each centered player name sits above a separate dashed slot.
- A long player name scrolls inside its own label without widening the slot.
- Hidden opponent cards remain card backs before resolution.
- Resolved property faces appear in their slots and the active property still enlarges.
- No horizontal page overflow is introduced.

- [ ] **Step 8: Commit only the card-slot files**

Inspect staged paths, then commit only these three files without disturbing unrelated work:

```powershell
git -c safe.directory=D:/OnlineGames add games/for-sale/frontend/Board.jsx games/for-sale/frontend/Board.test.js games/for-sale/frontend/for-sale.css
git -c safe.directory=D:/OnlineGames commit -m "refactor(for-sale): simplify played card slots"
```

## Plan Self-Review

- Spec coverage: outer surface, heading, slot-only border, empty visual state, name scrolling, redaction, resolution emphasis, responsive verification, and accessibility are all covered by Task 1.
- Placeholder scan: no TBD, TODO, deferred behavior, or undefined interface remains.
- Type consistency: `SellingPlayStrip`, `resolutionAwards`, `activePlayerId`, `.fs-played-player`, and `.fs-played-slot` are used consistently across markup, CSS, and tests.
