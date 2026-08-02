# Server Resource Capacity Design

## Goal

Bound every remotely growable server collection implicated by security review
Issue 10 while preserving normal room creation, joining, and reconnection.

## Limits

- `MAX_LIVE_SOCKETS = 500`, server-wide and independent of room membership.
- `MAX_ROOMS_PER_GAME = 50`; with six enabled games the current ceiling is 300 rooms.
- `MAX_ROOM_MEMBERS = 20`, including seated players, spectators, and offline retained identities.

These are immutable server-only constants. The theoretical `20 * 50 * 6 =
6000` bounds retained room-member records, not live sockets: a socket can stay
connected without joining a room.

## Enforcement

Socket.IO rejects new Engine.IO handshakes when 500 clients are already live.
An Engine.IO connection guard immediately closes any concurrent-handshake
overflow above 500.

`RoomManager.createRoom()` is the common room-cap boundary. It returns `null`
when a game already owns 50 rooms, covering both explicit creation and joining
a nonexistent room ID. `RoomManager.joinRoom()` rejects a new identity when a
room already retains 20 members. Existing identities are checked first, so a
member may reconnect to a full room; no existing member or room is evicted.

Persistence applies the same limits during restore. It restores the first 50
valid rooms for each known game and skips later rooms. A room with more than 20
members is skipped whole rather than truncated, because authoritative game
state can refer to those members.

The unbounded `reactionTimes` map is replaced with the existing fixed-window
limiter, configured for one reaction per 1.5 seconds and at most 500 identity
keys. Existing connection, join, and chat limiter maps already enforce a
10,000-key ceiling. `playerSessions`, `roomTimers`, Socket.IO adapter maps, and
per-socket packet limiters become transitively bounded by the three capacity
limits.

## Errors and logging

Capacity rejection does not mutate existing state. Room creation and joining
return a normal failed acknowledgement. Socket capacity rejects the handshake.
Each capacity boundary writes a warning containing the resource type, current
count, limit, and game/room context where applicable. The separately documented
future structured action logger will later standardize these records.

The shared `RoomProvider` listens for Socket.IO `connect_error` events and
recognizes the server's exact `server capacity reached` handshake response. It
shows one global Chinese `role="alert"` banner on every route and clears it on
the next successful connection. Socket.IO's existing automatic retries remain
unchanged. Other connection failures keep the existing generic eight-second
timeout message so capacity is not inferred from an unrelated network error.

## Tests

- RoomManager rejects room 51 for one game while another game remains independent.
- A room rejects member 21 but permits one of its 20 identities to reconnect.
- The real Socket.IO handshake rejects a connection above a test-scoped live limit.
- The shared frontend provider shows the capacity banner for the exact handshake
  response, removes it after connection, and ignores unrelated connection errors.
- Persistence skips excess rooms and over-member rooms.
- Existing reaction integration tests continue to prove cooldown behavior while
  the bounded limiter replaces the historical map.
