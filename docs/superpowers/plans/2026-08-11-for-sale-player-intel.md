# For Sale Player Intel Implementation Plan

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:subagent-driven-development (recommended) or superpowers:executing-plans to implement this plan task-by-task. Steps use checkbox (`- [ ]`) syntax for tracking.

**Goal:** Replace For Sale's individual Player Intel cards with responsive tabletop player rings that keep every active-round bid and phase status visible.

**Architecture:** Keep the work inside the existing `PlayerStrip` and `playerStatus` flow. Derive ring badges and text solely from the already-redacted `gameState.players` view, then replace the horizontal flex card rail with one CSS auto-fit grid; do not add a component abstraction, dependency, event, or backend field.

**Tech Stack:** React 19, Vite 8, vanilla game CSS, Vitest 4, existing For Sale dev scenarios.

## Global Constraints

- Implement only FS-UI-05; Property/Check assets (FS-UI-06) and texture/color polish (FS-UI-07) stay out of scope.
- Preserve React/Vite, routes, rules, Socket.IO behavior, persistence, server authority, and hidden-information redaction.
- Do not expose opponents' Bills, Properties, Checks, or submitted Property values.
- Add no dependency, player avatar, fixed player-count layout, or new responsive breakpoint.
- Use exactly `repeat(auto-fit, minmax(100px, 1fr))`; the browser decides when player rings wrap.
- Preserve player order from `gameState.players`; never reorder around the current actor.
- Keep long names on one horizontally scrollable line inside their own grid cell; do not wrap or allow outward overflow.
- Buying copy is exactly `Passed`, `Bidding · Bid N`, `Bidding`, `Bid N`, or `Waiting` according to the approved precedence.
- `YOU` is a top-left ring pill; Selling `Submitted` is a bottom-right circular check; the local submitted player shows both.
- Current user-owned edits in `Board.jsx`, `Board.test.js`, and `for-sale.css` add highest-bid attribution and empty-hand alignment. Do not revert, stage, or silently fold those edits into this feature. At execution start, inspect `git status`; if they remain uncommitted, isolate feature work from `HEAD` and require an explicit preservation strategy before local merge.
- All file edits use `apply_patch`; preserve UTF-8.

---

### Task 1: Replace Player Intel cards with responsive player rings

**Files:**
- Modify: `games/for-sale/frontend/Board.jsx:64-105`
- Modify: `games/for-sale/frontend/Board.test.js:1-225`
- Modify: `games/for-sale/frontend/for-sale.css:53-150,721-751`
- Modify: `docs/superpowers/specs/2026-08-11-for-sale-ui-follow-up-backlog.md:5-26`

**Interfaces:**
- Consumes: redacted `gameState.players`, `gameState.phase`, `gameState.currentPlayerIndex`, and `gameState.passedSeatIndexes`.
- Produces: unchanged `PlayerStrip({ players, meId, gameState })` API; `.fs-players` auto-grid; `.fs-player-ring`, `.fs-player-you`, `.fs-player-submitted-badge`, `.fs-player-name`, `.fs-player-counts`, and `.fs-player-status` markup hooks.
- Produces: `hasSubmittedProperty(player, isSelf) -> boolean`, shared by status copy and badge rendering.

- [ ] **Step 1: Create an isolated execution workspace and protect existing edits**

Run:

```powershell
git status --short
git diff -- games/for-sale/frontend/Board.jsx games/for-sale/frontend/Board.test.js games/for-sale/frontend/for-sale.css
```

Expected: either a clean tree, or only known user-owned changes. Use `superpowers:using-git-worktrees` before implementation. If the three target files are still dirty, do not stage or copy those edits into the feature branch; record their diff and stop before final local integration unless the user commits them or explicitly authorizes a preservation method.

- [ ] **Step 2: Add a test helper that isolates one player's article**

Add below the test `props` in `games/for-sale/frontend/Board.test.js`:

```js
function playerArticle(html, name) {
    const nameMarkup = `<strong class="fs-player-name">${name}</strong>`;
    const nameIndex = html.indexOf(nameMarkup);
    const start = html.lastIndexOf('<article', nameIndex);
    const end = html.indexOf('</article>', nameIndex);
    return html.slice(start, end);
}
```

This helper reads the existing server-rendered markup; do not add test-only identifiers to production JSX.

- [ ] **Step 3: Write failing Buying ring and bid-visibility coverage**

Add this focused test after `beforeEach`:

```js
it('renders player rings and keeps every active Buying bid visible', () => {
    harness.gameState.players = [
        {
            id: 'p1', name: 'Alexandria Montgomery', seatIndex: 0,
            bills: 18, bid: 3, properties: [8, 24], checks: [],
        },
        { id: 'p2', name: 'Mira', seatIndex: 1, propertyCount: 2, checkCount: 0, bid: 5 },
        { id: 'p3', name: 'Jon', seatIndex: 2, propertyCount: 2, checkCount: 0, bid: 7 },
    ];
    harness.gameState.currentPlayerIndex = 0;
    harness.gameState.highestBid = 7;

    let html = renderToStaticMarkup(createElement(Board, props));
    const self = playerArticle(html, 'Alexandria Montgomery');
    expect(self).toContain('class="fs-player-ring" aria-hidden="true">A</span>');
    expect(self).toContain('class="fs-player-you">YOU</span>');
    expect(self).toContain('class="fs-player-name">Alexandria Montgomery</strong>');
    expect(self).toContain('class="fs-player-status">Bidding · Bid 3</p>');
    expect(playerArticle(html, 'Mira')).toContain('class="fs-player-status">Bid 5</p>');
    expect(playerArticle(html, 'Jon')).toContain('class="fs-player-status">Bid 7</p>');

    harness.gameState.passedSeatIndexes = [1];
    html = renderToStaticMarkup(createElement(Board, props));
    expect(playerArticle(html, 'Mira')).toContain('class="fs-player-status">Passed</p>');
    expect(playerArticle(html, 'Mira')).not.toContain('>Bid 5</p>');
});
```

- [ ] **Step 4: Write failing Selling dual-badge coverage**

Add this test beside the Buying ring test:

```js
it('keeps YOU and Submitted badges on separate ring corners', () => {
    harness.gameState = {
        ...harness.gameState,
        phase: PHASES.SELLING,
        currentPlayerIndex: null,
        checksInPlay: [2, 8, 15],
        players: harness.gameState.players.map((player, index) => {
            if (index === 0) return { ...player, playedProperty: 3 };
            return { ...player, hasPlayedProperty: index === 1 };
        }),
    };

    const html = renderToStaticMarkup(createElement(Board, props));
    const self = playerArticle(html, 'Ken');
    const submittedOpponent = playerArticle(html, 'Mira');
    const choosingOpponent = playerArticle(html, 'Jon');

    expect(self).toContain('is-self');
    expect(self).toContain('is-submitted');
    expect(self).toContain('class="fs-player-you">YOU</span>');
    expect(self).toContain('class="fs-player-submitted-badge" aria-hidden="true">✓</span>');
    expect(self).toContain('class="fs-player-status">Submitted</p>');
    expect(submittedOpponent).toContain('fs-player-submitted-badge');
    expect(choosingOpponent).not.toContain('fs-player-submitted-badge');
    expect(choosingOpponent).toContain('class="fs-player-status">Choosing</p>');
});
```

- [ ] **Step 5: Run the focused test to prove RED**

Run:

```powershell
npx vitest run games/for-sale/frontend/Board.test.js
```

Expected: the two new tests fail because the ring classes, bid-preserving current status, and independent Selling badges do not exist. Existing tests remain green.

- [ ] **Step 6: Implement the approved status derivation and ring markup**

Replace the current Selling submission expression and `PlayerStrip` card markup in `Board.jsx` with the minimum structure below:

```jsx
function hasSubmittedProperty(player, isSelf) {
    return isSelf ? player.playedProperty !== null : Boolean(player.hasPlayedProperty);
}

function playerStatus(player, gameState, isSelf) {
    if (gameState.phase === PHASES.BUYING) {
        if (gameState.passedSeatIndexes?.includes(player.seatIndex)) return 'Passed';
        const bid = player.bid > 0 ? `Bid ${player.bid}` : '';
        if (gameState.currentPlayerIndex === player.seatIndex) {
            return bid ? `Bidding · ${bid}` : 'Bidding';
        }
        return bid || 'Waiting';
    }
    if (gameState.phase === PHASES.SELLING) {
        return hasSubmittedProperty(player, isSelf) ? 'Submitted' : 'Choosing';
    }
    return 'Finished';
}

function PlayerStrip({ players, meId, gameState }) {
    return (
        <section className="fs-players" aria-label="Players">
            {players.map(player => {
                const isSelf = player.id === meId;
                const isCurrent = gameState.phase === PHASES.BUYING
                    && gameState.currentPlayerIndex === player.seatIndex;
                const isPassed = gameState.phase === PHASES.BUYING
                    && gameState.passedSeatIndexes?.includes(player.seatIndex);
                const isSubmitted = gameState.phase === PHASES.SELLING
                    && hasSubmittedProperty(player, isSelf);
                const propertyCount = player.properties?.length ?? player.propertyCount ?? 0;
                const checkCount = player.checks?.length ?? player.checkCount ?? 0;
                const status = playerStatus(player, gameState, isSelf);
                const initial = player.name.trim().charAt(0).toUpperCase() || '?';
                return (
                    <article
                        className={`fs-player${isCurrent ? ' is-current' : ''}${isSelf ? ' is-self' : ''}${isPassed ? ' is-passed' : ''}${isSubmitted ? ' is-submitted' : ''}`}
                        key={player.id}
                    >
                        <div className="fs-player-ring-wrap">
                            <span className="fs-player-ring" aria-hidden="true">{initial}</span>
                            {isSelf && <span className="fs-player-you">YOU</span>}
                            {isSubmitted && (
                                <span className="fs-player-submitted-badge" aria-hidden="true">✓</span>
                            )}
                        </div>
                        <strong className="fs-player-name">{player.name}</strong>
                        <small className="fs-player-counts">
                            <span className="fs-player-counts-full">
                                {propertyCount} {propertyCount === 1 ? 'Property' : 'Properties'} · {checkCount} {checkCount === 1 ? 'Check' : 'Checks'}
                            </span>
                            <span className="fs-player-counts-compact" aria-hidden="true">
                                {propertyCount} P · {checkCount} C
                            </span>
                        </small>
                        <p className="fs-player-status">{status}</p>
                    </article>
                );
            })}
        </section>
    );
}
```

Keep the full count text available to assistive technology. The compact duplicate is `aria-hidden`; do not hide the full copy from screen readers when CSS swaps the visual label.

- [ ] **Step 7: Replace card-rail CSS with the single auto-fit ring grid**

In `for-sale.css`, remove `.fs-player` from the shared card-surface selector and replace the old `.fs-players`, `.fs-player`, `.fs-player-heading`, and related status rules with:

```css
.fs-players {
    display: grid;
    grid-template-columns: repeat(auto-fit, minmax(100px, 1fr));
    gap: 14px 10px;
    padding: 4px 2px;
}

.fs-player {
    min-width: 0;
    display: grid;
    justify-items: center;
    align-content: start;
    padding: 4px;
    text-align: center;
}

.fs-player-ring-wrap {
    position: relative;
    width: 56px;
    height: 56px;
    margin-bottom: 7px;
}

.fs-player-ring {
    width: 100%;
    height: 100%;
    display: grid;
    place-items: center;
    border: 3px solid var(--fs-line);
    border-radius: 50%;
    color: var(--fs-muted);
    background: var(--fs-panel);
    font-size: 1rem;
    font-weight: 900;
}

.fs-player.is-current .fs-player-ring {
    border-color: var(--fs-accent);
    color: var(--fs-accent-dark);
    box-shadow: 0 0 0 4px var(--fs-sage);
}

.fs-player.is-passed .fs-player-ring {
    opacity: 0.55;
}

.fs-player-you,
.fs-player-submitted-badge {
    position: absolute;
    display: grid;
    place-items: center;
    border: 2px solid var(--fs-table);
    color: #f8f4e9;
    background: var(--fs-accent);
    font-weight: 900;
}

.fs-player-you {
    top: -4px;
    left: -14px;
    border-radius: 10px;
    padding: 2px 6px;
    font-size: 0.6rem;
}

.fs-player-submitted-badge {
    right: -5px;
    bottom: -5px;
    width: 22px;
    height: 22px;
    border-radius: 50%;
    font-size: 0.72rem;
}

.fs-player-name {
    width: 100%;
    min-width: 0;
    max-width: 100%;
    overflow-x: auto;
    overflow-y: hidden;
    white-space: nowrap;
    scrollbar-width: thin;
}

.fs-player-counts,
.fs-player-status {
    margin: 3px 0 0;
}

.fs-player-counts {
    color: var(--fs-muted);
}

.fs-player-counts-compact {
    display: none;
}

.fs-player-status {
    color: var(--fs-accent-dark);
    font-size: 0.78rem;
    font-weight: 750;
}
```

At the existing `@media (max-width: 767px)` block, add only the approved label swap:

```css
.fs-player-counts-full {
    position: absolute;
    width: 1px;
    height: 1px;
    padding: 0;
    margin: -1px;
    overflow: hidden;
    clip: rect(0, 0, 0, 0);
    white-space: nowrap;
    border: 0;
}

.fs-player-counts-compact {
    display: inline;
}
```

Do not add a new breakpoint, individual player background, player border, fixed column count, or horizontal overflow to `.fs-players`.

- [ ] **Step 8: Run focused tests to prove GREEN**

Run:

```powershell
npx vitest run games/for-sale/frontend/Board.test.js games/for-sale/frontend/model.test.js
```

Expected: both files pass. If the user-owned current-bid attribution edits were committed before worktree creation, their tests pass too; otherwise they remain outside this feature workspace.

- [ ] **Step 9: Browser-check Buying, Selling, long names, and auto wrapping**

Start the worktree frontend on a free port and ensure the local dev backend is available for `/api/session`. Open:

```text
/dev/for-sale/buying-turn?mode=view&seat=0
/dev/for-sale/selling-partial?mode=view&seat=0
```

Verify at 1440×900 and 390×844:

- Player Intel uses rings with no individual card surface.
- `YOU` sits at ring top-left.
- Buying current actor has a halo and retains `Bidding · Bid N` when `bid > 0`.
- Selling submitted players have a bottom-right check; the local submitted player can show both badges.
- Name, counts, and status follow the approved vertical order.
- No page-level or Player Intel horizontal scrolling appears.
- Console and page errors are empty.

For the six-player stress check, use a temporary ignored browser script to clone the scenario state, append three valid redacted players through `window.__dev.inject('GAME_STATE_UPDATED', state)`, set one name to `Alexandria Montgomery`, and measure:

```js
const players = document.querySelector('.fs-players');
const names = [...players.querySelectorAll('.fs-player-name')];
const rows = new Set([...players.children].map(player => Math.round(player.getBoundingClientRect().top)));
({
    playerCount: players.children.length,
    rowCount: rows.size,
    playersOverflow: players.scrollWidth > players.clientWidth,
    viewportOverflow: document.documentElement.scrollWidth > innerWidth,
    longNameContained: names.find(name => name.textContent === 'Alexandria Montgomery').scrollWidth
        > names.find(name => name.textContent === 'Alexandria Montgomery').clientWidth,
});
```

Expected: `playerCount: 6`; one row on the wide surface; multiple rows on mobile; both overflow flags `false`; `longNameContained: true`. Remove the temporary script and screenshots before commit.

- [ ] **Step 10: Mark FS-UI-05 complete after browser verification**

In `docs/superpowers/specs/2026-08-11-for-sale-ui-follow-up-backlog.md`, change only the FS-UI-05 status:

```markdown
| FS-UI-05 | Replace Player Intel cards with responsive tabletop player rings. | Complete |
```

Leave FS-UI-06 and FS-UI-07 deferred.

- [ ] **Step 11: Run full verification**

Run:

```powershell
npm test
npm run lint --workspace platform/web
npm run build
git diff --check
git status --short
```

Expected: all tests pass; frontend lint has zero warnings/errors; build succeeds; diff check is clean; status contains only the four task files plus any explicitly preserved user-owned changes that remain outside the isolated worktree.

- [ ] **Step 12: Commit only the Player Intel deliverable**

Run:

```powershell
git add games/for-sale/frontend/Board.jsx games/for-sale/frontend/Board.test.js games/for-sale/frontend/for-sale.css docs/superpowers/specs/2026-08-11-for-sale-ui-follow-up-backlog.md
git diff --cached --name-only
git commit -m "feat(for-sale): redesign player intel"
```

Expected staged paths: exactly the four files above. Do not commit `.superpowers/`, browser artifacts, or unrelated user-owned source edits.

---

## Final review gate

After Task 1's task-scoped review is clean, run a final whole-branch review against the merge base. Re-run the full verification commands on the exact reviewed HEAD before offering integration options. Local integration must preserve any main-worktree edits called out in Global Constraints.
