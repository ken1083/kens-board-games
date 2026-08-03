# Server-Wide Operational Logging Design

**Date:** 2026-08-02
**Status:** Approved

## Goal

Replace the server's partial, free-form console messages with one complete,
structured operational logging system that makes production failures and game
flows diagnosable without logging secrets, chat content, action payloads, or
authoritative hidden game state.

This design targets the current deployment: one Node.js process on a Render
Free web service, used as a friends-oriented hobby application. It optimizes
for operational debugging, not compliance auditing or permanent event history.

## Executive Decision

- Use **Pino** as the single server logging dependency.
- Emit newline-delimited JSON to process stdout; let Render collect it.
- Do not write application log files.
- Keep Render Hobby's existing seven-day retention.
- Default production logging to `info`; allow temporary `LOG_LEVEL=debug`.
- Log each meaningful final outcome or state transition exactly once.
- Emit one operational snapshot per minute for gauges and high-volume counters.
- Use stable event names and reason codes rather than localized error text.
- Never log complete client payloads, chat text, player names, credentials, or
  any full room/game state.

"Full coverage" in this document means complete coverage of operationally
meaningful outcomes. It does not mean logging every packet, render request,
health check, snapshot write, or reaction as a separate line.

## Current State

The current `platform/server/src/utils/logger.js` is a small custom formatter:

- `info` and `debug` call `console.log`.
- `warn` calls `console.warn`.
- `error` calls `console.error`.
- `debug` is disabled only when `NODE_ENV === 'production'`.
- Each line has a host-local timestamp, UTC offset, severity, and message.
- Warnings and errors include ANSI color codes.
- An optional arbitrary value is passed directly to the console.

There are 30 logger call sites across eight server files: 10 info, 15 warning,
and 5 error calls. They cover startup, engine loading, some joins, rejected
connections, capacity and rate limits, persistence problems, handler failures,
inactive-room sweeping, and shutdown-signal receipt.

Current limitations:

- Logs are human-formatted strings without stable event names or fields.
- Context is inconsistent. Some records contain player, room, game, address,
  count, or limit data inside message text; others contain none.
- There is no release, instance, result, reason code, or duration.
- Successful room/game lifecycle operations are mostly absent.
- Normal game-action success and rejection are absent.
- Persistence recovery after a write failure is absent.
- There are no resource or event-loop measurements.
- Redaction depends entirely on each caller's judgment.
- `start.cjs` and the Treasure Hunt engine bypass the logger with direct
  `console.error` calls.
- Logger tests cover timestamp formatting and console dispatch only.

## Requirements

The completed system must:

1. Produce machine-searchable JSON with a stable common schema.
2. Identify the deployed release and Render instance automatically.
3. Cover server, transport, session, room, game, chat, persistence, and resource
   outcomes listed in the event catalog below.
4. Correlate an event with a socket, player, game, and room when those values
   legitimately exist.
5. Record durations for startup, shutdown, engine work, persistence loading,
   and other operations where elapsed time helps diagnosis.
6. Use stable English event names and reason codes even though client-facing
   messages may remain localized.
7. Enforce sensitive-field redaction centrally and keep call sites allowlisted.
8. Avoid log amplification during abusive traffic.
9. Continue logging enough information to diagnose a failure if a normal
   server import cannot complete.
10. Shut down logging timers with the server so tests and local processes do
    not leak handles.

## Non-Goals

This change will not add:

- Application-managed log files, file rotation, or a persistent disk.
- A logging database or audit ledger.
- OpenTelemetry, distributed tracing, or span propagation.
- A third-party log provider in the initial deployment.
- Browser-to-server error ingestion.
- Complete HTTP access logs.
- Player behavior analytics.
- Chat moderation storage.
- A metrics HTTP endpoint, Prometheus, dashboards, or automatic alerting.
- Cross-instance correlation beyond Render's provided instance ID.

These features should be added only after the current single-process setup or
seven-day diagnostic window is shown to be insufficient.

## Options Considered

### 1. Pino structured logging — selected

Pino supplies newline-delimited JSON, level filtering, child loggers, error
serialization, redaction, and predictable output behavior. The application
still owns its event names and allowlisted fields.

This adds one focused runtime dependency but avoids maintaining custom code for
cyclic values, `Error` objects, level parsing, field redaction, and contextual
child loggers.

No companion packages are required. In particular, this design does not add
`pino-http` because successful static and health traffic should not be logged,
and it does not add `pino-pretty` because a second production transport is not
needed.

### 2. Expand the current custom logger — rejected

This avoids a dependency but makes the project responsible for safe JSON
serialization, error normalization, level filtering, child context, and
recursive sensitive-key handling. Those are security and reliability details,
not application-specific value.

### 3. OpenTelemetry and an observability provider — rejected

This would provide logs, metrics, and traces across services, but the project
has one process and no selected observability backend. It would add substantial
configuration and operational ownership before there is a distributed system
to trace. Render metrics streaming also requires a Pro workspace or higher.

## Destination, Retention, and Volume

### Production

Pino writes one JSON object per line to stdout. Render already captures stdout
and stderr from the web service, displays logs in its dashboard, and recognizes
standard structured levels.

The current Hobby workspace retains logs for **seven days**. All enabled
levels have the same retention period. The application must not attempt to
implement different retention periods by level.

Render processes at most 6,000 application-generated lines per minute for an
instance. This design stays far below that during normal board-game use and
uses suppression plus aggregate counters for abusive or high-frequency paths.

References:

- [Render dashboard logs](https://render.com/docs/logging)
- [Render log streams](https://render.com/docs/log-streams)
- [Render default environment variables](https://render.com/docs/environment-variables)

### Local development

Development also emits JSON to the terminal. There is no application-managed
retention. A developer may redirect stdout for a one-off investigation, but
the repository will not create or rotate local log files.

Using the same format locally and in production prevents environment-specific
logging behavior and lets developers copy a production query directly to a
local stream.

### Why there are no log files

Render Free services have an ephemeral filesystem. Files disappear on sleep,
restart, and redeployment, and writing the same event to both a file and stdout
would duplicate work without improving availability.

Reference: [Render Free-service filesystem behavior](https://render.com/docs/free)

### Upgrade trigger

If an incident is repeatedly discovered more than seven days after it occurs,
configure a Render workspace log stream to an external provider and retain
those forwarded logs for 30 days. The application format and call sites remain
unchanged. Do not add a provider preemptively.

## Implementation Architecture

### Logger module

`platform/server/src/utils/logger.js` remains the single import point and is
rewritten as a configured Pino instance. Keeping the existing path minimizes
call-site churn.

Configuration:

- `level`: `LOG_LEVEL` when it is one of `debug`, `info`, `warn`, `error`, or
  `fatal`; otherwise `debug` outside production and `info` in production.
- `timestamp`: ISO 8601 UTC using Pino's ISO time function.
- `level`: emitted as a string label rather than a numeric code.
- `base.service`: `onlinegames-server`.
- `base.environment`: `NODE_ENV || "development"`.
- `base.release`: first 12 characters of `RENDER_GIT_COMMIT`, or `local`.
- `base.instanceId`: `RENDER_INSTANCE_ID`, or the current process ID expressed
  as `local-<pid>`.
- `redact`: known credential, header, payload, state, and message-content paths
  are replaced with `[REDACTED]`.
- `serializers.err`: Pino's standard error serializer.

Render documents `RENDER_GIT_COMMIT` and `RENDER_INSTANCE_ID` as runtime
variables, so no extra deployment secret is needed.

### Context

Use Pino child loggers only where context persists across multiple operations:

- A socket child contains `socketId` and `playerId` after authentication.
- An event child adds `gameType` and `roomId` from the current stable session.

Do not introduce `AsyncLocalStorage` or a general correlation-ID subsystem.
Socket.IO already supplies the transport ID, the server already supplies the
stable player ID, and room events already know their composite domain context.

Pre-authentication rejection records use `clientKey`, a short SHA-256
fingerprint of the normalized client address, rather than the raw address.
This is sufficient to correlate repeated attempts without retaining the IP.

### Event ownership

Each final outcome is logged by the narrowest layer that knows the complete
result:

- `start.cjs` owns import/bootstrap fatal failures.
- `index.js` owns process, HTTP, transport admission, connection, shutdown, and
  operational snapshot events.
- `auth.js` owns authentication rejection.
- `context.js` owns takeover, timer execution, missing/stale sessions, and the
  generic handler exception backstop.
- `roomHandlers.js` owns client-visible room operation outcomes.
- `gameHandlers.js` owns game and chat operation outcomes.
- `RoomPersistence.js` owns persistence state transitions.
- `GameDispatcher.js` reports one aggregate engine-load result rather than one
  success line per engine.

Logs currently emitted by `RoomManager.js` move to the handlers when the
handler has richer context. The manager may return an additive internal reason
code where its current boolean or localized error does not distinguish
outcomes. No client event name or public payload contract needs to change.

The Treasure Hunt engine's direct console call is removed. Its normal rejected
result flows back through `game.action`, which already has safe context and
must not dump the full player-ID list.

### Operational measurements

A small `platform/server/src/utils/operationalMetrics.js` module owns:

- Interval counters incremented by handlers.
- Gauge collection from Socket.IO, `RoomManager`, handler timers, and
  persistence state.
- `process.memoryUsage()` sampling.
- Event-loop delay sampling using Node's built-in
  `node:perf_hooks.monitorEventLoopDelay()`.
- One unreferenced 60-second timer.
- Resetting interval counters and the delay histogram after each snapshot.
- Disabling the histogram and timer during `stop()`.

No general-purpose metrics library is necessary for one JSON snapshot per
minute.

Reference: [Node.js `monitorEventLoopDelay`](https://nodejs.org/api/perf_hooks.html#perf_hooksmonitoreventloopdelayoptions)

### Bootstrap and fatal failures

`start.cjs` must continue to run before ESM imports so missing dependencies are
visible. If importing the configured logger is impossible, the bootstrap writes
one minimal JSON fatal record directly to stderr and exits non-zero. This is the
only permitted runtime `console.*` fallback.

Uncaught exceptions and unhandled rejections are logged once at `fatal`. The
process is then allowed to terminate; the system must never claim that an
unknown process state is safe to continue. Graceful signal handling logs the
request, awaits persistence and server closure, logs completion, flushes the
logger, and exits.

## Common Event Schema

Every production event includes the required fields below.

| Field | Type | Rule |
| --- | --- | --- |
| `time` | ISO string | UTC timestamp generated by Pino |
| `level` | string | `debug`, `info`, `warn`, `error`, or `fatal` |
| `service` | string | Always `onlinegames-server` |
| `environment` | string | Normally `production`, `development`, or `test` |
| `release` | string | Render commit prefix or `local` |
| `instanceId` | string | Render instance ID or `local-<pid>` |
| `event` | string | Stable lowercase dotted event name |
| `result` | string | Stable outcome such as `success`, `rejected`, `failed`, `disabled`, `missing`, `restored`, or `recovered` |

Optional context fields are included only when meaningful:

| Field | Type | Purpose |
| --- | --- | --- |
| `gameType` | string | Registry game identifier |
| `roomId` | string | Four-character room identifier |
| `playerId` | string | Stable authenticated player identifier |
| `socketId` | string | Current Socket.IO transport identifier |
| `clientKey` | string | Short address fingerprint for pre-auth abuse correlation |
| `actionType` | string | Allowlisted or length-capped action discriminator only |
| `reason` | string | Stable snake-case reason code |
| `errorCode` | string | Stable application/engine error code when available |
| `durationMs` | number | Non-negative elapsed milliseconds |
| `count` / `current` / `limit` | number | Resource or outcome counts |
| `err` | object | Serialized `type`, `message`, and stack for an unexpected error |

Do not add an arbitrary `data` bag. New fields must have a documented safe
meaning, which prevents the generic logger from becoming a payload dump.

### Complete example

```json
{"time":"2026-08-02T11:30:42.123Z","level":"info","service":"onlinegames-server","environment":"production","release":"83815e6a1b2c","instanceId":"srv-c123-abc","event":"game.action","result":"success","gameType":"catan","roomId":"A7K2","playerId":"a63e83f8-61dd-44f3-bd08-753f47b924cb","socketId":"T4zM9v","actionType":"ROLL_DICE","durationMs":3}
```

Event-catalog examples below omit the invariant `time`, `service`,
`environment`, `release`, and `instanceId` fields for readability. The real
records always contain them.

## Severity Policy

### `debug`

Use for diagnostic details that are safe but not normally needed in production:

- Invalid payload shapes after validation.
- Empty/no-op changes.
- Expected missing or stale session event rejection after the first useful
  record for that socket.

### `info`

Use for expected operational state transitions:

- Successful lifecycle changes.
- Normal rule rejection that a valid client can cause.
- Connections and disconnections.
- Minute operational snapshots.
- Persistence disabled, missing, restored, and recovered states.

### `warn`

Use when the system protects itself or starts in a degraded state:

- Authentication, origin, capacity, and rate-limit rejection.
- Invalid/corrupt persistence input.
- Repeated attempts from a superseded session.

### `error`

Use for a recoverable internal failure that prevented an operation:

- Game-engine exception caught at the handler boundary.
- Turn-timeout processing failure.
- Persistence write failure.
- Unexpected Express or Socket.IO handler failure.

### `fatal`

Use immediately before process termination for startup configuration/import
failure, uncaught exception, or unhandled rejection.

## Privacy and Redaction

### Never logged

- `Cookie` headers or any other complete request headers.
- Signed sessions, tokens, `SESSION_SECRET`, or development credentials.
- Complete client payloads or callback values.
- `actionData` beyond its safe `type` discriminator.
- Authoritative or projected `gameState`.
- Room objects or player arrays.
- Cards, hands, roles, treasure coordinates, private messages, or RNG state.
- Chat text, system-chat text, or private-chat text.
- Player display names.
- Raw client IP addresses.
- Full environment objects or process arguments.

### Allowed identifiers

- Stable `playerId`: already public inside player-facing room state and needed
  to reconstruct a session flow.
- `socketId`: short-lived transport correlation.
- `roomId` and `gameType`: necessary operational context; room codes are
  identifiers rather than passwords in this deployment.
- `clientKey`: non-reversible short fingerprint used only before authentication
  or for address-scoped abuse controls.

### Two-layer protection

1. Call sites construct allowlisted fields rather than passing request, socket,
   room, state, payload, or engine-result objects.
2. Pino redaction replaces known sensitive keys such as headers, cookies,
   sessions, tokens, secrets, payloads, action data, game state, chat text, and
   private messages if a future caller accidentally includes them.

Example rejected malicious payload:

```js
socket.emit(CLIENT_EVENTS.GAME_ACTION, {
  type: 'BUILD_ROAD',
  payload: {
    edge: '0,0-1,0',
    forgedResources: { brick: 999 },
    stolenSession: 'secret-value'
  }
});
```

Permitted log:

```json
{"level":"info","event":"game.action","result":"rejected","gameType":"catan","roomId":"A7K2","playerId":"a63e83f8-61dd-44f3-bd08-753f47b924cb","socketId":"T4zM9v","actionType":"BUILD_ROAD","reason":"rule_rejected","durationMs":1}
```

Neither the forged resources nor the submitted session value appears.

## Complete Event Catalog

### Process, platform, HTTP, and operations

#### `server.started`

Emitted after configuration validation, registries, persistence load, HTTP,
Socket.IO, and timers are ready. It replaces separate RoomManager, engine, and
"fully loaded" success chatter.

```json
{"level":"info","event":"server.started","result":"success","port":10000,"games":6,"persistence":"disabled","logLevel":"info","durationMs":182}
```

#### `server.stop_requested`

Emitted once when SIGINT or SIGTERM begins graceful shutdown.

```json
{"level":"info","event":"server.stop_requested","result":"success","signal":"SIGTERM"}
```

#### `server.stopped`

Emitted after timers, limiters, persistence, Socket.IO, and HTTP are closed.

```json
{"level":"info","event":"server.stopped","result":"success","signal":"SIGTERM","persistence":"disabled","durationMs":17}
```

#### `server.fatal`

Emitted once for a startup/configuration/import failure, uncaught exception, or
unhandled rejection immediately before non-zero termination.

Startup configuration example:

```json
{"level":"fatal","event":"server.fatal","result":"failed","reason":"invalid_configuration","err":{"type":"Error","message":"SESSION_SECRET must be at least 32 characters in production","stack":"Error: SESSION_SECRET must be..."}}
```

Missing dependency bootstrap example:

```json
{"level":"fatal","event":"server.fatal","result":"failed","reason":"module_not_found","errorCode":"ERR_MODULE_NOT_FOUND","err":{"type":"Error","message":"Cannot find package 'socket.io'","stack":"Error [ERR_MODULE_NOT_FOUND]: Cannot find..."}}
```

Unhandled rejection example:

```json
{"level":"fatal","event":"server.fatal","result":"failed","reason":"unhandled_rejection","err":{"type":"Error","message":"unexpected failure","stack":"Error: unexpected failure..."}}
```

#### `game_engines.loaded`

Emitted once after every enabled game engine is available. Per-engine success
lines are not retained.

```json
{"level":"info","event":"game_engines.loaded","result":"success","count":6,"gameTypes":["battle_line","catan","high-society","marrakech","no_thanks","treasure_hunt"],"durationMs":41}
```

#### `http.request_failed`

Emitted only when an API/static fallback request reaches unexpected error
middleware. It excludes headers, cookies, query strings, and response bodies.

```json
{"level":"error","event":"http.request_failed","result":"failed","method":"GET","path":"/api/session","statusCode":500,"durationMs":2,"err":{"type":"Error","message":"response failed","stack":"Error: response failed..."}}
```

Successful `/healthz`, `/api/session`, static asset, and SPA fallback requests
produce no application log.

#### `ops.snapshot`

Emitted once every 60 seconds while the server is running. Gauges reflect the
sampling instant. Counters cover the preceding interval and reset afterward.
The event-loop histogram also resets afterward.

```json
{"level":"info","event":"ops.snapshot","result":"success","intervalSeconds":60,"uptimeSeconds":912,"liveSockets":8,"roomsTotal":3,"roomsByGame":{"catan":2,"no_thanks":1},"activeGames":2,"retainedMembers":11,"onlineMembers":8,"turnTimers":1,"persistence":"disabled","memory":{"rssBytes":92303360,"heapUsedBytes":31240192,"heapTotalBytes":45613056,"externalBytes":2840121},"eventLoopDelayMs":{"p50":10.1,"p99":22.4,"max":31.8},"counters":{"connectionsAccepted":3,"connectionsRejected":{"origin":0,"capacity":0,"rateLimit":1},"roomActions":{"success":4,"rejected":1},"gameActions":{"success":12,"rejected":2,"failed":0},"rateLimitDrops":{"socketEvent":0,"join":1,"chat":0,"reaction":3},"reactions":{"accepted":8,"dropped":3,"invalid":1},"persistenceWriteFailures":0}}
```

### Socket transport, authentication, and session events

#### `socket.connection_rejected`

Emitted for a rejected or immediately closed Engine.IO connection. Exactly one
reason is present.

Origin rejection:

```json
{"level":"warn","event":"socket.connection_rejected","result":"rejected","reason":"origin","clientKey":"c7ab2b9d1f62"}
```

Capacity rejection:

```json
{"level":"warn","event":"socket.connection_rejected","result":"rejected","reason":"capacity","clientKey":"c7ab2b9d1f62","current":500,"limit":500}
```

Connection-rate rejection:

```json
{"level":"warn","event":"socket.connection_rejected","result":"rejected","reason":"connection_rate_limit","clientKey":"c7ab2b9d1f62","limit":30,"windowMs":60000}
```

Concurrent-handshake overflow closure:

```json
{"level":"warn","event":"socket.connection_rejected","result":"rejected","reason":"capacity_overflow","current":501,"limit":500}
```

#### `socket.authentication_rejected`

Emitted when signed-session verification fails. It never distinguishes whether
a cookie was absent, malformed, expired, or forged, because that detail would
help attackers and is not needed to operate the server.

```json
{"level":"warn","event":"socket.authentication_rejected","result":"rejected","reason":"invalid_session","clientKey":"c7ab2b9d1f62"}
```

#### `socket.connected`

Emitted after authentication and Socket.IO connection setup succeeds.

```json
{"level":"info","event":"socket.connected","result":"success","playerId":"a63e83f8-61dd-44f3-bd08-753f47b924cb","socketId":"T4zM9v","activeRoomCount":1,"liveSockets":8}
```

#### `socket.disconnected`

Emitted for every authenticated disconnect, including whether this transport
was still the player's current session and whether room state changed.

Current session example:

```json
{"level":"info","event":"socket.disconnected","result":"success","playerId":"a63e83f8-61dd-44f3-bd08-753f47b924cb","socketId":"T4zM9v","gameType":"catan","roomId":"A7K2","reason":"transport_close","sessionState":"current","roomEffect":"marked_offline"}
```

Superseded socket example:

```json
{"level":"info","event":"socket.disconnected","result":"success","playerId":"a63e83f8-61dd-44f3-bd08-753f47b924cb","socketId":"Old123","reason":"client_namespace_disconnect","sessionState":"stale","roomEffect":"none"}
```

#### `session.takeover`

Emitted when a connected old socket is notified that a new socket now owns the
same stable player session.

```json
{"level":"info","event":"session.takeover","result":"success","playerId":"a63e83f8-61dd-44f3-bd08-753f47b924cb","previousSocketId":"Old123","socketId":"T4zM9v","gameType":"catan","roomId":"A7K2"}
```

#### `socket.event_rejected`

Emitted when a state-changing event has no current session or comes from a
superseded socket. Log the first occurrence for a socket at `warn`; subsequent
occurrences from that socket are counted and available in `ops.snapshot`.

Missing session example:

```json
{"level":"warn","event":"socket.event_rejected","result":"rejected","playerId":"a63e83f8-61dd-44f3-bd08-753f47b924cb","socketId":"T4zM9v","clientEvent":"GAME_ACTION","reason":"missing_session"}
```

Stale socket example:

```json
{"level":"warn","event":"socket.event_rejected","result":"rejected","playerId":"a63e83f8-61dd-44f3-bd08-753f47b924cb","socketId":"Old123","clientEvent":"LEAVE_ROOM","reason":"stale_socket"}
```

#### `socket.handler_failed`

Emitted by `safeOn` only for an exception not already handled and logged by the
owning room/game operation. This is the generic crash-prevention backstop.

```json
{"level":"error","event":"socket.handler_failed","result":"failed","playerId":"a63e83f8-61dd-44f3-bd08-753f47b924cb","socketId":"T4zM9v","clientEvent":"CHANGE_SETTINGS","durationMs":1,"err":{"type":"TypeError","message":"unexpected settings failure","stack":"TypeError: unexpected settings failure..."}}
```

#### `security.rate_limited`

Emitted once per abusive socket/session for packet, join, or chat limits.
Reaction-limit drops are not emitted individually; they appear in the minute
snapshot.

Per-socket event limit:

```json
{"level":"warn","event":"security.rate_limited","result":"rejected","scope":"socket_event","playerId":"a63e83f8-61dd-44f3-bd08-753f47b924cb","socketId":"T4zM9v","limit":120,"windowMs":10000,"effect":"disconnected"}
```

Join/session limit:

```json
{"level":"warn","event":"security.rate_limited","result":"rejected","scope":"join_session","playerId":"a63e83f8-61dd-44f3-bd08-753f47b924cb","socketId":"T4zM9v","limit":20,"windowMs":60000}
```

Join/address limit:

```json
{"level":"warn","event":"security.rate_limited","result":"rejected","scope":"join_address","clientKey":"c7ab2b9d1f62","limit":60,"windowMs":60000}
```

Chat/session limit:

```json
{"level":"warn","event":"security.rate_limited","result":"rejected","scope":"chat_session","playerId":"a63e83f8-61dd-44f3-bd08-753f47b924cb","socketId":"T4zM9v","gameType":"catan","roomId":"A7K2","limit":10,"windowMs":10000}
```

### Room lifecycle and configuration events

#### `room.created`

Successful explicit creation:

```json
{"level":"info","event":"room.created","result":"success","gameType":"catan","roomId":"A7K2","playerId":"a63e83f8-61dd-44f3-bd08-753f47b924cb","socketId":"T4zM9v","creation":"explicit","memberCount":1}
```

Successful auto-creation by joining an unused valid code:

```json
{"level":"info","event":"room.created","result":"success","gameType":"catan","roomId":"B8M3","playerId":"a63e83f8-61dd-44f3-bd08-753f47b924cb","socketId":"T4zM9v","creation":"join_missing_room","memberCount":1}
```

Capacity rejection:

```json
{"level":"warn","event":"room.created","result":"rejected","gameType":"catan","playerId":"a63e83f8-61dd-44f3-bd08-753f47b924cb","socketId":"T4zM9v","reason":"room_capacity","current":50,"limit":50}
```

Invalid payload or unknown game type is a debug record because the server
already rejects it safely and production abuse is controlled by the join
limiter:

```json
{"level":"debug","event":"room.created","result":"rejected","playerId":"a63e83f8-61dd-44f3-bd08-753f47b924cb","socketId":"T4zM9v","reason":"invalid_game_type"}
```

#### `room.joined`

New member success:

```json
{"level":"info","event":"room.joined","result":"success","gameType":"catan","roomId":"A7K2","playerId":"1bcd9cd8-beba-416d-a4ac-0ce48e4390bd","socketId":"N7qP2x","joinType":"new_member","memberCount":2}
```

Existing identity joining through the normal join path:

```json
{"level":"info","event":"room.joined","result":"success","gameType":"catan","roomId":"A7K2","playerId":"1bcd9cd8-beba-416d-a4ac-0ce48e4390bd","socketId":"N7qP2x","joinType":"existing_member","memberCount":2}
```

Member-capacity rejection:

```json
{"level":"warn","event":"room.joined","result":"rejected","gameType":"catan","roomId":"A7K2","playerId":"1bcd9cd8-beba-416d-a4ac-0ce48e4390bd","socketId":"N7qP2x","reason":"member_capacity","current":20,"limit":20}
```

Normal game-in-progress rejection:

```json
{"level":"info","event":"room.joined","result":"rejected","gameType":"catan","roomId":"A7K2","playerId":"1bcd9cd8-beba-416d-a4ac-0ce48e4390bd","socketId":"N7qP2x","reason":"game_in_progress"}
```

Malformed room ID:

```json
{"level":"debug","event":"room.joined","result":"rejected","gameType":"catan","playerId":"1bcd9cd8-beba-416d-a4ac-0ce48e4390bd","socketId":"N7qP2x","reason":"invalid_room_id"}
```

#### `room.rejoined`

Success:

```json
{"level":"info","event":"room.rejoined","result":"success","gameType":"catan","roomId":"A7K2","playerId":"1bcd9cd8-beba-416d-a4ac-0ce48e4390bd","socketId":"N7qP2x","roomStatus":"playing"}
```

Missing room or identity:

```json
{"level":"info","event":"room.rejoined","result":"rejected","gameType":"catan","roomId":"A7K2","playerId":"1bcd9cd8-beba-416d-a4ac-0ce48e4390bd","socketId":"N7qP2x","reason":"room_or_member_not_found"}
```

Malformed request:

```json
{"level":"debug","event":"room.rejoined","result":"rejected","playerId":"1bcd9cd8-beba-416d-a4ac-0ce48e4390bd","socketId":"N7qP2x","reason":"invalid_payload"}
```

#### `room.left`

Member removed from a lobby or spectator list:

```json
{"level":"info","event":"room.left","result":"success","gameType":"catan","roomId":"A7K2","playerId":"1bcd9cd8-beba-416d-a4ac-0ce48e4390bd","socketId":"N7qP2x","leaveType":"removed","memberCount":2}
```

Seated player retained offline during an active game:

```json
{"level":"info","event":"room.left","result":"success","gameType":"catan","roomId":"A7K2","playerId":"1bcd9cd8-beba-416d-a4ac-0ce48e4390bd","socketId":"N7qP2x","leaveType":"marked_offline","roomStatus":"playing"}
```

Automatic eviction after successfully joining another room of the same game:

```json
{"level":"info","event":"room.left","result":"success","gameType":"catan","roomId":"OLD1","playerId":"1bcd9cd8-beba-416d-a4ac-0ce48e4390bd","socketId":"N7qP2x","leaveType":"joined_other_room"}
```

#### `room.player_offline`

Emitted when a current socket disconnect changes a retained member from online
to offline. A stale-socket disconnect does not produce this event.

```json
{"level":"info","event":"room.player_offline","result":"success","gameType":"catan","roomId":"A7K2","playerId":"1bcd9cd8-beba-416d-a4ac-0ce48e4390bd","socketId":"N7qP2x","reason":"socket_disconnect","roomStatus":"playing"}
```

#### `room.host_transferred`

Emitted when removing the host assigns host authority to the first remaining
member. It contains identifiers, never player names.

```json
{"level":"info","event":"room.host_transferred","result":"success","gameType":"catan","roomId":"A7K2","previousHostId":"a63e83f8-61dd-44f3-bd08-753f47b924cb","playerId":"1bcd9cd8-beba-416d-a4ac-0ce48e4390bd","reason":"host_left"}
```

#### `room.destroyed`

Last member removed:

```json
{"level":"info","event":"room.destroyed","result":"success","gameType":"catan","roomId":"A7K2","reason":"empty"}
```

Inactivity sweep:

```json
{"level":"info","event":"room.destroyed","result":"success","gameType":"catan","roomId":"A7K2","reason":"all_members_offline","offlineThresholdMs":86400000}
```

There is no additional sweep-summary line; individual room destruction records
already supply the count and context through queries.

#### `room.renamed`

Success; neither old nor new display name is logged:

```json
{"level":"info","event":"room.renamed","result":"success","gameType":"catan","roomId":"A7K2","playerId":"1bcd9cd8-beba-416d-a4ac-0ce48e4390bd","socketId":"N7qP2x"}
```

Invalid or no-op rename:

```json
{"level":"debug","event":"room.renamed","result":"rejected","gameType":"catan","roomId":"A7K2","playerId":"1bcd9cd8-beba-416d-a4ac-0ce48e4390bd","socketId":"N7qP2x","reason":"not_applied"}
```

#### `room.settings_changed`

Success includes only validated public settings and changed keys:

```json
{"level":"info","event":"room.settings_changed","result":"success","gameType":"catan","roomId":"A7K2","playerId":"a63e83f8-61dd-44f3-bd08-753f47b924cb","socketId":"T4zM9v","changedKeys":["maxPlayers","mode"],"settings":{"maxPlayers":4,"mode":"CLASSIC"}}
```

Rejected or empty change:

```json
{"level":"debug","event":"room.settings_changed","result":"rejected","gameType":"catan","roomId":"A7K2","playerId":"1bcd9cd8-beba-416d-a4ac-0ce48e4390bd","socketId":"N7qP2x","reason":"not_applied"}
```

Game-specific variant settings may be logged only after schema validation and
only when they are already public room settings. Unknown submitted keys and
raw `newSettings` are never logged.

#### `room.seat_changed`

Seat taken:

```json
{"level":"info","event":"room.seat_changed","result":"success","gameType":"catan","roomId":"A7K2","playerId":"1bcd9cd8-beba-416d-a4ac-0ce48e4390bd","socketId":"N7qP2x","action":"take","seatIndex":1}
```

Seat left:

```json
{"level":"info","event":"room.seat_changed","result":"success","gameType":"catan","roomId":"A7K2","playerId":"1bcd9cd8-beba-416d-a4ac-0ce48e4390bd","socketId":"N7qP2x","action":"leave","seatIndex":1}
```

Rejected seat operation:

```json
{"level":"info","event":"room.seat_changed","result":"rejected","gameType":"catan","roomId":"A7K2","playerId":"1bcd9cd8-beba-416d-a4ac-0ce48e4390bd","socketId":"N7qP2x","action":"take","seatIndex":1,"reason":"seat_occupied"}
```

### Game lifecycle and action events

#### `game.started`

Success:

```json
{"level":"info","event":"game.started","result":"success","gameType":"catan","roomId":"A7K2","playerId":"a63e83f8-61dd-44f3-bd08-753f47b924cb","socketId":"T4zM9v","playerCount":4,"durationMs":9}
```

Normal rejection:

```json
{"level":"info","event":"game.started","result":"rejected","gameType":"catan","roomId":"A7K2","playerId":"1bcd9cd8-beba-416d-a4ac-0ce48e4390bd","socketId":"N7qP2x","reason":"not_host","durationMs":0}
```

Other stable rejection reasons are `room_not_found`, `already_playing`, and
`incorrect_seated_player_count`.

Engine initialization failure:

```json
{"level":"error","event":"game.started","result":"failed","gameType":"catan","roomId":"A7K2","playerId":"a63e83f8-61dd-44f3-bd08-753f47b924cb","socketId":"T4zM9v","reason":"engine_exception","durationMs":3,"err":{"type":"Error","message":"engine initialization failed","stack":"Error: engine initialization failed..."}}
```

#### `game.restarted`

Success:

```json
{"level":"info","event":"game.restarted","result":"success","gameType":"catan","roomId":"A7K2","playerId":"a63e83f8-61dd-44f3-bd08-753f47b924cb","socketId":"T4zM9v","playerCount":4,"durationMs":5}
```

Normal rejection:

```json
{"level":"info","event":"game.restarted","result":"rejected","gameType":"catan","roomId":"A7K2","playerId":"1bcd9cd8-beba-416d-a4ac-0ce48e4390bd","socketId":"N7qP2x","reason":"not_host_or_not_playing","durationMs":0}
```

Engine failure:

```json
{"level":"error","event":"game.restarted","result":"failed","gameType":"catan","roomId":"A7K2","playerId":"a63e83f8-61dd-44f3-bd08-753f47b924cb","socketId":"T4zM9v","reason":"engine_exception","durationMs":2,"err":{"type":"Error","message":"engine restart failed","stack":"Error: engine restart failed..."}}
```

#### `game.ended`

Host-ended game:

```json
{"level":"info","event":"game.ended","result":"success","gameType":"catan","roomId":"A7K2","playerId":"a63e83f8-61dd-44f3-bd08-753f47b924cb","socketId":"T4zM9v","reason":"host_request"}
```

Rejected request:

```json
{"level":"info","event":"game.ended","result":"rejected","gameType":"catan","roomId":"A7K2","playerId":"1bcd9cd8-beba-416d-a4ac-0ce48e4390bd","socketId":"N7qP2x","reason":"not_host"}
```

#### `game.completed`

Emitted once when a successful game action or timeout transitions the engine
from no winner to a completed result. Engine-specific hidden data is omitted.

```json
{"level":"info","event":"game.completed","result":"success","gameType":"catan","roomId":"A7K2","reason":"winner_declared","completionSource":"game_action"}
```

If a game's winner representation cannot be safely normalized, the winner is
not included. The player-facing game state remains the source of truth for the
visible result.

#### `game.action`

Valid accepted action:

```json
{"level":"info","event":"game.action","result":"success","gameType":"catan","roomId":"A7K2","playerId":"a63e83f8-61dd-44f3-bd08-753f47b924cb","socketId":"T4zM9v","actionType":"ROLL_DICE","durationMs":3}
```

Normal rule rejection:

```json
{"level":"info","event":"game.action","result":"rejected","gameType":"catan","roomId":"A7K2","playerId":"a63e83f8-61dd-44f3-bd08-753f47b924cb","socketId":"T4zM9v","actionType":"BUILD_ROAD","reason":"rule_rejected","errorCode":"INVALID_MOVE","durationMs":1}
```

Action received outside an active game:

```json
{"level":"debug","event":"game.action","result":"rejected","gameType":"catan","roomId":"A7K2","playerId":"a63e83f8-61dd-44f3-bd08-753f47b924cb","socketId":"T4zM9v","actionType":"ROLL_DICE","reason":"game_not_playing","durationMs":0}
```

Structurally unusable action input (null, a primitive, or an array):

```json
{"level":"debug","event":"game.action","result":"rejected","gameType":"catan","roomId":"A7K2","playerId":"a63e83f8-61dd-44f3-bd08-753f47b924cb","socketId":"T4zM9v","actionType":"unknown","reason":"invalid_payload","durationMs":0}
```

Engine exception:

```json
{"level":"error","event":"game.action","result":"failed","gameType":"catan","roomId":"A7K2","playerId":"a63e83f8-61dd-44f3-bd08-753f47b924cb","socketId":"T4zM9v","actionType":"ROLL_DICE","reason":"engine_exception","durationMs":2,"err":{"type":"TypeError","message":"engine action failed","stack":"TypeError: engine action failed..."}}
```

`actionType` is accepted only when it is a string and is length-capped. A
legacy engine-valid object without `type` may still be processed and is logged
as `actionType: "unknown"`; only structurally unusable non-object/array input is
rejected as `invalid_payload`. No other part of `actionData`, engine results,
emitted system chat, private messages, or updated state is logged.

#### `game.timeout`

Successful automatic timeout processing:

```json
{"level":"info","event":"game.timeout","result":"success","gameType":"catan","roomId":"A7K2","durationMs":4}
```

Engine failure:

```json
{"level":"error","event":"game.timeout","result":"failed","gameType":"catan","roomId":"A7K2","reason":"engine_exception","durationMs":2,"err":{"type":"Error","message":"timeout processing failed","stack":"Error: timeout processing failed..."}}
```

Stale callbacks that find a non-playing or missing room produce no event
because they do not attempt or change domain state.

### Chat and reaction events

#### `chat.message`

Accepted chat logs only length, never sender name or content:

```json
{"level":"info","event":"chat.message","result":"success","gameType":"catan","roomId":"A7K2","playerId":"a63e83f8-61dd-44f3-bd08-753f47b924cb","socketId":"T4zM9v","characterCount":18}
```

Invalid type or empty message:

```json
{"level":"debug","event":"chat.message","result":"rejected","gameType":"catan","roomId":"A7K2","playerId":"a63e83f8-61dd-44f3-bd08-753f47b924cb","socketId":"T4zM9v","reason":"invalid_or_empty"}
```

Rate-limited chat uses `security.rate_limited` with `scope: "chat_session"`
instead of also emitting `chat.message`, so one rejected attempt does not create
two records.

#### Reaction activity

Successful and dropped reactions do not create individual log lines. The
minute `ops.snapshot` is their logging item:

```json
{"level":"info","event":"ops.snapshot","result":"success","intervalSeconds":60,"counters":{"rateLimitDrops":{"reaction":3},"reactions":{"accepted":8,"dropped":3,"invalid":1}}}
```

This preserves full volume coverage while preventing up to hundreds of
ephemeral reactions per second from exhausting Render's line budget. Reaction
keys are never logged.

#### System and private chat

Engine-generated system and private messages do not create separate logs.
Their causative `game.action` or `game.timeout` event is logged, while the
message text may contain private game information. This is an explicit privacy
boundary, not a coverage gap.

### Persistence events

#### `persistence.configured`

Disabled in the current Render deployment:

```json
{"level":"info","event":"persistence.configured","result":"disabled","reason":"empty_snapshot_path"}
```

Enabled locally or on a future durable deployment:

```json
{"level":"info","event":"persistence.configured","result":"success","storage":"filesystem","debounceMs":1000}
```

The filesystem path is intentionally omitted because it adds little diagnostic
value and can expose host layout.

#### `persistence.loaded`

No snapshot yet:

```json
{"level":"info","event":"persistence.loaded","result":"missing","roomCount":0,"durationMs":1}
```

Snapshot read failure other than a missing file:

```json
{"level":"error","event":"persistence.loaded","result":"failed","reason":"read_error","roomCount":0,"durationMs":2,"err":{"type":"EACCES","message":"permission denied","stack":"Error: permission denied..."}}
```

Rooms restored:

```json
{"level":"info","event":"persistence.loaded","result":"restored","roomCount":3,"roomsByGame":{"catan":2,"no_thanks":1},"durationMs":7}
```

Corrupt JSON:

```json
{"level":"warn","event":"persistence.loaded","result":"rejected","reason":"invalid_json","roomCount":0,"durationMs":2,"err":{"type":"SyntaxError","message":"Unexpected token","stack":"SyntaxError: Unexpected token..."}}
```

Version mismatch or invalid top-level shape:

```json
{"level":"warn","event":"persistence.loaded","result":"rejected","reason":"unsupported_snapshot","expectedVersion":1,"roomCount":0,"durationMs":1}
```

#### `persistence.room_skipped`

Unknown game type:

```json
{"level":"warn","event":"persistence.room_skipped","result":"rejected","gameType":"removed_game","roomId":"A7K2","reason":"unknown_game_type"}
```

Member capacity:

```json
{"level":"warn","event":"persistence.room_skipped","result":"rejected","gameType":"catan","roomId":"A7K2","reason":"member_capacity","current":21,"limit":20}
```

Room capacity:

```json
{"level":"warn","event":"persistence.room_skipped","result":"rejected","gameType":"catan","roomId":"Z9P4","reason":"room_capacity","current":50,"limit":50}
```

Malformed room entries with no valid game and room identifiers are counted as
`invalidRooms` on `persistence.loaded` rather than logged individually, because
an attacker-controlled or corrupt file could otherwise amplify logs.

#### `persistence.write_failed`

Emitted only when persistence moves from healthy to failed. Further failed
writes increment the operational counter but do not repeat the error line until
the state recovers.

```json
{"level":"error","event":"persistence.write_failed","result":"failed","reason":"snapshot_write","durationMs":3,"err":{"type":"EACCES","message":"permission denied","stack":"Error: permission denied..."}}
```

#### `persistence.recovered`

Emitted on the first successful write after a failed state.

```json
{"level":"info","event":"persistence.recovered","result":"recovered","previousState":"failed","durationMs":4}
```

Routine successful debounced writes produce no log line.

#### `persistence.shutdown_write_failed`

Emitted when the final graceful-shutdown write fails. It is separate from the
normal transition record because data loss risk at process exit is materially
different.

```json
{"level":"error","event":"persistence.shutdown_write_failed","result":"failed","reason":"final_snapshot_write","durationMs":5,"err":{"type":"ENOSPC","message":"no space left on device","stack":"Error: no space left on device..."}}
```

`server.stopped` must then include `persistence: "failed"`; it must not report
the shutdown as fully healthy.

### Development-only state seeding

`DEV_SEED_STATE` is never available in production. A successful development
seed is logged at debug without the supplied state:

```json
{"level":"debug","event":"dev.state_seeded","result":"success","gameType":"catan","roomId":"A7K2","playerId":"a63e83f8-61dd-44f3-bd08-753f47b924cb","socketId":"T4zM9v"}
```

Rejected development seeds are not logged because they have no production
operational value and are exercised through local tests.

## Noise and Duplication Rules

1. Log the final result, not both the attempted call and its final result.
2. A handled room/game/persistence failure is logged by its owner; `safeOn`
   must not log it again.
3. A chat rate-limit rejection logs `security.rate_limited`, not both that and
   `chat.message`.
4. An auto-created join logs `room.created`, not an additional `room.joined`.
5. A room destroyed by a leave logs `room.destroyed`; the same final transition
   is not repeated as an additional sweep or manager message.
6. A socket disconnect may log both `socket.disconnected` and
   `room.player_offline` because they are two real state transitions: transport
   closure and retained room presence. A stale disconnect logs only the former.
7. Routine successful persistence writes are silent.
8. Successful health checks, static assets, session issuance, and SPA fallback
   requests are silent.
9. System and private chat content is silent; its causative game event remains.
10. Reactions are counters, not per-reaction lines.
11. Identical rate-limit warnings are emitted once per abusive socket/session;
    subsequent drops remain visible in interval counters.

## Error Handling

- Logger calls receive small, already-sanitized objects and must never receive
  a live request, response, socket, room, engine state, or arbitrary payload.
- Unexpected `Error` objects are passed only under `err` so the configured
  serializer applies consistently.
- User-facing callbacks and `GAME_ERROR` messages remain generic when an
  internal exception occurs.
- A logger failure must not cause a second application exception. Pino writes
  directly to the process stream and no application transport hook is added.
- Fatal logs are flushed before an intentional exit when the logger is
  available.
- Persistence health is explicit: `disabled`, `healthy`, or `failed`.
- Metrics and logging timers use `unref()` and are cleared by `stop()`.

## Testing Strategy

### Logger contract tests

Replace the current timestamp/console tests with an in-memory Pino destination
and assert parsed JSON:

- Required base fields are present.
- Render release and instance variables are used when supplied.
- Local fallback identifiers are deterministic in shape.
- ISO timestamps are valid UTC.
- `LOG_LEVEL` filters debug records and rejects invalid configured levels.
- Level labels are strings.
- `Error` values serialize to type, message, and stack.
- Known sensitive keys are replaced with `[REDACTED]`.
- A valid event example retains its safe fields.

Concrete redaction test input:

```js
logger.info({
  event: 'test.redaction',
  result: 'success',
  playerId: 'safe-player',
  payload: { token: 'secret', gameState: { hiddenCards: ['x'] } },
  headers: { cookie: 'kb_session=secret' },
  chatText: 'private words'
});
```

Expected safe properties:

```json
{"event":"test.redaction","result":"success","playerId":"safe-player","payload":"[REDACTED]","headers":"[REDACTED]","chatText":"[REDACTED]"}
```

### Operational metrics tests

Test the snapshot collector with injected counters and the existing in-memory
room manager:

- Socket, room, game, member, and timer gauges are correct.
- Memory and delay values are converted to bytes and milliseconds correctly.
- Reaction and rate-limit counters appear once and reset after collection.
- Starting and stopping metrics does not leak a timer or histogram.

### Focused behavior tests

Use existing server/core tests to assert representative records for every
event family and every security-sensitive branch:

- Valid and hostile-origin connections.
- Missing/forged sessions.
- Socket capacity and rate limits.
- Current and stale disconnects.
- Session takeover.
- Room creation, join, rejoin, leave, destruction, setting, and seat outcomes.
- Valid action, malicious rejected action, and engine exception.
- Game start/restart/end/complete and timeout.
- Chat metadata without text.
- Persistence missing/restored/skipped/failed/recovered/shutdown-failed states.
- Bootstrap and runtime fatal formatting.

Tests should assert event names and important fields rather than complete JSON
snapshots, so adding a safe common field does not rewrite the suite.

### Static regression guards

Add a repository test that rejects runtime `console.log`, `console.warn`, and
`console.error` calls under `platform/server/src` and game backend directories,
except the explicitly documented bootstrap fallback in `start.cjs`.

Add source-level guards or focused assertions proving that these key names are
not passed at operational log call sites: `gameState`, `actionData`, `payload`,
`chatText`, `privateMessages`, `cookie`, `session`, and `headers`.

### Final verification

Run:

```text
npm test
npm run build
npm audit --omit=dev
```

No frontend runtime code is changed, so frontend browser verification and lint
are not required by this logging implementation. If implementation later adds
browser logging or UI, it becomes a separate frontend design and must follow
the repository's frontend workflow.

## Documentation and Operations

Update `CLAUDE.md` logging guidance to show the structured call shape and
privacy rules. Update `DEPLOY_RENDER.md` with:

- Seven-day retention.
- `LOG_LEVEL` usage.
- Queries by `event`, `level`, `gameType`, `roomId`, `playerId`, and `release`.
- The fact that logs are in Render, not application files.
- How to recognize persistence failure/recovery and process restart.
- The external-stream upgrade trigger.

Recommended incident sequence:

1. Filter `level:error OR level:fatal` for the incident window.
2. Filter by `release` and `instanceId` to distinguish deployments.
3. Follow `playerId`, then `gameType` and `roomId`, across socket, room, and
   game events.
4. Compare the nearest `ops.snapshot` records for capacity, memory, event-loop
   delay, and rate-limit changes.
5. Check for `persistence.write_failed` without a later
   `persistence.recovered`.

## Expected File Scope

The implementation is expected to touch:

- `platform/server/package.json` and the root lockfile — add Pino.
- `platform/server/src/utils/logger.js` and its tests — configure the logger.
- `platform/server/src/utils/operationalMetrics.js` and one focused test —
  collect the minute snapshot.
- `platform/server/src/start.cjs` — structured bootstrap/fatal fallback.
- `platform/server/src/index.js` — lifecycle, transport, HTTP errors, metrics,
  and shutdown.
- `platform/server/src/middlewares/auth.js` — auth rejection.
- `platform/server/src/handlers/context.js` — contextual children, takeover,
  timeout, stale/missing session, and handler backstop.
- `platform/server/src/handlers/roomHandlers.js` — room outcome catalog.
- `platform/server/src/handlers/gameHandlers.js` — game and chat outcomes.
- `platform/server/src/handlers/devHandlers.js` — safe development seed event.
- `platform/server/src/core/RoomManager.js` — remove duplicate free-form logs and
  expose only the minimum stable result reasons handlers need.
- `platform/server/src/core/GameDispatcher.js` — aggregate engine-load result.
- `platform/server/src/core/RoomPersistence.js` — explicit health transitions.
- `games/treasure-hunt/backend/engine.js` — remove direct console logging.
- Existing focused/integration tests and one static console guard.
- `render.yaml`, `CLAUDE.md`, and `DEPLOY_RENDER.md` — level and operations
  documentation.

No frontend source file or shared Socket.IO event contract should change.

## Acceptance Criteria

The design is complete when implementation proves all of the following:

1. Production logs are valid one-line JSON and searchable by stable fields.
2. Every event catalog item has at least one automated representative check;
   security and failure variants have explicit branch checks.
3. A valid game action and a rejected malicious action are distinguishable
   without exposing either payload or hidden state.
4. A player flow can be followed through connection, room, game, disconnect,
   and rejoin using the documented identifiers.
5. Rate-limit and reaction volume cannot create unbounded log lines.
6. Persistence failure and recovery are visible as state transitions, while
   routine writes remain silent.
7. Resource snapshots appear once per minute and stop with the server.
8. Cookies, tokens, headers, chat text, names, payloads, and game state are
   absent or centrally redacted in tests.
9. Fatal startup and runtime failures leave one usable final record.
10. No production log file or second log transport exists.
11. The complete test suite, production build, and production dependency audit
    pass.

## Deliberate Simplifications

- Seven-day Render retention is enough for the stated operational-debugging
  goal. Add an external 30-day stream only after a late-discovered incident
  demonstrates the need.
- One-minute JSON operational snapshots replace a metrics backend. Add
  OpenTelemetry or Prometheus only when dashboards, alerting, or multiple
  instances become real requirements.
- Socket/player/room identifiers replace a general trace ID. Add distributed
  trace context only when requests cross process or service boundaries.
- Expected engine rule errors use an optional stable engine error code and fall
  back to `rule_rejected`; do not refactor every game engine solely for more
  granular log wording.
