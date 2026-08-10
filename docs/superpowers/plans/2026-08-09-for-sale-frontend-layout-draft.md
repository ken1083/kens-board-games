# For Sale Frontend Layout Draft Implementation Plan

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:subagent-driven-development (recommended) or superpowers:executing-plans to implement this plan task-by-task. Steps use checkbox (`- [ ]`) syntax for tracking.

**Goal:** Update the standalone For Sale HTML draft to demonstrate the approved light tabletop layout for buying and selling on computer and mobile.

**Architecture:** Keep the prototype self-contained in the existing HTML file: semantic markup for both phase views, CSS for responsive layout and state styling, and a small inline script for preview toggles and direct-action states. It remains a visual interaction draft with no React, Socket.IO, game-rule, or asset dependency.

**Tech Stack:** HTML, CSS, and browser-native JavaScript only.

## Global Constraints

- Modify only `games/for-sale/layout-draft.html`.
- Keep the light beige and wooden physical-tabletop direction.
- Preserve the computer/mobile preview toggle and add a buying/selling phase toggle.
- Buying shows `- / amount / +`, `Bid`, and `Pass`; selling replaces those actions with one `Play Card` button.
- Actions submit on the first click; there is no confirmation step or modal.
- Pending actions disable the relevant buttons.
- On mobile, the hand scrolls horizontally and the action area remains at the bottom.
- Defer final illustrations, textures, animation polish, typography tuning, and exact color tuning.
- Do not add dependencies, connect Socket.IO, or implement game rules.
- Before editing frontend code, invoke `frontend-change-workflow`; if it is unavailable, report that fact and perform the repository-required lint and browser verification directly.
- Preserve unrelated dirty-worktree changes.

---

### Task 1: Add buying and selling prototype states

**Files:**
- Modify: `games/for-sale/layout-draft.html`
- Test: browser verification of `games/for-sale/layout-draft.html`

**Interfaces:**
- Consumes: existing `#preview`, `[data-viewport]`, `.players`, `.table`, `.hand`, and `.action-panel` draft structure.
- Produces: `[data-phase]` controls, `[data-phase-view]` sections, `[data-property]` selectable cards, `[data-bid-step]` controls, and direct-action buttons using native `disabled` state.

- [ ] **Step 1: Record the current baseline**

Run:

```powershell
git -c safe.directory=D:/OnlineGames status --short
Get-Content -Raw games/for-sale/layout-draft.html
```

Expected: the existing untracked draft is present; `.codegraph/daemon.pid` and `.playwright-mcp/` remain untouched.

- [ ] **Step 2: Add phase-specific semantic markup and minimal state styles**

Use `apply_patch` to:

- Add `Buying` and `Selling` buttons beside the viewport toggle, each with `data-phase` and `aria-pressed`.
- Give buying and selling content wrappers `data-phase-view="buying"` and `data-phase-view="selling"`.
- Keep the shared player row and table shell; change only the offer, hand labels, and action controls between phase views.
- In the selling view, show checks in the central offer and static submitted card backs on opponents so hidden submissions are understandable without simulating a server.
- Add the native bid stepper and buttons:

```html
<div class="bid-stepper" aria-label="Bid amount">
    <button type="button" data-bid-step="-1" aria-label="Decrease bid">−</button>
    <output id="bid-amount">7</output>
    <button type="button" data-bid-step="1" aria-label="Increase bid">+</button>
</div>
<button type="button" class="action primary" data-action="bid">Bid</button>
<button type="button" class="action" data-action="pass">Pass</button>
```

- Add selling cards with `data-property`, `aria-pressed="false"`, and one initially disabled button:

```html
<button type="button" class="card" data-property="24" aria-pressed="false">24</button>
<button type="button" class="action primary" data-action="play" disabled>Play Card</button>
```

- Style selected cards with a small upward translation and outline.
- Style disabled action buttons clearly without changing the approved palette.
- Keep mobile opponents and hand horizontally scrollable; keep the action panel at the bottom of the mobile grid.

Expected: both phase layouts exist in the same file, but only the selected phase is visible.

- [ ] **Step 3: Add the minimum browser-native interaction script**

Extend the existing script with these state transitions:

```js
const phaseButtons = document.querySelectorAll('[data-phase]');
const phaseViews = document.querySelectorAll('[data-phase-view]');
const propertyCards = document.querySelectorAll('[data-property]');
const bidAmount = document.querySelector('#bid-amount');
const playButton = document.querySelector('[data-action="play"]');

function setPhase(phase) {
    phaseButtons.forEach(button => {
        button.setAttribute('aria-pressed', button.dataset.phase === phase);
    });
    phaseViews.forEach(view => {
        view.hidden = view.dataset.phaseView !== phase;
    });
}

phaseButtons.forEach(button => {
    button.addEventListener('click', () => setPhase(button.dataset.phase));
});

document.querySelectorAll('[data-bid-step]').forEach(button => {
    button.addEventListener('click', () => {
        const next = Number(bidAmount.value) + Number(button.dataset.bidStep);
        bidAmount.value = Math.min(10, Math.max(7, next));
    });
});

propertyCards.forEach(card => {
    card.addEventListener('click', () => {
        propertyCards.forEach(candidate => {
            candidate.setAttribute('aria-pressed', candidate === card);
        });
        playButton.disabled = false;
    });
});

document.querySelectorAll('[data-action]').forEach(button => {
    button.addEventListener('click', () => {
        const related = button.dataset.action === 'play'
            ? [playButton]
            : document.querySelectorAll('[data-action="bid"], [data-action="pass"]');
        related.forEach(candidate => { candidate.disabled = true; });
    });
});
```

Keep the current viewport-switching behavior. Switching phases may reset the prototype's pending state; do not build a fake server or timeout.

Expected: bid values remain between 7 and 10, selecting one property enables `Play Card`, and clicking a player action immediately disables its related controls.

- [ ] **Step 4: Run static checks**

Run:

```powershell
node -e "const fs=require('fs');const html=fs.readFileSync('games/for-sale/layout-draft.html','utf8');const match=html.match(/<script>([\s\S]*?)<\/script>/);if(!match)throw new Error('script missing');new Function(match[1]);console.log('inline script parses')"
npm run lint --workspace platform/web
```

Expected: the inline script parses and frontend lint exits with zero warnings.

- [ ] **Step 5: Verify the draft in a browser**

Use the browser workflow to open the standalone draft and check:

1. Computer + Buying: table, players, bid stepper, `Bid`, and `Pass` are visible.
2. Bid stepper: `−` cannot go below 7 and `+` cannot go above 10.
3. Direct buying action: clicking `Bid` disables both `Bid` and `Pass` without a confirmation UI.
4. Computer + Selling: checks replace properties in the central offer and `Play Card` replaces the buying buttons.
5. Property selection: clicking property 24 raises/outlines it and enables `Play Card`.
6. Direct selling action: clicking `Play Card` disables it while property 24 remains visible and selected.
7. Mobile + both phases: no horizontal page overflow; opponents and hand scroll horizontally; the action panel remains at the bottom.

Expected: every check passes at both viewport modes. Capture a screenshot for each phase if the browser workflow supports it.

- [ ] **Step 6: Review the final scope and commit only the draft**

Run:

```powershell
git -c safe.directory=D:/OnlineGames status --short
git -c safe.directory=D:/OnlineGames add -- games/for-sale/layout-draft.html
git -c safe.directory=D:/OnlineGames diff --cached --check
git -c safe.directory=D:/OnlineGames diff --cached -- games/for-sale/layout-draft.html
git -c safe.directory=D:/OnlineGames commit -m "feat: draft For Sale phase interactions"
```

Expected: only `games/for-sale/layout-draft.html` is included in the commit; unrelated dirty files remain unchanged.
