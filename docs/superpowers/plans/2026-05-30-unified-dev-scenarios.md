# Unified Dev Scenarios Implementation Plan

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:subagent-driven-development (recommended) or superpowers:executing-plans to implement this plan task-by-task. Steps use checkbox (`- [ ]`) syntax for tracking.

**Goal:** Merge the static Dev Preview panel and the Debug-bot panel into one `devScenarios.js`-per-game system whose three modes (view / animate / live) are driven by an in-browser seeded engine replay, addressable by URL for a browser agent.

**Architecture:** A seedable RNG (`shared/rng.js`) is threaded into the battle-line + catan engines via an optional `{ rng }` parameter (default `Math.random`, so server/tests are unchanged). A pure `replayScenario(engine, …)` core re-runs a scenario's action script through the real engine to produce deterministic, real-redacted state frames. A dev-only `/dev/:gameId/:scenarioId` route renders the real game component (view/animate, fed via the component's own socket subscription) or orchestrates a real bot session (live). Old panels coexist until parity is verified, then are deleted.

**Tech Stack:** Node ESM, Vitest (root `vitest.config.js`, `environment: 'node'`), React + React Router 6, Vite (`platform/web`), Socket.io.

---

## Conventions & gotchas (read first)

- **Vitest has no path aliases today.** Engine tests use **relative** imports. Task 4 adds aliases so Node tests can import frontend modules (`@shared`, `@games`, `@services`, `@hooks`, `@`).
- **No frontend test runner exists.** React files (`DevScenario`, `DevPanel`, `GameMount`) are verified by `npm run lint --workspace platform/web` + a dev-server smoke check, **not** unit tests. Pure logic (`rng`, engine seam, `replayScenario`, `devRegistry` validators, anti-drift) is TDD'd in Node.
- **Engine return shapes differ:** battle-line `initializeGame` returns the state object directly; the catan/contract form may return `{ gameState }`. `replayScenario` normalizes with `state.gameState ?? state`.
- **Never import `@services/socket` in a Node test** — importing it opens a live socket.io connection. Keep `devChannel`/`DevScenario` out of Node test imports.
- **Dev-only gating** stays exactly as today: `import.meta.env.DEV` on the client, `NODE_ENV !== 'production'` on the server. `DEV_SEED_STATE` server handler is unchanged.
- Run all Node tests with `npm test` (alias for `vitest run`); a single file with `npx vitest run <path>`.

---

## File Structure

**New**
- `shared/rng.js` — `createRng(seed)` deterministic PRNG (mulberry32).
- `platform/web/src/lib/dev/engineRunner.js` — pure `replayScenario(engine, …)` + Vite-glob `loadEngine`/`runScenario` wrapper.
- `platform/web/src/lib/dev/devRegistry.js` — scenario discovery glob + pure `validateScenario`/`assignIds`.
- `platform/web/src/lib/dev/devChannel.js` — `injectInbound(event, payload)`.
- `platform/web/src/lib/dev/liveSession.js` — deterministic bot session + `DEV_SEED_STATE` seeding.
- `platform/web/src/pages/DevScenario.jsx` — `/dev/:gameId/:scenarioId` route; `window.__dev` hook.
- `platform/web/src/components/GameMount.jsx` — lazy game-component mount extracted from `Game.jsx`.
- `platform/web/src/components/DevPanel.jsx` — unified lobby panel.
- `games/battle-line/frontend/devScenarios.js`, `games/catan/frontend/devScenarios.js`.
- Tests: `shared/rng.test.mjs`, `platform/web/src/lib/dev/engineRunner.replay.test.mjs`, `platform/web/src/lib/dev/devRegistry.test.mjs`, `platform/web/src/lib/dev/devScenarios.drift.test.mjs`.

**Modified**
- `games/battle-line/backend/engine.js` — `{ rng }` seam.
- `games/catan/backend/engine.js`, `games/catan/backend/mapGenerator.js` — thread `rng` into deck + board.
- `vitest.config.js` — add `resolve.alias`.
- `platform/web/src/pages/Game.jsx` — use `GameMount`.
- `platform/web/src/App.jsx` — add dev-only `/dev` route.
- `platform/web/src/pages/Lobby.jsx` — mount `DevPanel` (then drop old panels in Phase 5).
- `DEV_PREVIEW.md` → `DEV_SCENARIOS.md`; `CLAUDE.md` dev-tooling notes.

**Deleted (Phase 5, after parity)**
- `games/*/frontend/previewState.js`, `games/*/frontend/debugBot.js`
- `platform/web/src/lib/previewRegistry.js`, `platform/web/src/lib/debugBots.js`
- `platform/web/src/components/DevPreviewPanel.jsx`, `platform/web/src/components/DebugGamePanel.jsx`

---

# Phase 1 — Deterministic RNG

### Task 1: `shared/rng.js`

**Files:**
- Create: `shared/rng.js`
- Test: `shared/rng.test.mjs`

- [ ] **Step 1: Write the failing test**

```js
// shared/rng.test.mjs
import { describe, it, expect } from 'vitest';
import { createRng } from './rng.js';

describe('createRng', () => {
  it('is deterministic for the same seed', () => {
    const a = createRng(42); const b = createRng(42);
    const seqA = Array.from({ length: 5 }, () => a());
    const seqB = Array.from({ length: 5 }, () => b());
    expect(seqA).toEqual(seqB);
  });
  it('produces different sequences for different seeds', () => {
    const a = createRng(1); const b = createRng(2);
    expect(a()).not.toEqual(b());
  });
  it('returns floats in [0, 1)', () => {
    const r = createRng(7);
    for (let i = 0; i < 100; i++) { const v = r(); expect(v).toBeGreaterThanOrEqual(0); expect(v).toBeLessThan(1); }
  });
});
```

- [ ] **Step 2: Run test to verify it fails**

Run: `npx vitest run shared/rng.test.mjs`
Expected: FAIL — cannot find `./rng.js`.

- [ ] **Step 3: Write minimal implementation**

```js
// shared/rng.js
// Deterministic PRNG (mulberry32). Tiny, dependency-free. Dev tooling uses this
// to make engine shuffles/dice reproducible; production passes no rng (Math.random).
export function createRng(seed = 1) {
  let a = seed >>> 0;
  return function rng() {
    a |= 0; a = (a + 0x6D2B79F5) | 0;
    let t = Math.imul(a ^ (a >>> 15), 1 | a);
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}
```

- [ ] **Step 4: Run test to verify it passes**

Run: `npx vitest run shared/rng.test.mjs`
Expected: PASS (3 tests).

- [ ] **Step 5: Commit**

```bash
git add shared/rng.js shared/rng.test.mjs
git commit -m "feat: add deterministic createRng (mulberry32) for dev tooling"
```

---

### Task 2: Battle-line engine RNG seam

**Files:**
- Modify: `games/battle-line/backend/engine.js:8` (initializeGame signature), `:13`,`:18` (shuffle calls), `:49` (starting player), `:923` (shuffle method)
- Test: `games/battle-line/backend/engine.test.js`

- [ ] **Step 1: Write the failing test** (append to the existing file's top-level `describe` or add a new one)

```js
// games/battle-line/backend/engine.test.js  (add this describe block)
import { createRng } from '../../../shared/rng.js';

describe('rng seam (determinism)', () => {
  const players = [{ playerId: 'p1', name: 'A' }, { playerId: 'p2', name: 'B' }];
  it('same seed → identical initial state', () => {
    const s1 = engine.initializeGame(players, { settings: { mode: 'TACTICS' } }, { rng: createRng(99) });
    const s2 = engine.initializeGame(players, { settings: { mode: 'TACTICS' } }, { rng: createRng(99) });
    expect(s1).toEqual(s2);
  });
  it('different seeds → different deck order (overwhelmingly likely)', () => {
    const s1 = engine.initializeGame(players, { settings: { mode: 'TACTICS' } }, { rng: createRng(1) });
    const s2 = engine.initializeGame(players, { settings: { mode: 'TACTICS' } }, { rng: createRng(2) });
    expect(s1.troopDeck).not.toEqual(s2.troopDeck);
  });
  it('still works with no rng arg (defaults to Math.random)', () => {
    const s = engine.initializeGame(players, { settings: { mode: 'CLASSIC' } });
    expect(s.players.p1.hand.length).toBe(7);
  });
});
```

- [ ] **Step 2: Run test to verify it fails**

Run: `npx vitest run games/battle-line/backend/engine.test.js -t "rng seam"`
Expected: FAIL — `initializeGame` ignores the 3rd arg, so seeded runs still use `Math.random` and the "same seed → identical" assertion fails.

- [ ] **Step 3: Write minimal implementation**

Edit `initializeGame` signature (line 8):
```js
    initializeGame(players, roomData, { rng = Math.random } = {}) {
```
Change the two shuffle calls (lines 13, 18):
```js
        this.shuffle(troopDeck, rng);
        // ...
            this.shuffle(tacticsDeck, rng);
```
Change the starting-player pick (line 49):
```js
        const startingPlayerIndex = Math.floor(rng() * players.length);
```
Change the `shuffle` method (line 923):
```js
    shuffle(array, rng = Math.random) {
        for (let i = array.length - 1; i > 0; i--) {
            const j = Math.floor(rng() * (i + 1));
            [array[i], array[j]] = [array[j], array[i]];
        }
    }
```

- [ ] **Step 4: Run tests to verify they pass**

Run: `npx vitest run games/battle-line/backend/engine.test.js`
Expected: PASS — the new `rng seam` block passes AND all pre-existing battle-line tests still pass (default path unchanged).

- [ ] **Step 5: Commit**

```bash
git add games/battle-line/backend/engine.js games/battle-line/backend/engine.test.js
git commit -m "feat(battle-line): inject optional rng into initializeGame/shuffle"
```

---

### Task 3: Catan engine + mapGenerator RNG seam

**Files:**
- Modify: `games/catan/backend/engine.js` (module-level `shuffle`, `initialDevDeck`, the `generateBoard(...)` call inside `initializeGame`)
- Modify: `games/catan/backend/mapGenerator.js` (module-level `shuffle`, `generateBoard` signature)
- Test: `games/catan/backend/engine.test.js`

- [ ] **Step 1: Write the failing test**

```js
// games/catan/backend/engine.test.js  (add this describe block)
import { createRng } from '../../../shared/rng.js';

describe('rng seam (determinism)', () => {
  const players = [
    { playerId: 'p1', name: 'A' }, { playerId: 'p2', name: 'B' },
    { playerId: 'p3', name: 'C' }, { playerId: 'p4', name: 'D' },
  ];
  it('same seed → identical board + dev deck + start player', () => {
    const s1 = engine.initializeGame(players, {}, { rng: createRng(123) });
    const s2 = engine.initializeGame(players, {}, { rng: createRng(123) });
    expect(s1.map).toEqual(s2.map);
    expect(s1.devDeck).toEqual(s2.devDeck);
    expect(s1.currentPlayerIndex).toEqual(s2.currentPlayerIndex);
  });
  it('different seeds → different board', () => {
    const s1 = engine.initializeGame(players, {}, { rng: createRng(1) });
    const s2 = engine.initializeGame(players, {}, { rng: createRng(2) });
    expect(s1.map).not.toEqual(s2.map);
  });
});
```
> Note: if the returned state names the dev deck differently (e.g. `devCardDeck`) or the starting index differently (e.g. `startPlayerIndex`), adjust the asserted property names to the real ones in `initializeGame`'s returned object before running.

- [ ] **Step 2: Run test to verify it fails**

Run: `npx vitest run games/catan/backend/engine.test.js -t "rng seam"`
Expected: FAIL — `generateBoard` and the dev deck still call `Math.random`, so seeded boards differ between runs.

- [ ] **Step 3: Write minimal implementation**

In `games/catan/backend/mapGenerator.js`, thread rng:
```js
function shuffle(arr, rng = Math.random) {
  const a = arr.slice();
  for (let i = a.length - 1; i > 0; i--) {
    const j = Math.floor(rng() * (i + 1));
    [a[i], a[j]] = [a[j], a[i]];
  }
  return a;
}
```
Update `generateBoard` to accept and use `rng` (default `Math.random`), passing it to every `shuffle(...)` call inside (terrains, numbers, portKinds):
```js
export function generateBoard({ redTokensNotAdjacent = true, maxAttempts = 200, rng = Math.random } = {}) {
  // ... const terrains = shuffle(TERRAIN_BAG, rng); const numbers = shuffle(NUMBER_BAG, rng); ...
  // ... const portKinds = shuffle(PORT_BAG, rng); ...
}
```
In `games/catan/backend/engine.js`, thread rng into the module `shuffle` and dev deck:
```js
function shuffle(arr, rng = Math.random) {
  const a = arr.slice();
  for (let i = a.length - 1; i > 0; i--) {
    const j = Math.floor(rng() * (i + 1));
    [a[i], a[j]] = [a[j], a[i]];
  }
  return a;
}

function initialDevDeck(rng = Math.random) {
  const deck = [ /* unchanged contents */ ];
  return shuffle(deck, rng);
}
```
In `initializeGame`, pass `rng` to both the board and the dev deck:
```js
    const { map, ports, robberHex } = generateBoard({ redTokensNotAdjacent, rng });
    // ...wherever the returned state builds the dev deck, e.g.:
    //   devDeck: initialDevDeck(rng),
```
> Find the `initialDevDeck()` call in `initializeGame`'s returned object and change it to `initialDevDeck(rng)`.

- [ ] **Step 4: Run tests to verify they pass**

Run: `npx vitest run games/catan/backend/engine.test.js`
Expected: PASS — the new block passes AND all existing catan engine tests still pass.

- [ ] **Step 5: Commit**

```bash
git add games/catan/backend/engine.js games/catan/backend/mapGenerator.js games/catan/backend/engine.test.js
git commit -m "feat(catan): thread rng into board generation and dev deck"
```

---

# Phase 2 — Replay core + test infra

### Task 4: Add path aliases to `vitest.config.js`

**Files:**
- Modify: `vitest.config.js`
- Test: `platform/web/src/lib/dev/_alias.smoke.test.mjs` (temporary smoke test, deleted in Step 5)

- [ ] **Step 1: Write the failing test**

```js
// platform/web/src/lib/dev/_alias.smoke.test.mjs
import { describe, it, expect } from 'vitest';
import { createRng } from '@shared/rng';
describe('vitest alias resolution', () => {
  it('resolves @shared', () => { expect(typeof createRng).toBe('function'); });
});
```

- [ ] **Step 2: Run test to verify it fails**

Run: `npx vitest run platform/web/src/lib/dev/_alias.smoke.test.mjs`
Expected: FAIL — `Cannot find package '@shared'` (no alias configured).

- [ ] **Step 3: Write minimal implementation**

```js
// vitest.config.js
import { defineConfig } from 'vitest/config';
import path from 'path';

export default defineConfig({
  resolve: {
    alias: {
      '@shared': path.resolve(__dirname, 'shared'),
      '@games': path.resolve(__dirname, 'games'),
      '@services': path.resolve(__dirname, 'platform/web/src/core/services'),
      '@hooks': path.resolve(__dirname, 'platform/web/src/hooks'),
      '@': path.resolve(__dirname, 'platform/web/src'),
    },
  },
  test: {
    include: ['**/*.test.{js,mjs}'],
    exclude: ['**/node_modules/**', '**/dist/**', '**/.claude/**'],
    environment: 'node',
  },
});
```
> Mirror the alias targets in `platform/web/vite.config.js` (`@shared`→`../../shared`, `@games`→`../../games`, plus `@services`/`@hooks`/`@`). Confirm `@services`/`@hooks`/`@` resolve to the same dirs the frontend uses.

- [ ] **Step 4: Run test to verify it passes, then verify the whole suite still passes**

Run: `npx vitest run platform/web/src/lib/dev/_alias.smoke.test.mjs`
Expected: PASS.
Run: `npm test`
Expected: all existing tests still PASS.

- [ ] **Step 5: Delete the smoke test and commit**

```bash
rm platform/web/src/lib/dev/_alias.smoke.test.mjs
git add vitest.config.js
git commit -m "test: add path aliases to vitest config for dev-tooling tests"
```

---

### Task 5: `replayScenario` pure core (`engineRunner.js`)

**Files:**
- Create: `platform/web/src/lib/dev/engineRunner.js`
- Test: `platform/web/src/lib/dev/engineRunner.replay.test.mjs`

- [ ] **Step 1: Write the failing test**

```js
// platform/web/src/lib/dev/engineRunner.replay.test.mjs
import { describe, it, expect } from 'vitest';
import battleLine from '@games/battle-line/backend/engine.js';
import { replayScenario } from './engineRunner.js';

const seats = [{ name: 'A' }, { name: 'B' }];
const ids = ['p1', 'p2'];

describe('replayScenario', () => {
  it('replays initialize-only scenario deterministically for a fixed seed', () => {
    const scenario = { id: 'init', seats, seed: { rngSeed: 7, replay: { settings: { mode: 'TACTICS' }, actions: [] } } };
    const a = replayScenario(battleLine, scenario, { ids, viewerId: 'p1' });
    const b = replayScenario(battleLine, scenario, { ids, viewerId: 'p1' });
    expect(a.finalState).toEqual(b.finalState);
    expect(a.frames.length).toBe(1);
  });

  it('binds seats to ids in order', () => {
    const scenario = { id: 'ids', seats, seed: { rngSeed: 1, replay: { settings: { mode: 'CLASSIC' }, actions: [] } } };
    const { finalState } = replayScenario(battleLine, scenario, { ids, viewerId: 'p1' });
    expect(finalState.players.p1).toBeTruthy();
    expect(finalState.players.p2).toBeTruthy();
  });

  it('supports a literal state factory', () => {
    const scenario = { id: 'lit', seats, seed: { state: ({ ids }) => ({ phase: 'FINISHED', winner: ids[0] }) } };
    const { finalState } = replayScenario(battleLine, scenario, { ids, viewerId: 'p1' });
    expect(finalState.winner).toBe('p1');
  });

  it('throws with scenario context when seed has neither replay nor state', () => {
    const scenario = { id: 'bad', seats, seed: {} };
    expect(() => replayScenario(battleLine, scenario, { ids, viewerId: 'p1' }))
      .toThrow(/scenario "bad".*neither/);
  });
});
```

- [ ] **Step 2: Run test to verify it fails**

Run: `npx vitest run platform/web/src/lib/dev/engineRunner.replay.test.mjs`
Expected: FAIL — `./engineRunner.js` does not exist / `replayScenario` undefined.

- [ ] **Step 3: Write minimal implementation**

```js
// platform/web/src/lib/dev/engineRunner.js
// DEV-only. Re-runs a scenario through the REAL game engine to produce
// deterministic, real-redacted state frames. The pure core (replayScenario)
// takes the engine as an argument so it is unit-testable in Node; the
// Vite-glob wrapper (runScenario) lives below and is browser-only.
import { createRng } from '@shared/rng';

const clone = (x) => structuredClone(x);

/**
 * @param engine   game engine instance (default export of backend/engine.js)
 * @param scenario { id, seats, seed:{ rngSeed?, replay?:{settings,actions}, state? } }
 * @param ctx      { ids: string[], viewerId: string, seed?: number }
 * @returns { frames: object[], finalState: object }
 */
export function replayScenario(engine, scenario, { ids, viewerId, seed }) {
  const rngSeed = seed ?? scenario.seed?.rngSeed ?? 1;
  const rng = createRng(rngSeed);
  const players = scenario.seats.map((s, i) => ({
    playerId: ids[i], name: s.name, ...(s.color ? { color: s.color } : {}),
  }));

  let frames;
  if (scenario.seed?.state) {
    const st = scenario.seed.state({ ids, seats: scenario.seats });
    frames = [clone(st)];
  } else if (scenario.seed?.replay) {
    const { settings = {}, actions = [] } = scenario.seed.replay;
    let state = engine.initializeGame(players, { settings }, { rng });
    state = state?.gameState ?? state;     // battle-line returns raw; others may wrap
    frames = [clone(state)];
    actions.forEach((a, n) => {
      let res;
      try {
        res = engine.processAction(state, ids[a.seat], { type: a.type, payload: a.payload ?? {} }, { rng });
      } catch (e) {
        throw new Error(`scenario "${scenario.id}" action #${n} (${a.type}) threw: ${e.message}`);
      }
      if (res && res.error) {
        throw new Error(`scenario "${scenario.id}" action #${n} (${a.type}): ${res.error}`);
      }
      frames.push(clone(state));
    });
  } else {
    throw new Error(`scenario "${scenario.id}" has neither seed.replay nor seed.state`);
  }

  const view = (s) => (typeof engine.getStateForPlayer === 'function' ? engine.getStateForPlayer(s, viewerId) : s);
  const filtered = frames.map(view);
  return { frames: filtered, finalState: filtered[filtered.length - 1] };
}
```

- [ ] **Step 4: Run test to verify it passes**

Run: `npx vitest run platform/web/src/lib/dev/engineRunner.replay.test.mjs`
Expected: PASS (4 tests).

- [ ] **Step 5: Commit**

```bash
git add platform/web/src/lib/dev/engineRunner.js platform/web/src/lib/dev/engineRunner.replay.test.mjs
git commit -m "feat(dev): add replayScenario pure core (seeded engine replay + redaction)"
```

---

### Task 6: `devRegistry` validators + glob discovery

**Files:**
- Create: `platform/web/src/lib/dev/devRegistry.js`
- Test: `platform/web/src/lib/dev/devRegistry.test.mjs`

- [ ] **Step 1: Write the failing test** (pure validators only — the glob is browser-only and not unit-tested)

```js
// platform/web/src/lib/dev/devRegistry.test.mjs
import { describe, it, expect } from 'vitest';
import { validateScenario, assignIds } from './devRegistry.js';

describe('validateScenario', () => {
  const ok = { id: 'x', seats: [{ name: 'A' }, { name: 'B' }], seed: { replay: { actions: [] } } };
  it('accepts a valid replay scenario', () => { expect(validateScenario(ok)).toEqual({ valid: true }); });
  it('accepts a valid state scenario', () => {
    expect(validateScenario({ id: 'y', seats: [{ name: 'A' }], seed: { state: () => ({}) } })).toEqual({ valid: true });
  });
  it('rejects missing id', () => { expect(validateScenario({ ...ok, id: undefined }).valid).toBe(false); });
  it('rejects empty seats', () => { expect(validateScenario({ ...ok, seats: [] }).valid).toBe(false); });
  it('rejects both replay and state', () => {
    expect(validateScenario({ ...ok, seed: { replay: { actions: [] }, state: () => ({}) } }).valid).toBe(false);
  });
  it('rejects neither replay nor state', () => {
    expect(validateScenario({ ...ok, seed: {} }).valid).toBe(false);
  });
});

describe('assignIds', () => {
  it('view/animate: viewer seat gets myId, others get dev-seat-N', () => {
    expect(assignIds(3, { mode: 'view', seat: 1, myId: 'ME' })).toEqual(['dev-seat-0', 'ME', 'dev-seat-2']);
  });
  it('live: host seat 0 gets myId, others come from botIds', () => {
    expect(assignIds(3, { mode: 'live', myId: 'HOST', botIds: ['b1', 'b2'] })).toEqual(['HOST', 'b1', 'b2']);
  });
});
```

- [ ] **Step 2: Run test to verify it fails**

Run: `npx vitest run platform/web/src/lib/dev/devRegistry.test.mjs`
Expected: FAIL — module/functions undefined.

- [ ] **Step 3: Write minimal implementation**

```js
// platform/web/src/lib/dev/devRegistry.js
// DEV-only. Discovers games/<id>/frontend/devScenarios.js via Vite glob and
// validates/normalizes scenarios. Pure helpers (validateScenario, assignIds)
// are unit-tested in Node; the glob block is browser-only.
import { GAME_REGISTRY } from '@shared/game-registry';

export function validateScenario(sc) {
  if (!sc || !sc.id) return { valid: false, reason: 'missing id' };
  if (!Array.isArray(sc.seats) || sc.seats.length === 0) return { valid: false, reason: 'empty seats' };
  const hasReplay = !!sc.seed?.replay;
  const hasState = typeof sc.seed?.state === 'function';
  if (hasReplay && hasState) return { valid: false, reason: 'both replay and state' };
  if (!hasReplay && !hasState) return { valid: false, reason: 'neither replay nor state' };
  return { valid: true };
}

/**
 * Map seat indices → real player ids per mode.
 *  - view/animate: seat `seat` = myId; others = synthetic 'dev-seat-<i>'
 *  - live:         seat 0 = myId (host); seats 1.. = botIds[i-1]
 */
export function assignIds(seatCount, { mode, seat = 0, myId, botIds = [] }) {
  if (mode === 'live') {
    return Array.from({ length: seatCount }, (_, i) => (i === 0 ? myId : botIds[i - 1]));
  }
  return Array.from({ length: seatCount }, (_, i) => (i === seat ? myId : `dev-seat-${i}`));
}

// ─── Browser-only glob discovery ───────────────────────────────────────────
const MODULES = import.meta.glob('../../../../../games/*/frontend/devScenarios.js', { eager: true });

function folderFromPath(p) { const m = p.match(/games\/([^/]+)\//); return m ? m[1] : null; }
function folderToGame(folder) {
  if (!folder) return null;
  const candidates = [folder, folder.replace(/-/g, '_')];
  return GAME_REGISTRY.find((g) => candidates.includes(g.id));
}

/** @returns Array<{ gameId, gameName, gameIcon, presets, ...scenario }> */
export function listScenarios() {
  const out = [];
  for (const [pathKey, mod] of Object.entries(MODULES)) {
    const game = folderToGame(folderFromPath(pathKey));
    if (!game || !game.enabled) continue;
    const scenarios = Array.isArray(mod.scenarios) ? mod.scenarios : [];
    for (const sc of scenarios) {
      const v = validateScenario(sc);
      if (!v.valid) { console.error(`[devRegistry] ${pathKey} scenario "${sc?.id}": ${v.reason}`); continue; }
      out.push({ gameId: game.id, gameName: game.name_ch || game.name_en, gameIcon: game.icon, presets: mod.presets || {}, ...sc });
    }
  }
  return out;
}

export function getScenario(gameId, scenarioId) {
  return listScenarios().find((s) => s.gameId === gameId && s.id === scenarioId) || null;
}
```
> The glob path climbs from `platform/web/src/lib/dev/` to repo root: `../../../../../games/*/...` (five `..`). Verify the depth matches the file's location before relying on it in the browser.

- [ ] **Step 4: Run test to verify it passes**

Run: `npx vitest run platform/web/src/lib/dev/devRegistry.test.mjs`
Expected: PASS (8 tests). (Node ignores the `import.meta.glob` line — it evaluates to an empty object outside Vite, which is fine since the tests only call the pure helpers.)
> If Node errors on `import.meta.glob`, move the glob+`listScenarios`+`getScenario` into a separate `devRegistry.glob.js` that imports the validators, and re-point the React code there. Keep `validateScenario`/`assignIds` import-clean for Node.

- [ ] **Step 5: Commit**

```bash
git add platform/web/src/lib/dev/devRegistry.js platform/web/src/lib/dev/devRegistry.test.mjs
git commit -m "feat(dev): devRegistry — scenario validation, seat->id mapping, glob discovery"
```

---

# Phase 3 — Platform plumbing (UI; old panels coexist)

### Task 7: `devChannel.js` + `runScenario` glob wrapper

**Files:**
- Create: `platform/web/src/lib/dev/devChannel.js`
- Modify: `platform/web/src/lib/dev/engineRunner.js` (append browser-only `loadEngine`/`runScenario`)

- [ ] **Step 1: Add `devChannel.js`**

```js
// platform/web/src/lib/dev/devChannel.js
// DEV-only. Feed states to the game component through its OWN socket
// subscription, so the component cannot tell a real server from a replay.
import { socket } from '@services/socket';
export function injectInbound(event, payload) {
  socket.listeners(event).forEach((fn) => fn(payload));
}
```

- [ ] **Step 2: Append the Vite-glob engine loader to `engineRunner.js`**

```js
// ── Browser-only: lazily import a game's engine and run a scenario ──────────
const ENGINES = import.meta.glob('../../../../../games/*/backend/engine.js');

function engineLoaderFor(gameId) {
  const folder = gameId.replace(/_/g, '-');
  for (const [pathKey, loader] of Object.entries(ENGINES)) {
    if (pathKey.includes(`/games/${folder}/`)) return loader;
  }
  return null;
}

/** Browser entry: lazy-load the engine, then replay. */
export async function runScenario(gameId, scenario, ctx) {
  const loader = engineLoaderFor(gameId);
  if (!loader) throw new Error(`No engine found for game '${gameId}'`);
  const mod = await loader();
  const engine = mod.default || mod;
  return replayScenario(engine, scenario, ctx);
}
```

- [ ] **Step 3: Verify the Node tests still pass (replay core untouched)**

Run: `npx vitest run platform/web/src/lib/dev/engineRunner.replay.test.mjs`
Expected: PASS (the appended glob is inert in Node; the pure core is unchanged).

- [ ] **Step 4: Lint**

Run: `npm run lint --workspace platform/web`
Expected: no errors in the new/modified files.

- [ ] **Step 5: Commit**

```bash
git add platform/web/src/lib/dev/devChannel.js platform/web/src/lib/dev/engineRunner.js
git commit -m "feat(dev): add devChannel.injectInbound and runScenario engine loader"
```

---

### Task 8: Extract `GameMount.jsx` from `Game.jsx`

**Files:**
- Create: `platform/web/src/components/GameMount.jsx`
- Modify: `platform/web/src/pages/Game.jsx`

- [ ] **Step 1: Create `GameMount.jsx`** (the lazy-import + Suspense + error UI currently inline in Game.jsx)

```jsx
// platform/web/src/components/GameMount.jsx
import { Suspense, lazy, useMemo } from 'react';
import { getGameRegistry } from '@shared/game-registry';

const LoadingScreen = () => (
  <div className="min-h-screen flex items-center justify-center bg-neutral-100">
    <div className="text-center">
      <div className="animate-spin rounded-full h-12 w-12 border-b-2 border-blue-600 mx-auto mb-4"></div>
      <p className="text-neutral-600 font-medium">游戏加载中...</p>
    </div>
  </div>
);

const ErrorScreen = ({ onBackToLobby }) => (
  <div className="min-h-screen flex items-center justify-center bg-neutral-100">
    <div className="text-center">
      <h1 className="text-3xl font-bold text-neutral-900 mb-4">⚠️ 游戏加载失败</h1>
      <p className="text-neutral-600 mb-6">该游戏暂时无法加载，请返回大厅重试</p>
      <button onClick={onBackToLobby} className="px-6 py-3 bg-blue-600 text-white rounded-xl font-bold hover:bg-blue-700">返回大厅</button>
    </div>
  </div>
);

/** Mounts the real game component for a gameDef with the given props. */
export default function GameMount({ gameDef, onBackToLobby, ...props }) {
  const reg = getGameRegistry(gameDef?.id);
  const GameComponent = useMemo(
    () => (reg && reg.enabled ? lazy(() => reg.frontend.componentPath()) : null),
    [reg]
  );
  if (!GameComponent) return <ErrorScreen onBackToLobby={onBackToLobby} />;
  return (
    <Suspense fallback={<LoadingScreen />}>
      <GameComponent gameDef={gameDef} onBackToLobby={onBackToLobby} {...props} />
    </Suspense>
  );
}
```

- [ ] **Step 2: Rewrite `Game.jsx` to use `GameMount`** (preserve all current behavior: preview-mode effect, missing-state redirect, prop contract)

```jsx
// platform/web/src/pages/Game.jsx
import { useEffect } from 'react';
import { getEnabledGames } from '@shared/game-registry';
import { useParams, useLocation, useNavigate } from 'react-router-dom';
import { setPreviewMode } from '../core/services/socket';
import GameMount from '../components/GameMount';

export default function Game() {
  const { gameId, roomId } = useParams();
  const location = useLocation();
  const navigate = useNavigate();

  const gameDef = getEnabledGames().find((g) => g.id === gameId);
  const initialGameState = location.state?.gameState;
  const initialRoomData = location.state?.room;
  const isPreview = !!location.state?.preview;

  useEffect(() => { setPreviewMode(isPreview); return () => setPreviewMode(false); }, [isPreview]);

  if (!gameDef) { navigate('/'); return null; }
  if (!initialGameState) { navigate(`/${gameId}/${roomId}`); return null; }

  return (
    <GameMount
      gameDef={gameDef}
      initialRoomData={initialRoomData}
      initialGameState={initialGameState}
      previewMode={isPreview}
      onBackToLobby={() => navigate('/')}
      onBackToRoom={() => navigate(`/${gameId}/${roomId}`)}
    />
  );
}
```

- [ ] **Step 3: Lint**

Run: `npm run lint --workspace platform/web`
Expected: no errors.

- [ ] **Step 4: Smoke-check existing gameplay still mounts**

Run: `npm run dev` (background), then in a browser create a room and start any game (e.g. battle-line) — it must render exactly as before. Stop the dev server.
Expected: game mounts and plays; no console errors.

- [ ] **Step 5: Commit**

```bash
git add platform/web/src/components/GameMount.jsx platform/web/src/pages/Game.jsx
git commit -m "refactor: extract GameMount from Game.jsx for reuse by DevScenario"
```

---

### Task 9: `liveSession.js`

**Files:**
- Create: `platform/web/src/lib/dev/liveSession.js`

- [ ] **Step 1: Implement the bot session** (adapted from `debugBots.js#spawnDebugSession` + `DebugGamePanel` orchestration; seed comes from `runScenario`, so NO id remapping)

```js
// platform/web/src/lib/dev/liveSession.js
// DEV-only. Creates a real room, spawns deterministic bots, starts the game,
// then seeds it with a replay-derived final state (real ids baked in → no remap).
import { io as ioc } from 'socket.io-client';
import { socket } from '@services/socket';
import { runScenario } from './engineRunner.js';
import { assignIds } from './devRegistry.js';

const emitAck = (sock, event, payload, ms = 4000) => new Promise((resolve, reject) => {
  const t = setTimeout(() => reject(new Error(`Ack timeout: ${event}`)), ms);
  sock.emit(event, payload, (resp) => { clearTimeout(t); resolve(resp); });
});
const waitFor = (sock, event, ms = 5000) => new Promise((resolve, reject) => {
  const t = setTimeout(() => reject(new Error(`Timeout: ${event}`)), ms);
  sock.once(event, (d) => { clearTimeout(t); resolve(d); });
});

function makeReactor(sock, botId, presets, script, delayMs) {
  let lastSig = null; let pending = null;
  const pick = (kind, name) => presets?.[kind]?.[name] || null;
  const actionFor = (state) => {
    if (!state?.players) return null;
    const me = Array.isArray(state.players) ? state.players.find((p) => p.id === botId) : state.players[botId];
    // discard interrupt
    if (state.pendingDiscards?.[botId]) { const fn = pick('discard', script.onDiscard || 'highest'); return fn ? fn(state, botId) : null; }
    const pt = state.pendingTrade;
    if (pt && pt.proposerId !== botId && (!pt.targetIds || pt.targetIds.includes(botId))) {
      const fn = pick('trade', script.onTradeOffer || 'reject'); return fn ? fn(state, botId) : null;
    }
    const current = Array.isArray(state.players) ? state.players[state.currentPlayerIndex] : null;
    const isMyTurn = current ? current.id === botId : state.turn === botId;
    if (!isMyTurn) return null;
    if (state.phase === 'SETUP_ROUND_1' || state.phase === 'SETUP_ROUND_2') { const fn = pick('setup', script.onSetup || 'first-legal'); return fn ? fn(state, botId) : null; }
    const fn = pick('turn', script.onMyTurn || 'minimal'); return fn ? fn(state, botId) : null;
  };
  return {
    onState(state) {
      if (pending) return;
      const action = actionFor(state); if (!action) return;
      const sig = JSON.stringify(action); if (sig === lastSig) return; lastSig = sig;
      pending = setTimeout(() => { pending = null; try { sock.emit('GAME_ACTION', action); } catch (e) { console.warn('[liveSession] emit failed', e); } }, delayMs);
    },
    cancel() { if (pending) { clearTimeout(pending); pending = null; } },
  };
}

/**
 * @param scenario  resolved scenario (from devRegistry.getScenario)
 * @param opts      { hostPlayerId, seat, seed, speed }
 * @returns         { roomId, room, gameState, stop() }
 */
export async function startLiveSession(scenario, { hostPlayerId, seed, speed = 700 }) {
  const seatCount = scenario.seats.length;
  const botCount = seatCount - 1;

  const created = await emitAck(socket, 'JOIN_OR_CREATE_ROOM', { roomId: null, playerName: 'Debug Host', gameType: scenario.gameId });
  if (!created?.success) throw new Error(created?.error || 'Create failed');
  const roomId = created.room.id;

  const settled = waitFor(socket, 'ROOM_UPDATED');
  socket.emit('CHANGE_SETTINGS', { maxPlayers: seatCount });
  await settled;

  const baseUrl = window.location.origin;
  const bots = [];
  for (let i = 0; i < botCount; i++) {
    const botId = `bot-${i + 1}-${String(roomId).slice(0, 8)}`;
    const sock = ioc(baseUrl, { auth: { playerId: botId }, transports: ['websocket'], forceNew: true, reconnection: false });
    await new Promise((resolve, reject) => { const t = setTimeout(() => reject(new Error(`Bot ${i} connect timeout`)), 3000); sock.once('connect', () => { clearTimeout(t); resolve(); }); sock.once('connect_error', reject); });
    const jr = await emitAck(sock, 'JOIN_OR_CREATE_ROOM', { roomId, playerName: `Bot ${i + 1}`, gameType: scenario.gameId });
    if (!jr?.success) { sock.disconnect(); throw new Error(`Bot ${i} join failed: ${jr?.error}`); }
    await emitAck(sock, 'TAKE_SEAT', { seatIndex: i + 1 });
    bots.push({ sock, botId });
  }

  await emitAck(socket, 'TAKE_SEAT', { seatIndex: 0 });
  const started = waitFor(socket, 'GAME_STARTED', 5000);
  const startAck = await emitAck(socket, 'START_GAME', {});
  if (!startAck?.success) throw new Error(startAck?.error || 'Start failed');
  const startedPayload = await started;
  let finalState = startedPayload.gameState;
  let room = startedPayload.room;

  // Seed (replay-derived; real ids already in place).
  if (scenario.seed?.replay || scenario.seed?.state) {
    const ids = assignIds(seatCount, { mode: 'live', myId: hostPlayerId, botIds: bots.map((b) => b.botId) });
    const { finalState: seeded } = await runScenario(scenario.gameId, scenario, { ids, viewerId: hostPlayerId, seed });
    const echo = waitFor(socket, 'GAME_STATE_UPDATED', 3000);
    socket.emit('DEV_SEED_STATE', { roomId, gameType: scenario.gameId, gameState: seeded });
    finalState = await echo;
  }

  // Wire bot reactors after seeding.
  for (const b of bots) {
    const script = scenario.bots?.[bots.indexOf(b) + 1] || {};
    const reactor = makeReactor(b.sock, b.botId, scenario.presets, script, speed);
    b.reactor = reactor;
    b.sock.on('GAME_STATE_UPDATED', (s) => reactor.onState(s));
  }

  return {
    roomId, room, gameState: finalState,
    stop() { for (const b of bots) { try { b.reactor?.cancel(); } catch {} try { b.sock.removeAllListeners(); b.sock.disconnect(); } catch {} } },
  };
}
```
> This deliberately drops `expectedSeatCount` and the recursive `remap()` — the seed already carries real ids because `runScenario` ran `initializeGame` with `ids`.

- [ ] **Step 2: Lint**

Run: `npm run lint --workspace platform/web`
Expected: no errors.

- [ ] **Step 3: Commit**

```bash
git add platform/web/src/lib/dev/liveSession.js
git commit -m "feat(dev): liveSession — deterministic bots + replay-derived DEV_SEED_STATE (no remap)"
```

---

### Task 10: `DevScenario.jsx` route page + `window.__dev` hook

**Files:**
- Create: `platform/web/src/pages/DevScenario.jsx`

- [ ] **Step 1: Implement the page**

```jsx
// platform/web/src/pages/DevScenario.jsx
// DEV-only route: /dev/:gameId/:scenarioId?mode=view|animate|live&seat=0&seed=&speed=
import { useEffect, useRef, useState } from 'react';
import { useParams, useSearchParams, useNavigate } from 'react-router-dom';
import { getEnabledGames } from '@shared/game-registry';
import { setPreviewMode } from '../core/services/socket';
import { useIdentity } from '@hooks/useIdentity';
import { getScenario, assignIds } from '../lib/dev/devRegistry.js';
import { runScenario } from '../lib/dev/engineRunner.js';
import { injectInbound } from '../lib/dev/devChannel.js';
import { startLiveSession } from '../lib/dev/liveSession.js';
import GameMount from '../components/GameMount';

const ErrorBox = ({ msg, onBack }) => (
  <div className="min-h-screen flex items-center justify-center bg-neutral-100">
    <div className="text-center max-w-lg">
      <h1 className="text-2xl font-bold text-red-700 mb-3">Dev scenario error</h1>
      <pre className="text-sm text-neutral-700 whitespace-pre-wrap mb-6">{msg}</pre>
      <button onClick={onBack} className="px-6 py-3 bg-blue-600 text-white rounded-xl font-bold">返回大厅</button>
    </div>
  </div>
);

export default function DevScenario() {
  const { gameId, scenarioId } = useParams();
  const [params] = useSearchParams();
  const navigate = useNavigate();
  const myId = useIdentity();

  const mode = params.get('mode') || 'view';
  const seat = Number(params.get('seat') || 0);
  const seed = params.get('seed') != null ? Number(params.get('seed')) : undefined;
  const speed = params.get('speed') != null ? Number(params.get('speed')) : (mode === 'animate' ? 900 : 700);

  const [error, setError] = useState(null);
  const [ready, setReady] = useState(false);
  const [mount, setMount] = useState(null);   // { gameDef, initialGameState, initialRoomData }
  const liveRef = useRef(null);
  const timerRef = useRef(null);

  if (!import.meta.env.DEV) { navigate('/'); return null; }

  useEffect(() => {
    let cancelled = false;
    const gameDef = getEnabledGames().find((g) => g.id === gameId);
    const scenario = getScenario(gameId, scenarioId);
    if (!gameDef || !scenario) { setError(`Unknown scenario ${gameId}/${scenarioId}`); return; }

    const room = { id: mode === 'live' ? undefined : 'DEV', hostId: undefined, gameId, status: 'playing',
      settings: scenario.seed?.replay?.settings || {},
      players: scenario.seats.map((s, i) => ({ playerId: `seat-${i}`, name: s.name, seated: true })) };

    async function go() {
      try {
        if (mode === 'live') {
          const session = await startLiveSession(scenario, { hostPlayerId: myId, seat, seed, speed });
          if (cancelled) { session.stop(); return; }
          liveRef.current = session;
          navigate(`/${gameId}/${session.roomId}/play`, { state: { gameState: session.gameState, room: session.room } });
          return;
        }
        setPreviewMode(true);
        const ids = assignIds(scenario.seats.length, { mode, seat, myId });
        const viewerId = ids[seat];
        const { frames } = await runScenario(gameId, scenario, { ids, viewerId, seed });
        if (cancelled) return;
        setMount({ gameDef, initialGameState: frames[0], initialRoomData: room });
        setReady(true);

        // window.__dev stepper
        let index = 0;
        const apply = (i) => { index = Math.max(0, Math.min(frames.length - 1, i)); injectInbound('GAME_STATE_UPDATED', frames[index]); };
        window.__dev = {
          get frames() { return frames; }, get index() { return index; },
          getState: () => frames[index],
          seek: apply, step: (n = 1) => apply(index + n),
          play: (ms = speed) => { clearInterval(timerRef.current); timerRef.current = setInterval(() => { if (index >= frames.length - 1) { clearInterval(timerRef.current); return; } apply(index + 1); }, ms); },
          pause: () => clearInterval(timerRef.current),
        };
        // First frame after mount; auto-play in animate mode.
        setTimeout(() => { injectInbound('GAME_STATE_UPDATED', frames[0]); if (mode === 'animate' && frames.length > 1) window.__dev.play(speed); }, 0);
      } catch (e) { if (!cancelled) setError(e.message || String(e)); }
    }
    go();

    return () => {
      cancelled = true;
      clearInterval(timerRef.current);
      try { liveRef.current?.stop(); } catch {}
      delete window.__dev;
      setPreviewMode(false);
    };
  }, [gameId, scenarioId, mode, seat, seed, speed, myId, navigate]);

  if (error) return <ErrorBox msg={error} onBack={() => navigate('/')} />;
  if (!ready || !mount) return <div className="min-h-screen flex items-center justify-center text-neutral-500">运行场景中…</div>;

  return (
    <GameMount
      gameDef={mount.gameDef}
      initialRoomData={mount.initialRoomData}
      initialGameState={mount.initialGameState}
      previewMode
      onBackToLobby={() => navigate('/')}
      onBackToRoom={() => navigate('/')}
    />
  );
}
```
> The game component reads live state via its `useGameState` subscription; `injectInbound('GAME_STATE_UPDATED', …)` drives that subscription. `setPreviewMode(true)` swallows any outbound emits the component makes in view/animate.

- [ ] **Step 2: Lint**

Run: `npm run lint --workspace platform/web`
Expected: no errors.

- [ ] **Step 3: Commit**

```bash
git add platform/web/src/pages/DevScenario.jsx
git commit -m "feat(dev): DevScenario route page (view/animate/live) + window.__dev stepper"
```

---

### Task 11: Register the `/dev` route in `App.jsx`

**Files:**
- Modify: `platform/web/src/App.jsx`

- [ ] **Step 1: Add a dev-only lazy route**

Near the top of `App.jsx` (after the other imports):
```jsx
import { lazy, Suspense } from 'react';
const DevScenario = import.meta.env.DEV ? lazy(() => import('./pages/DevScenario.jsx')) : null;
```
Inside `<Routes>`, after the `/:gameId/:roomId/play` route:
```jsx
{import.meta.env.DEV && DevScenario && (
  <Route path="/dev/:gameId/:scenarioId" element={
    <Suspense fallback={<div className="min-h-screen flex items-center justify-center text-neutral-500">加载…</div>}>
      <DevScenario />
    </Suspense>
  } />
)}
```
> If `App.jsx` already imports `lazy`/`Suspense`, don't re-import — merge into the existing import.

- [ ] **Step 2: Lint + build (prod build must tree-shake the dev route)**

Run: `npm run lint --workspace platform/web`
Run: `npm run build --workspace platform/web`
Expected: lint clean; build succeeds. (`import.meta.env.DEV` is `false` in the prod build, so the route + lazy import drop out.)

- [ ] **Step 3: Commit**

```bash
git add platform/web/src/App.jsx
git commit -m "feat(dev): register dev-only /dev/:gameId/:scenarioId route"
```

---

### Task 12: `DevPanel.jsx` + mount in Lobby (coexisting with old panels)

**Files:**
- Create: `platform/web/src/components/DevPanel.jsx`
- Modify: `platform/web/src/pages/Lobby.jsx`

- [ ] **Step 1: Implement the panel** (lists scenarios; each row links to the three `/dev` URLs; seat selector replaces A/B)

```jsx
// platform/web/src/components/DevPanel.jsx
import { useMemo, useState } from 'react';
import { Link } from 'react-router-dom';
import { Wrench } from 'lucide-react';
import { listScenarios } from '../lib/dev/devRegistry.js';

export function DevPanel() {
  if (!import.meta.env.DEV) return null;
  const scenarios = useMemo(() => listScenarios(), []);
  const [seat, setSeat] = useState(0);

  if (scenarios.length === 0) return null;
  return (
    <div className="mt-8">
      <div className="mb-3 flex items-center gap-2 text-amber-700 dark:text-amber-400">
        <Wrench size={16} />
        <span className="text-sm font-bold uppercase tracking-wider">Dev Scenarios</span>
        <span className="text-[10px] font-bold px-1.5 py-0.5 rounded bg-amber-100 text-amber-700 dark:bg-amber-950 dark:text-amber-400">dev only</span>
        <label className="ml-auto text-xs flex items-center gap-1">视角座位:
          <input type="number" min={0} value={seat} onChange={(e) => setSeat(Math.max(0, Number(e.target.value) || 0))}
            className="w-12 px-1 py-0.5 rounded border border-amber-400/40 bg-white dark:bg-neutral-900" />
        </label>
      </div>
      <div className="grid grid-cols-1 sm:grid-cols-2 gap-2 sm:gap-3">
        {scenarios.map((sc) => {
          const base = `/dev/${sc.gameId}/${sc.id}?seat=${seat}`;
          return (
            <div key={`${sc.gameId}:${sc.id}`} className="flex flex-col gap-1 px-4 py-3 rounded-xl border border-dashed border-amber-400/50 dark:border-amber-500/30">
              <div className="flex items-center gap-2">
                <span className="text-xl">{sc.gameIcon}</span>
                <div className="min-w-0 flex-1">
                  <div className="text-sm font-bold truncate">{sc.gameName}</div>
                  <div className="text-xs text-amber-700 dark:text-amber-400 truncate">{sc.label || sc.id}</div>
                </div>
              </div>
              {sc.description && <div className="text-[11px] text-neutral-500 leading-snug line-clamp-2">{sc.description}</div>}
              <div className="flex gap-2 mt-1 text-xs font-bold">
                <Link to={`${base}&mode=view`} className="px-2 py-1 rounded bg-amber-100 dark:bg-amber-950/40 text-amber-800 dark:text-amber-300">👁 View</Link>
                <Link to={`${base}&mode=animate`} className="px-2 py-1 rounded bg-amber-100 dark:bg-amber-950/40 text-amber-800 dark:text-amber-300">🎬 Animate</Link>
                {sc.bots && <Link to={`${base}&mode=live`} className="px-2 py-1 rounded bg-emerald-100 dark:bg-emerald-950/40 text-emerald-800 dark:text-emerald-300">🤖 Play</Link>}
              </div>
            </div>
          );
        })}
      </div>
    </div>
  );
}
```

- [ ] **Step 2: Mount in `Lobby.jsx`** (alongside the existing panels for now)

Add the import near line 15:
```jsx
import { DevPanel } from '../components/DevPanel';
```
Render it just above the existing `<DevPreviewPanel />` (≈ line 87):
```jsx
                <DevPanel />
                <DevPreviewPanel />
                <DebugGamePanel />
```

- [ ] **Step 3: Lint**

Run: `npm run lint --workspace platform/web`
Expected: no errors.

- [ ] **Step 4: Commit**

```bash
git add platform/web/src/components/DevPanel.jsx platform/web/src/pages/Lobby.jsx
git commit -m "feat(dev): DevPanel listing scenarios with view/animate/play links (coexists with old panels)"
```

---

# Phase 4 — Author scenarios + anti-drift net

### Task 13: `games/battle-line/frontend/devScenarios.js`

**Files:**
- Create: `games/battle-line/frontend/devScenarios.js`

- [ ] **Step 1: Author the file** — port the three existing `previewState.js` scenarios. `endgame-winner` and `scout-9-cards` are not reachable by simple legal play → use a literal `state` factory (lift the existing literal `gameState`, replacing `A`/`B` with `ids[0]`/`ids[1]`). A reachable opening → `replay`.

```js
// games/battle-line/frontend/devScenarios.js
import { FLAG_STATUS, FLAG_ENVIRONMENT, TACTICS_TYPES } from '../shared/constants.js';

const troop = (suit, value) => ({ id: `${suit}-${value}`, suit, value });

export const presets = {};   // battle-line has no bots yet; live mode hidden until added

export const scenarios = [
  {
    id: 'fresh-tactics',
    label: '开局 · TACTICS',
    description: '全新发牌的 TACTICS 开局（replay，固定 seed）。',
    seats: [{ name: '红方 You' }, { name: '蓝方 Opp' }],
    seed: { rngSeed: 42, replay: { settings: { mode: 'TACTICS' }, actions: [] } },
  },
  {
    id: 'endgame-winner',
    label: 'Endgame · 红方 wins',
    description: '游戏结束、winner banner（literal state）。',
    seats: [{ name: '红方 (P1, 赢)' }, { name: '蓝方 (P2, 输)' }],
    seed: { state: ({ ids: [A, B] }) => ({
      mode: 'CLASSIC', phase: 'FINISHED', subPhase: 'PLAYING', turn: A, winner: A,
      troopDeck: new Array(20).fill({ id: 'back', suit: '?', value: 0 }), tacticsDeck: [], discardPile: [troop('Black', 1)],
      flags: [
        { status: FLAG_STATUS.P1_CLAIMED, environment: FLAG_ENVIRONMENT.NONE, claimedBy: A, completedOrder: [A], cards: { [A]: [troop('Black',9),troop('Black',8),troop('Black',7)], [B]: [troop('Pink',1)] } },
        { status: FLAG_STATUS.P1_CLAIMED, environment: FLAG_ENVIRONMENT.NONE, claimedBy: A, completedOrder: [A], cards: { [A]: [troop('Green',6),troop('Green',5),troop('Green',4)], [B]: [troop('Orange',2)] } },
        { status: FLAG_STATUS.P1_CLAIMED, environment: FLAG_ENVIRONMENT.NONE, claimedBy: A, completedOrder: [A], cards: { [A]: [troop('Orange',10),troop('Pink',10),troop('Teal',10)], [B]: [troop('Black',3)] } },
        ...Array.from({ length: 6 }, () => ({ status: FLAG_STATUS.UNCLAIMED, environment: FLAG_ENVIRONMENT.NONE, claimedBy: null, completedOrder: [], cards: { [A]: [], [B]: [] } })),
      ],
      players: {
        [A]: { id: A, name: '红方 You', color: '#dc2626', hand: [troop('Purple',4)], claimedCount: 3, claimChances: 3, tacticsPlayed: 0, usedLeader: false },
        [B]: { id: B, name: '蓝方 Opp', color: '#2563eb', hand: [], claimedCount: 0, claimChances: 3, tacticsPlayed: 0, usedLeader: false },
      },
      message: '红方 You 赢得了战争！',
    }) },
  },
];
```
> Keep `scout-9-cards` as a third `state` scenario if desired — lift it verbatim from `previewState.js`, swapping `A`/`B` for `ids[0]`/`ids[1]`. (Optional; not required for parity if you decide to retire it.)

- [ ] **Step 2: Lint**

Run: `npm run lint --workspace platform/web`
Expected: no errors.

- [ ] **Step 3: Commit**

```bash
git add games/battle-line/frontend/devScenarios.js
git commit -m "feat(battle-line): add unified devScenarios (replay opening + literal endgame)"
```

---

### Task 14: Anti-drift test net

**Files:**
- Create: `platform/web/src/lib/dev/devScenarios.drift.test.mjs`

- [ ] **Step 1: Write the test** (imports each game's engine + scenarios explicitly — no glob — and replays every `replay` scenario)

```js
// platform/web/src/lib/dev/devScenarios.drift.test.mjs
import { describe, it, expect } from 'vitest';
import { replayScenario } from './engineRunner.js';
import { validateScenario } from './devRegistry.js';

import battleLineEngine from '@games/battle-line/backend/engine.js';
import { scenarios as battleLineScenarios } from '@games/battle-line/frontend/devScenarios.js';
// Catan added in Task 15:
// import catanEngine from '@games/catan/backend/engine.js';
// import { scenarios as catanScenarios } from '@games/catan/frontend/devScenarios.js';

const GAMES = [
  { name: 'battle-line', engine: battleLineEngine, scenarios: battleLineScenarios },
  // { name: 'catan', engine: catanEngine, scenarios: catanScenarios },
];

describe('dev scenarios — anti-drift', () => {
  for (const g of GAMES) {
    describe(g.name, () => {
      for (const sc of g.scenarios) {
        it(`"${sc.id}" is structurally valid`, () => { expect(validateScenario(sc)).toEqual({ valid: true }); });
        it(`"${sc.id}" runs without engine error`, () => {
          const ids = sc.seats.map((_, i) => `p${i}`);
          const { finalState, frames } = replayScenario(g.engine, sc, { ids, viewerId: ids[0] });
          expect(frames.length).toBeGreaterThanOrEqual(1);
          expect(finalState).toBeTruthy();
        });
      }
    });
  }
});
```

- [ ] **Step 2: Run test to verify it passes**

Run: `npx vitest run platform/web/src/lib/dev/devScenarios.drift.test.mjs`
Expected: PASS for every battle-line scenario.

- [ ] **Step 3: Commit**

```bash
git add platform/web/src/lib/dev/devScenarios.drift.test.mjs
git commit -m "test(dev): anti-drift net replays every scenario through the real engine"
```

---

### Task 15: `games/catan/frontend/devScenarios.js` (+ extend drift test)

**Files:**
- Create: `games/catan/frontend/devScenarios.js`
- Modify: `platform/web/src/lib/dev/devScenarios.drift.test.mjs`

- [ ] **Step 1: Author the file** — migrate `previewState.js` scenarios + `debugBot.js` `presets`/`bots` into one file. `mid-game` and `end-game` (contrived) → `state` factories (lift the existing literal `gameState`, mapping abstract `A`/`B`/extra slots to `ids[i]`). `roll-production` is near-opening → `replay` (setup placements then `ROLL_DICE`). Bring `presets` over verbatim from `debugBot.js` (the `TURN/TRADE/DISCARD/SETUP` maps), and express per-seat scripts via `bots: { 1: {...}, 2: {...}, 3: {...} }`.

```js
// games/catan/frontend/devScenarios.js  (skeleton — fill bodies from previewState.js + debugBot.js)
import { TERRAINS, PHASES, DEV_CARDS } from '../shared/constants.js';
import { canPlaceSettlement, canPlaceSetupRoad, canPlaceRoad } from '../shared/placementRules.js';
import { allLandVertices, allLandEdges } from '../shared/hexGeometry.js';

export const presets = {
  turn:    { /* minimal(state, botId) { … }  ← copy from debugBot.js TURN_PRESETS */ },
  trade:   { accept: () => ({ type: 'RESPOND_TRADE', payload: { response: 'accept' } }), reject: () => ({ type: 'RESPOND_TRADE', payload: { response: 'reject' } }) },
  discard: { /* highest(state, botId) { … }, random(state, botId) { … }  ← copy from debugBot.js */ },
  setup:   { /* 'first-legal'(state, botId) { … }  ← copy from debugBot.js */ },
};

export const scenarios = [
  {
    id: 'roll-production',
    label: '掷骰 · 资源飞行',
    description: 'TURN_START；点 ROLL_DICE 看 FlyingCards（replay，固定 seed）。',
    seats: [{ name: '玩家1 (你)' }, { name: 'Bot 2' }, { name: 'Bot 3' }, { name: 'Bot 4' }],
    seed: { rngSeed: 7, replay: { settings: {}, actions: [ /* setup placements for all seats, then { seat: 0, type: 'ROLL_DICE', payload: {} } */ ] } },
    focus: { afterAction: -1 },
    bots: { 1: { onMyTurn: 'minimal', onDiscard: 'highest' }, 2: { onMyTurn: 'minimal', onDiscard: 'highest' }, 3: { onMyTurn: 'minimal', onDiscard: 'highest' } },
  },
  {
    id: 'mid-game',
    label: '中盘 · 溢出手牌',
    description: '4 人主回合，一名玩家手牌 >7（literal state）。',
    seats: [{ name: '玩家1 (你)' }, { name: '玩家2' }, { name: '玩家3' }, { name: '玩家4' }],
    seed: { state: ({ ids }) => ({ /* lift catan previewState midGame, mapping players to ids[0..3] */ }) },
    bots: { 1: { onMyTurn: 'minimal', onTradeOffer: 'accept', onDiscard: 'highest' }, 2: {}, 3: {} },
  },
  {
    id: 'end-game',
    label: '终局结算面板',
    description: 'END_GAME + 统计 overlay（literal state）。',
    seats: [{ name: '玩家1 (你)' }, { name: '玩家2' }, { name: '玩家3' }, { name: '玩家4' }],
    seed: { state: ({ ids }) => ({ /* lift catan previewState endGame, mapping players to ids[0..3] */ }) },
    bots: { 1: { onMyTurn: 'minimal' }, 2: { onMyTurn: 'minimal' }, 3: { onMyTurn: 'minimal' } },
  },
];
```
> Authoring the `roll-production` action list: replicate what `debugBot.js` setup presets do — place each seat's two settlements + roads in setup order, in turn order, until the engine reaches `TURN_START` for seat 0. Use `replayScenario`'s fail-fast errors to iterate until the script is legal.

- [ ] **Step 2: Extend the drift test** — uncomment the catan imports and the `GAMES` entry in `devScenarios.drift.test.mjs`.

- [ ] **Step 3: Run the drift test**

Run: `npx vitest run platform/web/src/lib/dev/devScenarios.drift.test.mjs`
Expected: PASS for battle-line AND catan (every scenario validates + replays clean).

- [ ] **Step 4: Commit**

```bash
git add games/catan/frontend/devScenarios.js platform/web/src/lib/dev/devScenarios.drift.test.mjs
git commit -m "feat(catan): unified devScenarios (replay roll-production + literal mid/end) + drift coverage"
```

---

# Phase 5 — Parity verification, cleanup, docs

### Task 16: Manual / agent parity verification

**Files:** none (verification only)

- [ ] **Step 1: Run the dev server**

Run: `npm run dev` (background).

- [ ] **Step 2: Verify each scenario in each applicable mode via URL**

For battle-line `fresh-tactics` and `endgame-winner`, and catan `roll-production`, `mid-game`, `end-game`, navigate to and confirm:
- `…?mode=view&seat=0` — board renders, no console errors, layout correct.
- `…?mode=view&seat=1` — opponent perspective renders (hidden info redacted correctly).
- `…?mode=animate` — for `roll-production`, the dice + FlyingCards animation plays; `window.__dev.seek(0)` then `window.__dev.step(1)` steps deterministically.
- `…?mode=live` (catan only) — room is created, bots seat + act, game is playable; `?speed=0` makes bots act instantly.

Record any scenario that does not match its old preview/debug behavior and fix before proceeding.

- [ ] **Step 3: Run the full suite + prod build**

Run: `npm test`
Run: `npm run build --workspace platform/web`
Expected: all tests pass; prod build succeeds and contains no `/dev` route (DEV-gated).

- [ ] **Step 4: Commit** (only if fixes were needed)

```bash
git add -A
git commit -m "fix(dev): parity fixes found during scenario verification"
```

---

### Task 17: Delete the old preview/debug system

**Files:**
- Delete: `games/battle-line/frontend/previewState.js`, `games/catan/frontend/previewState.js`, `games/catan/frontend/debugBot.js`
- Delete: `platform/web/src/lib/previewRegistry.js`, `platform/web/src/lib/debugBots.js`
- Delete: `platform/web/src/components/DevPreviewPanel.jsx`, `platform/web/src/components/DebugGamePanel.jsx`
- Modify: `platform/web/src/pages/Lobby.jsx` (drop old imports + mounts), `platform/web/src/pages/Game.jsx` (update the stale `DevPreviewPanel` comment on line ~55)

- [ ] **Step 1: Remove old panel imports/usages from `Lobby.jsx`**

Delete the two imports (old lines 15–16) and the two render lines (`<DevPreviewPanel />`, `<DebugGamePanel />`), leaving `<DevPanel />`.

- [ ] **Step 2: Delete the obsolete files**

```bash
git rm games/battle-line/frontend/previewState.js games/catan/frontend/previewState.js games/catan/frontend/debugBot.js \
  platform/web/src/lib/previewRegistry.js platform/web/src/lib/debugBots.js \
  platform/web/src/components/DevPreviewPanel.jsx platform/web/src/components/DebugGamePanel.jsx
```

- [ ] **Step 3: Verify nothing still references the deleted modules**

Run: `grep -rnE "previewState|previewRegistry|debugBots|debugBot|DevPreviewPanel|DebugGamePanel|getPreviewScenarios|setPreviewMode\(true\)" platform games --include=*.js --include=*.jsx`
Expected: only legitimate hits remain — `setPreviewMode` in `socket.js`/`Game.jsx`/`DevScenario.jsx` (kept) and nothing importing the deleted files. Fix any stragglers.

- [ ] **Step 4: Lint, test, build**

Run: `npm run lint --workspace platform/web`
Run: `npm test`
Run: `npm run build --workspace platform/web`
Expected: all clean.

- [ ] **Step 5: Commit**

```bash
git add -A
git commit -m "refactor(dev): remove legacy preview/debug system superseded by devScenarios"
```

---

### Task 18: Documentation

**Files:**
- Rename/rewrite: `DEV_PREVIEW.md` → `DEV_SCENARIOS.md`
- Modify: `CLAUDE.md`

- [ ] **Step 1: Replace `DEV_PREVIEW.md` with `DEV_SCENARIOS.md`**

```bash
git mv DEV_PREVIEW.md DEV_SCENARIOS.md
```
Rewrite it to document: the unified `games/<id>/frontend/devScenarios.js` contract (`scenarios` + `presets`); the three modes and the `/dev/:gameId/:scenarioId?mode=…&seat=&seed=&speed=` URL; the `window.__dev` stepper API; the `seed.replay` vs `seed.state` choice; the seedable-RNG requirement (battle-line + catan, `{ rng }` param, default `Math.random`); and the anti-drift test (`devScenarios.drift.test.mjs`).

- [ ] **Step 2: Update `CLAUDE.md`**

- Under "Dev Preview Panel", replace with a "Dev Scenarios" entry pointing to `DEV_SCENARIOS.md`.
- Update the "Game Module Structure" block: `frontend/previewState.js` → `frontend/devScenarios.js` (and remove `debugBot.js`).
- Add a note under "Key Codebase Patterns": *"Battle-line and Catan engines accept an optional `{ rng = Math.random }` parameter; any new randomness in those engines must route through it or it breaks dev-scenario determinism."*
- Fix the stale `catan/ # disabled` comment (catan is `enabled: true`).

- [ ] **Step 3: Commit**

```bash
git add -A
git commit -m "docs: replace DEV_PREVIEW with DEV_SCENARIOS; note rng-seam invariant"
```

---

## Self-Review (completed during authoring)

- **Spec coverage:** §3 architecture → Tasks 5–12; §4 contract → Tasks 6,13,15; §5 RNG seam → Tasks 1–3; §6 runner → Tasks 5,7; §7 devChannel → Task 7; §8 URL/route/hook → Tasks 10,11; §9 liveSession → Task 9; §10 panel/registry → Tasks 6,12; §11 file inventory → all; §12 migration → Phases 3→5 ordering; §13 testing → Tasks 1,2,3,5,6,14,15; §14 error handling → Task 5 (throws) + Task 10 (ErrorBox); §15 risks → Task 18 CLAUDE.md note. No uncovered requirement.
- **Placeholders:** the only intentionally-elided bodies are the catan `presets`/literal states in Task 15, which explicitly say "copy verbatim from debugBot.js / previewState.js" with the exact source — not invented logic.
- **Type/name consistency:** `replayScenario(engine, scenario, { ids, viewerId, seed })`, `assignIds(seatCount, { mode, seat, myId, botIds })`, `validateScenario(sc) → { valid }`, `runScenario(gameId, scenario, ctx)`, `injectInbound(event, payload)`, `startLiveSession(scenario, { hostPlayerId, seat, seed, speed })`, `window.__dev.{frames,index,getState,seek,step,play,pause}` — used consistently across Tasks 5–12.
