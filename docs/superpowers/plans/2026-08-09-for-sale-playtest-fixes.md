# For Sale Playtest Fixes Implementation Plan

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:subagent-driven-development (recommended) or superpowers:executing-plans to implement this plan task-by-task. Steps use checkbox (`- [ ]`) syntax for tracking.

**Goal:** Reset each new auction's bid control, publish For Sale game events into Chat, and show the full property hand without horizontal scrolling.

**Architecture:** Keep the server authoritative and reuse the platform's existing `chatMessages` system-chat path. The frontend makes one local bid-state synchronization change and replaces the hand/control sizing rules with native responsive CSS Grid; no shared component or socket contract changes.

**Tech Stack:** JavaScript, React 19, Vite 8, CSS Grid, Express/Socket.IO platform, Vitest 4.

## Global Constraints

- All outbound state continues through `GameDispatcher.getStateForPlayer()` / `getPublicState()`; do not expose hidden cards or money.
- Reuse `CLIENT_EVENTS` and `SERVER_EVENTS`; do not introduce socket event string literals.
- Keep Bid, Pass, and Play Card locked while waiting for the server response.
- Do not add dependencies, a Log tab, a new UI component, or speculative abstractions.
- Preserve unrelated dirty-worktree changes and UTF-8; use `apply_patch` for source edits.
- Frontend completion requires `npm test`, zero-warning `npm run lint --workspace platform/web`, `npm run build`, and browser verification at desktop and mobile sizes.
- The repository-required `frontend-change-workflow` skill is unavailable in this session; use focused tests, full tests, lint, build, and browser verification as the fallback.

---

### Task 1: Publish For Sale engine logs to Chat

**Files:**
- Modify: `games/for-sale/backend/engine.js:48-68`
- Test: `games/for-sale/backend/engine.test.js:32-73`

**Interfaces:**
- Consumes: each successful handler's mutations to `gameState.log`.
- Produces: `processAction(gameState, playerId, action)` returns `{ success: true, chatMessages?: string[] }` or the existing `{ error: string }`; `chatMessages` contains only lines appended by that action and is omitted when no line was added.

- [ ] **Step 1: Change the valid-bid test to require a system-chat line**

```js
const result = engine.processAction(game, active.id, {
    type: ACTIONS.BID,
    payload: { amount: 1 },
});
expect(result).toEqual({
    success: true,
    chatMessages: [`${active.name} bid 1 Bill.`],
});
```

- [ ] **Step 2: Add a failing multi-line auction-resolution test**

```js
it('publishes every auction-resolution log line in order', () => {
    const game = engine.initializeGame(players(3), {}, { rng: createRng(1) });
    const bidder = game.players[game.currentPlayerIndex];
    engine.processAction(game, bidder.id, {
        type: ACTIONS.BID,
        payload: { amount: 1 },
    });

    const firstPasser = game.players[game.currentPlayerIndex];
    engine.processAction(game, firstPasser.id, { type: ACTIONS.PASS });

    const finalPasser = game.players[game.currentPlayerIndex];
    const finalPassProperty = game.propertiesInPlay[0];
    const winningProperty = game.propertiesInPlay.at(-1);
    const logStart = game.log.length;
    const result = engine.processAction(game, finalPasser.id, { type: ACTIONS.PASS });

    expect(result.chatMessages).toEqual([
        `${finalPasser.name} passed and took House ${finalPassProperty}. Refunded 0 Bills and paid 0 Bills to the bank.`,
        `${bidder.name} won House ${winningProperty} and paid 1 Bill to the bank.`,
        `Revealed Houses: ${game.propertiesInPlay.join(', ')}.`,
    ]);
    expect(game.log.slice(logStart)).toEqual(result.chatMessages);
});
```

- [ ] **Step 3: Run the focused engine test and verify RED**

Run: `npx vitest run games/for-sale/backend/engine.test.js`

Expected: FAIL because successful For Sale actions currently return only `{ success: true }`.

- [ ] **Step 4: Capture and return only the log delta from successful actions**

Restructure `processAction` so valid handler results flow through one success epilogue:

```js
const logStart = gameState.log.length;
let result;

if (gameState.phase === PHASES.BUYING) {
    const current = gameState.players[gameState.currentPlayerIndex];
    if (current?.id !== playerId) return { error: ERRORS.NOT_YOUR_TURN };
    if (action.type === ACTIONS.BID) result = handleBid(gameState, player, action.payload?.amount);
    else if (action.type === ACTIONS.PASS) result = handlePass(gameState, player);
    else return { error: ERRORS.WRONG_PHASE };
} else if (gameState.phase === PHASES.SELLING) {
    if (action.type !== ACTIONS.PLAY_PROPERTY) return { error: ERRORS.WRONG_PHASE };
    result = handlePlayProperty(gameState, player, action.payload?.property);
} else {
    return { error: ERRORS.INVALID_ACTION };
}

if (!result?.success) return result;
const chatMessages = gameState.log.slice(logStart);
return chatMessages.length ? { ...result, chatMessages } : result;
```

- [ ] **Step 5: Run focused For Sale backend tests and verify GREEN**

Run: `npx vitest run games/for-sale/backend/engine.test.js games/for-sale/backend/buying.test.js games/for-sale/backend/selling.test.js games/for-sale/backend/visibility.test.js`

Expected: all focused files pass; rejected actions still have no `chatMessages` and do not mutate state.

- [ ] **Step 6: Commit the engine change**

```powershell
git add -- games/for-sale/backend/engine.js games/for-sale/backend/engine.test.js
git commit -m "fix(for-sale): publish action logs to chat"
```

---

### Task 2: Reset bid input and fit the complete hand

**Files:**
- Modify: `games/for-sale/frontend/Board.jsx:332-338`
- Modify: `games/for-sale/frontend/for-sale.css:194-201, 624-649`
- Verify: `games/for-sale/frontend/Board.test.js`

**Interfaces:**
- Consumes: authoritative `bidLimits.min`, the existing `.fs-dock`, `.fs-hand`, `.fs-controls`, and `.fs-action-content` markup.
- Produces: a bid stepper synchronized to the latest minimum and a responsive no-scroll hand using the existing DOM.

The bid synchronization is a trivial one-line state update and the layout is CSS-only. Per Ponytail, do not add a fake helper or a source-text test merely to manufacture unit coverage; verify the state transition and geometry in the browser.

- [ ] **Step 1: Record the existing browser failure at 1440px**

Open: `http://127.0.0.1:5182/dev/for-sale/buying-turn?mode=view&seat=0`

Use ten temporary hand cards in the browser and confirm the current geometry: controls are about 42.7% of the dock and the hand has horizontal overflow (previous measurement: 740px).

- [ ] **Step 2: Reset the local bid whenever the authoritative minimum changes**

Replace the range-preserving effect with:

```js
useEffect(() => {
    setBidAmount(bidLimits.min);
}, [bidLimits.min]);
```

This preserves manual `+` / `-` changes while the minimum is unchanged. When a new auction changes the minimum from the previous auction value to `1`, the old local bid is discarded.

- [ ] **Step 3: Split the shared card-row rule and make the hand an auto-fitting grid**

Keep `.fs-cards` as the existing horizontal offer row. Give `.fs-hand` its own rule:

```css
.fs-hand {
    display: grid;
    grid-template-columns: repeat(auto-fit, minmax(56px, 1fr));
    align-items: center;
    gap: 8px;
    padding: 10px 4px 14px;
}

.fs-hand > .fs-property {
    width: min(100%, 116px);
    justify-self: center;
}
```

Remove horizontal scrolling from `.fs-hand`; keep it on `.fs-cards`.

- [ ] **Step 4: Change the desktop dock to 70/30 and stack its controls**

Inside `@media (min-width: 1024px)` use:

```css
.fs-dock {
    grid-template-columns: minmax(0, 7fr) minmax(0, 3fr);
}

.fs-action-content,
.fs-selling-action {
    grid-template-columns: 1fr;
}

.fs-selling-action .fs-action-status,
.fs-action-status {
    grid-column: 1;
}
```

Retain the existing two-button Bid/Pass row and the pending disabled states.

- [ ] **Step 5: Run the focused frontend test and lint**

Run: `npx vitest run games/for-sale/frontend/model.test.js games/for-sale/frontend/Board.test.js platform/web/src/components/game/RulesPanel.test.js`

Run: `npm run lint --workspace platform/web`

Expected: all focused tests pass and lint exits with zero warnings.

- [ ] **Step 6: Browser-verify the accepted prototype geometry**

At 1440px with ten hand cards, confirm:

- controls occupy no more than 30% of `.fs-dock` (prototype measured 29%);
- ten cards render in one row at about 61px each;
- `scrollWidth === clientWidth` for the hand;
- Bid and Pass remain visible.

At 390px, confirm ten cards wrap into two rows of five with no horizontal hand scroll and Play Card/Bid/Pass remain reachable below the hand.

Confirm a new auction with `highestBid: 0` displays bid `1`; a current auction with `highestBid: 6` displays bid `7`.

- [ ] **Step 7: Commit the frontend change**

```powershell
git add -- games/for-sale/frontend/Board.jsx games/for-sale/frontend/for-sale.css
git commit -m "fix(for-sale): reset bids and fit player hand"
```

---

### Task 3: Full verification

**Files:**
- Verify only; no planned source changes.

**Interfaces:**
- Consumes: Task 1 and Task 2 commits.
- Produces: completion evidence for the integrated feature branch.

- [ ] **Step 1: Run the full test suite**

Run: `npm test`

Expected: all test files and tests pass.

- [ ] **Step 2: Run zero-warning frontend lint**

Run: `npm run lint --workspace platform/web`

Expected: exit code `0` with no warnings or errors.

- [ ] **Step 3: Run the production build**

Run: `npm run build`

Expected: Vite exits `0` and emits the For Sale frontend and bundled rulebook PDF.

- [ ] **Step 4: Recheck the final diff and browser behavior**

Run: `git diff --check main...HEAD`

Expected: no whitespace errors and only the approved engine, engine test, Board, CSS, spec, and plan files are in scope. Repeat the desktop/mobile browser checks from Task 2 against the committed branch.
