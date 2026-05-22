# Catan Phase 3 — Setup Placement Implementation Plan

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:subagent-driven-development (recommended) or superpowers:executing-plans to implement this plan task-by-task. Steps use checkbox (`- [ ]`) syntax for tracking.

**Goal:** Implement Catan's opening placement (`SETUP_ROUND_1` + `SETUP_ROUND_2`) end-to-end: backend engine + frontend click flow + system chat messages, so a 2–4 player room can click through setup and land in `TURN_START`.

**Architecture:** Random starting player, snake order driven by phase. Intra-turn sub-state via `pendingSetupRoad: {q,r,vertex} | null`. Validators in `placementRules.js` (already done) drive both engine acceptance and frontend highlight. Engine returns `chatMessages: string[]` per action; dispatcher relays as `NEW_CHAT_MESSAGE` events. `ChatPanel` runs system-message text through existing `parseInlineTokens` so `{{wood}}`, `{{settlement}}`, etc. render as inline SVG glyphs.

**Tech Stack:** Node.js ESM + Express + Socket.io (backend), React + Vite (frontend), vitest (tests). All inline SVG, no PNG/emoji.

**Spec:** [docs/superpowers/specs/2026-05-22-catan-phase3-setup-placement-design.md](../specs/2026-05-22-catan-phase3-setup-placement-design.md)

---

## Task 1: Add new action constants and error codes

**Files:**
- Modify: `games/catan/shared/constants.js`

- [ ] **Step 1: Add PLACE_SETTLEMENT and PLACE_ROAD to the ACTIONS object**

Edit `games/catan/shared/constants.js` — locate the `ACTIONS` block (currently starts with `ROLL_DICE`). Insert the two new entries after `ROLL_DICE`:

```js
export const ACTIONS = {
    ROLL_DICE: 'ROLL_DICE',
    PLACE_SETTLEMENT: 'PLACE_SETTLEMENT',  // 开局摆放村庄
    PLACE_ROAD:       'PLACE_ROAD',         // 开局摆放道路
    DISCARD_CARDS: 'DISCARD_CARDS',
    // ... rest unchanged
};
```

- [ ] **Step 2: Add new error-code constants**

Append a new export block at the end of `games/catan/shared/constants.js`:

```js
// 错误码 (engine → client via GAME_ERROR)
export const ERRORS = {
    WRONG_PHASE:              'WRONG_PHASE',
    NOT_YOUR_TURN:            'NOT_YOUR_TURN',
    MUST_PLACE_ROAD:          'MUST_PLACE_ROAD',
    MUST_PLACE_SETTLEMENT:    'MUST_PLACE_SETTLEMENT',
    INVALID_SETTLEMENT_SPOT:  'INVALID_SETTLEMENT_SPOT',
    INVALID_ROAD_SPOT:        'INVALID_ROAD_SPOT',
};
```

- [ ] **Step 3: Commit**

```bash
git add games/catan/shared/constants.js
git commit -m "feat(catan): add PLACE_* actions and Phase 3 error codes"
```

---

## Task 2: Add `hexesAtVertex` geometry helper

**Files:**
- Modify: `games/catan/shared/hexGeometry.js`
- Test: `games/catan/shared/hexGeometry.test.js` (new)

- [ ] **Step 1: Write the failing test**

Create `games/catan/shared/hexGeometry.test.js`:

```js
import { describe, it, expect } from 'vitest';
import { hexesAtVertex, vertexKey } from './hexGeometry.js';

describe('hexesAtVertex', () => {
    it('returns 3 hexes for an interior vertex', () => {
        // Vertex 0 (top) of hex (0,0) is shared with hexes (0,-1) and (1,-1).
        const out = hexesAtVertex(0, 0, 0);
        const keys = out.map(h => `${h.q},${h.r}`).sort();
        expect(keys).toEqual(['0,-1', '0,0', '1,-1']);
    });

    it('deduplicates: querying any of the 3 representations returns the same set', () => {
        const a = hexesAtVertex(0, 0, 0).map(h => `${h.q},${h.r}`).sort();
        const b = hexesAtVertex(0, -1, 2).map(h => `${h.q},${h.r}`).sort();
        const c = hexesAtVertex(1, -1, 4).map(h => `${h.q},${h.r}`).sort();
        expect(a).toEqual(b);
        expect(b).toEqual(c);
    });
});
```

- [ ] **Step 2: Run and verify it fails**

Run: `npm test -- hexGeometry`
Expected: FAIL — `hexesAtVertex is not a function`.

- [ ] **Step 3: Implement `hexesAtVertex`**

Append to `games/catan/shared/hexGeometry.js` (the helper sits next to `verticesOfEdge` thematically):

```js
/** The (up to 3) hexes incident to vertex (q, r, v). Always includes (q, r) itself. */
export function hexesAtVertex(q, r, v) {
    const out = [{ q, r }];
    for (const n of VERTEX_HEX_NEIGHBORS[v]) {
        out.push({ q: q + n.dq, r: r + n.dr });
    }
    return out;
}
```

(`VERTEX_HEX_NEIGHBORS` is already defined at the top of the file as a module-private constant.)

- [ ] **Step 4: Run and verify it passes**

Run: `npm test -- hexGeometry`
Expected: PASS (2 tests).

- [ ] **Step 5: Commit**

```bash
git add games/catan/shared/hexGeometry.js games/catan/shared/hexGeometry.test.js
git commit -m "feat(catan): add hexesAtVertex helper for Phase 3 bootstrap"
```

---

## Task 3: Engine `initializeGame` — random starter + `pendingSetupRoad` + RNG seam

**Files:**
- Modify: `games/catan/backend/engine.js`
- Test: `games/catan/backend/engine.test.js` (new)

- [ ] **Step 1: Write the failing tests**

Create `games/catan/backend/engine.test.js`:

```js
import { describe, it, expect } from 'vitest';
import engine from './engine.js';
import { PHASES } from '../shared/constants.js';

const FOUR_PLAYERS = [
    { playerId: 'p0', name: 'Alice' },
    { playerId: 'p1', name: 'Bob' },
    { playerId: 'p2', name: 'Carol' },
    { playerId: 'p3', name: 'Dave' },
];

describe('initializeGame', () => {
    it('uses injected RNG to pick startPlayerIndex', () => {
        // rng() returns 0.5 → floor(0.5 * 4) = 2
        const state = engine.initializeGame(FOUR_PLAYERS, {}, { rng: () => 0.5 });
        expect(state.startPlayerIndex).toBe(2);
        expect(state.currentPlayerIndex).toBe(2);
    });

    it('defaults to Math.random when no rng provided', () => {
        const state = engine.initializeGame(FOUR_PLAYERS, {});
        expect(state.startPlayerIndex).toBeGreaterThanOrEqual(0);
        expect(state.startPlayerIndex).toBeLessThan(4);
        expect(state.currentPlayerIndex).toBe(state.startPlayerIndex);
    });

    it('initializes pendingSetupRoad to null and phase to SETUP_ROUND_1', () => {
        const state = engine.initializeGame(FOUR_PLAYERS, {}, { rng: () => 0 });
        expect(state.pendingSetupRoad).toBeNull();
        expect(state.phase).toBe(PHASES.SETUP_ROUND_1);
    });
});
```

- [ ] **Step 2: Run and verify it fails**

Run: `npm test -- catan/backend/engine`
Expected: FAIL on `startPlayerIndex` / `pendingSetupRoad` (undefined / missing).

- [ ] **Step 3: Implement**

Edit `games/catan/backend/engine.js`. Replace the existing `initializeGame` signature and body:

```js
initializeGame(players, roomData = {}, { rng = Math.random } = {}) {
    const settings = roomData?.settings?.catan ?? {};
    const {
        redTokensNotAdjacent = true,
    } = settings;

    const { map, ports, robberHex } = generateBoard({ redTokensNotAdjacent });

    const N = players.length;
    const startPlayerIndex = Math.floor(rng() * N);

    return {
        phase: PHASES.SETUP_ROUND_1,
        phaseStack: [],
        map,
        ports,
        robberHex,
        settlements: [],
        cities: [],
        roads: [],
        bank: initialBank(),
        devDeck: initialDevDeck(),
        dice: null,
        longestRoad: { holderId: null, length: 0 },
        largestArmy: { holderId: null, count: 0 },
        settings: { redTokensNotAdjacent },
        players: players.map((p, idx) => ({
            id:             p.playerId,
            name:           p.name,
            seatIndex:      idx,
            color:          PLAYER_COLOR_ORDER[idx % PLAYER_COLOR_ORDER.length],
            score:          0,
            resources:      emptyResourceBag(),
            devCards:       [],
            playedDevCards: [],
            knightsPlayed:  0,
            ports:          [],
        })),
        startPlayerIndex,
        currentPlayerIndex: startPlayerIndex,
        pendingSetupRoad: null,
        message: '游戏即将开始 — 第 1 轮摆放',
    };
}
```

- [ ] **Step 4: Run and verify it passes**

Run: `npm test -- catan/backend/engine`
Expected: PASS (3 tests).

- [ ] **Step 5: Commit**

```bash
git add games/catan/backend/engine.js games/catan/backend/engine.test.js
git commit -m "feat(catan): random starter + pendingSetupRoad + RNG seam"
```

---

## Task 4: `processAction` pre-gate (phase / turn / sub-state checks)

**Files:**
- Modify: `games/catan/backend/engine.js`
- Test: `games/catan/backend/engine.test.js`

- [ ] **Step 1: Write the failing tests**

Append to `games/catan/backend/engine.test.js`:

```js
import { ACTIONS, ERRORS, PHASES } from '../shared/constants.js';

describe('processAction pre-gate', () => {
    function freshState() {
        return engine.initializeGame(FOUR_PLAYERS, {}, { rng: () => 0 });
        // startPlayerIndex = 0 → currentPlayerIndex = 0 → p0's turn
    }

    it('rejects unknown action type with WRONG_PHASE', () => {
        const s = freshState();
        const res = engine.processAction(s, 'p0', { type: 'ROLL_DICE', payload: {} });
        expect(res.error).toBe(ERRORS.WRONG_PHASE);
    });

    it('rejects PLACE_SETTLEMENT from a non-current player', () => {
        const s = freshState();
        const res = engine.processAction(s, 'p1', {
            type: ACTIONS.PLACE_SETTLEMENT,
            payload: { q: 0, r: 0, vertex: 0 },
        });
        expect(res.error).toBe(ERRORS.NOT_YOUR_TURN);
    });

    it('rejects PLACE_ROAD before settlement (pendingSetupRoad is null)', () => {
        const s = freshState();
        const res = engine.processAction(s, 'p0', {
            type: ACTIONS.PLACE_ROAD,
            payload: { q: 0, r: 0, edge: 0 },
        });
        expect(res.error).toBe(ERRORS.MUST_PLACE_SETTLEMENT);
    });

    it('rejects PLACE_SETTLEMENT when pendingSetupRoad is set', () => {
        const s = freshState();
        s.pendingSetupRoad = { q: 0, r: 0, vertex: 0 };
        const res = engine.processAction(s, 'p0', {
            type: ACTIONS.PLACE_SETTLEMENT,
            payload: { q: 0, r: 0, vertex: 2 },
        });
        expect(res.error).toBe(ERRORS.MUST_PLACE_ROAD);
    });

    it('rejects malformed action with WRONG_PHASE', () => {
        const s = freshState();
        const res = engine.processAction(s, 'p0', null);
        expect(res.error).toBe(ERRORS.WRONG_PHASE);
    });
});
```

- [ ] **Step 2: Run and verify it fails**

Run: `npm test -- catan/backend/engine`
Expected: FAIL — all pre-gate tests fail with `NOT_IMPLEMENTED`.

- [ ] **Step 3: Implement the pre-gate**

Replace the stub `processAction` in `games/catan/backend/engine.js`. Add the imports for the new helpers at the top of the file, then write the body:

```js
// At the top, update imports:
import { PHASES, PHASE_ACTIONS, ACTIONS, ERRORS, RESOURCES, DEV_CARDS, PLAYER_COLOR_ORDER, TERRAINS } from '../shared/constants.js';
import { generateBoard } from './mapGenerator.js';
import { canPlaceSettlement, canPlaceSetupRoad } from '../shared/placementRules.js';
import { hexesAtVertex } from '../shared/hexGeometry.js';

// ... existing helpers ...

class CatanEngine {
    initializeGame(players, roomData = {}, { rng = Math.random } = {}) { /* as in Task 3 */ }

    processAction(gameState, playerId, action) {
        // ── pre-gate ─────────────────────────────────────────────────
        if (!action || typeof action !== 'object' || typeof action.type !== 'string') {
            return { error: ERRORS.WRONG_PHASE };
        }
        const allowed = PHASE_ACTIONS[gameState.phase] || [];
        if (!allowed.includes(action.type)) {
            return { error: ERRORS.WRONG_PHASE };
        }
        const current = gameState.players[gameState.currentPlayerIndex];
        if (!current || current.id !== playerId) {
            return { error: ERRORS.NOT_YOUR_TURN };
        }

        // ── setup sub-state gating ───────────────────────────────────
        const isSetup = gameState.phase === PHASES.SETUP_ROUND_1
                     || gameState.phase === PHASES.SETUP_ROUND_2;
        if (isSetup) {
            if (action.type === ACTIONS.PLACE_SETTLEMENT && gameState.pendingSetupRoad !== null) {
                return { error: ERRORS.MUST_PLACE_ROAD };
            }
            if (action.type === ACTIONS.PLACE_ROAD && gameState.pendingSetupRoad === null) {
                return { error: ERRORS.MUST_PLACE_SETTLEMENT };
            }
        }

        // ── dispatch ─────────────────────────────────────────────────
        // (handlers added in later tasks)
        return { error: ERRORS.WRONG_PHASE };
    }
}
```

Note: the final `return` is a temporary placeholder — Tasks 5–8 replace it with real branches.

- [ ] **Step 4: Run and verify it passes**

Run: `npm test -- catan/backend/engine`
Expected: PASS (8 tests now — Task 3's 3 + Task 4's 5).

- [ ] **Step 5: Commit**

```bash
git add games/catan/backend/engine.js games/catan/backend/engine.test.js
git commit -m "feat(catan): processAction pre-gate for setup phases"
```

---

## Task 5: `PLACE_SETTLEMENT` — round 1 (no bootstrap)

**Files:**
- Modify: `games/catan/backend/engine.js`
- Test: `games/catan/backend/engine.test.js`

- [ ] **Step 1: Write the failing tests**

Append to `games/catan/backend/engine.test.js`:

```js
describe('PLACE_SETTLEMENT — round 1', () => {
    function freshState() {
        return engine.initializeGame(FOUR_PLAYERS, {}, { rng: () => 0 });
    }

    it('accepts a legal first settlement, sets pendingSetupRoad, +1 VP, emits chat', () => {
        const s = freshState();
        const res = engine.processAction(s, 'p0', {
            type: ACTIONS.PLACE_SETTLEMENT,
            payload: { q: 0, r: 0, vertex: 0 },
        });
        expect(res.success).toBe(true);
        expect(s.settlements).toHaveLength(1);
        expect(s.settlements[0]).toMatchObject({ q: 0, r: 0, vertex: 0, color: 'red' });
        expect(s.players[0].score).toBe(1);
        expect(s.pendingSetupRoad).toEqual({ q: 0, r: 0, vertex: 0 });
        expect(res.chatMessages).toEqual(['{{settlement}} Alice 放置了村庄']);
    });

    it('rejects a settlement on an already-occupied vertex (distance rule)', () => {
        const s = freshState();
        s.settlements.push({ q: 0, r: 0, vertex: 0, color: 'red' });
        const res = engine.processAction(s, 'p0', {
            type: ACTIONS.PLACE_SETTLEMENT,
            payload: { q: 0, r: 0, vertex: 0 },
        });
        expect(res.error).toBe(ERRORS.INVALID_SETTLEMENT_SPOT);
    });

    it('does NOT grant resources in round 1', () => {
        const s = freshState();
        engine.processAction(s, 'p0', {
            type: ACTIONS.PLACE_SETTLEMENT,
            payload: { q: 0, r: 0, vertex: 0 },
        });
        const total = Object.values(s.players[0].resources).reduce((a, b) => a + b, 0);
        expect(total).toBe(0);
    });
});
```

- [ ] **Step 2: Run and verify it fails**

Run: `npm test -- catan/backend/engine`
Expected: FAIL — current pre-gate returns `WRONG_PHASE` for accepted action.

- [ ] **Step 3: Implement the handler**

Replace the placeholder `return { error: ERRORS.WRONG_PHASE };` at the end of `processAction` with a dispatcher and add the `PLACE_SETTLEMENT` branch. Drop a helper for the chat message:

```js
function settlementMessage(playerName, resourcesGained) {
    if (!resourcesGained || resourcesGained.length === 0) {
        return `{{settlement}} ${playerName} 放置了村庄`;
    }
    const parts = resourcesGained.map(([res, n]) => `{{${res.toLowerCase()}}}×${n}`);
    return `{{settlement}} ${playerName} 放置了村庄，获得 ${parts.join(' ')}`;
}
```

(Place near other module-scope helpers, above `class CatanEngine`.)

Replace the final placeholder return with:

```js
        // ── handlers ────────────────────────────────────────────────
        if (action.type === ACTIONS.PLACE_SETTLEMENT) {
            return handlePlaceSettlement(gameState, current, action.payload);
        }
        // PLACE_ROAD added in Task 6.
        return { error: ERRORS.WRONG_PHASE };
    }
}
```

Add a module-scope helper `handlePlaceSettlement` (above the class):

```js
function handlePlaceSettlement(gameState, current, payload) {
    const { q, r, vertex } = payload || {};
    if (typeof q !== 'number' || typeof r !== 'number' || typeof vertex !== 'number') {
        return { error: ERRORS.INVALID_SETTLEMENT_SPOT };
    }
    const ok = canPlaceSettlement(gameState, current.color, q, r, vertex, { ignoreRoadRule: true });
    if (!ok) return { error: ERRORS.INVALID_SETTLEMENT_SPOT };

    gameState.settlements.push({ q, r, vertex, color: current.color });
    current.score += 1;
    gameState.pendingSetupRoad = { q, r, vertex };

    // Round-2 resource bootstrap added in Task 7. Round 1: no resources granted.
    const resourcesGained = [];
    return {
        success: true,
        chatMessages: [settlementMessage(current.name, resourcesGained)],
    };
}
```

- [ ] **Step 4: Run and verify it passes**

Run: `npm test -- catan/backend/engine`
Expected: PASS (11 tests now).

- [ ] **Step 5: Commit**

```bash
git add games/catan/backend/engine.js games/catan/backend/engine.test.js
git commit -m "feat(catan): PLACE_SETTLEMENT handler (round 1, no bootstrap)"
```

---

## Task 6: `PLACE_ROAD` + snake-order advance + round-1→round-2 transition

**Files:**
- Modify: `games/catan/backend/engine.js`
- Test: `games/catan/backend/engine.test.js`

- [ ] **Step 1: Write the failing tests**

Append to `games/catan/backend/engine.test.js`:

```js
describe('PLACE_ROAD — round 1 advance', () => {
    function placedFirstSettlement() {
        const s = engine.initializeGame(FOUR_PLAYERS, {}, { rng: () => 0 });
        // p0 places (0,0,0)
        engine.processAction(s, 'p0', {
            type: ACTIONS.PLACE_SETTLEMENT,
            payload: { q: 0, r: 0, vertex: 0 },
        });
        return s;
    }

    it('accepts a road touching the just-placed settlement, clears pending, advances turn', () => {
        const s = placedFirstSettlement();
        const res = engine.processAction(s, 'p0', {
            type: ACTIONS.PLACE_ROAD,
            payload: { q: 0, r: 0, edge: 0 },   // edge 0 has endpoints v0, v1
        });
        expect(res.success).toBe(true);
        expect(s.roads).toHaveLength(1);
        expect(s.pendingSetupRoad).toBeNull();
        expect(s.currentPlayerIndex).toBe(1);
        expect(s.phase).toBe(PHASES.SETUP_ROUND_1);
        expect(res.chatMessages).toEqual(['{{road}} Alice 放置了道路']);
    });

    it('rejects a road that does not touch the just-placed settlement', () => {
        const s = placedFirstSettlement();
        const res = engine.processAction(s, 'p0', {
            type: ACTIONS.PLACE_ROAD,
            payload: { q: 0, r: 0, edge: 3 },   // edge 3 endpoints v3, v4 (far side)
        });
        expect(res.error).toBe(ERRORS.INVALID_ROAD_SPOT);
    });

    it('round 1 → round 2 transition: last player keeps index, phase flips', () => {
        const s = engine.initializeGame(FOUR_PLAYERS, {}, { rng: () => 0 });
        // Walk 4 players through round 1. Use widely-separated vertices to dodge the distance rule.
        const placements = [
            { player: 'p0', q: -2, r:  0, vertex: 0, edge: 0 },
            { player: 'p1', q:  2, r: -2, vertex: 0, edge: 0 },
            { player: 'p2', q:  0, r:  2, vertex: 0, edge: 0 },
            { player: 'p3', q: -2, r:  2, vertex: 3, edge: 3 },
        ];
        for (const p of placements) {
            const r1 = engine.processAction(s, p.player, {
                type: ACTIONS.PLACE_SETTLEMENT,
                payload: { q: p.q, r: p.r, vertex: p.vertex },
            });
            expect(r1.success).toBe(true);
            const r2 = engine.processAction(s, p.player, {
                type: ACTIONS.PLACE_ROAD,
                payload: { q: p.q, r: p.r, edge: p.edge },
            });
            expect(r2.success).toBe(true);
        }
        expect(s.phase).toBe(PHASES.SETUP_ROUND_2);
        expect(s.currentPlayerIndex).toBe(3);   // last player of round 1 goes first in round 2
    });
});
```

- [ ] **Step 2: Run and verify it fails**

Run: `npm test -- catan/backend/engine`
Expected: FAIL — `PLACE_ROAD` returns `WRONG_PHASE` (no handler yet).

- [ ] **Step 3: Implement the `PLACE_ROAD` handler and turn-advance logic**

Add to `games/catan/backend/engine.js` (above the class):

```js
function advanceSetupTurn(gameState) {
    const N = gameState.players.length;
    const start = gameState.startPlayerIndex;
    const cur = gameState.currentPlayerIndex;

    if (gameState.phase === PHASES.SETUP_ROUND_1) {
        const lastInRound1 = (start - 1 + N) % N;
        if (cur === lastInRound1) {
            // Switch to round 2, same player goes again (snake order).
            gameState.phase = PHASES.SETUP_ROUND_2;
            return [];
        }
        gameState.currentPlayerIndex = (cur + 1) % N;
        return [];
    }

    // SETUP_ROUND_2
    if (cur === start) {
        // End of setup. First player to roll is the random starter.
        gameState.phase = PHASES.TURN_START;
        gameState.currentPlayerIndex = start;
        const starterName = gameState.players[start].name;
        return [`{{dice}} 开局摆放完成，${starterName} 先掷骰`];
    }
    gameState.currentPlayerIndex = (cur - 1 + N) % N;
    return [];
}

function handlePlaceRoad(gameState, current, payload) {
    const { q, r, edge } = payload || {};
    if (typeof q !== 'number' || typeof r !== 'number' || typeof edge !== 'number') {
        return { error: ERRORS.INVALID_ROAD_SPOT };
    }
    const pending = gameState.pendingSetupRoad;
    const ok = canPlaceSetupRoad(gameState, current.color, q, r, edge, pending);
    if (!ok) return { error: ERRORS.INVALID_ROAD_SPOT };

    gameState.roads.push({ q, r, edge, color: current.color });
    gameState.pendingSetupRoad = null;

    const messages = [`{{road}} ${current.name} 放置了道路`];
    const extra = advanceSetupTurn(gameState);
    messages.push(...extra);

    return { success: true, chatMessages: messages };
}
```

Wire the dispatch by replacing this section in `processAction`:

```js
        if (action.type === ACTIONS.PLACE_SETTLEMENT) {
            return handlePlaceSettlement(gameState, current, action.payload);
        }
        if (action.type === ACTIONS.PLACE_ROAD) {
            return handlePlaceRoad(gameState, current, action.payload);
        }
        return { error: ERRORS.WRONG_PHASE };
```

- [ ] **Step 4: Run and verify it passes**

Run: `npm test -- catan/backend/engine`
Expected: PASS (14 tests).

- [ ] **Step 5: Commit**

```bash
git add games/catan/backend/engine.js games/catan/backend/engine.test.js
git commit -m "feat(catan): PLACE_ROAD handler + snake advance + round-1→2 transition"
```

---

## Task 7: Round-2 resource bootstrap on `PLACE_SETTLEMENT`

**Files:**
- Modify: `games/catan/backend/engine.js`
- Test: `games/catan/backend/engine.test.js`

- [ ] **Step 1: Write the failing tests**

Append to `games/catan/backend/engine.test.js`:

```js
describe('Round-2 resource bootstrap', () => {
    // Construct a state directly to control the map exactly.
    function setupRound2State() {
        const s = engine.initializeGame(FOUR_PLAYERS, {}, { rng: () => 0 });
        s.phase = PHASES.SETUP_ROUND_2;
        s.currentPlayerIndex = 0;
        s.pendingSetupRoad = null;
        // Replace map with a known fixture so the test is deterministic.
        // Vertex (0,0,0) is shared with hexes (0,-1) and (1,-1).
        s.map = [
            { q:  0, r:  0, terrain: 'FOREST',    number: 6 },   // → WOOD
            { q:  0, r: -1, terrain: 'FIELDS',    number: 8 },   // → WHEAT
            { q:  1, r: -1, terrain: 'DESERT',    number: null }, // skipped
            // ... other hexes irrelevant for this vertex
        ];
        return s;
    }

    it('grants 1 of each non-desert resource from the 3 incident hexes, deducts bank', () => {
        const s = setupRound2State();
        const initialWoodBank = s.bank.WOOD;
        const initialWheatBank = s.bank.WHEAT;

        const res = engine.processAction(s, 'p0', {
            type: ACTIONS.PLACE_SETTLEMENT,
            payload: { q: 0, r: 0, vertex: 0 },
        });

        expect(res.success).toBe(true);
        expect(s.players[0].resources.WOOD).toBe(1);
        expect(s.players[0].resources.WHEAT).toBe(1);
        expect(s.bank.WOOD).toBe(initialWoodBank - 1);
        expect(s.bank.WHEAT).toBe(initialWheatBank - 1);
        expect(res.chatMessages[0]).toContain('{{wood}}×1');
        expect(res.chatMessages[0]).toContain('{{wheat}}×1');
    });

    it('skips a resource when the bank is exhausted', () => {
        const s = setupRound2State();
        s.bank.WOOD = 0;

        engine.processAction(s, 'p0', {
            type: ACTIONS.PLACE_SETTLEMENT,
            payload: { q: 0, r: 0, vertex: 0 },
        });

        expect(s.players[0].resources.WOOD).toBe(0);
        expect(s.bank.WOOD).toBe(0);    // not negative
        expect(s.players[0].resources.WHEAT).toBe(1);
    });

    it('emits a no-resource message if all incident hexes are desert', () => {
        const s = setupRound2State();
        s.map = [
            { q:  0, r:  0, terrain: 'DESERT', number: null },
            { q:  0, r: -1, terrain: 'DESERT', number: null },
            { q:  1, r: -1, terrain: 'DESERT', number: null },
        ];
        const res = engine.processAction(s, 'p0', {
            type: ACTIONS.PLACE_SETTLEMENT,
            payload: { q: 0, r: 0, vertex: 0 },
        });
        expect(res.chatMessages).toEqual(['{{settlement}} Alice 放置了村庄']);
    });
});
```

- [ ] **Step 2: Run and verify it fails**

Run: `npm test -- catan/backend/engine`
Expected: FAIL — no resources are granted yet in round 2.

- [ ] **Step 3: Implement bootstrap**

Add to `games/catan/backend/engine.js` (above the class):

```js
const TERRAIN_TO_RESOURCE = {
    [TERRAINS.FOREST]:    RESOURCES.WOOD,
    [TERRAINS.HILLS]:     RESOURCES.BRICK,
    [TERRAINS.PASTURE]:   RESOURCES.SHEEP,
    [TERRAINS.FIELDS]:    RESOURCES.WHEAT,
    [TERRAINS.MOUNTAINS]: RESOURCES.ORE,
};

/**
 * Round-2 bootstrap: for each non-desert hex touching the just-placed vertex,
 * grant 1 of the corresponding resource (or skip if the bank is empty).
 * Mutates gameState.bank and the current player's resources.
 * Returns [[resource, count], ...] for chat-message rendering.
 */
function grantBootstrapResources(gameState, current, q, r, vertex) {
    const gained = {};
    for (const hex of hexesAtVertex(q, r, vertex)) {
        const tile = gameState.map.find(t => t.q === hex.q && t.r === hex.r);
        if (!tile) continue;
        const res = TERRAIN_TO_RESOURCE[tile.terrain];
        if (!res) continue;
        if (gameState.bank[res] <= 0) continue;
        gameState.bank[res] -= 1;
        current.resources[res] = (current.resources[res] || 0) + 1;
        gained[res] = (gained[res] || 0) + 1;
    }
    return Object.entries(gained);
}
```

Update `handlePlaceSettlement` to call it when in `SETUP_ROUND_2`:

```js
function handlePlaceSettlement(gameState, current, payload) {
    const { q, r, vertex } = payload || {};
    if (typeof q !== 'number' || typeof r !== 'number' || typeof vertex !== 'number') {
        return { error: ERRORS.INVALID_SETTLEMENT_SPOT };
    }
    const ok = canPlaceSettlement(gameState, current.color, q, r, vertex, { ignoreRoadRule: true });
    if (!ok) return { error: ERRORS.INVALID_SETTLEMENT_SPOT };

    gameState.settlements.push({ q, r, vertex, color: current.color });
    current.score += 1;
    gameState.pendingSetupRoad = { q, r, vertex };

    const resourcesGained = gameState.phase === PHASES.SETUP_ROUND_2
        ? grantBootstrapResources(gameState, current, q, r, vertex)
        : [];

    return {
        success: true,
        chatMessages: [settlementMessage(current.name, resourcesGained)],
    };
}
```

- [ ] **Step 4: Run and verify it passes**

Run: `npm test -- catan/backend/engine`
Expected: PASS (17 tests).

- [ ] **Step 5: Commit**

```bash
git add games/catan/backend/engine.js games/catan/backend/engine.test.js
git commit -m "feat(catan): round-2 resource bootstrap on PLACE_SETTLEMENT"
```

---

## Task 8: End-of-setup transition to `TURN_START` (full setup trace)

**Files:**
- Test: `games/catan/backend/engine.test.js`

`advanceSetupTurn` (Task 6) already handles the round-2 → `TURN_START` transition. This task adds a full end-to-end trace test to lock it in.

- [ ] **Step 1: Write the trace test**

Append to `games/catan/backend/engine.test.js`:

```js
describe('Full setup trace (2 players, startPlayerIndex=1)', () => {
    it('ends in TURN_START with the random starter active and the snake order respected', () => {
        const TWO_PLAYERS = [
            { playerId: 'p0', name: 'Alice' },
            { playerId: 'p1', name: 'Bob' },
        ];
        // rng() = 0.6 → floor(0.6 * 2) = 1 → Bob starts
        const s = engine.initializeGame(TWO_PLAYERS, {}, { rng: () => 0.6 });
        expect(s.startPlayerIndex).toBe(1);
        expect(s.currentPlayerIndex).toBe(1);

        // Force a tiny known map so bootstrap doesn't depend on randomness.
        s.map = [
            { q:  0, r:  0, terrain: 'FOREST', number: 6 },
            { q:  2, r:  0, terrain: 'FIELDS', number: 8 },
            { q: -2, r:  0, terrain: 'PASTURE', number: 5 },
            { q:  0, r:  2, terrain: 'HILLS', number: 4 },
        ];

        const order = [];
        const collectChat = (res) => {
            if (res.chatMessages) order.push(...res.chatMessages);
        };

        const turns = [
            // Round 1: Bob → Alice
            { player: 'p1', q:  2, r:  0, vertex: 4, edge: 4 },
            { player: 'p0', q: -2, r:  0, vertex: 1, edge: 1 },
            // Round 2 (reverse): Alice → Bob
            { player: 'p0', q:  0, r:  2, vertex: 0, edge: 0 },
            { player: 'p1', q:  0, r:  0, vertex: 3, edge: 3 },
        ];

        for (const t of turns) {
            collectChat(engine.processAction(s, t.player, {
                type: ACTIONS.PLACE_SETTLEMENT,
                payload: { q: t.q, r: t.r, vertex: t.vertex },
            }));
            collectChat(engine.processAction(s, t.player, {
                type: ACTIONS.PLACE_ROAD,
                payload: { q: t.q, r: t.r, edge: t.edge },
            }));
        }

        expect(s.phase).toBe(PHASES.TURN_START);
        expect(s.currentPlayerIndex).toBe(1);   // Bob (random starter) rolls first
        expect(s.pendingSetupRoad).toBeNull();
        expect(s.players[0].score).toBe(2);
        expect(s.players[1].score).toBe(2);

        // Final chat message should announce setup completion with Bob's name.
        const last = order[order.length - 1];
        expect(last).toBe('{{dice}} 开局摆放完成，Bob 先掷骰');
    });
});
```

- [ ] **Step 2: Run and verify it passes (no implementation needed)**

Run: `npm test -- catan/backend/engine`
Expected: PASS (18 tests).

If the trace fails, the bug is in `advanceSetupTurn` from Task 6 — fix there.

- [ ] **Step 3: Commit**

```bash
git add games/catan/backend/engine.test.js
git commit -m "test(catan): end-to-end 2-player setup trace"
```

---

## Task 9: Dispatcher relays `chatMessages` as `NEW_CHAT_MESSAGE` events

**Files:**
- Modify: `platform/server/src/index.js:301-333`

- [ ] **Step 1: Read the current GAME_ACTION handler**

Open `platform/server/src/index.js`, locate the `socket.on('GAME_ACTION', ...)` block (around line 301). The current `if (res && res.error)` branch returns early; the success branch emits `GAME_STATE_UPDATED`.

- [ ] **Step 2: Add chat-message relay between processAction and the state broadcast**

Edit the handler. After the `if (res && res.error)` block and before `emitPerPlayer(... 'GAME_STATE_UPDATED' ...)`, insert:

```js
            // Engine-emitted system chat messages (Catan Phase 3+). For each
            // string in res.chatMessages, broadcast a system NEW_CHAT_MESSAGE
            // alongside the state update.
            if (res && Array.isArray(res.chatMessages)) {
                const compositeRoomId = `${session.gameType}:${session.roomId}`;
                for (const text of res.chatMessages) {
                    io.to(compositeRoomId).emit('NEW_CHAT_MESSAGE', {
                        sender: '系统',
                        text,
                        time: Date.now(),
                        isSystem: true,
                    });
                }
            }
```

- [ ] **Step 3: Quick smoke test via the existing unit tests**

The integration test in Task 14 will exercise this code path end-to-end against the real catan engine. No standalone integration test for the dispatcher is needed — keep this task focused on the dispatcher change itself.

Run: `npm test`
Expected: all existing tests still pass (no regression).

- [ ] **Step 4: Commit**

```bash
git add platform/server/src/index.js
git commit -m "feat(platform): relay engine chatMessages as system NEW_CHAT_MESSAGE"
```

---

## Task 10: `ChatPanel` renders `{{glyph}}` tokens in system messages

**Files:**
- Modify: `platform/web/src/components/game/ChatPanel.jsx`

- [ ] **Step 1: Import the token parser**

At the top of `platform/web/src/components/game/ChatPanel.jsx`, add:

```jsx
import { parseInlineTokens } from './InlineGlyph.jsx';
```

(Verify `parseInlineTokens` is exported from `InlineGlyph.jsx` — it already is; `RulesPanel.jsx` uses it the same way.)

- [ ] **Step 2: Replace the raw text in the system-message branch**

Inside `ChatPanel.jsx`, locate the system-message render block (currently `<span className="text-blue-800 ...">{msg.text}</span>`). Replace `{msg.text}` with `{parseInlineTokens(msg.text)}`:

```jsx
{msg.isSystem ? (
    <div className="bg-blue-50 border border-blue-100 rounded-xl p-2.5 my-1.5 text-start shadow-sm flex gap-1">
        <span className="text-blue-600 font-extrabold text-xs whitespace-nowrap mt-0.5">{msg.sender}：</span>
        <span className="text-blue-800 text-sm font-base leading-relaxed">
            {parseInlineTokens(msg.text)}
        </span>
    </div>
) : (
    // ... non-system branch unchanged
)}
```

Leave the player-to-player (`isSystem === false`) branch as raw text — we don't want users injecting glyphs.

- [ ] **Step 3: Sanity-check in the dev preview panel**

Start the dev server: `npm run dev`. Open a Catan preview scenario (the dev preview panel renders system messages as plain text today). The preview renders without server contact, so the glyph rendering won't fire via the chat hook there. Instead, visually verify by joining a real room with two browser tabs and triggering one PLACE_SETTLEMENT — the chat should show a small green tree (`{{wood}}` glyph) inside the system bubble.

(This step is verification, not test-driven; the visual change is small enough that an explicit test is overkill.)

- [ ] **Step 4: Commit**

```bash
git add platform/web/src/components/game/ChatPanel.jsx
git commit -m "feat(platform): render {{glyph}} tokens in system chat messages"
```

---

## Task 11: `Board.jsx` setup-aware build mode + dispatch branch

**Files:**
- Modify: `games/catan/frontend/Board.jsx`

- [ ] **Step 1: Add derived setup flags**

In `games/catan/frontend/Board.jsx`, after `currentPlayerColor` is computed (currently around line 219) and before the JSX `return`, add:

```jsx
const youSeatIndex = mergedState.players.findIndex(p => p.id === currentPlayerId);
const isSetup = mergedState.phase === PHASES.SETUP_ROUND_1
             || mergedState.phase === PHASES.SETUP_ROUND_2;
const isYourTurn = mergedState.currentPlayerIndex === youSeatIndex;

const effectiveBuildMode = isSetup && isYourTurn
    ? (mergedState.pendingSetupRoad ? 'road-setup' : 'settlement-setup')
    : buildMode;
```

Add the `PHASES` import at the top of the file if it isn't already imported:

```js
import { ACTIONS, DEV_CARDS, PHASES } from '../shared/constants.js';
```

- [ ] **Step 2: Branch the dispatch handlers**

Replace `handlePlaceSettlement` and `handlePlaceRoad` (currently emit `BUILD_*` unconditionally):

```jsx
const handlePlaceSettlement = ({ q, r, vertex }) => {
    if (effectiveBuildMode === 'settlement-setup') {
        sendAction(ACTIONS.PLACE_SETTLEMENT, { q, r, vertex });
        // Do not clear buildMode — engine state dictates the next mode.
    } else {
        sendAction(ACTIONS.BUILD_SETTLEMENT, { q, r, vertex });
        setBuildMode(null);
    }
};
const handlePlaceRoad = ({ q, r, edge }) => {
    if (effectiveBuildMode === 'road-setup') {
        sendAction(ACTIONS.PLACE_ROAD, { q, r, edge });
    } else {
        sendAction(ACTIONS.BUILD_ROAD, { q, r, edge });
        setBuildMode(null);
    }
};
```

(City placement is irrelevant in setup — leave `handlePlaceCity` as is.)

- [ ] **Step 3: Pass `effectiveBuildMode` to `InteractiveBoard`**

Find every place `InteractiveBoard` is rendered in `Board.jsx`. Change `buildMode={buildMode}` to `buildMode={effectiveBuildMode}`.

- [ ] **Step 4: Hide BottomDock build menu during setup**

In the JSX for `BottomDock`, wrap or pass a prop so the build menu (BuildMenu trigger) isn't shown when `isSetup` is true. The simplest patch: add a prop `disableBuild={isSetup}` and have `BottomDock` skip rendering its build trigger when the prop is set. If `BottomDock` already exposes a similar gate (read the file first), use that. Otherwise add one — change is minimal:

In `BottomDock.jsx`, accept `disableBuild` from props and guard the build button:

```jsx
{!disableBuild && (
    <button onClick={onOpenBuild}> 建造 </button>
)}
```

And in `Board.jsx`:

```jsx
<BottomDock
    /* ... existing props ... */
    disableBuild={isSetup}
/>
```

- [ ] **Step 5: Manually verify**

Run: `npm run dev`. Create a 2-player room (use a second tab + InactiveTab overlay coexists). START_GAME. Verify:
- Board enters setup with one player highlighted by the (yet-unwired) banner / dock.
- BuildMenu trigger is hidden.
- Highlights appear (Task 12 wires them).
- Clicking a highlighted vertex emits `PLACE_SETTLEMENT` (check the server logs / dev panel).

(Highlights and banner copy come in Tasks 12 and 13 — at this step the user is dispatching the right action, but visual feedback is still partial.)

- [ ] **Step 6: Commit**

```bash
git add games/catan/frontend/Board.jsx games/catan/frontend/components/hud/BottomDock.jsx
git commit -m "feat(catan): setup-aware buildMode + dispatch + hide BottomDock build"
```

---

## Task 12: `InteractiveBoard` settlement-setup / road-setup highlight modes

**Files:**
- Modify: `games/catan/frontend/components/InteractiveBoard.jsx`

- [ ] **Step 1: Read the existing highlight computation**

Open `games/catan/frontend/components/InteractiveBoard.jsx`. Find the block(s) that compute `validVertices` and `validEdges` (or equivalent) from `buildMode`. They currently call `canPlaceSettlement`, `canPlaceCity`, and `canPlaceRoad` (main-phase variants).

- [ ] **Step 2: Add new branches to the predicate selector**

Extend the buildMode dispatch. For settlements:

```jsx
const isSettlementMode = buildMode === 'settlement' || buildMode === 'settlement-setup';
const settlementValidator = buildMode === 'settlement-setup'
    ? (q, r, v) => canPlaceSettlement(gameState, currentPlayerColor, q, r, v, { ignoreRoadRule: true })
    : (q, r, v) => canPlaceSettlement(gameState, currentPlayerColor, q, r, v);
```

For roads:

```jsx
const isRoadMode = buildMode === 'road' || buildMode === 'road-setup' || buildMode === 'road-free';
const roadValidator = buildMode === 'road-setup'
    ? (q, r, e) => canPlaceSetupRoad(gameState, currentPlayerColor, q, r, e, gameState.pendingSetupRoad)
    : (q, r, e) => canPlaceRoad(gameState, currentPlayerColor, q, r, e);
```

Wire `canPlaceSetupRoad` import at the top:

```js
import { canPlaceSettlement, canPlaceCity, canPlaceRoad, canPlaceSetupRoad } from '../../shared/placementRules.js';
```

Replace the existing `canPlaceSettlement(state, ...)` and `canPlaceRoad(state, ...)` call sites in the highlight computation with `settlementValidator(...)` and `roadValidator(...)` respectively. The click handlers (`onPlaceSettlement`, `onPlaceRoad`) stay the same.

- [ ] **Step 3: Manually verify**

Run: `npm run dev`. Start a 2-player setup. Confirm:
- It's your turn → vertices with no neighbor-building highlight (distance rule respected).
- After placing → road edges touching that just-placed vertex highlight, others don't.
- Click a highlight → piece appears; turn advances to opponent; your highlights vanish.

- [ ] **Step 4: Commit**

```bash
git add games/catan/frontend/components/InteractiveBoard.jsx
git commit -m "feat(catan): InteractiveBoard setup-mode highlights"
```

---

## Task 13: `TurnBanner` setup copy

**Files:**
- Modify: `games/catan/frontend/components/hud/TurnBanner.jsx`

- [ ] **Step 1: Read the current banner copy**

Open `games/catan/frontend/components/hud/TurnBanner.jsx`. See what props it takes (likely `gameState`, `currentPlayerId`, or similar). It probably renders a single line based on `phase` and current player.

- [ ] **Step 2: Add setup-phase branches**

At the top of the render function, before the existing copy logic, add:

```jsx
const isSetup = gameState.phase === PHASES.SETUP_ROUND_1
             || gameState.phase === PHASES.SETUP_ROUND_2;

if (isSetup) {
    const round = gameState.phase === PHASES.SETUP_ROUND_1 ? '1' : '2';
    const cur = gameState.players[gameState.currentPlayerIndex];
    const isYou = cur?.id === currentPlayerId;
    let text;
    if (isYou) {
        text = gameState.pendingSetupRoad
            ? `第 ${round} 轮摆放 — 请放置一条道路`
            : `第 ${round} 轮摆放 — 请放置你的村庄`;
    } else {
        text = `第 ${round} 轮摆放 — 等待 ${cur?.name ?? ''} 摆放...`;
    }
    return /* the banner JSX rendering `text`, reusing the existing wrapper styles */;
}
```

Reuse the file's existing wrapper markup — only the inner string changes. If `currentPlayerId` is not already a prop, thread it through from `Board.jsx`.

Add the `PHASES` import at the top if missing:

```js
import { PHASES } from '../../../shared/constants.js';
```

- [ ] **Step 3: Manually verify**

Run: `npm run dev`. Walk through a 2-player setup, observing the banner on both tabs:
- "第 1 轮摆放 — 请放置你的村庄" (your turn, no road pending)
- "第 1 轮摆放 — 请放置一条道路" (your turn, road pending)
- "第 1 轮摆放 — 等待 Bob 摆放..." (opponent's turn)
- After setup completes, banner falls back to the main-phase copy.

- [ ] **Step 4: Commit**

```bash
git add games/catan/frontend/components/hud/TurnBanner.jsx
git commit -m "feat(catan): TurnBanner setup-phase copy"
```

---

## Task 14: Integration test — full 3-player setup happy path

**Files:**
- Modify: `platform/server/src/index.integration.test.mjs`

- [ ] **Step 1: Write the integration test**

Append to `platform/server/src/index.integration.test.mjs`. Catan is already `enabled: true` in `shared/game-registry.js`, so we use the real engine via the real registry — no `TEST_REGISTRY` injection needed. Mirror the helper pattern at the top of the file (`connect`, `joinRoom`, `seatAll`, `waitFor`, `emitAck`):

```js
describe('Catan: 3-player setup happy path', () => {
    it('walks 3 players through setup and lands in TURN_START with chat per action', async () => {
        const { allLandVertices, allLandEdges } = await import(
            '../../../games/catan/shared/hexGeometry.js'
        );
        const { canPlaceSettlement, canPlaceSetupRoad } = await import(
            '../../../games/catan/shared/placementRules.js'
        );

        const [a, b, c] = await Promise.all([
            connect('pA'), connect('pB'), connect('pC'),
        ]);

        // 1. Host creates the room, others join.
        const create = await joinRoom(a, { roomId: 'CATAN1', playerName: 'Alice', gameType: 'catan' });
        expect(create.success).toBe(true);
        await joinRoom(b, { roomId: 'CATAN1', playerName: 'Bob',   gameType: 'catan' });
        await joinRoom(c, { roomId: 'CATAN1', playerName: 'Carol', gameType: 'catan' });

        // 2. All seat in, host starts game.
        await seatAll([a, b, c]);
        const startA = waitFor(a, 'GAME_STARTED');
        a.emit('START_GAME');
        const { gameState: gs0 } = await startA;
        const startPlayerIndex = gs0.startPlayerIndex;
        expect(typeof startPlayerIndex).toBe('number');

        // 3. Walk the snake: round 1 forward, round 2 reverse.
        const clientsBySeat = [a, b, c];
        const N = 3;
        const roundOrder = (start, dir) => {
            const out = [];
            for (let i = 0; i < N; i++) out.push((start + dir * i + N) % N);
            return out;
        };
        const order = [
            ...roundOrder(startPlayerIndex,                       +1),  // round 1 forward
            ...roundOrder((startPlayerIndex - 1 + N) % N,         -1),  // round 2 reverse
        ];

        // Capture all NEW_CHAT_MESSAGE events on client a.
        const chats = [];
        a.on('NEW_CHAT_MESSAGE', (m) => chats.push(m));

        // Track the latest gameState the clients see.
        let liveState = gs0;
        a.on('GAME_STATE_UPDATED', (s) => { liveState = s; });

        // For each seat in the snake order, find a legal vertex + edge and emit.
        for (const seatIdx of order) {
            const client = clientsBySeat[seatIdx];
            const color = liveState.players[seatIdx].color;

            // Find first legal settlement vertex.
            const vertex = allLandVertices(liveState.map).find(v =>
                canPlaceSettlement(liveState, color, v.q, v.r, v.vertex, { ignoreRoadRule: true })
            );
            expect(vertex, `no legal vertex for seat ${seatIdx}`).toBeDefined();

            const beforeChatCount = chats.length;
            const settled = waitFor(client, 'GAME_STATE_UPDATED');
            client.emit('GAME_ACTION', { type: 'PLACE_SETTLEMENT', payload: vertex });
            await settled;

            // Find first legal road edge for the just-placed settlement.
            const edge = allLandEdges(liveState.map).find(e =>
                canPlaceSetupRoad(liveState, color, e.q, e.r, e.edge, liveState.pendingSetupRoad)
            );
            expect(edge, `no legal edge for seat ${seatIdx}`).toBeDefined();

            const roaded = waitFor(client, 'GAME_STATE_UPDATED');
            client.emit('GAME_ACTION', { type: 'PLACE_ROAD', payload: edge });
            await roaded;

            // At least one chat message arrived per action.
            expect(chats.length).toBeGreaterThan(beforeChatCount);
        }

        // 4. Final state assertions.
        expect(liveState.phase).toBe('TURN_START');
        expect(liveState.currentPlayerIndex).toBe(startPlayerIndex);
        expect(liveState.pendingSetupRoad).toBeNull();

        // 5. Chat-message shape.
        const systemChats = chats.filter(m => m.isSystem);
        // 6 settlements + 6 roads = at least 12 messages, plus the final
        // "开局摆放完成" announcement → at least 13.
        expect(systemChats.length).toBeGreaterThanOrEqual(13);
        const last = systemChats[systemChats.length - 1];
        expect(last.text).toContain('开局摆放完成');
        const starterName = liveState.players[startPlayerIndex].name;
        expect(last.text).toContain(starterName);
    });
});
```

- [ ] **Step 2: Run and verify it passes**

Run: `npm test -- index.integration`
Expected: PASS. If the assertion about message count fails, double-check the dispatcher (Task 9) is broadcasting once per `chatMessages` entry, not collapsing them.

- [ ] **Step 3: Final full-suite run**

Run: `npm test`
Expected: All tests pass (catan unit + integration + every existing game).

- [ ] **Step 4: Commit**

```bash
git add platform/server/src/index.integration.test.mjs
git commit -m "test(catan): integration test for 3-player setup happy path"
```

---

## Done criteria

- `npm test` is green.
- Opening a Catan room with 2–4 players and clicking START_GAME walks through setup with on-board highlights, system chat messages, and a final "开局摆放完成，X 先掷骰" announcement.
- After setup, `gameState.phase === 'TURN_START'` and `currentPlayerIndex === startPlayerIndex`.
- No `BUILD_SETTLEMENT` / `BUILD_ROAD` events are sent during setup phases (Phase 4 will handle main-phase building).
