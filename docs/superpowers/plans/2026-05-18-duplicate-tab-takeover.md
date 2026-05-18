# Duplicate-Tab Takeover Implementation Plan

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:subagent-driven-development (recommended) or superpowers:executing-plans to implement this plan task-by-task. Steps use checkbox (`- [ ]`) syntax for tracking.

**Goal:** When the same player opens a room in a second browser tab, the older tab transitions to a clearly-marked "inactive" state via a full-screen overlay, while the newer tab remains the only one with an active server-side session.

**Architecture:** Server emits `SESSION_TAKEOVER` to the superseded socket (only when the old socket is still alive — refresh path is unaffected). Client gates auto-reconnect REJOIN_ROOM when inactive and renders a full-screen overlay with refresh / close buttons on Room and Game pages.

**Tech Stack:** Node.js + Socket.io (server), React + socket.io-client (web), vitest (integration tests), Tailwind (overlay styling), lucide-react (icons).

**Reference spec:** [docs/superpowers/specs/2026-05-18-duplicate-tab-takeover-design.md](../specs/2026-05-18-duplicate-tab-takeover-design.md)

---

## File Map

- `platform/server/src/index.js` — add `notifyTakeover(playerId, socket)` helper; call from `REJOIN_ROOM` and both branches of `JOIN_OR_CREATE_ROOM`.
- `platform/server/src/index.integration.test.mjs` — 2 new tests inside the existing "Session resilience" describe block.
- `platform/web/src/core/services/socket.js` — `isInactiveTab` module state, exported `isInactiveTabActive` + `subscribeInactiveTab`, internal `setInactiveTab`, TAKEOVER listener, gate the existing `connect` listener.
- `platform/web/src/hooks/useTabActive.js` — new hook returning `boolean` (true = active).
- `platform/web/src/components/InactiveTabOverlay.jsx` — new full-screen overlay component.
- `platform/web/src/pages/Room.jsx` — conditionally render the overlay.
- `platform/web/src/pages/Game.jsx` — conditionally render the overlay.

---

## Task 1: Failing test — duplicate-tab emits TAKEOVER

**Files:**
- Modify: `platform/server/src/index.integration.test.mjs` (append a new `it` inside the existing `describe('Session resilience: refresh keeps player connected', ...)` block — same describe used by Tasks 1+2 of the previous resilience plan)

- [ ] **Step 1: Add the failing test**

Append this `it(...)` block INSIDE the `describe('Session resilience: refresh keeps player connected', () => { ... })` block (after the existing two `it` blocks, before the describe's closing `});`):

```js
    it('a second socket with the same playerId triggers SESSION_TAKEOVER on the first', async () => {
        // socketA: first connection joins a room.
        const a = await connect('pZ');
        const createResp = await joinRoom(a, {
            roomId: null, playerName: 'Z', gameType: 'battle_line'
        });
        expect(createResp.success).toBe(true);
        const roomId = createResp.room.id;

        // Listen for SESSION_TAKEOVER on socketA BEFORE socketB rejoins so
        // we don't miss the event.
        const takeoverOnA = waitFor(a, 'SESSION_TAKEOVER', 2000);

        // socketB: open a "second tab" — same playerId, NOT disconnecting A.
        const b = await connect('pZ');
        b.emit('REJOIN_ROOM', { roomId, gameId: 'battle_line' });

        // socketA must receive SESSION_TAKEOVER.
        await takeoverOnA;
    });
```

- [ ] **Step 2: Run test to confirm it FAILS today**

Run: `npm test -- index.integration.test.mjs -t "SESSION_TAKEOVER"`
Expected: FAIL with `Timeout waiting for SESSION_TAKEOVER` (the event isn't emitted today).

- [ ] **Step 3: Commit (red)**

```bash
git add platform/server/src/index.integration.test.mjs
git commit -m "test: duplicate tab must emit SESSION_TAKEOVER to old socket (red)"
```

---

## Task 2: Server — `notifyTakeover` helper + 3 call sites

**Files:**
- Modify: `platform/server/src/index.js`

- [ ] **Step 1: Add the helper above the connection handler**

In `platform/server/src/index.js`, find the line that declares `playerSessions` (around line 41-46):

```js
// playerSessions: Map { playerId → { gameType, roomId, socketId } }
// Keyed by stable playerId (not ephemeral socket.id) so refresh / auto-reconnect
// keep the session intact. socketId is stored so the disconnect handler can
// tell whether a disconnecting socket is the player's CURRENT socket or a
// superseded one (stale-socket guard).
const playerSessions = new Map();
```

Right BELOW the `const playerSessions = new Map();` line, add:

```js

// ─────────────────────────────────────────────────────────────────────────
// Duplicate-tab takeover: if a player already has a session bound to a
// different socket AND that socket is still connected, notify it that it is
// being superseded. The receiving client uses this to render an "inactive
// tab" overlay. The refresh case (old socket already disconnected) is a
// no-op because either (a) the session entry has already been cleared by
// the disconnect handler, or (b) `oldSocket` won't be `.connected` anymore.
// ─────────────────────────────────────────────────────────────────────────
function notifyTakeover(playerId, currentSocket) {
    const prev = playerSessions.get(playerId);
    if (!prev) return;
    if (prev.socketId === currentSocket.id) return;
    const oldSocket = io.sockets.sockets.get(prev.socketId);
    if (oldSocket && oldSocket.connected) {
        oldSocket.emit('SESSION_TAKEOVER');
    }
}
```

- [ ] **Step 2: Call `notifyTakeover` from `JOIN_OR_CREATE_ROOM` (create branch)**

Find the create branch in `JOIN_OR_CREATE_ROOM` (around line 126-132):

```js
        if (!roomId) {
            const room = roomManager.createRoom(playerId, socket.id, playerName, gameType);
            const compositeRoomId = `${gameType}:${room.id}`;
            socket.join(compositeRoomId);
            playerSessions.set(playerId, { gameType, roomId: room.id, socketId: socket.id });
            if (callback) callback({ success: true, room: viewRoomForPlayer(room, playerId) });
            return;
        }
```

Add `notifyTakeover(playerId, socket);` IMMEDIATELY BEFORE the `playerSessions.set(...)` call:

```js
        if (!roomId) {
            const room = roomManager.createRoom(playerId, socket.id, playerName, gameType);
            const compositeRoomId = `${gameType}:${room.id}`;
            socket.join(compositeRoomId);
            notifyTakeover(playerId, socket);
            playerSessions.set(playerId, { gameType, roomId: room.id, socketId: socket.id });
            if (callback) callback({ success: true, room: viewRoomForPlayer(room, playerId) });
            return;
        }
```

- [ ] **Step 3: Call `notifyTakeover` from `JOIN_OR_CREATE_ROOM` (join branch)**

Find the join branch (around line 146-148):

```js
        const compositeRoomId = `${gameType}:${result.room.id}`;
        socket.join(compositeRoomId);
        playerSessions.set(playerId, { gameType, roomId: result.room.id, socketId: socket.id });
```

Add `notifyTakeover(playerId, socket);` immediately BEFORE the `playerSessions.set` line:

```js
        const compositeRoomId = `${gameType}:${result.room.id}`;
        socket.join(compositeRoomId);
        notifyTakeover(playerId, socket);
        playerSessions.set(playerId, { gameType, roomId: result.room.id, socketId: socket.id });
```

- [ ] **Step 4: Call `notifyTakeover` from `REJOIN_ROOM`**

Find the `REJOIN_ROOM` handler's success branch (around line 168-172):

```js
        const room = roomManager.rejoinRoom(gameId, normalizedRoomId, playerId, socket.id);
        if (room) {
            socket.join(compositeRoomId);
            playerSessions.set(playerId, { gameType: gameId, roomId: room.id, socketId: socket.id });
```

Add `notifyTakeover(playerId, socket);` immediately BEFORE the `playerSessions.set` line:

```js
        const room = roomManager.rejoinRoom(gameId, normalizedRoomId, playerId, socket.id);
        if (room) {
            socket.join(compositeRoomId);
            notifyTakeover(playerId, socket);
            playerSessions.set(playerId, { gameType: gameId, roomId: room.id, socketId: socket.id });
```

- [ ] **Step 5: Run the full test suite**

Run: `npm test`
Expected: 185 passed (was 184; +1 from Task 1). The new SESSION_TAKEOVER test now passes; all existing tests still pass.

- [ ] **Step 6: Commit (green)**

```bash
git add platform/server/src/index.js
git commit -m "feat(server): emit SESSION_TAKEOVER to superseded socket on duplicate tab"
```

---

## Task 3: Server test — refresh path does NOT emit TAKEOVER

**Files:**
- Modify: `platform/server/src/index.integration.test.mjs` (append a new `it` after the Task 1 test, still inside the Session resilience describe)

This test guards against a regression where the refresh path (old socket already gone before the new one rejoins) spuriously fires SESSION_TAKEOVER. With Task 2's `notifyTakeover` guard (which checks `oldSocket.connected`), this should already pass.

- [ ] **Step 1: Add the test**

Append this `it(...)` block INSIDE the same describe (after Task 1's test):

```js
    it('the normal refresh path does NOT emit SESSION_TAKEOVER', async () => {
        const a = await connect('pW');
        const createResp = await joinRoom(a, {
            roomId: null, playerName: 'W', gameType: 'battle_line'
        });
        expect(createResp.success).toBe(true);
        const roomId = createResp.room.id;

        // Simulate refresh: socketA disconnects FIRST, then socketB connects.
        a.disconnect();
        liveClients.delete(a);
        // Let the server process the disconnect handler.
        await new Promise(r => setTimeout(r, 50));

        const b = await connect('pW');

        // Listen for SESSION_TAKEOVER on socketB; the bug would manifest as
        // ANY socket receiving this event during the refresh path. We expect
        // a timeout (no event) which we treat as the success case.
        let takeoverFired = false;
        b.once('SESSION_TAKEOVER', () => { takeoverFired = true; });

        b.emit('REJOIN_ROOM', { roomId, gameId: 'battle_line' });
        await waitFor(b, 'ROOM_UPDATED');
        // Brief drain — TAKEOVER, if emitted, would have arrived by now.
        await new Promise(r => setTimeout(r, 50));

        expect(takeoverFired).toBe(false);
    });
```

- [ ] **Step 2: Run test to confirm it passes**

Run: `npm test -- index.integration.test.mjs -t "does NOT emit SESSION_TAKEOVER"`
Expected: PASS.

- [ ] **Step 3: Commit**

```bash
git add platform/server/src/index.integration.test.mjs
git commit -m "test: refresh path must not emit SESSION_TAKEOVER (regression guard)"
```

---

## Task 4: Client — inactive-tab state + connect-listener gate

**Files:**
- Modify: `platform/web/src/core/services/socket.js`

- [ ] **Step 1: Edit `socket.js`**

Open `platform/web/src/core/services/socket.js`. The file currently ends with (around lines 30-55):

```js
export const socket = io(SERVER_URL, {
  autoConnect: true,
  auth: { playerId: getPlayerId() }
});

// ─────────────────────────────────────────────────────────────────────────
// lastRoomContext: remembers which room the user is currently viewing so we
// can re-emit REJOIN_ROOM on every (re)connect — including Socket.io's silent
// auto-reconnect after a network blip / mobile resume, where no React effect
// re-runs. Set by Room.jsx / useGameState.js on mount; cleared on unmount.
// ─────────────────────────────────────────────────────────────────────────
let lastRoomContext = null; // { roomId, gameId } | null

export function setLastRoomContext(ctx) {
  lastRoomContext = ctx;
}

export function clearLastRoomContext() {
  lastRoomContext = null;
}

socket.on('connect', () => {
  if (lastRoomContext) {
    socket.emit('REJOIN_ROOM', lastRoomContext);
  }
});
```

Replace the `socket.on('connect', ...)` block at the very end with the gated version, AND add new module state + listeners below it:

```js
socket.on('connect', () => {
  if (isInactiveTab) return;
  if (lastRoomContext) {
    socket.emit('REJOIN_ROOM', lastRoomContext);
  }
});

// ─────────────────────────────────────────────────────────────────────────
// isInactiveTab: set true when the server tells us this tab has been
// superseded by a newer one (SESSION_TAKEOVER). While true, the connect
// listener above does NOT re-emit REJOIN_ROOM — preventing the inactive tab
// from ping-ponging the session back from the new active tab on every
// auto-reconnect. The flag is cleared only by a full page reload (which
// destroys this module's state along with the rest of the JS context).
// ─────────────────────────────────────────────────────────────────────────
let isInactiveTab = false;
const inactiveListeners = new Set();

export function isInactiveTabActive() {
  return isInactiveTab;
}

export function subscribeInactiveTab(listener) {
  inactiveListeners.add(listener);
  return () => inactiveListeners.delete(listener);
}

socket.on('SESSION_TAKEOVER', () => {
  if (isInactiveTab) return; // already inactive, no-op
  isInactiveTab = true;
  for (const l of inactiveListeners) l(true);
});
```

- [ ] **Step 2: Sanity-check syntax**

Run: `node --check platform/web/src/core/services/socket.js`
Expected: no output (no syntax errors).

- [ ] **Step 3: Commit**

```bash
git add platform/web/src/core/services/socket.js
git commit -m "feat(client): track inactive-tab state and gate auto-reconnect REJOIN"
```

---

## Task 5: Client — `useTabActive` hook

**Files:**
- Create: `platform/web/src/hooks/useTabActive.js`

- [ ] **Step 1: Create the hook**

Create the file `platform/web/src/hooks/useTabActive.js` with this content:

```js
import { useEffect, useState } from 'react';
import { isInactiveTabActive, subscribeInactiveTab } from '@services/socket';

/**
 * useTabActive — returns `true` while this tab owns the active server-side
 * session, `false` after a newer tab has taken over (SESSION_TAKEOVER).
 * Components mount the InactiveTabOverlay when this returns `false`.
 */
export function useTabActive() {
  const [active, setActive] = useState(() => !isInactiveTabActive());
  useEffect(() => subscribeInactiveTab((inactive) => setActive(!inactive)), []);
  return active;
}
```

- [ ] **Step 2: Commit**

```bash
git add platform/web/src/hooks/useTabActive.js
git commit -m "feat(client): useTabActive hook bridging socket state to React"
```

---

## Task 6: Client — `InactiveTabOverlay` component

**Files:**
- Create: `platform/web/src/components/InactiveTabOverlay.jsx`

- [ ] **Step 1: Create the overlay component**

Create the file `platform/web/src/components/InactiveTabOverlay.jsx` with this content:

```jsx
import { RefreshCw, X } from 'lucide-react';

/**
 * InactiveTabOverlay — full-screen overlay shown when the server has
 * superseded this tab's session (SESSION_TAKEOVER). Blocks all underlying
 * UI via fixed positioning + pointer-events. Two recovery actions:
 *   - Refresh this tab → window.location.reload(), which discards the
 *     isInactiveTab flag and re-emits REJOIN_ROOM, making THIS tab the
 *     new active one (the previously-active tab becomes inactive).
 *   - Close this tab → window.close(), which the browser only honors for
 *     script-opened tabs. A fallback hint covers the blocked case.
 */
export default function InactiveTabOverlay() {
  const handleRefresh = () => window.location.reload();
  const handleClose = () => window.close();

  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center bg-neutral-900/70 dark:bg-neutral-950/80 backdrop-blur-sm">
      <div className="max-w-sm mx-4 rounded-2xl bg-white dark:bg-neutral-900 border border-neutral-200 dark:border-neutral-800 shadow-2xl p-6 text-center">
        <h2 className="text-xl font-bold text-neutral-900 dark:text-neutral-50 mb-3">
          此标签页已停用
        </h2>
        <p className="text-sm text-neutral-600 dark:text-neutral-400 mb-2">
          您在另一个标签页中打开了相同的房间。该标签页现在是活跃会话。
        </p>
        <p className="text-xs text-neutral-500 dark:text-neutral-500 mb-6">
          刷新本标签页可让此标签页重新成为活跃会话；或关闭此标签页。
        </p>
        <div className="flex flex-col gap-2">
          <button
            onClick={handleRefresh}
            className="w-full flex items-center justify-center gap-2 px-4 py-2.5 rounded-xl bg-blue-600 hover:bg-blue-700 dark:bg-blue-500 dark:hover:bg-blue-600 text-white text-sm font-bold transition-colors"
          >
            <RefreshCw size={15} /> 刷新本标签页
          </button>
          <button
            onClick={handleClose}
            className="w-full flex items-center justify-center gap-2 px-4 py-2.5 rounded-xl bg-neutral-100 hover:bg-neutral-200 dark:bg-neutral-800 dark:hover:bg-neutral-700 text-neutral-700 dark:text-neutral-200 text-sm font-bold transition-colors"
          >
            <X size={15} /> 关闭标签页
          </button>
        </div>
        <p className="text-[10px] text-neutral-400 dark:text-neutral-500 mt-4">
          如未关闭，请手动关闭此标签页。
        </p>
      </div>
    </div>
  );
}
```

- [ ] **Step 2: Commit**

```bash
git add platform/web/src/components/InactiveTabOverlay.jsx
git commit -m "feat(client): InactiveTabOverlay full-screen takeover UI"
```

---

## Task 7: Client — render overlay in Room.jsx

**Files:**
- Modify: `platform/web/src/pages/Room.jsx`

- [ ] **Step 1: Add the import**

In `platform/web/src/pages/Room.jsx`, find the existing imports near the top. There are existing import lines from `lucide-react`, `react-router-dom`, etc. Add these two new imports anywhere in the imports section (right after the existing `import ThemeToggle from '../components/ThemeToggle';` line is a natural spot — around line 26):

```js
import InactiveTabOverlay from '../components/InactiveTabOverlay';
import { useTabActive } from '@hooks/useTabActive';
```

- [ ] **Step 2: Use the hook in the component**

Inside the `Room()` function body, find where other hooks like `useIdentity`, `useDialog`, etc. are called (around lines 33-34):

```js
    const { showToast } = useDialog();
    const myPlayerId = useIdentity();
```

Add the `useTabActive` call right after the `useIdentity` line:

```js
    const { showToast } = useDialog();
    const myPlayerId = useIdentity();
    const isTabActive = useTabActive();
```

- [ ] **Step 3: Render the overlay conditionally**

Room.jsx has multiple return statements (loading state and main render). For both, we need the overlay to render OVER everything.

Find the loading-state return (around line 215-224):

```jsx
    if (!room) {
        return (
            <div className="min-h-screen flex items-center justify-center bg-neutral-100 dark:bg-neutral-950">
                <div className="text-center">
                    <div className="animate-spin rounded-full h-12 w-12 border-b-2 border-blue-600 dark:border-blue-400 mx-auto mb-4"></div>
                    <p className="text-neutral-600 dark:text-neutral-400 font-medium">正在进入房间...</p>
                </div>
            </div>
        );
    }
```

Wrap the return in a fragment and conditionally render the overlay:

```jsx
    if (!room) {
        return (
            <>
                {!isTabActive && <InactiveTabOverlay />}
                <div className="min-h-screen flex items-center justify-center bg-neutral-100 dark:bg-neutral-950">
                    <div className="text-center">
                        <div className="animate-spin rounded-full h-12 w-12 border-b-2 border-blue-600 dark:border-blue-400 mx-auto mb-4"></div>
                        <p className="text-neutral-600 dark:text-neutral-400 font-medium">正在进入房间...</p>
                    </div>
                </div>
            </>
        );
    }
```

Then find the main-render return (around line 230-231):

```jsx
    return (
        <div className="min-h-screen bg-neutral-100 dark:bg-neutral-950 font-sans transition-colors">
```

Wrap it in a fragment too:

```jsx
    return (
        <>
            {!isTabActive && <InactiveTabOverlay />}
            <div className="min-h-screen bg-neutral-100 dark:bg-neutral-950 font-sans transition-colors">
```

And find the matching closing `</div>` followed by `);` at the end of the return (around line 549-550):

```jsx
        </div>
    );
}
```

Change to:

```jsx
        </div>
        </>
    );
}
```

- [ ] **Step 4: Commit**

```bash
git add platform/web/src/pages/Room.jsx
git commit -m "feat(client): render InactiveTabOverlay over Room.jsx when inactive"
```

---

## Task 8: Client — render overlay in Game.jsx

**Files:**
- Modify: `platform/web/src/pages/Game.jsx`

- [ ] **Step 1: Add imports**

In `platform/web/src/pages/Game.jsx`, find the existing import block at the top:

```js
import { Suspense, lazy, useEffect } from 'react';
import { getGameRegistry, getEnabledGames } from '@shared/game-registry';
import { useParams, useLocation, useNavigate } from 'react-router-dom';
import { socket } from '../core/services/socket';
```

Add these two imports after the existing imports:

```js
import InactiveTabOverlay from '../components/InactiveTabOverlay';
import { useTabActive } from '@hooks/useTabActive';
```

- [ ] **Step 2: Use the hook + render the overlay**

Find the `Game()` function. After the existing destructuring of params/location/navigate but before any `if (!gameDef)` early returns (around the start of the function body after `const navigate = useNavigate();`):

```js
export default function Game() {
    const { gameId, roomId } = useParams();
    const location = useLocation();
    const navigate = useNavigate();

    const gameDef = getEnabledGames().find(g => g.id === gameId);
```

Add the hook call right after `useNavigate()`:

```js
export default function Game() {
    const { gameId, roomId } = useParams();
    const location = useLocation();
    const navigate = useNavigate();
    const isTabActive = useTabActive();

    const gameDef = getEnabledGames().find(g => g.id === gameId);
```

Then find the final `return` (around line 81-91):

```jsx
    return (
        <Suspense fallback={<LoadingScreen />}>
            <GameComponent
                gameDef={gameDef}
                initialRoomData={initialRoomData}
                initialGameState={initialGameState}
                onBackToLobby={() => navigate('/')}
                onBackToRoom={() => navigate(`/${gameId}/${roomId}`)}
            />
        </Suspense>
    );
}
```

Wrap it in a fragment with the overlay:

```jsx
    return (
        <>
            {!isTabActive && <InactiveTabOverlay />}
            <Suspense fallback={<LoadingScreen />}>
                <GameComponent
                    gameDef={gameDef}
                    initialRoomData={initialRoomData}
                    initialGameState={initialGameState}
                    onBackToLobby={() => navigate('/')}
                    onBackToRoom={() => navigate(`/${gameId}/${roomId}`)}
                />
            </Suspense>
        </>
    );
}
```

The earlier `<ErrorScreen ...>` returns inside the function body (when `gameDef` is missing or registry disabled) don't need the overlay — those are error states, not active sessions. Leave them as-is.

- [ ] **Step 3: Commit**

```bash
git add platform/web/src/pages/Game.jsx
git commit -m "feat(client): render InactiveTabOverlay over Game.jsx when inactive"
```

---

## Task 9: Manual smoke test

**Files:** none — verification.

- [ ] **Step 1: Start dev server**

Run: `npm run dev`
Expected: server on port 3000, Vite on 5173.

- [ ] **Step 2: Two-tab duplicate test**

1. Open `http://localhost:5173/` in browser Tab 1. Pick any game, create a room. Note the URL (e.g. `/battle_line/ASDF`).
2. Open a new Tab 2 in the SAME browser to the same URL.
3. Tab 2 should display the room normally.
4. Tab 1 should show the full-screen overlay with title "此标签页已停用" and two buttons.

- [ ] **Step 3: Refresh-on-inactive-tab test**

1. Continuing from Step 2: on Tab 1 (currently inactive), click "刷新本标签页".
2. Tab 1 reloads, becomes the active tab (no overlay).
3. Tab 2 now displays the overlay.

- [ ] **Step 4: Close-on-inactive-tab test**

1. On Tab 2 (now inactive), click "关闭标签页".
2. Either the tab closes (if browser allows window.close()) or it stays open with the fallback hint visible. Manually closing should always work.

- [ ] **Step 5: Single-tab refresh sanity check (regression)**

1. Open a new room with only one tab.
2. Hit Ctrl-R / Cmd-R.
3. Expected: no overlay flash. Room re-renders normally. TAKE_SEAT still works (from previous resilience fix).

- [ ] **Step 6: Auto-reconnect on inactive tab (regression)**

1. Set up the two-tab scenario from Step 2 (Tab 1 inactive, Tab 2 active).
2. DevTools on Tab 1 → Network → Offline for 3s, then back.
3. Tab 1's socket auto-reconnects, but should NOT cause Tab 2 to flip to inactive.
4. Both tabs end up where they were — Tab 1 inactive (overlay still showing), Tab 2 active.

If any of these checks fails, stop and investigate before considering the feature done.

---

## Summary

After all tasks:

- **Server:** New `notifyTakeover` helper fires `SESSION_TAKEOVER` to a superseded socket only when both sockets are alive simultaneously (i.e., genuine duplicate tab). Called from all 3 session-write sites.
- **Client:** New `isInactiveTab` module state in socket.js, gated by the existing `connect` listener so inactive tabs do not ping-pong REJOIN_ROOM. New `useTabActive` hook + `InactiveTabOverlay` component mounted on Room.jsx and Game.jsx.
- **Tests:** 2 new integration tests — duplicate-tab triggers takeover; refresh path does not.

Duplicate-tab behavior is now: newer tab wins, older tab gets a clear UI signal to refresh or close. Symmetric on subsequent refreshes.
