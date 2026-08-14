# Treasure Hunt Setup Feedback and Player-Name Scrolling Implementation Plan

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:subagent-driven-development (recommended) or superpowers:executing-plans to implement this plan task-by-task. Steps use checkbox (`- [ ]`) syntax for tracking.

**Goal:** Make setup selection and confirmation clearer while keeping every Player Intel name on one horizontally scrollable line.

**Architecture:** Keep the existing Treasure Hunt components and add only presentation logic derived from the already-redacted `gameState`. `Cell` owns setup-selection styling, `PlayerAction` derives the selected letter from the current board for copy only, and `PlayerIntel` reuses a Treasure Hunt-scoped CSS overflow class modeled on main's For Sale UI.

**Tech Stack:** React, Vite, Tailwind CSS, scoped CSS, Vitest.

## Global Constraints

- Modify Treasure Hunt in-game frontend UI only.
- Preserve the React/Vite/Tailwind stack, 11×11 board, `[r,c]` coordinates, game rules, Socket.IO behavior, server authority, routes, redaction, and action payloads.
- Do not modify backend, engine, shared contracts, lobby, GameMenu, or room UI.
- Setup confirmation must continue emitting `CLIENT_EVENTS.GAME_ACTION` with `{ type: 'CONFIRM_SETUP_SELECTION', payload: {} }`.
- The selected letter is presentation-only and must come from `gameState.board[r][c]`.
- Long player names remain on one line and scroll horizontally; they do not wrap or truncate.
- Use `apply_patch`, preserve UTF-8, add no dependency, and do not revert unrelated changes.
- `DEV_SCENARIOS.md` currently has no Treasure Hunt scenario; report that gap instead of claiming scenario-based verification.

---

### Task 1: Stronger setup selection and letter-aware confirmation

**Files:**
- Modify: `games/treasure-hunt/frontend/Cell.jsx`
- Modify: `games/treasure-hunt/frontend/components/PlayerAction.jsx`
- Test: `games/treasure-hunt/frontend/ui.test.js`

**Interfaces:**
- Consumes: `Cell` props `isSetupPhase` and `myTempSelection`; `PlayerAction` props `gameState`, `playerId`, and `isSetupPhase`.
- Produces: setup-only selected-cell classes and presentation copy derived from `gameState.setupTempSelection[playerId]` plus `gameState.board[r][c]`.
- Preserves: `socket.emit(CLIENT_EVENTS.GAME_ACTION, { type: 'CONFIRM_SETUP_SELECTION', payload: {} })`.

- [ ] **Step 1: Write failing setup-selection style tests**

Add two cases to `games/treasure-hunt/frontend/ui.test.js`. The setup case must fail until the deeper border/ring exists; the play case protects the existing `#a89574` treatment:

```js
test('setup temporary selection uses a deep border and pale-gold ring', () => {
    const tree = Cell({
        r: 1,
        c: 1,
        value: 'A',
        gameState: { phase: 'SETUP_POSITIONS', players: [{ id: 'A' }] },
        isSetupPhase: true,
        isMyTurn: false,
        isGameOver: false,
        myTempSelection: { r: 1, c: 1 },
        onClick: vi.fn(),
    });

    expect(tree.props.className).toContain('border-[#5D4037]');
    expect(tree.props.className).toContain('ring-[#e8c070]');
});

test('in-game temporary selection keeps the existing tan border', () => {
    const tree = Cell({
        r: 4,
        c: 4,
        value: '',
        gameState: { phase: 'PLACE_X', turnIndex: 0, players: [{ id: 'A', currentPos: { r: 5, c: 5 } }] },
        isSetupPhase: false,
        isMyTurn: true,
        isGameOver: false,
        myTempSelection: { r: 4, c: 4 },
        onClick: vi.fn(),
    });

    expect(tree.props.className).toContain('border-[#a89574]');
    expect(tree.props.className).not.toContain('ring-[#e8c070]');
});
```

- [ ] **Step 2: Run the style tests and verify RED**

Run:

```powershell
npx.cmd vitest run games/treasure-hunt/frontend/ui.test.js --reporter=verbose
```

Expected: the setup-selection test fails because the selected class still uses `border-[#a89574]` and has no pale-gold ring.

- [ ] **Step 3: Implement the minimal setup-only selection treatment**

In `Cell.jsx`, replace the single selected-state class with a phase-aware branch:

```jsx
isTempSelected
    ? isSetupPhase
        ? 'border-[3px] sm:border-4 border-[#5D4037] ring-2 ring-[#e8c070] ring-offset-1'
        : 'border-[2px] sm:border-4 border-[#a89574]'
    : ''
```

Do not alter `r`, `c`, `onClick`, cell values, or selectable rules.

- [ ] **Step 4: Run the style tests and verify GREEN**

Run the same focused Vitest command. Expected: both new selection-style cases pass.

- [ ] **Step 5: Write failing letter-aware CTA tests**

Add a small literal 11×11 board fixture in `ui.test.js`, with `C` at `[1,3]` and `H` at `[9,9]`. Render the real `PlayerAction` for each setup step:

```js
test('setup confirmation names the selected treasure and start letters', () => {
    const board = Array.from({ length: 11 }, () => Array(11).fill(''));
    board[1][3] = 'C';
    board[9][9] = 'H';
    const baseState = {
        phase: 'SETUP_POSITIONS',
        board,
        players: [{ id: 'A', name: 'Atlas' }, { id: 'B', name: 'Rook' }],
    };

    const treasureTree = PlayerAction({
        gameState: { ...baseState, playerConfigCount: { A: 0 }, setupTempSelection: { A: { r: 1, c: 3 } } },
        playerId: 'A',
        isSetupPhase: true,
    });
    const startTree = PlayerAction({
        gameState: { ...baseState, playerConfigCount: { A: 1 }, setupTempSelection: { A: { r: 9, c: 9 } } },
        playerId: 'A',
        isSetupPhase: true,
    });

    expect(textContent(treasureTree)).toContain('确认藏宝点 C');
    expect(textContent(startTree)).toContain('确认出发点 H');
});
```

Update the existing setup payload test to include a board and also assert the brighter setup CTA classes:

```js
expect(setupButton.props.className).toContain('bg-emerald-400');
expect(setupButton.props.className).toContain('text-emerald-950');
expect(setupButton.props.className).toContain('min-h-11');
```

Keep the existing assertion that the emitted payload is exactly `{}`. Update the contrast-palette test so the play CTA still expects `bg-emerald-700`, while setup expects the new bright palette.

- [ ] **Step 6: Run the CTA tests and verify RED**

Run the focused `ui.test.js` command. Expected: copy assertions fail because the button omits `C`/`H`, and the palette assertion fails because setup still uses `emerald-700`.

- [ ] **Step 7: Implement selected-letter copy and the bright setup CTA**

At the top of `PlayerAction`, after the winner guard, derive presentation-only values:

```js
const setupSelection = gameState.setupTempSelection?.[playerId];
const selectedSetupLetter = setupSelection
    ? gameState.board?.[setupSelection.r]?.[setupSelection.c]
    : '';
```

Use the existing config count to render:

```jsx
{gameState.playerConfigCount[playerId] === 0
    ? `确认藏宝点${selectedSetupLetter ? ` ${selectedSetupLetter}` : ''}`
    : `确认出发点${selectedSetupLetter ? ` ${selectedSetupLetter}` : ''}`}
```

Change only the setup CTA classes to:

```text
min-h-11 border-emerald-600 bg-emerald-400 text-emerald-950 hover:bg-emerald-500
```

Retain its focus ring, pressed feedback, and exact existing socket emit. Leave the play confirmation palette unchanged.

- [ ] **Step 8: Run focused tests and verify GREEN**

Run:

```powershell
npx.cmd vitest run games/treasure-hunt/frontend/ui.test.js --reporter=verbose
```

Expected: all Treasure Hunt UI tests pass, including exact `C`/`H` copy and unchanged payload.

- [ ] **Step 9: Commit Task 1**

```powershell
git add -- games/treasure-hunt/frontend/Cell.jsx games/treasure-hunt/frontend/components/PlayerAction.jsx games/treasure-hunt/frontend/ui.test.js
git commit -m "fix(treasure-hunt): clarify setup selection"
```

### Task 2: Single-line scrollable Player Intel names

**Files:**
- Modify: `games/treasure-hunt/frontend/components/PlayerIntel.jsx`
- Modify: `platform/web/src/components/game/chromeTheme.css`
- Test: `games/treasure-hunt/frontend/ui.test.js`
- Test: `platform/web/src/components/game/GameLayout.test.js`

**Interfaces:**
- Consumes: existing player `name` values in compact setup/play and full desktop setup/play Intel.
- Produces: reusable `th-player-name` presentation class scoped under `[data-chrome="treasure-hunt"]`.
- Reuses: main For Sale's native horizontal-scroll pattern; no JavaScript scrolling state.

- [ ] **Step 1: Write failing component and CSS behavior tests**

Replace the existing compact-name wrapping test in `ui.test.js` with coverage for one-line scrolling across compact and full Intel:

```js
test('compact player names use the single-line scrolling treatment', () => {
    const names = ['ABCDEFGHIJKLMNO', 'PQRSTUVWXYZABCD', '123456789012345'];
    const tree = PlayerIntel({
        gameState: {
            turnIndex: 0,
            players: names.map((name, index) => ({ id: String(index), name, color: '#2563eb' })),
        },
        playerId: '0',
        isSetupPhase: true,
        compact: true,
    });

    const nameNodes = findAll(tree, node => node.type === 'strong');
    expect(nameNodes.map(node => node.props.children)).toEqual(names);
    for (const node of nameNodes) {
        expect(node.props.className).toContain('th-player-name');
        expect(node.props.className).not.toContain('break-all');
        expect(node.props.className).not.toContain('truncate');
    }
});
```

Add full setup and full play renders and assert each visible name node carries `th-player-name` without `truncate` or wrapping classes.

In `GameLayout.test.js`, extend the existing Treasure Hunt CSS test using the established `readFileSync` fixture:

```js
expect(css).toMatch(
    /\[data-chrome="treasure-hunt"\] \.th-player-name \{[^}]*overflow-x: auto;[^}]*overflow-y: hidden;[^}]*white-space: nowrap;[^}]*scrollbar-width: thin;/s,
);
```

- [ ] **Step 2: Run focused tests and verify RED**

Run:

```powershell
npx.cmd vitest run games/treasure-hunt/frontend/ui.test.js platform/web/src/components/game/GameLayout.test.js --reporter=verbose
```

Expected: compact names still use `break-all`, full play still uses `truncate`, and the scoped CSS rule is absent.

- [ ] **Step 3: Implement the For Sale overflow pattern**

Add this rule to `chromeTheme.css` near the other Treasure Hunt Intel rules:

```css
[data-chrome="treasure-hunt"] .th-player-name {
    min-width: 0;
    max-width: 100%;
    overflow-x: auto;
    overflow-y: hidden;
    white-space: nowrap;
    scrollbar-width: thin;
}
```

Apply `th-player-name` to:

- compact Intel `<strong>`;
- full setup Intel player-name `<span>`;
- full play Intel player-name `<span>`.

Remove `break-all`, `truncate`, and the full-play `max-w-[100px]` clipping rule. Add `min-w-0` to the immediate flex wrappers where necessary, and keep progress/badges `shrink-0` so only the name scrolls.

- [ ] **Step 4: Run focused tests and verify GREEN**

Run the same two-file focused command. Expected: all tests pass and all name variants use the scoped one-line scroll behavior.

- [ ] **Step 5: Commit Task 2**

```powershell
git add -- games/treasure-hunt/frontend/components/PlayerIntel.jsx games/treasure-hunt/frontend/ui.test.js platform/web/src/components/game/chromeTheme.css platform/web/src/components/game/GameLayout.test.js
git commit -m "fix(treasure-hunt): keep player names on one line"
```

### Task 3: Final verification

**Files:**
- Verify only; modify files only if a test exposes an in-scope regression.

**Interfaces:**
- Consumes: Tasks 1 and 2 commits.
- Produces: fresh automated and browser evidence for this follow-up.

- [ ] **Step 1: Run focused regression tests**

```powershell
npx.cmd vitest run games/treasure-hunt/frontend/ui.test.js games/treasure-hunt/frontend/Board.lifecycle.test.js platform/web/src/components/game/GameLayout.test.js platform/web/src/components/game/GameTopNav.test.js platform/web/src/components/game/GameHub.test.js games/frontend-parse.test.mjs --reporter=verbose
```

Expected: all focused tests pass.

- [ ] **Step 2: Run repository-required checks**

```powershell
npm.cmd run lint --workspace platform/web
npm.cmd run build
npm.cmd test
```

Expected: zero-warning lint, successful production build, and full test suite exit 0.

- [ ] **Step 3: Run scope and whitespace checks**

```powershell
git diff --check e02612d..HEAD
git diff --name-only e02612d..HEAD -- games/treasure-hunt/backend shared platform/server
git status --short
```

Expected: no whitespace errors, no backend/shared/server files, and a clean worktree after commits.

- [ ] **Step 4: Browser-verify the affected setup flow**

The repository has no Treasure Hunt entry in `DEV_SCENARIOS.md`. Report that scenario gap explicitly. Using the existing real-room development flow, verify at `320×568` and `390×844`:

- select letter `C` on setup step 1 and observe the deep-brown border plus pale-gold ring;
- observe the bright `确认藏宝点 C` button and confirm that setup advances;
- select letter `H` on setup step 2 and observe `确认出发点 H`;
- use three 15-character player names and confirm each stays on one line, can scroll horizontally, and does not increase the name row height;
- confirm there is no document-level horizontal overflow and the board remains usable.

- [ ] **Step 5: Request final code review**

Review the complete range `e02612d..HEAD` against `docs/superpowers/specs/2026-08-14-treasure-hunt-setup-feedback-name-scroll-design.md`, fix Critical/Important findings, and repeat affected verification.

## Final human-decision addendum (2026-08-14)

This final fix wave follows the human partner's resolved choices below. They supersede conflicting instructions earlier in this historical plan without rewriting those earlier sections:

- Use no selection ring; setup and play selections keep the deep `#5D4037` border.
- Keep setup/play CTAs `bg-emerald-500` with white text and record the measured 2.54:1 contrast as an accepted exception.
- Keep sentence-style setup copy with the selected visible letter.
- Keep one play confirm button containing `[r,c]`; do not render Cancel or a standalone coordinate chip.
- Keep the complete 11×11 board visible at 320px and 390px. Accept approximately 21–29px board cells as the board-only touch-size exception; do not add board scrolling, zoom, coordinate controls, or change `[r,c]`.
- Make every affected non-board mobile top-nav, overflow, and Hub target at least 44×44 CSS px without changing desktop layout.
- Build Cell accessible names only from already-redacted visible state and expose selected semantics on selectable cells.
- Give the bounded board-first Hub labelled non-modal dialog semantics, focus-on-open, Escape close, and connected-trigger focus return without a focus trap or inert action region. Preserve the default full-screen branch.
- Remove the unused `onCancelInGameAction` prop/wiring while preserving selection clearing on authoritative phase/turn changes.
- Verify with focused tests, zero-warning frontend lint, production build, full tests, diff/scope/status checks, and real-room browser checks at 320×568 and 390×844.
