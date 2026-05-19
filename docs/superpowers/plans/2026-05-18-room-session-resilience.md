# Room Session Resilience Implementation Plan

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:subagent-driven-development (recommended) or superpowers:executing-plans to implement this plan task-by-task. Steps use checkbox (`- [ ]`) syntax for tracking.

**Goal:** When a player in a room refreshes the page (or Socket.io auto-reconnects after a network blip), they remain fully connected to their server-side session — all actions continue to work without a leave + rejoin dance.

**Architecture:** Re-key the server's session map from ephemeral `socket.id` to stable `playerId`, guard `disconnect` against superseded sockets, and have the client re-emit `REJOIN_ROOM` on every Socket.io `connect` event (including auto-reconnects).

**Tech Stack:** Node.js + Socket.io (server), React + socket.io-client (web), vitest (integration tests).

**Reference spec:** [docs/superpowers/specs/2026-05-18-room-session-resilience-design.md](../specs/2026-05-18-room-session-resilience-design.md)

---

## File Map

- `platform/server/src/index.js` — replace `socketToSession` with `playerSessions`; update every handler; add stale-socket guard in `disconnect`.
- `platform/server/src/index.integration.test.mjs` — add two new tests under a new describe block.
- `platform/web/src/core/services/socket.js` — add `lastRoomContext` module state, exported setter/clearer, and a `socket.on('connect', ...)` listener that re-emits REJOIN_ROOM.
- `platform/web/src/pages/Room.jsx` — call `setLastRoomContext` on mount, `clearLastRoomContext` on unmount.
- `platform/web/src/hooks/useGameState.js` — same as Room.jsx.

---

## Task 1: Regression test — refresh restores session

**Files:**
- Modify: `platform/server/src/index.integration.test.mjs` (append a new describe block before the final `});`)

This test currently passes (the REJOIN_ROOM happy path already works). We add it to lock the behavior down so a later refactor cannot silently break it.

- [ ] **Step 1: Add the test**

Append this block to the END of `platform/server/src/index.integration.test.mjs` (after the last existing `describe(...)` block):

```js
// ═════════════════════════════════════════════════════════════════════════
// Room session resilience — refresh + late-disconnect
// ═════════════════════════════════════════════════════════════════════════
describe('Session resilience: refresh keeps player connected', () => {
    it('after disconnect+reconnect with REJOIN_ROOM, TAKE_SEAT still works', async () => {
        // socketA: initial connection — host creates a room and is in it.
        const a = await connect('pX');
        const createResp = await joinRoom(a, {
            roomId: null, playerName: 'X', gameType: 'battle_line'
        });
        expect(createResp.success).toBe(true);
        const roomId = createResp.room.id;

        // Simulate browser refresh: socketA dies, socketB takes over with same playerId.
        a.disconnect();
        liveClients.delete(a);

        const b = await connect('pX');
        b.emit('REJOIN_ROOM', { roomId, gameId: 'battle_line' });
        // ROOM_UPDATED comes back on the rejoining socket itself; await it
        // to be sure REJOIN_ROOM has been fully processed before we act.
        await waitFor(b, 'ROOM_UPDATED');

        // The whole point: an action from socketB must succeed (no 未连接到房间).
        const seatAck = await emitAck(b, 'TAKE_SEAT', { seatIndex: 0 });
        expect(seatAck.success).toBe(true);

        const room = roomManager.getRoom('battle_line', roomId);
        const player = room.players.find(p => p.playerId === 'pX');
        expect(player.online).toBe(true);
        expect(player.seated).toBe(true);
    });
});
```

- [ ] **Step 2: Run test to confirm it passes today**

Run: `npm test -- index.integration.test.mjs -t "refresh keeps player connected"`
Expected: 1 passed (this happy path already works).

- [ ] **Step 3: Commit**

```bash
git add platform/server/src/index.integration.test.mjs
git commit -m "test: lock refresh-then-rejoin happy path"
```

---

## Task 2: Failing test — late-disconnect must not flip a live player offline

**Files:**
- Modify: `platform/server/src/index.integration.test.mjs` (append a second `it` inside the describe block from Task 1)

This is the actual bug repro. With today's `socketToSession`-by-`socket.id` design, the late OLD-socket disconnect clobbers the LIVE player to `online: false`. This test will FAIL until Task 3 lands.

- [ ] **Step 1: Add the test**

Append this `it(...)` block inside the `describe('Session resilience: refresh keeps player connected', () => { ... })` from Task 1 (right after the first `it`):

```js
    it('a late disconnect from a superseded socket does NOT flip the live player offline', async () => {
        // socketA: first connection, joins a room.
        const a = await connect('pY');
        const createResp = await joinRoom(a, {
            roomId: null, playerName: 'Y', gameType: 'battle_line'
        });
        expect(createResp.success).toBe(true);
        const roomId = createResp.room.id;

        // socketB: same playerId connects (auto-reconnect race scenario) BEFORE
        // socketA's disconnect arrives. Wait for the rejoin to be processed.
        const b = await connect('pY');
        b.emit('REJOIN_ROOM', { roomId, gameId: 'battle_line' });
        await waitFor(b, 'ROOM_UPDATED');

        // NOW socketA's disconnect lands (late). Under today's code this flips
        // the live player offline. Under the fix it must be a no-op.
        a.disconnect();
        liveClients.delete(a);

        // Allow event loop to drain the disconnect handler.
        await new Promise(r => setTimeout(r, 50));

        const room = roomManager.getRoom('battle_line', roomId);
        const player = room.players.find(p => p.playerId === 'pY');
        expect(player.online).toBe(true); // still online — guard kicked in
    });
```

- [ ] **Step 2: Run test to confirm it fails today**

Run: `npm test -- index.integration.test.mjs -t "late disconnect"`
Expected: FAIL — `expected false to be true` (player got marked offline by the stale disconnect).

- [ ] **Step 3: Commit (red test)**

```bash
git add platform/server/src/index.integration.test.mjs
git commit -m "test: late-disconnect must not flip live player offline (red)"
```

---

## Task 3: Server — re-key sessions by `playerId` and guard `disconnect`

**Files:**
- Modify: `platform/server/src/index.js` (lines around 42 for the map declaration; every `socketToSession.*` call; the `disconnect` handler around lines 401-411)

This is the single atomic change that turns Task 2's red test green while keeping all existing tests green. Parts 1 and 2 of the spec are combined because doing Part 1 alone (refactor only, no guard) is a regression — the shared `playerSessions[playerId]` entry would be deleted by any stale disconnect.

- [ ] **Step 1: Replace the map declaration**

In `platform/server/src/index.js`, find the lines (around 41-42):

```js
// socketToSession 用于快速查找：Map { socketId → { roomId, playerId } }
const socketToSession = new Map();
```

Replace with:

```js
// playerSessions: Map { playerId → { gameType, roomId, socketId } }
// Keyed by stable playerId (not ephemeral socket.id) so refresh / auto-reconnect
// keep the session intact. socketId is stored so the disconnect handler can
// tell whether a disconnecting socket is the player's CURRENT socket or a
// superseded one (stale-socket guard).
const playerSessions = new Map();
```

- [ ] **Step 2: Update `JOIN_OR_CREATE_ROOM` writes**

In `JOIN_OR_CREATE_ROOM`, find both places that currently write to the map:

```js
socketToSession.set(socket.id, { gameType, roomId: room.id, playerId });
```

(There are two — one in the create branch around line 126, one in the join branch around line 144.) Replace BOTH occurrences with:

```js
playerSessions.set(playerId, { gameType, roomId: room.id, socketId: socket.id });
```

- [ ] **Step 3: Update `REJOIN_ROOM` write**

In the `REJOIN_ROOM` handler around line 167, find:

```js
socketToSession.set(socket.id, { gameType: gameId, roomId: room.id, playerId });
```

Replace with:

```js
playerSessions.set(playerId, { gameType: gameId, roomId: room.id, socketId: socket.id });
```

- [ ] **Step 4: Update every read site**

Find each handler that does `const session = socketToSession.get(socket.id);` and replace with `const session = playerSessions.get(playerId);`. The handlers to update are:

- `RENAME`
- `CHANGE_SETTINGS`
- `TAKE_SEAT`
- `LEAVE_SEAT`
- `START_GAME`
- `GAME_ACTION`
- `RESTART_GAME`
- `END_GAME`
- `PLAYER_REJOINED`
- `CHAT_MESSAGE`
- `LEAVE_ROOM`

Example — in `TAKE_SEAT` (around line 205):

```js
    socket.on('TAKE_SEAT', ({ seatIndex }, callback) => {
        const session = socketToSession.get(socket.id);
```

becomes:

```js
    socket.on('TAKE_SEAT', ({ seatIndex }, callback) => {
        const session = playerSessions.get(playerId);
```

Apply the same one-line swap inside each of the handlers listed above. No other logic changes in those handlers.

- [ ] **Step 5: Update `LEAVE_ROOM`'s delete**

In `LEAVE_ROOM` around line 388, find:

```js
socketToSession.delete(socket.id);
```

Replace with:

```js
playerSessions.delete(playerId);
```

- [ ] **Step 6: Replace the `disconnect` handler with the guarded version**

Find the `disconnect` handler around lines 401-411:

```js
    socket.on('disconnect', () => {
        const session = socketToSession.get(socket.id);
        if (session) {
            const room = roomManager.markPlayerOffline(session.gameType, session.roomId, playerId);
            socketToSession.delete(socket.id);

            if (room) {
                emitPerPlayer(room, 'ROOM_UPDATED', v => v);
            }
        }
    });
```

Replace with:

```js
    socket.on('disconnect', () => {
        const session = playerSessions.get(playerId);
        if (!session) return;
        // Stale-socket guard: a late disconnect from a superseded socket (the
        // player already rejoined on a newer socket) must NOT flip the live
        // player offline. Only act if this socket IS the player's current one.
        if (session.socketId !== socket.id) return;

        const room = roomManager.markPlayerOffline(session.gameType, session.roomId, playerId);
        playerSessions.delete(playerId);

        if (room) {
            emitPerPlayer(room, 'ROOM_UPDATED', v => v);
        }
    });
```

- [ ] **Step 7: Verify no `socketToSession` references remain**

Run: `grep -n "socketToSession" platform/server/src/index.js`
Expected: no matches (empty output).

If anything is left, fix it before moving on.

- [ ] **Step 8: Run the full server test suite**

Run: `npm test`
Expected: ALL tests pass — both new tests from Tasks 1 & 2 are green, and every existing test still passes.

- [ ] **Step 9: Commit (green)**

```bash
git add platform/server/src/index.js
git commit -m "fix: key socket sessions by playerId + stale-socket guard in disconnect"
```

---

## Task 4: Client — re-emit REJOIN_ROOM on every socket `connect`

**Files:**
- Modify: `platform/web/src/core/services/socket.js`

Add a module-level "last known room context" and a single `connect` listener that re-emits REJOIN_ROOM whenever the socket (re)connects. This covers the Socket.io auto-reconnect path that today never triggers a fresh REJOIN.

- [ ] **Step 1: Edit `socket.js`**

Open `platform/web/src/core/services/socket.js`. The whole current file ends with:

```js
export const socket = io(SERVER_URL, {
  autoConnect: true,
  auth: { playerId: getPlayerId() }
});
```

Replace that final block with the following (keep the imports and `SERVER_URL` lines above it unchanged):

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

- [ ] **Step 2: Commit**

```bash
git add platform/web/src/core/services/socket.js
git commit -m "feat(client): re-emit REJOIN_ROOM on every socket connect"
```

---

## Task 5: Client — wire Room.jsx to set/clear `lastRoomContext`

**Files:**
- Modify: `platform/web/src/pages/Room.jsx` (the `useEffect` around lines 50-92)

- [ ] **Step 1: Import the new helpers**

In `platform/web/src/pages/Room.jsx`, find the existing import line near the top:

```js
import { socket } from '../core/services/socket';
```

Replace with:

```js
import { socket, setLastRoomContext, clearLastRoomContext } from '../core/services/socket';
```

- [ ] **Step 2: Set context on mount, clear on unmount**

In the same file, find the `useEffect` that starts around line 50:

```js
    useEffect(() => {
        const normalizedRoomId = roomId?.trim().toUpperCase();
        if (!normalizedRoomId) return;

        if (!socket.connected) socket.connect();
        socket.emit('REJOIN_ROOM', { roomId: normalizedRoomId, gameId });
```

After the `socket.emit('REJOIN_ROOM', ...)` line, add:

```js
        setLastRoomContext({ roomId: normalizedRoomId, gameId });
```

So that section reads:

```js
    useEffect(() => {
        const normalizedRoomId = roomId?.trim().toUpperCase();
        if (!normalizedRoomId) return;

        if (!socket.connected) socket.connect();
        socket.emit('REJOIN_ROOM', { roomId: normalizedRoomId, gameId });
        setLastRoomContext({ roomId: normalizedRoomId, gameId });
```

Then find the cleanup return (the `return () => { ... }` near line 86-91):

```js
        return () => {
            socket.off('ROOM_UPDATED', handleRoomUpdated);
            socket.off('ACTIVE_ROOMS_INFO', handleActiveRooms);
            socket.off('GAME_STARTED', handleGameStarted);
            socket.off('REJOIN_FAILED', handleRejoinFailed);
        };
```

Add a `clearLastRoomContext()` call at the END of the cleanup body:

```js
        return () => {
            socket.off('ROOM_UPDATED', handleRoomUpdated);
            socket.off('ACTIVE_ROOMS_INFO', handleActiveRooms);
            socket.off('GAME_STARTED', handleGameStarted);
            socket.off('REJOIN_FAILED', handleRejoinFailed);
            clearLastRoomContext();
        };
```

- [ ] **Step 3: Commit**

```bash
git add platform/web/src/pages/Room.jsx
git commit -m "feat(client): track Room.jsx context for auto-reconnect REJOIN"
```

---

## Task 6: Client — wire useGameState.js to set/clear `lastRoomContext`

**Files:**
- Modify: `platform/web/src/hooks/useGameState.js` (lines around 1, 62-72)

- [ ] **Step 1: Import the new helpers**

In `platform/web/src/hooks/useGameState.js`, find the existing import line:

```js
import { socket } from '@services/socket';
```

Replace with:

```js
import { socket, setLastRoomContext, clearLastRoomContext } from '@services/socket';
```

- [ ] **Step 2: Set context on mount, clear on unmount**

In the same file, find the lines inside the existing `useEffect` (around line 62):

```js
        if (!socket.connected) socket.connect();
        socket.emit('REJOIN_ROOM', { roomId: roomId?.trim().toUpperCase(), gameId });
```

After those two lines, add:

```js
        setLastRoomContext({ roomId: roomId?.trim().toUpperCase(), gameId });
```

So that section reads:

```js
        if (!socket.connected) socket.connect();
        socket.emit('REJOIN_ROOM', { roomId: roomId?.trim().toUpperCase(), gameId });
        setLastRoomContext({ roomId: roomId?.trim().toUpperCase(), gameId });
```

Then find the cleanup return (around lines 65-71):

```js
        return () => {
            socket.off('GAME_STATE_UPDATED', handleUpdate);
            socket.off('GAME_STARTED', handleGameRestart);
            socket.off('GAME_ERROR', handleError);
            socket.off('NEW_CHAT_MESSAGE', handleChat);
            socket.off('FORCE_BACK_TO_ROOM', handleForceBack);
        };
```

Add a `clearLastRoomContext()` call at the end:

```js
        return () => {
            socket.off('GAME_STATE_UPDATED', handleUpdate);
            socket.off('GAME_STARTED', handleGameRestart);
            socket.off('GAME_ERROR', handleError);
            socket.off('NEW_CHAT_MESSAGE', handleChat);
            socket.off('FORCE_BACK_TO_ROOM', handleForceBack);
            clearLastRoomContext();
        };
```

- [ ] **Step 3: Commit**

```bash
git add platform/web/src/hooks/useGameState.js
git commit -m "feat(client): track useGameState context for auto-reconnect REJOIN"
```

---

## Task 7: Manual smoke test in the browser

**Files:** none — pure verification.

The client `connect` listener and the React-mount lifecycle are not unit-tested (no jsdom socket harness in this repo). Smoke test in a real browser to verify end-to-end.

- [ ] **Step 1: Start the dev server**

Run: `npm run dev`
Expected: `[INFO] Server Board Engines are FULLY LOADED on port 3000` plus Vite's `Local: http://localhost:5173/`.

- [ ] **Step 2: Reproduce the original bug pre-fix (sanity)**

Use `git stash` if you want to compare to pre-fix; otherwise just confirm the fix works:

1. Open `http://localhost:5173/` in browser. Pick any game (e.g. Battle Line). Create a room.
2. Note the room URL, e.g. `http://localhost:5173/battle_line/ASDF`.
3. Hit Ctrl-R / Cmd-R to refresh the page.
4. Once the room re-renders, click an empty seat (TAKE_SEAT).

Expected: seat is taken, no `❌ 未连接到房间` toast.

- [ ] **Step 3: Auto-reconnect smoke test**

1. Open the same room URL. Open DevTools → Network → throttle to "Offline" for ~3 seconds, then back to "No throttling". (Socket.io will auto-reconnect.)
2. After the connection light comes back, click an empty seat.

Expected: seat is taken. No toast.

- [ ] **Step 4: Multi-player verification (optional but recommended)**

1. Open two browser windows (or one normal + one incognito) on the same room.
2. In window 1, refresh the page.
3. Watch window 2's view of window 1's avatar.

Expected: window 1's avatar may go grayscale for ~1s (the unavoidable disconnect window), then returns to live. It does NOT stay grayscale.

- [ ] **Step 5: Final commit (notes only, if you took any)**

If you found anything worth flagging, edit Problems.md to close M1; otherwise no commit needed.

```bash
git status
# If Problems.md was edited:
git add Problems.md
git commit -m "docs: close M1 (session resilience fix landed)"
```

---

## Summary

After all tasks:

- **Server:** `playerSessions: Map<playerId, { gameType, roomId, socketId }>` — stable across socket churn. `disconnect` skips stale sockets.
- **Client:** Single `socket.on('connect', ...)` listener re-emits `REJOIN_ROOM` whenever a (re)connection happens, using the last-known room context set by Room.jsx / useGameState.js.
- **Tests:** Two new integration tests cover refresh and late-disconnect.

The failure mode described in Problems.md M1 (refresh + auto-reconnect cases) is resolved. Duplicate-tab handling remains open as a separate concern.
