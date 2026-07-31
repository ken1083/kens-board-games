# Security Review High Issues 3–5 Design

**Date:** 2026-07-31  
**Status:** Approved

## Goal

Fix high issues 3–5 in `CODEBASE_SECURITY_REVIEW.md`:

1. Superseded Socket.IO connections remain authorized.
2. Join and chat limits reset per socket instead of following the signed session.
3. Render automatically deploys commits before CI checks finish.

Also complete the inactive-tab experience so takeover is visible on every route, including a live game.

Keep the existing single-process architecture, signed anonymous identity, fixed-window limiter, GitHub Actions workflow, and duplicate-tab controls. Add no dependencies.

## Current Architecture

The React client and Socket.IO server share one origin. A signed `HttpOnly` cookie authenticates each socket to a stable `playerId`. One server-wide handler context owns `playerSessions`, while room and game handlers are registered separately for every socket. `RoomManager` and the game engines own authoritative state; outbound state is redacted per player.

Production is one Render Web Service. GitHub Actions runs tests, frontend lint, the production build, and a production dependency audit, but Render currently starts an automatic deployment as soon as a commit reaches the linked branch.

## Issue 3: Current-Socket Authorization

### Root cause

When a second socket takes over a player session, `notifyTakeover()` informs the previous socket and `playerSessions[playerId].socketId` is replaced. `onWithSession()` resolves the current session by `playerId`, but it does not verify that the incoming event's `socket.id` matches the session's current `socketId`.

The inactive-tab overlay is useful feedback, not an authorization boundary. A custom client can ignore it.

### Design

Change the common `onWithSession()` wrapper to require both:

- a session exists for `playerId`; and
- `session.socketId === socket.id`.

Absent and stale sessions follow the wrapper's existing silent or callback-error behavior. Remove the now-redundant leave and disconnect guards so the invariant has one enforcement point.

`JOIN_OR_CREATE_ROOM` and `REJOIN_ROOM` continue using `safeOn` because they establish or transfer the active session. Production-disabled development seeding is outside this security finding.

### Example

Socket A joins as player P. Socket B then rejoins with P's signed session and becomes current. A emits `RENAME` with `"Attacker"`; the wrapper stops the event before `RoomManager` runs, leaving the name unchanged. B emits `RENAME` with `"Valid"`; its socket ID matches and the rename succeeds.

## Inactive-Tab Frontend

### Current gap

The socket service already records `SESSION_TAKEOVER`, and the room page renders `InactiveTabOverlay`. The separate live-game route does not render that overlay, so a superseded game tab can remain visually interactive even though the server rejects its state-changing events after the authorization fix.

### Design

Mount the existing `useTabActive()` and `InactiveTabOverlay` once in `App`, above `Routes`. Remove the duplicated hook and overlay rendering from `Room`.

This provides one platform-level takeover boundary for the room, game, and any future route. The overlay remains user feedback; the server-side socket check remains the security control. Refreshing the inactive tab keeps the existing behavior of making that tab active again.

### Example

Tab A is on `/catan/AB12/play`. Tab B takes over the same signed player session. Tab A immediately renders `InactiveTabOverlay` above the game controls. A custom client that bypasses the overlay still cannot mutate state because its socket ID no longer matches the current session.

## Issue 4: Session-Scoped Rate Limits

### Root cause

Join and chat limiters are constructed inside per-socket registration functions. Each socket therefore owns independent counters, even though the signed `playerId` is stable across reconnects and concurrent tabs.

### Design

Create one join limiter and one chat limiter in the existing server-wide handler context:

- join/create: 20 attempts per `playerId` per 60 seconds;
- chat: 10 messages per `playerId` per 10 seconds.

Pass both limiters through the existing context object. The handlers call `allow(playerId)`. Reuse `createFixedWindowLimiter`; keep the existing source-address, connection, packet, and reaction controls unchanged.

No cleanup subsystem is added. The existing limiter already bounds keys, expires windows, and reclaims expired entries when capacity is reached.

### Examples

- Concurrent join attempts: sockets A and B share player P. After ten attempts from each socket, P's twenty-first attempt is rejected. Player Q's first attempt remains allowed.
- Reconnected chat: A sends ten messages as P. B takes over P's session. B's next message is the eleventh in the same window and is rejected. Player Q can still chat.

## Issue 5: CI-Gated Render Deployment

### Root cause

`autoDeployTrigger: commit` starts a Render deployment without waiting for the repository's GitHub Actions result. Render's build command only installs dependencies and builds the frontend, so server test, lint, or audit failures are not deployment gates.

### Design

Change the Blueprint setting to:

```yaml
autoDeployTrigger: checksPass
```

The existing GitHub Actions workflow runs on pushes to `main` and has one job containing install, full tests, frontend lint, production build, and production dependency audit. A failure in any step fails the check, preventing the automatic deploy. No deploy hook, secret, or duplicated Render test command is needed.

Manual deployments remain an explicit operator action outside this automatic-deploy guarantee.

## Testing

Follow test-driven development for server behavior:

1. Add an integration test where B takes over P's room session, A's subsequent rename does not mutate the room, and B's rename still succeeds.
2. Add an integration test where concurrent sockets sharing P exhaust one combined join budget while another player remains unaffected.
3. Add an integration test where P's ten-message chat budget survives takeover/reconnect while another player remains unaffected.
4. Verify the Render Blueprint contains `autoDeployTrigger: checksPass`. The configuration change is a trivial declarative edit and does not justify a new parser or dependency.

Before frontend edits, run the full test suite as the repository's frontend workflow baseline. No game `devScenarios.js` change is appropriate because takeover is platform/socket state rather than an engine snapshot. After the frontend edit, use the live app to verify a two-tab takeover while the superseded tab is on a `/play` route.

After focused red/green runs, run:

- `npm test`
- `npm run lint --workspace platform/web`
- `npm run build`
- `npm audit`
- `npm audit --omit=dev`

Browser verification is required for the inactive-tab overlay.

## Documentation

After verification, update the English status and remediation entries for findings 3–5 in `CODEBASE_SECURITY_REVIEW.md`. Include the regression coverage and preserve the report's existing UTF-8 content.

## Files Expected to Change

- `platform/server/src/handlers/context.js`
- `platform/server/src/handlers/roomHandlers.js`
- `platform/server/src/handlers/gameHandlers.js`
- `platform/server/src/index.integration.test.mjs`
- `platform/web/src/App.jsx`
- `platform/web/src/pages/Room.jsx`
- `render.yaml`
- `CODEBASE_SECURITY_REVIEW.md`

No game-engine, shared-contract, or dependency changes are planned.

## Risks and Boundaries

- The overlay blocks ordinary interaction but is not trusted for authorization; the server rejects stale-socket events independently.
- Limits are process-local, matching the accepted single-process deployment constraint. Shared storage is only needed if horizontal scaling is introduced.
- `checksPass` gates automatic deployments; it cannot prevent an operator from deliberately starting a manual deployment.
