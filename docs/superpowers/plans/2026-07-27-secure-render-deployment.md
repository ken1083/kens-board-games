# Secure Render Deployment Implementation Plan

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:subagent-driven-development (recommended) or superpowers:executing-plans to implement this plan task-by-task. Steps use checkbox (`- [ ]`) syntax for tracking.

**Goal:** Harden Ken's Board Game for public internet exposure and deploy the existing React/Express/Socket.IO monolith as one free Render Web Service.

**Architecture:** Express continues to serve the Vite build and Socket.IO from one origin. Node's `crypto` module issues HMAC-signed anonymous sessions, small local middleware functions enforce origins, headers, payload limits, and fixed-window throttles, and Render supplies TLS, the public URL, health checks, and the session secret.

**Tech Stack:** Node.js 22, npm workspaces, Express 4, Socket.IO 4, React 19, React Router 8, Vite 8, Vitest 4, Render Blueprint.

## Global Constraints

- Keep room codes at exactly four uppercase alphanumeric characters.
- Rooms may disappear whenever the free Render service sleeps, restarts, or redeploys.
- Use one Render Web Service; do not add a database, persistent disk, separate frontend host, accounts, CAPTCHA, analytics, or monitoring SDK.
- Use only Node standard-library security primitives; add no authentication, cookie, header, or rate-limit package.
- Production accepts only `RENDER_EXTERNAL_URL`; local development may accept local/LAN origins.
- Never log the session cookie or signed token.
- Every outbound game state must continue through `GameDispatcher.getStateForPlayer()`.
- Every source edit must preserve UTF-8; use `apply_patch`, not PowerShell stream rewriting.
- Before frontend edits, invoke the repository's mandatory `frontend-change-workflow` skill.
- Do not modify or stage the user's existing `games/no-thanks/frontend/Board.jsx` change or `.codegraph/daemon.pid`.

## File Map

- Create `AGENTS.md`: concise Codex repository instructions derived from `CLAUDE.md`.
- Modify `package.json`: production build/start scripts and Node 22 engine.
- Modify `platform/server/package.json`: audited Express/Socket.IO dependencies; remove `cors` and `uuid`.
- Modify `platform/web/package.json`: audited Socket.IO client and React Router dependencies.
- Modify `package-lock.json`: the single npm-workspaces lockfile.
- Delete `platform/server/package-lock.json` and `platform/web/package-lock.json`: redundant nested lockfiles ignored by root workspace installs.
- Modify the ten `platform/web/src/**/*.{js,jsx}` React Router import sites listed in Task 2.
- Modify `platform/server/src/middlewares/auth.js`: signed session issue/verify and Socket.IO authentication.
- Create `platform/server/src/middlewares/auth.test.mjs`: deterministic session security checks.
- Create `platform/server/src/middlewares/security.js`: origins, security headers, client address, and fixed-window limits.
- Create `platform/server/src/middlewares/security.test.mjs`: focused transport-security checks.
- Modify `platform/server/src/index.js`: health/session routes, security headers, origin admission, payload limit, session authentication, and production config validation.
- Modify `platform/server/src/handlers/context.js`: shared event/chat/join limiters.
- Modify `platform/server/src/handlers/roomHandlers.js`: join/create throttling.
- Modify `platform/server/src/handlers/gameHandlers.js`: chat throttling.
- Modify `platform/web/src/main.jsx`: fetch the anonymous session before rendering and connect the socket afterward.
- Modify `platform/web/src/hooks/useIdentity.js`: hold only the server-issued public player ID.
- Create `platform/web/src/hooks/useIdentity.test.js`: bootstrap contract check.
- Modify `platform/web/src/core/services/socket.js`: same-origin, cookie-authenticated, deferred connection.
- Modify `platform/web/vite.config.js`: proxy `/api` and `/socket.io` to the backend.
- Modify `platform/server/src/index.integration.test.mjs`, `catan.integration.test.mjs`, and `persistence.integration.test.mjs`: use signed cookies and cover hostile connections.
- Create `render.yaml`: one free Web Service with generated secret and disabled snapshots.
- Create `DEPLOY_RENDER.md`: exact first-deploy, smoke-test, log, redeploy, and rollback instructions.
- Modify `.github/workflows/test.yml`: enforce production build and audit in CI.

---

### Task 1: Add Codex Repository Guidance

**Files:**
- Create: `AGENTS.md`

**Interfaces:**
- Consumes: `CLAUDE.md`, `README.md`, `package.json`
- Produces: root instructions automatically loaded by Codex

- [ ] **Step 1: Create the concise instruction file**

Use this content, keeping the architecture rules but omitting Claude-specific tutorials and historical detail:

```markdown
# Ken's Board Game Repository Guide

## Commands

- Install: `npm install`
- Develop: `npm run dev`
- LAN development: `npm run dev:lan`
- Test: `npm test`
- Frontend lint: `npm run lint --workspace platform/web`

## Architecture

This is an npm-workspaces monolith. `platform/web` is the Vite/React client,
`platform/server` is Express + Socket.IO, `games/*` contains self-contained
game engines and UIs, and `shared/*` contains cross-client/server contracts.
Games register once in `shared/game-registry.js` and load lazily.

The server is authoritative. Never trust client actions or send authoritative
state directly. All outbound game state must pass through
`GameDispatcher.getStateForPlayer()` or `viewRoomForPlayer()` so opponents'
hidden information stays redacted.

## Socket Rules

- Event names come from `shared/events.js`; source files do not use string
  literals for application events.
- Register handlers through `safeOn` or `onWithSession`.
- Remove listeners with the same named callback; never call `socket.off(event)`
  without a callback.
- Sessions are keyed by stable `playerId`; `socketId` is only the current
  transport and stale-socket guard.
- Any new session-removal path must verify `session.socketId === socket.id`.
- New state-changing paths must trigger persistence unless persistence is
  explicitly disabled by deployment configuration.

## Tests And Editing

- Run `npm test`; frontend changes also require zero-warning lint and browser
  verification through an existing dev scenario.
- Invoke `frontend-change-workflow` before frontend code changes.
- Preserve UTF-8. Use `apply_patch`; do not rewrite source through PowerShell
  pipelines.
- Do not revert unrelated dirty-worktree changes.

## Deployment

Production is one Render Web Service serving the Vite build and Socket.IO from
the same origin. `render.yaml` is the deployment source of truth. Free-tier
sleep/restart may discard all rooms.
```

- [ ] **Step 2: Verify the file is discoverable and accurate**

Run:

```powershell
Get-Content AGENTS.md -Encoding utf8
rg -n "npm test|GameDispatcher.getStateForPlayer|render.yaml" AGENTS.md
```

Expected: all three required operating rules are present and no command differs from `package.json`.

- [ ] **Step 3: Commit**

```bash
git add AGENTS.md
git commit -m "docs: add Codex repository guidance"
```

---

### Task 2: Remove Vulnerable And Unused Dependencies

**Files:**
- Modify: `package.json`
- Modify: `AGENTS.md`
- Modify: `platform/server/package.json`
- Modify: `platform/server/src/index.js`
- Modify: `platform/web/package.json`
- Modify: `package-lock.json`
- Delete: `platform/server/package-lock.json`
- Delete: `platform/web/package-lock.json`
- Modify: `platform/web/src/App.jsx`
- Modify: `platform/web/src/main.jsx`
- Modify: `platform/web/src/components/DevPanel.jsx`
- Modify: `platform/web/src/components/game/OfflinePlayersBanner.jsx`
- Modify: `platform/web/src/pages/DevGallery.jsx`
- Modify: `platform/web/src/pages/DevScenario.jsx`
- Modify: `platform/web/src/pages/Game.jsx`
- Modify: `platform/web/src/pages/GameMenu.jsx`
- Modify: `platform/web/src/pages/Lobby.jsx`
- Modify: `platform/web/src/pages/Room.jsx`

**Interfaces:**
- Consumes: existing npm workspace manifests and lockfiles
- Produces: Express `4.22.2`, Socket.IO `4.8.3`, Socket.IO Client `4.8.3`, React Router `8.3.0`, one root lockfile, root `build` and `start` commands

- [ ] **Step 1: Record the failing audit baseline**

Run:

```powershell
npm.cmd audit --omit=dev
```

Expected: FAIL with 10 production vulnerabilities, including high-severity `engine.io`, `ws`, and `react-router` findings.

- [ ] **Step 2: Add root production scripts and Node engine**

Add these exact keys to root `package.json`:

```json
{
  "engines": { "node": ">=22.12 <23" },
  "scripts": {
    "build": "npm run build --workspace platform/web",
    "start": "npm run start --workspace platform/server"
  }
}
```

Keep all existing scripts.
After adding the scripts, add these two lines under `## Commands` in
`AGENTS.md`:

```markdown
- Production build: `npm run build`
- Production start: `npm start`
```

- [ ] **Step 3: Install audited direct dependencies and remove unused ones**

Run from the repository root:

```powershell
npm.cmd uninstall cors uuid --workspace platform/server
npm.cmd install express@4.22.2 socket.io@4.8.3 --workspace platform/server
npm.cmd install socket.io-client@4.8.3 --workspace platform/server --save-dev
npm.cmd uninstall react-router-dom --workspace platform/web
npm.cmd install react-router@8.3.0 socket.io-client@4.8.3 --workspace platform/web
```

Expected: the root `package-lock.json` changes; `cors`, `uuid`, and `react-router-dom` disappear from direct dependencies.

- [ ] **Step 4: Switch browser-router imports to the package that now owns them**

In every file listed above, make this exact import-source change and no API changes:

```diff
- from 'react-router-dom'
+ from 'react-router'
```

Then delete the two nested workspace lockfiles; the root workspace lock is the only install source.
Also remove `import cors from 'cors'` and `app.use(cors())` from
`platform/server/src/index.js`; Task 5 replaces permissive CORS with exact
Socket.IO origin admission.

- [ ] **Step 5: Verify imports, audit, tests, lint, and build**

Run:

```powershell
rg -n "react-router-dom|from ['\"]cors['\"]|from ['\"]uuid['\"]" platform package.json
npm.cmd audit --omit=dev
npm.cmd test
npm.cmd run lint --workspace platform/web
npm.cmd run build
```

Expected: `rg` returns no matches, audit reports zero production vulnerabilities, tests pass, lint has zero warnings, and `platform/web/dist/index.html` exists.

- [ ] **Step 6: Commit**

```bash
git add AGENTS.md package.json package-lock.json platform/server/package.json platform/server/src/index.js platform/web/package.json platform/web/src
git add -u platform/server/package-lock.json platform/web/package-lock.json
git commit -m "build: update vulnerable production dependencies"
```

---

### Task 3: Implement Signed Anonymous Session Primitives

**Files:**
- Modify: `platform/server/src/middlewares/auth.js`
- Create: `platform/server/src/middlewares/auth.test.mjs`

**Interfaces:**
- Consumes: `node:crypto` functions `createHmac`, `randomUUID`, and `timingSafeEqual`
- Produces:
  - `getSessionSecret(env): string`
  - `signSession(playerId, secret, issuedAt = Date.now()): string`
  - `verifySession(token, secret, now = Date.now()): string|null`
  - `readCookie(cookieHeader, name): string|null`
  - `createSessionHandler(secret, secure): ExpressHandler`
  - `authenticateSocket(secret): SocketIOMiddleware`
  - `SESSION_COOKIE: "kb_session"`

- [ ] **Step 1: Write failing unit tests**

Create tests covering valid signatures, tampering, expiry, cookie parsing, secure cookie flags, and missing production secrets:

```javascript
import { describe, it, expect } from 'vitest';
import {
  SESSION_COOKIE, getSessionSecret, signSession, verifySession, readCookie,
  createSessionHandler,
} from './auth.js';

const secret = 'test-secret-that-is-at-least-32-bytes';

describe('signed anonymous sessions', () => {
  it('round-trips a signed player id', () => {
    const token = signSession('player_A', secret, 1_000);
    expect(verifySession(token, secret, 1_001)).toBe('player_A');
  });

  it('rejects a modified token', () => {
    const token = signSession('player_A', secret, 1_000);
    expect(verifySession(`${token}x`, secret, 1_001)).toBeNull();
  });

  it('rejects a token older than 365 days', () => {
    const token = signSession('player_A', secret, 1_000);
    expect(verifySession(token, secret, 1_000 + 366 * 86_400_000)).toBeNull();
  });

  it('reads only the named cookie', () => {
    expect(readCookie(`other=x; ${SESSION_COOKIE}=signed.value`, SESSION_COOKIE))
      .toBe('signed.value');
  });

  it('requires a strong production secret', () => {
    expect(() => getSessionSecret({ NODE_ENV: 'production', SESSION_SECRET: 'short' }))
      .toThrow(/SESSION_SECRET/);
  });

  it('issues an HttpOnly SameSite cookie and returns only playerId', () => {
    const headers = {};
    const res = {
      setHeader: (key, value) => { headers[key] = value; },
      json: value => { res.body = value; },
    };
    createSessionHandler(secret, true)({ headers: {} }, res);
    expect(headers['Set-Cookie']).toContain('HttpOnly');
    expect(headers['Set-Cookie']).toContain('Secure');
    expect(headers['Set-Cookie']).toContain('SameSite=Lax');
    expect(res.body).toEqual({ playerId: expect.any(String) });
  });
});
```

- [ ] **Step 2: Run the focused test and confirm failure**

Run:

```powershell
npm.cmd test -- platform/server/src/middlewares/auth.test.mjs
```

Expected: FAIL because the session exports do not exist.

- [ ] **Step 3: Replace the placeholder middleware with the minimal implementation**

Use a base64url payload of `playerId.issuedAt`, sign it with HMAC-SHA256, compare signatures with `timingSafeEqual`, accept player IDs matching `/^[A-Za-z0-9_-]{1,64}$/`, and reject tokens older than `365 * 24 * 60 * 60 * 1000`.

The HTTP handler must:

```javascript
const existing = verifySession(readCookie(req.headers.cookie, SESSION_COOKIE), secret);
const playerId = existing || randomUUID();
const token = existing ? readCookie(req.headers.cookie, SESSION_COOKIE) : signSession(playerId, secret);
res.setHeader('Set-Cookie',
  `${SESSION_COOKIE}=${token}; Path=/; HttpOnly; SameSite=Lax; Max-Age=31536000${secure ? '; Secure' : ''}`);
res.json({ playerId });
```

The Socket.IO middleware must read `socket.request.headers.cookie`, verify it, set `socket.data.playerId`, and otherwise call `next(new Error('unauthorized'))`.
On rejection, call `logger.warn('Rejected socket session')` without including
the request, headers, cookie, or token.

`getSessionSecret` must return a fixed development-only secret outside production and throw in production unless `SESSION_SECRET` is at least 32 characters.

- [ ] **Step 4: Run focused tests**

Run:

```powershell
npm.cmd test -- platform/server/src/middlewares/auth.test.mjs
```

Expected: PASS.

- [ ] **Step 5: Commit**

```bash
git add platform/server/src/middlewares/auth.js platform/server/src/middlewares/auth.test.mjs
git commit -m "feat: add signed anonymous sessions"
```

---

### Task 4: Wire Session Identity End To End

**Files:**
- Modify: `platform/server/src/index.js`
- Modify: `platform/server/src/index.integration.test.mjs`
- Modify: `platform/server/src/catan.integration.test.mjs`
- Modify: `platform/server/src/persistence.integration.test.mjs`
- Modify: `platform/web/src/main.jsx`
- Modify: `platform/web/src/hooks/useIdentity.js`
- Create: `platform/web/src/hooks/useIdentity.test.js`
- Modify: `platform/web/src/core/services/socket.js`
- Modify: `platform/web/vite.config.js`

**Interfaces:**
- Consumes: Task 3 session functions
- Produces:
  - `GET /api/session -> { playerId: string }` plus `kb_session` cookie
  - `setPlayerId(id): void`
  - `getPlayerId(): string`
  - a Socket.IO connection authenticated only by the signed cookie

- [ ] **Step 1: Invoke the mandatory frontend workflow**

Invoke the repository's `frontend-change-workflow` skill. If that local skill is
not installed, execute its documented gates directly: run `npm.cmd test`, note
that startup has no applicable game-state scenario, state that Task 7 will
verify the lobby plus a live two-player flow, and ask before browser automation.

- [ ] **Step 2: Add failing server integration coverage**

Add these cases near the start of `index.integration.test.mjs`:

```javascript
it('issues a signed anonymous session', async () => {
  const response = await fetch(`http://localhost:${port}/api/session`);
  expect(response.status).toBe(200);
  expect(response.headers.get('set-cookie')).toMatch(/kb_session=.*HttpOnly.*SameSite=Lax/);
  expect(await response.json()).toEqual({ playerId: expect.any(String) });
});

it('rejects a socket without a signed session cookie', async () => {
  const client = ioc(`http://localhost:${port}`, {
    transports: ['websocket'], forceNew: true, reconnection: false,
  });
  await expect(new Promise((resolve, reject) => {
    client.once('connect', resolve);
    client.once('connect_error', reject);
  })).rejects.toThrow(/unauthorized/);
  client.close();
});
```

Run:

```powershell
npm.cmd test -- platform/server/src/index.integration.test.mjs
```

Expected: FAIL because `/api/session` and socket authentication are not wired.

- [ ] **Step 3: Wire the server route and socket middleware**

In `index.js`:

```javascript
const sessionSecret = getSessionSecret(process.env);
const secureCookies = process.env.RENDER_EXTERNAL_URL?.startsWith('https://') === true;
app.get('/api/session', createSessionHandler(sessionSecret, secureCookies));
io.use(authenticateSocket(sessionSecret));

io.on('connection', (socket) => {
  const { playerId } = socket.data;
  // existing ACTIVE_ROOMS_INFO and handler registration remain unchanged
});
```

Do not retain `socket.handshake.auth.playerId`.

- [ ] **Step 4: Convert all server integration clients to signed cookies**

Import `SESSION_COOKIE` and `signSession` in all three integration files. Replace `auth: { playerId }` with:

```javascript
extraHeaders: {
  Cookie: `${SESSION_COOKIE}=${signSession(playerId, getSessionSecret(process.env))}`,
},
```

Keep `transports: ['websocket']`, `forceNew: true`, and `reconnection: false`. This preserves deterministic player IDs such as `pA` while exercising the real authentication path.

- [ ] **Step 5: Write the failing browser identity unit test**

```javascript
import { describe, it, expect } from 'vitest';
import { getPlayerId, setPlayerId } from './useIdentity.js';

describe('server-issued browser identity', () => {
  it('is unavailable before bootstrap and stable afterward', () => {
    expect(() => getPlayerId()).toThrow(/not initialized/);
    setPlayerId('public-player-id');
    expect(getPlayerId()).toBe('public-player-id');
  });
});
```

Run:

```powershell
npm.cmd test -- platform/web/src/hooks/useIdentity.test.js
```

Expected: FAIL because `setPlayerId` does not exist and `getPlayerId` still reads `localStorage`.

- [ ] **Step 6: Replace client-generated identity and defer socket connection**

`useIdentity.js` becomes a module-scoped public ID holder:

```javascript
let playerId = null;
export function setPlayerId(id) { playerId = id; }
export function getPlayerId() {
  if (!playerId) throw new Error('Player identity is not initialized');
  return playerId;
}
export function useIdentity() { return getPlayerId(); }
```

In `socket.js`, remove the `getPlayerId` import and use:

```javascript
export const socket = io(import.meta.env.VITE_SOCKET_URL || '', {
  autoConnect: false,
  transports: ['websocket'],
});
```

Keep the existing preview, reconnect, and inactive-tab behavior.

In `vite.config.js`, proxy both routes to the same backend:

```javascript
proxy: {
  '/api': { target: 'http://localhost:3000' },
  '/socket.io': { target: 'http://localhost:3000', ws: true },
},
```

In `main.jsx`, fetch identity before rendering:

```javascript
async function bootstrap() {
  const response = await fetch('/api/session');
  if (!response.ok) throw new Error(`Session bootstrap failed: ${response.status}`);
  const { playerId } = await response.json();
  setPlayerId(playerId);
  socket.connect();
  createRoot(document.getElementById('root')).render(/* existing tree */);
}

bootstrap().catch((error) => {
  console.error(error);
  document.getElementById('root').textContent = 'Unable to start the game. Please refresh.';
});
```

- [ ] **Step 7: Run focused and full verification**

Run:

```powershell
npm.cmd test -- platform/server/src/middlewares/auth.test.mjs platform/server/src/index.integration.test.mjs platform/server/src/catan.integration.test.mjs platform/server/src/persistence.integration.test.mjs platform/web/src/hooks/useIdentity.test.js
npm.cmd test
npm.cmd run lint --workspace platform/web
npm.cmd run build
```

Expected: all pass; no `localStorage.getItem('playerId')` or `handshake.auth.playerId` remains.

- [ ] **Step 8: Commit**

```bash
git add platform/server/src/index.js platform/server/src/*.integration.test.mjs platform/web/src/main.jsx platform/web/src/hooks platform/web/src/core/services/socket.js platform/web/vite.config.js
git commit -m "feat: authenticate sockets with signed sessions"
```

---

### Task 5: Add Origin, Header, Payload, And Abuse Controls

**Files:**
- Create: `platform/server/src/middlewares/security.js`
- Create: `platform/server/src/middlewares/security.test.mjs`
- Modify: `platform/server/src/index.js`
- Modify: `platform/server/src/handlers/context.js`
- Modify: `platform/server/src/handlers/roomHandlers.js`
- Modify: `platform/server/src/handlers/gameHandlers.js`
- Modify: `platform/server/src/index.integration.test.mjs`

**Interfaces:**
- Consumes: Express request/response, Socket.IO handshake request, `RENDER_EXTERNAL_URL`
- Produces:
  - `isAllowedOrigin(origin, env): boolean`
  - `validateProductionConfig(env): void`
  - `clientAddress(request): string`
  - `securityHeaders(req, res, next): void`
  - `createFixedWindowLimiter({ limit, windowMs, maxKeys, now }): { allow(key): boolean, clear(): void }`

- [ ] **Step 1: Write failing security middleware tests**

```javascript
import { describe, it, expect, vi } from 'vitest';
import {
  isAllowedOrigin, validateProductionConfig, clientAddress, securityHeaders,
  createFixedWindowLimiter,
} from './security.js';

describe('transport security', () => {
  it('allows only the Render URL in production', () => {
    const env = { NODE_ENV: 'production', RENDER_EXTERNAL_URL: 'https://kens.onrender.com' };
    expect(isAllowedOrigin('https://kens.onrender.com', env)).toBe(true);
    expect(isAllowedOrigin('https://evil.example', env)).toBe(false);
    expect(isAllowedOrigin(undefined, env)).toBe(false);
  });

  it('rejects production startup without a Render URL', () => {
    expect(() => validateProductionConfig({ NODE_ENV: 'production' }))
      .toThrow(/RENDER_EXTERNAL_URL/);
  });

  it('uses the first forwarded source address', () => {
    expect(clientAddress({ headers: { 'x-forwarded-for': '203.0.113.4, 10.0.0.1' } }))
      .toBe('203.0.113.4');
  });

  it('sets the required browser headers', () => {
    const setHeader = vi.fn();
    securityHeaders({}, { setHeader }, () => {});
    expect(setHeader).toHaveBeenCalledWith('X-Content-Type-Options', 'nosniff');
    expect(setHeader).toHaveBeenCalledWith('Referrer-Policy', 'no-referrer');
    expect(setHeader).toHaveBeenCalledWith('Permissions-Policy', 'camera=(), microphone=(), geolocation=()');
  });

  it('blocks a key after the fixed-window budget is spent', () => {
    let now = 0;
    const limiter = createFixedWindowLimiter({ limit: 2, windowMs: 1000, now: () => now });
    expect(limiter.allow('a')).toBe(true);
    expect(limiter.allow('a')).toBe(true);
    expect(limiter.allow('a')).toBe(false);
    now = 1001;
    expect(limiter.allow('a')).toBe(true);
  });
});
```

- [ ] **Step 2: Run the focused test and confirm failure**

Run:

```powershell
npm.cmd test -- platform/server/src/middlewares/security.test.mjs
```

Expected: FAIL because `security.js` does not exist.

- [ ] **Step 3: Implement the minimal transport-security helpers**

Use exact limits and behaviors:

```javascript
const CSP = [
  "default-src 'self'",
  "script-src 'self'",
  "style-src 'self' 'unsafe-inline'",
  "img-src 'self' data:",
  "connect-src 'self' ws: wss:",
  "font-src 'self' data:",
  "object-src 'none'",
  "base-uri 'self'",
  "frame-ancestors 'none'",
].join('; ');
```

`isAllowedOrigin` returns `true` outside production. In production it returns
`origin === env.RENDER_EXTERNAL_URL` and rejects a missing URL or origin.
`validateProductionConfig` throws in production unless `RENDER_EXTERNAL_URL`
is a valid `https:` URL.

`createFixedWindowLimiter` stores `{ count, resetAt }` in a `Map`, resets an
expired key, rejects new keys after `maxKeys` (default `10_000`), and exposes
`clear()` for test/server shutdown cleanup.

- [ ] **Step 4: Wire connection admission and payload/event limits**

In `index.js`, apply `securityHeaders` before routes and configure Socket.IO:

```javascript
const connectionLimiter = createFixedWindowLimiter({ limit: 30, windowMs: 60_000 });
const io = new Server(server, {
  maxHttpBufferSize: 16 * 1024,
  allowRequest: (req, done) => {
    if (!isAllowedOrigin(req.headers.origin, process.env)) return done('forbidden origin', false);
    if (process.env.NODE_ENV === 'production' &&
        !connectionLimiter.allow(clientAddress(req))) {
      return done('too many connections', false);
    }
    done(null, true);
  },
});
```

For each accepted socket, install a `120 events / 10 seconds` packet budget
with `socket.use`. Disconnect the socket when it exceeds the budget.
Call `validateProductionConfig(process.env)` at the beginning of `start()`,
before loading games or listening.

Log rejected origins and exhausted budgets with `logger.warn`, including only
the reason and `clientAddress(request)`. Task 3 already logs invalid sessions
without request data. Never pass request headers, cookies, tokens, or the full
error object to the logger.

- [ ] **Step 5: Wire join/create and chat limits at their shared choke points**

In `createHandlerContext`, create the production source-address limiter:

```javascript
const joinAddressLimiter = createFixedWindowLimiter({ limit: 60, windowMs: 60_000 });
```

Return it from the context. In `registerRoomHandlers`, create one
`20 requests / 60 seconds` limiter for that authenticated socket. In the first
lines of `JOIN_OR_CREATE_ROOM`, reject with
`{ success: false, error: '请求过于频繁，请稍后再试' }` unless the socket
limiter allows the request and, in production, `joinAddressLimiter` also allows
`clientAddress(socket.request)`.

In `registerGameHandlers`, create one `10 messages / 10 seconds` limiter for
that authenticated socket. In `CHAT_MESSAGE`, return without broadcasting
unless it succeeds. Keep the existing 100-character cap and reaction cooldown.
For join and chat throttles, emit at most one warning per socket by storing
`socket.data.joinLimitLogged` and `socket.data.chatLimitLogged`.

- [ ] **Step 6: Add integration regressions**

Add cases to `index.integration.test.mjs` that:

```javascript
it('throttles the twenty-first join/create request from one session', async () => {
  const client = await connect('join-spammer');
  let response;
  for (let i = 0; i < 21; i++) {
    response = await emitAck(client, 'JOIN_OR_CREATE_ROOM', {
      roomId: null, playerName: 'Spam', gameType: 'battle_line',
    });
  }
  expect(response).toEqual({
    success: false,
    error: '请求过于频繁，请稍后再试',
  });
});
```

Fetch `/api/session` and assert the CSP, `X-Content-Type-Options`,
`Referrer-Policy`, and `Permissions-Policy` headers.

- [ ] **Step 7: Run focused and full tests**

Run:

```powershell
npm.cmd test -- platform/server/src/middlewares/security.test.mjs platform/server/src/index.integration.test.mjs
npm.cmd test
```

Expected: PASS, including existing game-action, reconnect, reaction, and hidden-state tests.

- [ ] **Step 8: Commit**

```bash
git add platform/server/src/middlewares/security.js platform/server/src/middlewares/security.test.mjs platform/server/src/index.js platform/server/src/handlers platform/server/src/index.integration.test.mjs
git commit -m "feat: harden public socket transport"
```

---

### Task 6: Add Render Blueprint, Health Check, CI Gates, And Runbook

**Files:**
- Modify: `platform/server/src/index.js`
- Modify: `platform/server/src/index.integration.test.mjs`
- Create: `render.yaml`
- Create: `DEPLOY_RENDER.md`
- Modify: `.github/workflows/test.yml`

**Interfaces:**
- Consumes: root `npm run build`, root `npm start`, Render `PORT`, `RENDER_EXTERNAL_URL`, and generated `SESSION_SECRET`
- Produces: `GET /healthz -> 200 {"ok":true}`, one free Render service, repeatable deployment instructions

- [ ] **Step 1: Write the failing health/config integration tests**

Add:

```javascript
it('reports process health without exposing state', async () => {
  const response = await fetch(`http://localhost:${port}/healthz`);
  expect(response.status).toBe(200);
  expect(await response.json()).toEqual({ ok: true });
});
```

The `security.test.mjs` startup assertion from Task 5 must remain green. Add an
assertion in `auth.test.mjs` that production without a 32-character
`SESSION_SECRET` is rejected by `getSessionSecret`.

Run:

```powershell
npm.cmd test -- platform/server/src/index.integration.test.mjs platform/server/src/middlewares/auth.test.mjs platform/server/src/middlewares/security.test.mjs
```

Expected: health test FAILS with the SPA fallback response.

- [ ] **Step 2: Add health route before static files**

```javascript
app.get('/healthz', (_req, res) => res.json({ ok: true }));
```

Keep `/api/session` and `/healthz` before `express.static` and the React Router fallback.

- [ ] **Step 3: Create the Render Blueprint**

```yaml
services:
  - type: web
    name: kens-board-game
    runtime: node
    plan: free
    buildCommand: npm ci && npm run build
    startCommand: npm start
    healthCheckPath: /healthz
    autoDeployTrigger: commit
    envVars:
      - key: SESSION_SECRET
        generateValue: true
      - key: ROOM_SNAPSHOT_PATH
        value: ""
      - key: NODE_VERSION
        value: "22"
```

- [ ] **Step 4: Add deployment gates to CI**

After lint, add:

```yaml
      - run: npm run build
      - run: npm audit --omit=dev
```

- [ ] **Step 5: Write the beginner deployment runbook**

`DEPLOY_RENDER.md` must contain these concrete steps:

1. Push the completed branch to GitHub.
2. Create a Render account and connect the GitHub repository.
3. Open **Blueprints**, choose **New Blueprint Instance**, select the repository,
   and apply `render.yaml`.
4. Wait for build and health check success; copy the generated `onrender.com`
   URL shown in the service header.
5. Test two private/incognito browser sessions through create/join/start/chat.
6. Read failures under **Service > Logs**.
7. Redeploy from **Manual Deploy > Deploy latest commit**.
8. Roll back from **Deploys > select a previous successful deploy > Rollback**.
9. State the free-tier behavior: roughly one-minute cold start and room loss on
   sleep/restart/deploy.
10. State that `SESSION_SECRET` is generated by Render and must never be copied
    into the repository.

- [ ] **Step 6: Run local deployment gates**

Run:

```powershell
npm.cmd test
npm.cmd run lint --workspace platform/web
npm.cmd run build
npm.cmd audit --omit=dev
```

Expected: every command succeeds and audit reports zero production vulnerabilities.

- [ ] **Step 7: Commit**

```bash
git add platform/server/src/index.js platform/server/src/index.integration.test.mjs render.yaml DEPLOY_RENDER.md .github/workflows/test.yml
git commit -m "ops: configure free Render deployment"
```

---

### Task 7: Production Smoke Test And Render Deployment

**Files:**
- Verify only; no source file changes expected

**Interfaces:**
- Consumes: Tasks 1-6 and the user's GitHub/Render authentication
- Produces: a live `onrender.com` deployment and recorded verification result

- [ ] **Step 1: Confirm repository scope**

Run:

```powershell
git -c safe.directory=D:/OnlineGames status --short
git -c safe.directory=D:/OnlineGames log --oneline -7
```

Expected: security/deployment commits are present; the user's unrelated
`games/no-thanks/frontend/Board.jsx` and `.codegraph/daemon.pid` changes were
never included.

- [ ] **Step 2: Run the final automated gate from a clean install**

Run:

```powershell
npm.cmd ci
npm.cmd test
npm.cmd run lint --workspace platform/web
npm.cmd run build
npm.cmd audit --omit=dev
```

Expected: clean install succeeds, tests pass, lint reports zero warnings, build succeeds, audit reports zero vulnerabilities.

- [ ] **Step 3: Run the production server locally**

In one PowerShell session:

```powershell
$env:NODE_ENV='production'
$env:SESSION_SECRET='local-production-smoke-secret-32-bytes'
$env:RENDER_EXTERNAL_URL='http://localhost:3000'
$env:ROOM_SNAPSHOT_PATH=''
npm.cmd start
```

In another session:

```powershell
Invoke-RestMethod http://localhost:3000/healthz
Invoke-WebRequest http://localhost:3000/api/session -SessionVariable session
```

Expected: health returns `{ ok: true }`; session response contains a public
player ID and `kb_session` has `HttpOnly` and `SameSite=Lax`. The local HTTP
smoke cookie intentionally omits `Secure`; the live HTTPS check must require it.

- [ ] **Step 4: Perform local browser verification**

Use the browser skill against `http://localhost:3000`. Verify:

- the lobby renders without console errors;
- two isolated browser contexts receive different public player IDs;
- one creates a room and the other joins its four-character code;
- both can take seats, start a game, perform an action, and exchange chat;
- refresh reconnects the same player;
- a forged or absent cookie cannot connect.

Capture desktop and mobile screenshots and confirm no startup-error text or
overlap regression.

- [ ] **Step 5: Push the implementation branch**

Run:

```powershell
$branch = git -c safe.directory=D:/OnlineGames branch --show-current
git push -u origin $branch
```

Open or merge the reviewed branch using the repository's normal GitHub flow.
Do not push the user's unrelated dirty files.

- [ ] **Step 6: Create the Render Blueprint deployment**

Follow `DEPLOY_RENDER.md` in the Render dashboard. The user completes Render
login/GitHub authorization; browser automation may continue after authentication.

Expected: Blueprint build, health check, and deploy all show successful status.

- [ ] **Step 7: Verify the live URL**

Repeat Task 7 Step 4 against the generated HTTPS URL. Additionally confirm:

```text
GET /healthz -> 200 {"ok":true}
Content-Security-Policy -> present
X-Content-Type-Options -> nosniff
Referrer-Policy -> no-referrer
Permissions-Policy -> camera=(), microphone=(), geolocation=()
```

Inspect Render logs to confirm no cookie/token values appear.
Create a disposable room, use **Manual Deploy > Deploy latest commit** to
replace the free instance, and confirm the waiting browser receives the
existing `REJOIN_FAILED` flow and returns to the lobby after reconnecting.
