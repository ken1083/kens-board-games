# Room Session Resilience — Design

**Date:** 2026-05-18
**Status:** Approved, pending implementation plan
**Related:** Problems.md M1 (Stale-socket cleanup on rejoin — reopened)

## Problem

When a player in a room (lobby or in-game) refreshes the page, they stay on the same URL but become silently disconnected from their server-side session. Symptoms:

- The page renders the room (REJOIN_ROOM did get the room view back).
- But any subsequent action (`TAKE_SEAT`, `LEAVE_SEAT`, `START_GAME`, `GAME_ACTION`, …) fails with `❌ 未连接到房间`.
- The only recovery is to leave the room and rejoin from the menu.

The same class of bug also affects Socket.io auto-reconnects (network blip, mobile background/resume) — no React effect re-runs, so the server never gets a fresh REJOIN.

## Root Cause

Two compounding issues:

1. **Session map keyed by ephemeral `socket.id`.** `platform/server/src/index.js` stores `socketToSession: Map<socket.id, { gameType, roomId, playerId }>`. Every action handler does `socketToSession.get(socket.id)`. When the browser refreshes (or Socket.io auto-reconnects), the new socket has a new `socket.id`. The session under the OLD `socket.id` is gone, and there is no entry under the NEW `socket.id` until REJOIN_ROOM runs.

2. **Client only emits REJOIN_ROOM on React mount.** Both `Room.jsx` and `useGameState.js` emit REJOIN_ROOM in `useEffect` on mount. They do NOT listen for socket `connect` events. After a Socket.io auto-reconnect (no remount), the server never sees a fresh REJOIN.

A third, related issue: `markPlayerOffline` looks up the player by `playerId`. If the OLD socket's `disconnect` fires AFTER the new socket has already rejoined (a real race after refresh), it clobbers the live player back to `online: false`.

## Goals

- Browser refresh keeps the player fully connected to their room session — every action continues to work without a leave+rejoin.
- Socket.io auto-reconnect (network blip, mobile resume) is recovered transparently.
- Late `disconnect` from a superseded socket does not flip a live player offline.

## Non-Goals

- Duplicate-tab handling (Problems.md M1 first bullet) is deferred. The same architectural change makes it easier to address later, but this spec does not implement it.
- Auth hardening (H1: server-issued tokens) is out of scope.
- StrictMode double-firing investigation is unnecessary because REJOIN_ROOM is idempotent.

## Design

### Part 1 — Server: re-key session lookup by `playerId`

Replace the single `socketToSession` map in `platform/server/src/index.js` with:

```js
// playerId → { gameType, roomId, socketId }
const playerSessions = new Map();
```

Every place that currently does `socketToSession.get(socket.id)` switches to `playerSessions.get(playerId)`, where `playerId` is the value already captured from `socket.handshake.auth` at connection time.

Every place that currently writes to `socketToSession` (`JOIN_OR_CREATE_ROOM`, `REJOIN_ROOM`) writes to `playerSessions.set(playerId, { gameType, roomId, socketId: socket.id })` instead.

Affected handlers:

- `JOIN_OR_CREATE_ROOM`, `REJOIN_ROOM` — set session.
- `RENAME`, `CHANGE_SETTINGS`, `TAKE_SEAT`, `LEAVE_SEAT`, `START_GAME`, `GAME_ACTION`, `RESTART_GAME`, `END_GAME`, `PLAYER_REJOINED`, `CHAT_MESSAGE`, `LEAVE_ROOM` — read session.
- `disconnect` — read session, conditionally delete (see Part 2).

The session is now stable across socket churn for the same player.

### Part 2 — Server: stale-socket guard on `disconnect`

The current `disconnect` handler unconditionally calls `markPlayerOffline(... playerId)`. After Part 1, change it to a guarded version:

```js
socket.on('disconnect', () => {
    const session = playerSessions.get(playerId);
    if (!session) return;
    // Only act if THIS disconnecting socket is the player's current socket.
    // A late disconnect from a superseded socket (refresh, reconnect) must NOT
    // flip the live player offline.
    if (session.socketId !== socket.id) return;
    const room = roomManager.markPlayerOffline(session.gameType, session.roomId, playerId);
    playerSessions.delete(playerId);
    if (room) emitPerPlayer(room, 'ROOM_UPDATED', v => v);
});
```

Two invariants:
- A disconnect from a stale socket (whose `socket.id` no longer matches the player's current session) is a no-op — the player is, by definition, already represented by a newer live socket.
- Otherwise, behavior matches today's: mark offline, drop session, broadcast.

`LEAVE_ROOM` also clears the entry: `playerSessions.delete(playerId)`.

### Part 3 — Client: re-emit `REJOIN_ROOM` on every `connect`

Add a small module-level "last known room context" plus a single `connect` listener in `platform/web/src/core/services/socket.js`:

```js
let lastRoomContext = null; // { roomId, gameId } or null

export function setLastRoomContext(ctx) { lastRoomContext = ctx; }
export function clearLastRoomContext() { lastRoomContext = null; }

socket.on('connect', () => {
    if (lastRoomContext) {
        socket.emit('REJOIN_ROOM', lastRoomContext);
    }
});
```

`Room.jsx` and `useGameState.js`:
- On mount: call `setLastRoomContext({ roomId, gameId })` AND emit REJOIN_ROOM (mount-time emit covers the case where socket was already connected before mount).
- On unmount: call `clearLastRoomContext()` (so navigating away doesn't keep rejoining a stale room).

REJOIN_ROOM is idempotent — server's `rejoinRoom` just re-sets `socketId`, `online: true`, `offlineSince: null` on an existing player. Double-firing under StrictMode or close to mount-time emit is safe.

### Why both prongs are needed

- Part 1 + 2 alone: server is robust, but on auto-reconnect the new socket never tells the server "I'm still here" — the player stays marked offline.
- Part 3 alone: client always sends REJOIN, but a late OLD-socket disconnect can still clobber the live player to offline.

Together: every reconnect path (refresh, auto-reconnect, mount) re-establishes the session, and stale disconnects can't break it.

## Tests (vitest integration)

Add to `platform/server/src/index.integration.test.mjs`:

1. **Refresh restores session.** Connect socketA with playerId X, join room, disconnect socketA. Connect socketB with same playerId X, emit REJOIN_ROOM, then emit TAKE_SEAT. Expect success (no `未连接到房间`).

2. **Late-disconnect preserves online.** Connect socketA, join room. Connect socketB with same playerId (do NOT disconnect socketA first), emit REJOIN_ROOM from socketB. THEN disconnect socketA. Expect `room.players[X].online === true` after the dust settles (stale-socket guard kicked in).

3. **Auto-reconnect path (server-side simulation).** Connect socketA, join. Disconnect. Connect socketC. Without simulating a React remount, just emit REJOIN_ROOM directly from socketC (this is what the new client `connect` listener will do in production) and confirm subsequent action succeeds.

These cover both the bug surface and the fix.

## Files Touched

- `platform/server/src/index.js` — replace `socketToSession` with `playerSessions`, update all handlers, add stale-socket guard in `disconnect`.
- `platform/web/src/core/services/socket.js` — add `lastRoomContext` + `connect` listener + exported setter/clearer.
- `platform/web/src/pages/Room.jsx` — call `setLastRoomContext` / `clearLastRoomContext` in the existing `useEffect`.
- `platform/web/src/hooks/useGameState.js` — same.
- `platform/server/src/index.integration.test.mjs` — add three new tests.

## Risks

- **Hidden caller of `socketToSession`** — sweep the entire `index.js` to confirm no path is missed. (There are only the listed handlers, but a final grep is cheap insurance.)
- **`playerSessions` leak on abnormal exit** — same lifecycle as the old map: cleared on `disconnect` and `LEAVE_ROOM`. Player-less sockets (no `playerId` in auth) never create an entry.
- **Client `connect` listener firing during initial app boot** — `lastRoomContext` is `null` at that point, so it's a no-op. Safe.

## Open Questions

None. Approved 2026-05-18.
