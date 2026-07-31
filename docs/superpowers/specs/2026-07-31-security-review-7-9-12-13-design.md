# Security Review Issues 7, 8, 9, 12, and 13 Design

**Date:** 2026-07-31  
**Status:** Approved

## Goal

Fix findings 7, 8, 9, 12, and 13 in `CODEBASE_SECURITY_REVIEW.md`:

1. Failed join and rejoin attempts detach a socket from its current broadcasts.
2. Missing or broken enabled game engines do not fail deployment and can leave a room stuck as playing.
3. The initial active-room event can arrive before the React listener exists.
4. WebSocket-only transport and unbounded acknowledgements can leave connection screens stuck.
5. Fractional seat indexes are accepted as real seats.

Keep the existing single-process Socket.IO architecture, signed anonymous identity,
server-authoritative room/game state, event constants, and local React state. Add
no dependency and no application-wide connection framework.

## Current Architecture

`RoomManager` owns authoritative room membership, while Socket.IO adapter rooms
control which sockets receive room broadcasts. `playerSessions` maps a stable
`playerId` to its current game, room, and socket. Join and rejoin handlers update
all three layers.

`GameDispatcher` dynamically imports every enabled engine during server startup.
`start()` performs that initialization before calling `server.listen()`. Game
handlers then use the dispatcher to initialize and mutate authoritative game
state.

The web client creates one Socket.IO client with `autoConnect: false`. React's
`RoomProvider` owns the active-room list, while the room and game routes own their
local rejoin state.

## Issue 7: Transactional Socket Room Switching

### Root cause

`JOIN_OR_CREATE_ROOM` and `REJOIN_ROOM` leave existing Socket.IO rooms before the
destination operation is validated. When the destination fails, `RoomManager` and
`playerSessions` still reference the original room, but the transport subscription
has already been removed.

Existing regression tests only assert that failed switching does not remove the
player from `RoomManager`. They do not verify that the original socket still
receives room broadcasts.

### Design

For create, join, and rejoin:

1. Validate the request.
2. Complete the authoritative destination operation.
3. Join the destination Socket.IO room.
4. Only then leave other Socket.IO rooms.
5. Complete same-game authoritative eviction, takeover notification, session
   assignment, broadcasts, and acknowledgement as today.

Keep the current behavior of leaving rooms from other games after a successful
switch. Do not introduce rollback machinery: with the accepted in-memory default
Socket.IO adapter, `socket.join()` is the existing local operation and the
destination is known before old subscriptions are changed.

### Example

Alice and Bob are subscribed to `battle_line:ABCD`. Alice attempts to join an
already-started room and receives a failure acknowledgement. Bob then sends chat
to `battle_line:ABCD`; Alice still receives it because the failed attempt never
removed her original subscription.

## Issue 8: Fail-Closed Engine Startup and Transactional Game Start

### Root cause

`GameDispatcher.initialize()` catches an enabled engine's import error, logs it,
and resolves. The server therefore begins listening and `/healthz` returns `200`
without all enabled games.

`START_GAME` also assigns `room.status = 'playing'` before calling
`initializeGame()`. The shared handler backstop catches an initialization
exception and answers the acknowledgement, but it does not undo the status
mutation.

### Design

Let an enabled engine import failure reject `GameDispatcher.initialize()`.
`start()` already awaits dispatcher initialization before `server.listen()`, so a
separate readiness flag or health endpoint state is unnecessary: a broken process
never listens and cannot pass Render's health check.

Export the existing `GameDispatcher` class as a named export solely so the import
failure can be tested with a fresh instance; keep the current singleton default
export for production callers.

During `START_GAME`, compute the new game state first. Assign `room.gameState` and
`room.status = 'playing'` only after initialization returns successfully. Reuse the
existing `safeOn` acknowledgement backstop for the user-facing error.

### Example

If an enabled engine path points to a missing file, `npm start` rejects before
binding the port and Render keeps the previous healthy deployment. If an engine's
`initializeGame()` throws at runtime, the start acknowledgement fails while the
room remains a usable lobby with its previous state unchanged.

## Issue 9: Listener-Before-Connection Ordering

### Root cause

`main.jsx` calls `socket.connect()` before mounting React. The server emits
`ACTIVE_ROOMS_INFO` immediately after connection, but `RoomProvider` cannot
subscribe until React renders. Socket.IO does not replay the missed application
event.

### Design

Remove the initial `socket.connect()` call and its import from `main.jsx`.
In `RoomProvider`'s existing effect:

1. Register the named `ACTIVE_ROOMS_INFO` and `ROOM_UPDATED` listeners.
2. Call `socket.connect()` only after both listeners exist.
3. Keep cleanup limited to removing those exact named listeners.

Room and game routes may retain their defensive `if (!socket.connected)
socket.connect()` calls because they also register their route-specific listeners
first. The provider remains mounted for the application lifetime, so no global
disconnect is added.

### Example

On a fast refresh, `RoomProvider` installs the active-room listener before the
handshake starts. The server's first `ACTIVE_ROOMS_INFO` event therefore populates
the resume list instead of being dropped.

## Issue 12: Transport Fallback and Bounded Connection Operations

### Root cause

The client forces `transports: ['websocket']`, disabling Socket.IO's default HTTP
long-polling fallback. The join callback and initial rejoin paths also wait without
a deadline, so a blocked or broken transport can leave a disabled button or
loading screen indefinitely.

### Design

Remove the explicit transport list and retain `autoConnect: false`. Socket.IO will
use its built-in polling transport and upgrade to WebSocket when available.

Use Socket.IO's native timeout API with an eight-second deadline:

```js
socket.timeout(8_000).emit(event, payload, (error, response) => {
    // error means no acknowledgement arrived before the deadline
});
```

Apply the deadline locally to:

- Game Menu create/join;
- Room's initial rejoin; and
- the in-game hook's initial rejoin.

Extend `REJOIN_ROOM` to accept an optional acknowledgement callback. Valid
success returns `{ success: true }`; invalid or missing membership returns
`{ success: false, error }`. Keep the existing `REJOIN_FAILED` server event
because automatic reconnect emits without an acknowledgement and existing clients
already use that event.

Each affected screen owns its own small error state:

- Game Menu clears loading and renders its existing error panel.
- Room replaces the indefinite loading state with a connection error and a local
  retry/back action.
- The in-game hook reuses its existing `errorMsg` state.

Do not add a global online/reconnecting provider or retry queue. Local bounded
operations close the confirmed stuck states without adding a second connection
state machine.

### Examples

- A school network blocks WebSocket but permits HTTPS polling: Socket.IO connects
  through polling and the join succeeds.
- Both transports are unavailable: after eight seconds, the Join button is
  enabled again and the user sees a connection error instead of an endless
  spinner.
- A direct room URL cannot receive a rejoin acknowledgement: the room screen
  exposes retry/back controls rather than waiting forever.

## Issue 13: Integer Seat Indexes

### Root cause

`RoomManager.takeSeat()` requires `typeof seatIndex === 'number'` and checks the
numeric range, but does not require an integer. Fractions pass, and `NaN` bypasses
both range comparisons.

The frontend only emits integer indexes generated from the visible seat array, so
the correction belongs at the server trust boundary. No frontend seat change is
needed.

### Design

Require `Number.isInteger(seatIndex)` before the existing lower and upper bounds.
Keep all occupancy, switching, lobby-status, and player-membership behavior
unchanged.

### Example

`{ seatIndex: 0.25 }` and a direct `NaN` unit input are rejected without changing
the player. `{ seatIndex: 0 }` remains valid.

## Testing

Follow test-driven development for every behavioral change:

1. Add integration regressions proving failed JOIN and failed REJOIN retain the
   original chat subscription.
2. Add a `GameDispatcher` unit regression where an enabled engine import fails and
   initialization rejects.
3. Add an integration regression where engine initialization throws and
   `START_GAME` leaves the room in `lobby` with its prior state unchanged.
4. Add a RoomProvider ordering regression proving the initial listener exists
   before `connect()` and receives the first active-room payload.
5. Add a socket-service configuration regression proving the client does not force
   WebSocket-only transport.
6. Extend rejoin integration and hook tests for success acknowledgements and
   timeout errors.
7. Add `RoomManager` regressions for fractional and `NaN` seat indexes while
   retaining the valid-integer test.

Before frontend source changes, invoke the repository's
`frontend-change-workflow`. After focused red/green cycles, run:

- `npm test`
- `npm run lint --workspace platform/web`
- `npm run build`
- `npm audit`
- `npm audit --omit=dev`
- `git diff --check`

Use Playwright against `npm run dev` to verify:

- a hard refresh preserves the active-room resume entry;
- a join acknowledgement timeout restores the button and shows an error;
- room rejoin timeout does not leave an endless spinner;
- ordinary create/join/rejoin still works with no console errors.

## Documentation

After verification, update the English and Chinese status/remediation entries for
findings 7, 8, 9, 12, and 13 in `CODEBASE_SECURITY_REVIEW.md`. Update `CLAUDE.md`
to record listener-before-connect ownership, fail-closed enabled engines,
transactional game start, and bounded initial join/rejoin operations.

## Files Expected to Change

- `platform/server/src/handlers/roomHandlers.js`
- `platform/server/src/handlers/gameHandlers.js`
- `platform/server/src/core/GameDispatcher.js`
- `platform/server/src/core/RoomManager.js`
- `platform/server/src/core/GameDispatcher.test.mjs` (new)
- `platform/server/src/core/RoomManager.test.mjs`
- `platform/server/src/index.integration.test.mjs`
- `platform/web/src/main.jsx`
- `platform/web/src/core/contexts/RoomContext.jsx`
- `platform/web/src/core/contexts/RoomContext.test.js` (new)
- `platform/web/src/core/services/socket.js`
- `platform/web/src/core/services/socket.test.js` (new)
- `platform/web/src/pages/GameMenu.jsx`
- `platform/web/src/pages/Room.jsx`
- `platform/web/src/hooks/useGameState.js`
- `platform/web/src/hooks/useGameState.test.js`
- `CODEBASE_SECURITY_REVIEW.md`
- `CLAUDE.md`

No game engine, registry, deployment configuration, shared event name, package, or
lockfile change is planned.

## Risks and Boundaries

- Transactionality covers the in-process Socket.IO adapter used by the accepted
  single-process deployment. A future distributed adapter may make `socket.join()`
  asynchronous and would require awaiting it.
- `/healthz` remains a simple liveness response. This is sufficient because the
  server binds its port only after all enabled engines load.
- Eight seconds bounds initial join and rejoin waits; it is not a general retry
  policy for every game action.
- Polling fallback improves compatibility but creates additional HTTP requests on
  networks where WebSocket is unavailable. Socket.IO manages that transport
  behavior natively.
- `REJOIN_FAILED` remains alongside the acknowledgement for automatic reconnect
  compatibility; the two signals must not produce duplicate user-visible errors.
