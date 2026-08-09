# For Sale Production Frontend Implementation Plan

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:subagent-driven-development (recommended) or superpowers:executing-plans to implement this plan task-by-task. Steps use checkbox (`- [ ]`) syntax for tracking.

**Goal:** Register For Sale and ship a responsive, fully playable React frontend for Buying, Selling, and Game Over.

**Architecture:** Keep the existing server and redacted state contracts unchanged. Build a custom For Sale shell that reuses `GameTopNav`, `GameHub`, `GameErrorBanner`, `useGameState`, and the shared socket constants, with a small pure view-model module for the only reusable calculations.

**Tech Stack:** React 19, Vite 8, Socket.IO client, Vitest, existing platform game components, plain CSS.

## Global Constraints

- The server remains authoritative; never mutate Bills, properties, checks, bids, phase, or rankings optimistically.
- Render only fields provided by `getStateForPlayer()`; opponent submissions use `hasPlayedProperty` and never reveal `playedProperty`.
- Use shared event/action constants, named socket callbacks, and matching callback cleanup.
- Use the three existing pilot property images by value tier; do not add artwork or dependencies.
- Keep the implementation to the minimum files in the approved design.
- Preserve UTF-8 and unrelated dirty-worktree changes.
- Run tests, zero-warning frontend lint, production build, and browser verification.
- The repository-requested `frontend-change-workflow` skill is unavailable; use the listed repository checks as the fallback gate.

---

### Task 1: Pure frontend view model

**Files:**
- Create: `games/for-sale/frontend/model.test.js`
- Create: `games/for-sale/frontend/model.js`

**Interfaces:**
- Produces: `getBidLimits(gameState, player) -> { min, max }`
- Produces: `getPropertyTier(value) -> 'low' | 'mid' | 'high'`
- Produces: `formatCheckValue(value) -> string`
- Produces: `withRanks(finalScores) -> Array<score & { rank: number }>`

- [ ] **Step 1: Write the failing view-model tests**

```js
import { describe, expect, it } from 'vitest';
import { formatCheckValue, getBidLimits, getPropertyTier, withRanks } from './model.js';

describe('For Sale frontend model', () => {
    it('derives the legal bid range from authoritative state', () => {
        expect(getBidLimits({ highestBid: 5 }, { bills: 8, bid: 3 }))
            .toEqual({ min: 6, max: 11 });
    });

    it('maps property values to the three approved pilot tiers', () => {
        expect([1, 10, 11, 20, 21, 30].map(getPropertyTier))
            .toEqual(['low', 'low', 'mid', 'mid', 'high', 'high']);
    });

    it('formats zero and thousand-denominated checks', () => {
        expect(formatCheckValue(0)).toBe('$0');
        expect(formatCheckValue(15)).toBe('$15,000');
        expect(formatCheckValue(52)).toBe('$52,000');
    });

    it('uses competition ranking for equal total and Bills', () => {
        const rows = withRanks([
            { playerId: 'a', total: 58, bills: 6 },
            { playerId: 'b', total: 58, bills: 6 },
            { playerId: 'c', total: 49, bills: 2 },
        ]);
        expect(rows.map(row => row.rank)).toEqual([1, 1, 3]);
    });
});
```

- [ ] **Step 2: Run the test and verify RED**

Run: `npx vitest run games/for-sale/frontend/model.test.js`

Expected: FAIL because `games/for-sale/frontend/model.js` does not exist.

- [ ] **Step 3: Implement the minimum pure model**

```js
export function getBidLimits(gameState, player) {
    return {
        min: (gameState?.highestBid ?? 0) + 1,
        max: (player?.bills ?? 0) + (player?.bid ?? 0),
    };
}

export function getPropertyTier(value) {
    if (value <= 10) return 'low';
    if (value <= 20) return 'mid';
    return 'high';
}

export function formatCheckValue(value) {
    return value === 0 ? '$0' : `$${value.toLocaleString('en-US')},000`;
}

export function withRanks(finalScores = []) {
    let rank = 0;
    let previousKey;
    return finalScores.map((row, index) => {
        const key = `${row.total}:${row.bills}`;
        if (key !== previousKey) rank = index + 1;
        previousKey = key;
        return { ...row, rank };
    });
}
```

- [ ] **Step 4: Run the test and verify GREEN**

Run: `npx vitest run games/for-sale/frontend/model.test.js`

Expected: 4 tests pass.

- [ ] **Step 5: Commit the view model**

```powershell
git add games/for-sale/frontend/model.js games/for-sale/frontend/model.test.js
git commit -m "test: define For Sale frontend model"
```

---

### Task 2: React board, actions, pending state, and ranking modal

**Files:**
- Create: `games/for-sale/frontend/Board.test.js`
- Create: `games/for-sale/frontend/Board.jsx`
- Create: `games/for-sale/frontend/index.js`
- Create: `games/for-sale/frontend/for-sale.css`
- Use: `games/for-sale/frontend/assets/property-3.png`
- Use: `games/for-sale/frontend/assets/property-18.png`
- Use: `games/for-sale/frontend/assets/property-30.png`

**Interfaces:**
- Consumes: the four functions from `model.js`.
- Consumes: `PHASES` and `ACTIONS` from `games/for-sale/shared/constants.js`.
- Produces: default `ForSaleBoard` component with the standard game mount props.

- [ ] **Step 1: Write a failing server-rendered phase test**

Mock `useIdentity`, `useGameState`, the socket, and the three platform shell components. Use `renderToStaticMarkup()` to assert real rendered output without adding a DOM dependency.

```js
import { renderToStaticMarkup } from 'react-dom/server';
import { beforeEach, expect, it, vi } from 'vitest';
import { PHASES } from '../shared/constants.js';

const harness = vi.hoisted(() => ({ gameState: null }));

vi.mock('../../../platform/web/src/hooks/useIdentity', () => ({ useIdentity: () => 'p1' }));
vi.mock('../../../platform/web/src/hooks/useGameState', () => ({
    useGameState: () => ({
        gameState: harness.gameState,
        errorMsg: '',
        chatLog: [],
        chatContainerRef: { current: null },
        sendChat: vi.fn(),
    }),
}));
vi.mock('@services/socket', () => ({ socket: { emit: vi.fn(), on: vi.fn(), off: vi.fn() } }));
vi.mock('react-router', () => ({ useParams: () => ({ roomId: 'DEV' }) }));
vi.mock('../../../platform/web/src/components/game/GameTopNav', () => ({ GameTopNav: () => null }));
vi.mock('../../../platform/web/src/components/game/GameHub', () => ({ GameHub: () => null }));
vi.mock('../../../platform/web/src/components/game/GameErrorBanner', () => ({ GameErrorBanner: () => null }));

import Board from './Board.jsx';

const props = {
    gameDef: { id: 'for-sale', rules: {} },
    initialRoomData: { hostId: 'p1' },
    initialGameState: {},
    onBackToLobby: vi.fn(),
    onBackToRoom: vi.fn(),
};

beforeEach(() => {
    harness.gameState = {
        phase: PHASES.BUYING,
        players: [
            { id: 'p1', name: 'Ken', seatIndex: 0, bills: 21, bid: 0, properties: [], checks: [] },
            { id: 'p2', name: 'Mira', seatIndex: 1, propertyCount: 0, checkCount: 0, bid: 0 },
            { id: 'p3', name: 'Jon', seatIndex: 2, propertyCount: 0, checkCount: 0, bid: 0 },
        ],
        currentPlayerIndex: 0,
        highestBid: 0,
        passedSeatIndexes: [],
        propertiesInPlay: [3, 18, 30],
        propertyDeckRemaining: 27,
        checkDeckRemaining: 28,
    };
});

it('renders Bid and Pass only during Buying', () => {
    const html = renderToStaticMarkup(<Board {...props} />);
    expect(html).toContain('Bid');
    expect(html).toContain('Pass');
    expect(html).not.toContain('Play Card');
});

it('renders Play Card only during Selling', () => {
    harness.gameState = {
        ...harness.gameState,
        phase: PHASES.SELLING,
        currentPlayerIndex: null,
        checksInPlay: [2, 8, 15],
        players: harness.gameState.players.map((player, index) => index === 0
            ? { ...player, properties: [3, 18, 30], playedProperty: null }
            : { ...player, hasPlayedProperty: index === 1 }),
    };
    const html = renderToStaticMarkup(<Board {...props} />);
    expect(html).toContain('Play Card');
    expect(html).not.toContain('>Bid<');
});

it('opens an authoritative ranking dialog at Game Over', () => {
    harness.gameState = {
        ...harness.gameState,
        phase: PHASES.GAME_OVER,
        winnerIds: ['p1'],
        finalScores: [
            { playerId: 'p1', name: 'Ken', checkTotal: 52, bills: 6, total: 58 },
            { playerId: 'p2', name: 'Mira', checkTotal: 50, bills: 4, total: 54 },
        ],
    };
    const html = renderToStaticMarkup(<Board {...props} />);
    expect(html).toContain('role="dialog"');
    expect(html).toContain('$52,000');
});
```

- [ ] **Step 2: Run the board test and verify RED**

Run: `npx vitest run games/for-sale/frontend/Board.test.js`

Expected: FAIL because `Board.jsx` does not exist.

- [ ] **Step 3: Implement the board and frontend entry**

`index.js` exports `Board.jsx` as both named `Board` and default. Keep `PropertyCard`, `CheckCard`, `PlayerStrip`, `OfferArea`, `BuyingControls`, `SellingControls`, and `RankingModal` as focused local components in `Board.jsx`; each renders only the props named by the approved design and has no game-state mutation of its own.

The component must implement the following exact event flow:

```jsx
const sendAction = (type, payload = {}) => {
    if (pending) return;
    setPending(true);
    socket.emit(CLIENT_EVENTS.GAME_ACTION, { type, payload });
};

useEffect(() => {
    const settlePending = () => setPending(false);
    socket.on(SERVER_EVENTS.GAME_STATE_UPDATED, settlePending);
    socket.on(SERVER_EVENTS.GAME_STARTED, settlePending);
    socket.on(SERVER_EVENTS.GAME_ERROR, settlePending);
    return () => {
        socket.off(SERVER_EVENTS.GAME_STATE_UPDATED, settlePending);
        socket.off(SERVER_EVENTS.GAME_STARTED, settlePending);
        socket.off(SERVER_EVENTS.GAME_ERROR, settlePending);
    };
}, []);
```

`Bid` calls `sendAction(ACTIONS.BID, { amount: bidAmount })`; `Pass` calls `sendAction(ACTIONS.PASS)`; `Play Card` calls `sendAction(ACTIONS.PLAY_PROPERTY, { property: selectedProperty })`. Selection and bid effects only normalize local controls when authoritative state makes the previous value invalid.

The ranking modal opens whenever the phase changes into `PHASES.GAME_OVER`, closes through a native button and Escape, and leaves a `View Rankings` button that returns focus after the modal closes. Ranking rows use `withRanks(gameState.finalScores)` and winner indicators use `gameState.winnerIds`.

- [ ] **Step 4: Implement the approved responsive CSS**

Use a single `.fs-shell` root and CSS custom properties for the existing beige/wood palette. Required layout selectors:

```css
.fs-shell { height: 100dvh; display: flex; overflow: hidden; }
.fs-main { min-width: 0; flex: 1; display: flex; flex-direction: column; }
.fs-table { min-height: 0; flex: 1; overflow: auto; background: var(--fs-table); }
.fs-players, .fs-cards, .fs-hand { display: flex; overflow-x: auto; }
.fs-actions { position: sticky; bottom: 0; }
.fs-property.is-selected { transform: translateY(-8px); }
.fs-property:focus-visible, .fs-action:focus-visible { outline: 3px solid var(--fs-focus); }

@media (min-width: 1024px) {
    .fs-table { display: grid; grid-template-rows: auto 1fr auto; }
    .fs-hub-wrap { width: 370px; }
}
```

Property art uses the imported low/mid/high images selected through `getPropertyTier()`. Checks and the hidden property back remain CSS-only. Disabled and pending controls keep readable contrast, and the modal uses a fixed backdrop with a scrollable ranking panel.

- [ ] **Step 5: Run focused tests and parse guard**

Run: `npx vitest run games/for-sale/frontend/model.test.js games/for-sale/frontend/Board.test.js games/frontend-parse.test.mjs`

Expected: all focused tests and every game frontend parse check pass.

- [ ] **Step 6: Commit the playable board**

```powershell
git add games/for-sale/frontend/Board.jsx games/for-sale/frontend/Board.test.js games/for-sale/frontend/index.js games/for-sale/frontend/for-sale.css
git commit -m "feat: add For Sale production board"
```

---

### Task 3: Registry and development scenarios

**Files:**
- Modify: `shared/game-registry.js`
- Modify: `shared/game-registry.test.mjs`
- Create: `games/for-sale/frontend/devScenarios.js`
- Modify: `platform/web/src/lib/dev/devScenarios.drift.test.mjs`

**Interfaces:**
- Produces: enabled registry entry with ID `for-sale`.
- Produces: scenario IDs `buying-turn`, `selling-partial`, and `game-over`.

- [ ] **Step 1: Write the failing registry assertion**

```js
it('registers For Sale with matching frontend and backend paths', () => {
    const game = GAME_REGISTRY.find(candidate => candidate.id === 'for-sale');
    expect(game?.enabled).toBe(true);
    expect(game?.backend.enginePath).toBe('../games/for-sale/backend/engine.js');
    expect(game?.frontend.componentPath).toBeTypeOf('function');
});
```

- [ ] **Step 2: Run the registry test and verify RED**

Run: `npx vitest run shared/game-registry.test.mjs`

Expected: FAIL because the registry has no `for-sale` entry.

- [ ] **Step 3: Add the registry entry**

Import `gameSpec.json` and `shared/rules.js`, then append:

```js
{
    ...forSaleSpec,
    enabled: true,
    backend: { enginePath: '../games/for-sale/backend/engine.js' },
    frontend: { componentPath: () => import('../games/for-sale/frontend/index.js') },
    rules: forSaleRules,
}
```

- [ ] **Step 4: Add three authoritative dev scenarios**

Create three `seed.state` scenarios with 3 seats and complete engine-shaped state. Use one local helper that supplies the shared fields:

```js
import { PHASES, PLAYER_COLORS } from '../shared/constants.js';
import { buildFinalScores, getWinnerIds } from '../backend/scoring.js';

const seats = [{ name: 'You' }, { name: 'Mira' }, { name: 'Jon' }];
const player = (id, name, seatIndex, extra = {}) => ({
    id, name, seatIndex, color: PLAYER_COLORS[seatIndex], bills: 20,
    bid: 0, properties: [], playedProperty: null, checks: [], ...extra,
});
const base = (ids, phase, players) => ({
    phase, players, propertyDeck: [], checkDeck: [], propertiesInPlay: [],
    checksInPlay: [], starterIndex: 0, currentPlayerIndex: null,
    highestBid: 0, passedSeatIndexes: [], lastSale: null,
    finalScores: null, winnerIds: [], log: [],
});
```

`buying-turn` uses the following phase payload:

```js
const state = base(ids, PHASES.BUYING, [
    player(ids[0], 'You', 0, { bills: 18, bid: 3, properties: [8, 24] }),
    player(ids[1], 'Mira', 1, { bid: 5, properties: [4, 19] }),
    player(ids[2], 'Jon', 2, { properties: [10, 27] }),
]);
return { ...state, propertyDeck: [1, 2, 6], checkDeck: [0, 2, 3],
    propertiesInPlay: [3, 18, 30], currentPlayerIndex: 0, highestBid: 5 };
```

`selling-partial` uses `[2, 8, 15]` in play and gives Mira `playedProperty: 18` with 18 already removed from her `properties`. `game-over` creates final players with populated `checks`, calls `buildFinalScores(players)`, and sets `winnerIds: getWinnerIds(finalScores)`. Every state is passed through the real engine redactor by the anti-drift runner.

- [ ] **Step 5: Add For Sale to the anti-drift matrix**

```js
import forSaleEngine from '@games/for-sale/backend/engine.js';
import { scenarios as forSaleScenarios } from '@games/for-sale/frontend/devScenarios.js';

// Add to GAMES:
{ name: 'for-sale', engine: forSaleEngine, scenarios: forSaleScenarios },
```

- [ ] **Step 6: Run registry and scenario tests**

Run: `npx vitest run shared/game-registry.test.mjs platform/web/src/lib/dev/devScenarios.drift.test.mjs`

Expected: the registry contract and all For Sale scenario validation/replay checks pass.

- [ ] **Step 7: Commit registration and scenarios**

```powershell
git add shared/game-registry.js shared/game-registry.test.mjs games/for-sale/frontend/devScenarios.js platform/web/src/lib/dev/devScenarios.drift.test.mjs
git commit -m "feat: register For Sale frontend"
```

---

### Task 4: Full verification and browser acceptance

**Files:**
- Modify only if a failing check exposes a For Sale defect; write a failing regression test before each behavioral fix.

**Interfaces:**
- Consumes: the enabled For Sale frontend and its three dev scenarios.
- Produces: verified desktop, mobile, live-action, and production-build behavior.

- [ ] **Step 1: Run the full automated suite**

Run: `npm test`

Expected: all tests pass with no unhandled errors.

- [ ] **Step 2: Run frontend lint**

Run: `npm run lint --workspace platform/web`

Expected: exit 0 with zero warnings.

- [ ] **Step 3: Run the production build**

Run: `npm run build`

Expected: Vite completes and emits the For Sale lazy chunk.

- [ ] **Step 4: Verify static scenarios in the browser**

Start the existing development server and inspect:

```text
/dev/for-sale/buying-turn?mode=view&seat=0
/dev/for-sale/selling-partial?mode=view&seat=0
/dev/for-sale/game-over?mode=view&seat=0
```

At desktop and mobile widths, verify player strips, offer cards, horizontal hand scrolling, phase-specific controls, hidden opponent submissions, and the close/reopen ranking modal.

- [ ] **Step 5: Verify real actions in live mode**

Use separate live sessions because the generic dev bots have no For Sale strategy:

```text
/dev/for-sale/buying-turn?mode=live&seat=0
/dev/for-sale/selling-partial?mode=live&seat=0
```

In separate Buying sessions, submit one Bid and one Pass. In the Selling session, submit one property. Confirm controls lock immediately, duplicate clicks do not emit again, and the lock clears only on state/error. Verify opponent submission privacy in the redacted `selling-partial` view scenario.

- [ ] **Step 6: Review the final diff and commit any test-led fixes**

Run: `git diff --check` and `git status --short`.

Expected: no whitespace errors; only planned files plus the user's pre-existing unrelated dirty files are present.
