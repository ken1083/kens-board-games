# Secure Render Deployment Design

## Goal

Deploy Ken's Board Game as a public, anonymous, friends-oriented web app on
Render's free tier. The first release may lose active rooms whenever the
service sleeps, restarts, or redeploys.

## Current Architecture

The repository is an npm-workspaces monolith:

- `platform/web` is a Vite/React client.
- `platform/server` is one Express and Socket.IO process.
- `games/*` contains lazily loaded frontend components and server-authoritative
  game engines.
- `shared/*` defines the cross-process registry, events, and validators.
- The server already serves `platform/web/dist`, owns room state, validates game
  actions, and redacts hidden state per player.

The production dependency audit currently reports 10 vulnerabilities, including
high-severity findings in the Socket.IO transport and React Router dependency
trees. Socket.IO currently accepts every origin, and the client-selected
`localStorage` player ID can be forged.

## Deployment Architecture

Use one Render free Web Service:

- Build command: install the locked dependencies and build `platform/web`.
- Start command: run the existing Node server entry point.
- Express serves the compiled React application.
- Socket.IO uses the same HTTPS origin as the frontend.
- `render.yaml` defines the free service, commands, health check, and generated
  session secret.
- `GET /healthz` returns a small readiness response.
- Production origin validation uses Render's automatic `RENDER_EXTERNAL_URL`.
- Room snapshot persistence is disabled in production.

GitHub is the deployment source. Render automatically deploys the configured
branch after future pushes. No database, persistent disk, separate static host,
or custom domain is required for the first release.

Render free services sleep after inactivity. The first request after sleep may
take about one minute. Sleeping, restarting, and deploying may end all games.

## Anonymous Identity

Replace the client-generated identity with a server-issued anonymous session:

1. An HTTP session endpoint reads or issues a signed identity cookie.
2. The cookie contains an opaque player ID plus an HMAC signature made with a
   generated `SESSION_SECRET`.
3. The cookie is `HttpOnly`, `SameSite=Lax`, and `Secure` in production.
4. The endpoint returns only the public player ID needed by the React UI.
5. The Socket.IO authentication middleware verifies the signed cookie before
   accepting the connection.
6. Invalid or missing credentials are rejected without exposing validation
   details.

The session is stateless and needs no database. Public player IDs may continue
to appear in room and game state, but they are no longer sufficient to
impersonate another player. Cookies and signed credentials must never be logged.

## Network And Application Controls

- Remove unrestricted Express and Socket.IO CORS. Production accepts the
  deployed same origin; local development accepts the configured localhost
  origins.
- Cap Socket.IO message size.
- Apply a per-socket event budget, plus stricter chat and room join/create
  throttles per session and source address.
- Preserve the existing reaction cooldown.
- Keep room codes at four alphanumeric characters. They are invitations, not
  passwords. There is no public room directory, and join/create throttling
  raises the cost of bulk guessing for the intended friends-only use. It does
  not make four-character codes confidential or stop a distributed attacker. A
  room passcode is the upgrade path if unwanted joins become a real problem.
- Continue routing every game action through the server-authoritative engine.
- Continue filtering every outbound game state through the per-player
  redaction path.
- Keep `DEV_SEED_STATE` disabled when `NODE_ENV=production`.

Add browser headers without introducing a new middleware dependency:

- Content Security Policy appropriate for the current Vite bundle and inline
  styles
- `X-Content-Type-Options: nosniff`
- frame embedding disabled
- restrictive referrer policy
- restrictive permissions policy

## Dependency Remediation

Update direct dependencies and regenerate the lockfile until
`npm audit --omit=dev` reports no known production vulnerabilities. Remove
dependencies and placeholder code that have no runtime use, including `cors`,
`uuid`, and the unused authentication stub, after confirming they have no
callers.

Do not add an authentication framework, rate-limit package, database client,
analytics SDK, CAPTCHA, or account system.

## Failure Handling

- Validate required production configuration at startup and exit with a clear
  error before listening when it is invalid.
- Let Socket.IO use its existing client reconnection behavior for transient
  network loss.
- When a room disappeared after a restart, preserve the existing
  `REJOIN_FAILED` behavior that sends the player back to the lobby.
- Log startup, rejected origins/authentication, throttling, and engine failures
  without logging credentials.
- Use Render's health check and logs for first-release operations.

## Repository Guidance

Add a root `AGENTS.md`, the filename Codex automatically reads. Distill the
current commands, architecture, critical state-redaction and socket-session
rules, testing gates, UTF-8 editing constraint, and frontend verification
workflow from `CLAUDE.md`. Keep `CLAUDE.md` unchanged.

## Verification

Before deployment:

1. Run the full Vitest suite.
2. Run the frontend ESLint command with zero warnings.
3. Build the production frontend.
4. Run `npm audit --omit=dev` and require zero known production findings.
5. Start the production server locally.
6. Verify health checks, session issuance, invalid-session rejection,
   disallowed origins, payload limits, throttling, reconnect behavior, and
   room-loss recovery.
7. Exercise a real two-player create/join/start/action/chat flow.

After deployment:

1. Verify the Render health check and production logs.
2. Open the Render URL in two isolated browser sessions.
3. Exercise create, join, play, chat, refresh, and reconnect.
4. Confirm production security headers and rejected hostile origins.
5. Confirm a lost room returns clients to the lobby after a restart.

## Non-Goals

- Durable rooms or accounts
- Passwords, email, social login, or user profiles
- A room password
- Multiple server instances or horizontal scaling
- A database or persistent disk
- A custom domain
- Monitoring or analytics services
- Separate frontend and backend deployments
