# Security Review High Issues 3–5 Implementation Plan

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:subagent-driven-development (recommended) or superpowers:executing-plans to implement this plan task-by-task. Steps use checkbox (`- [ ]`) syntax for tracking.

**Goal:** Reject state changes from superseded sockets, make join and chat limits follow the signed player session, show takeover on every frontend route, and wait for CI before Render auto-deploys.

**Architecture:** Keep the existing single-process handler context as the shared scope for session ownership and fixed-window counters. Enforce current-socket ownership once in `onWithSession()`, mount the existing inactive overlay once in `App`, and use Render's native `checksPass` trigger.

**Tech Stack:** Node.js 22.22, Express, Socket.IO, React 19, Vite, Vitest, GitHub Actions, Render Blueprint YAML.

## Global Constraints

- Add no dependencies or new abstraction layers.
- Keep the server authoritative; client UI is not an authorization boundary.
- Keep application event names in `shared/events.js`.
- Keep join at 20 attempts per signed `playerId` per 60 seconds.
- Keep chat at 10 messages per signed `playerId` per 10 seconds.
- Keep source-address, connection, packet, payload, and reaction controls unchanged.
- Preserve UTF-8 and use `apply_patch` for edits.
- Preserve the unrelated `.codegraph/daemon.pid` worktree change.
- Run `npm test` immediately before frontend code changes.
- Browser-verify the takeover overlay in a live `/play` route.

---

## File Map

- `platform/server/src/handlers/context.js`: owns current sessions and the two shared session limiters.
- `platform/server/src/handlers/roomHandlers.js`: consumes the shared join limiter.
- `platform/server/src/handlers/gameHandlers.js`: consumes the shared chat limiter.
- `platform/server/src/index.js`: clears shared limiter state during shutdown.
- `platform/server/src/index.integration.test.mjs`: proves stale-socket rejection and cross-socket limiter behavior through the real server.
- `platform/web/src/App.jsx`: owns the single global inactive-tab overlay.
- `platform/web/src/pages/Room.jsx`: stops mounting a route-local duplicate overlay.
- `render.yaml`: waits for CI checks before automatic deployment.
- `CODEBASE_SECURITY_REVIEW.md`: records findings 3–5 as solved with concrete examples.

---

### Task 1: Enforce Current-Socket Authorization

**Files:**
- Modify: `platform/server/src/index.integration.test.mjs:623`
- Modify: `platform/server/src/handlers/context.js:195`
- Modify: `platform/server/src/handlers/roomHandlers.js:195`

**Interfaces:**
- Consumes: `ctx.playerSessions: Map<playerId, { gameType, roomId, socketId }>`
- Produces: `onWithSession(event, handler, options)` invokes `handler` only when `session.socketId === socket.id`.

- [ ] **Step 1: Add the failing integration test**

Add this test beside the existing duplicate-tab takeover tests:

```js
it('a superseded socket cannot mutate the current player session', async () => {
    const a = await connect('stale-auth-player');
    const created = await joinRoom(a, {
        roomId: null, playerName: 'Original', gameType: 'battle_line',
    });
    const roomId = created.room.id;

    const b = await connect('stale-auth-player');
    b.emit('REJOIN_ROOM', { roomId, gameId: 'battle_line' });
    await waitFor(b, 'ROOM_UPDATED');

    a.emit('RENAME', 'Attacker');
    const staleSeat = await emitAck(a, 'TAKE_SEAT', { seatIndex: 0 });
    expect(staleSeat.success).toBe(false);

    let player = roomManager.getRoom('battle_line', roomId)
        .players.find(p => p.playerId === 'stale-auth-player');
    expect(player.name).toBe('Original');

    const renamed = waitFor(b, 'ROOM_UPDATED');
    b.emit('RENAME', 'Current');
    await renamed;

    player = roomManager.getRoom('battle_line', roomId)
        .players.find(p => p.playerId === 'stale-auth-player');
    expect(player.name).toBe('Current');
});
```

- [ ] **Step 2: Run the test and verify RED**

Run:

```powershell
npm test -- platform/server/src/index.integration.test.mjs -t "superseded socket cannot mutate"
```

Expected: FAIL because `staleSeat.success` is `true`; the old socket is still authorized.

- [ ] **Step 3: Add the common current-socket guard**

Change the session lookup branch in `createSocketBinder()`:

```js
const session = ctx.playerSessions.get(playerId);
if (!session || session.socketId !== socket.id) {
    if (!silent && typeof callback === 'function') {
        callback({ success: false, error: '❌ 未连接到房间' });
    }
    return;
}
handler(session, payload, callback);
```

Remove the now-redundant `session.socketId !== socket.id` checks and their stale-guard comments from the `LEAVE_ROOM` and `disconnect` handlers. Both routes already pass through `onWithSession()`.

- [ ] **Step 4: Run the focused test and verify GREEN**

Run:

```powershell
npm test -- platform/server/src/index.integration.test.mjs -t "superseded socket cannot mutate"
```

Expected: PASS. The stale rename and seat request do not mutate state; the current socket's rename succeeds.

- [ ] **Step 5: Run all session-resilience tests**

Run:

```powershell
npm test -- platform/server/src/index.integration.test.mjs -t "Session resilience|SESSION_TAKEOVER|superseded socket"
```

Expected: PASS, including late-disconnect and ordinary-refresh behavior.

- [ ] **Step 6: Commit**

```powershell
git add platform/server/src/handlers/context.js platform/server/src/handlers/roomHandlers.js platform/server/src/index.integration.test.mjs
git commit -m "fix(server): reject superseded socket events"
```

---

### Task 2: Make Join and Chat Limits Session-Scoped

**Files:**
- Modify: `platform/server/src/index.integration.test.mjs:49`
- Modify: `platform/server/src/handlers/context.js:34`
- Modify: `platform/server/src/handlers/roomHandlers.js:10`
- Modify: `platform/server/src/handlers/gameHandlers.js:8`
- Modify: `platform/server/src/index.js:169`

**Interfaces:**
- Produces: `ctx.joinSessionLimiter.allow(playerId): boolean`
- Produces: `ctx.chatSessionLimiter.allow(playerId): boolean`
- Consumes: existing `createFixedWindowLimiter({ limit, windowMs })`

- [ ] **Step 1: Add a real-event counting helper**

Add beside `waitFor()` in the integration test:

```js
function waitForCount(socket, eventName, count, timeoutMs = 2000) {
    return new Promise((resolve, reject) => {
        const values = [];
        const cleanup = () => {
            clearTimeout(timer);
            socket.off(eventName, handler);
        };
        const handler = (value) => {
            values.push(value);
            if (values.length === count) {
                cleanup();
                resolve(values);
            }
        };
        const timer = setTimeout(() => {
            cleanup();
            reject(new Error(`Timeout waiting for ${count} ${eventName} events`));
        }, timeoutMs);
        socket.on(eventName, handler);
    });
}
```

- [ ] **Step 2: Add the failing concurrent-join test**

```js
it('shares one join/create budget across sockets with the same session', async () => {
    const [a, b, other] = await Promise.all([
        connect('shared-join-player'),
        connect('shared-join-player'),
        connect('independent-join-player'),
    ]);

    for (const client of [a, b]) {
        for (let i = 0; i < 10; i++) {
            const response = await emitAck(client, 'JOIN_OR_CREATE_ROOM', {});
            expect(response.success).toBe(false);
        }
    }

    const blocked = await emitAck(a, 'JOIN_OR_CREATE_ROOM', {
        roomId: null, playerName: 'Blocked', gameType: 'battle_line',
    });
    expect(blocked).toEqual({
        success: false,
        error: '请求过于频繁，请稍后再试',
    });

    const allowed = await emitAck(other, 'JOIN_OR_CREATE_ROOM', {
        roomId: null, playerName: 'Allowed', gameType: 'battle_line',
    });
    expect(allowed.success).toBe(true);
});
```

- [ ] **Step 3: Add the failing reconnect-chat test**

```js
it('keeps the chat budget across session takeover', async () => {
    const a = await connect('shared-chat-player');
    const created = await joinRoom(a, {
        roomId: null, playerName: 'Shared', gameType: 'battle_line',
    });
    const roomId = created.room.id;

    const observer = await connect('independent-chat-player');
    const joined = await joinRoom(observer, {
        roomId, playerName: 'Observer', gameType: 'battle_line',
    });
    expect(joined.success).toBe(true);

    const tenMessages = waitForCount(observer, 'NEW_CHAT_MESSAGE', 10);
    for (let i = 0; i < 10; i++) {
        a.emit('CHAT_MESSAGE', `message-${i}`);
    }
    await tenMessages;

    const b = await connect('shared-chat-player');
    b.emit('REJOIN_ROOM', { roomId, gameId: 'battle_line' });
    await waitFor(b, 'ROOM_UPDATED');

    const blockedMessage = waitFor(observer, 'NEW_CHAT_MESSAGE', 150);
    b.emit('CHAT_MESSAGE', 'blocked-eleventh-message');
    await expect(blockedMessage).rejects.toThrow(/Timeout waiting for NEW_CHAT_MESSAGE/);

    const validMessage = waitFor(b, 'NEW_CHAT_MESSAGE');
    observer.emit('CHAT_MESSAGE', 'independent-player-message');
    expect(await validMessage).toMatchObject({
        sender: 'Observer',
        text: 'independent-player-message',
    });
});
```

- [ ] **Step 4: Run both new tests and verify RED**

Run:

```powershell
npm test -- platform/server/src/index.integration.test.mjs -t "shares one join/create budget|keeps the chat budget"
```

Expected:

- Join test FAILS because socket A still has unused per-socket capacity.
- Chat test FAILS because socket B receives a fresh per-socket chat budget and broadcasts message eleven.

- [ ] **Step 5: Move both limiter instances into handler context**

In `createHandlerContext()` add:

```js
const joinSessionLimiter = createFixedWindowLimiter({ limit: 20, windowMs: 60_000 });
const chatSessionLimiter = createFixedWindowLimiter({ limit: 10, windowMs: 10_000 });
```

Return both values in the context object:

```js
joinSessionLimiter,
chatSessionLimiter,
```

In `registerRoomHandlers()`:

```js
import { clientAddress } from '../middlewares/security.js';
```

Destructure `joinSessionLimiter`, delete the per-socket `joinLimiter`, and change the check to:

```js
if (!joinSessionLimiter.allow(playerId) ||
    (process.env.NODE_ENV === 'production' && !joinAddressLimiter.allow(address))) {
```

In `registerGameHandlers()`:

```js
import { clientAddress } from '../middlewares/security.js';
```

Destructure `chatSessionLimiter`, delete the per-socket `chatLimiter`, and change the check to:

```js
if (!chatSessionLimiter.allow(playerId)) {
```

In `stop()` clear both shared maps with the other server-wide limiters:

```js
ctx.joinSessionLimiter.clear();
ctx.chatSessionLimiter.clear();
```

- [ ] **Step 6: Run the new tests and verify GREEN**

Run:

```powershell
npm test -- platform/server/src/index.integration.test.mjs -t "shares one join/create budget|keeps the chat budget"
```

Expected: PASS. Same-session sockets share counters; independent players do not.

- [ ] **Step 7: Run limiter unit tests and all server integration tests**

Run:

```powershell
npm test -- platform/server/src/middlewares/security.test.mjs platform/server/src/index.integration.test.mjs
```

Expected: PASS with no unhandled timeout or socket errors.

- [ ] **Step 8: Commit**

```powershell
git add platform/server/src/handlers/context.js platform/server/src/handlers/roomHandlers.js platform/server/src/handlers/gameHandlers.js platform/server/src/index.js platform/server/src/index.integration.test.mjs
git commit -m "fix(server): scope join and chat limits by session"
```

---

### Task 3: Mount the Inactive-Tab Overlay Globally

**Files:**
- Modify: `platform/web/src/App.jsx:9`
- Modify: `platform/web/src/pages/Room.jsx:28`

**Interfaces:**
- Consumes: `useTabActive(): boolean`
- Consumes: existing `InactiveTabOverlay`
- Produces: one overlay above every route whenever the current tab receives `SESSION_TAKEOVER`.

- [ ] **Step 1: Run the mandatory frontend baseline**

Run before editing frontend files:

```powershell
npm test
```

Expected: all tests pass. Stop and diagnose any failure before touching frontend code.

- [ ] **Step 2: Move overlay ownership into `App`**

Add imports:

```jsx
import InactiveTabOverlay from './components/InactiveTabOverlay';
import { useTabActive } from './hooks/useTabActive';
```

Read the state once in `App()`:

```jsx
const isTabActive = useTabActive();
```

Render the overlay immediately inside `RoomProvider`, before `Routes`:

```jsx
<RoomProvider>
  {!isTabActive && <InactiveTabOverlay />}
  <Routes>
```

- [ ] **Step 3: Remove route-local duplication from `Room`**

Delete:

```jsx
import InactiveTabOverlay from '../components/InactiveTabOverlay';
import { useTabActive } from '@hooks/useTabActive';
```

Delete:

```jsx
const isTabActive = useTabActive();
```

Delete both instances of:

```jsx
{!isTabActive && <InactiveTabOverlay />}
```

Keep the existing fragments around the loading and room layouts; restructuring the large JSX tree is outside scope.

- [ ] **Step 4: Run frontend static verification**

Run:

```powershell
npm run lint --workspace platform/web
npm run build
```

Expected: both commands exit zero with no lint warnings.

- [ ] **Step 5: Browser-verify the live takeover flow**

Start the development server:

```powershell
npm run dev
```

Use the approved browser workflow:

1. Open `http://localhost:5173/dev/catan/mid-game?mode=live&seat=0`.
2. Wait for the live scenario to navigate tab A to `/catan/<roomId>/play`.
3. Copy `<roomId>` from tab A's URL.
4. Open tab B in the same browser context at `http://localhost:5173/catan/<roomId>`.
5. Wait for tab B to rejoin with the shared signed cookie.
6. Return to tab A and verify the full-screen `此标签页已停用` overlay is visible above the live Catan board.
7. Verify the overlay exposes `刷新本标签页` and `关闭标签页`.
8. Capture and inspect a screenshot; confirm no console error caused by takeover.

Expected: tab A remains on `/play` and is fully covered. Tab B is the current session.

- [ ] **Step 6: Commit**

```powershell
git add platform/web/src/App.jsx platform/web/src/pages/Room.jsx
git commit -m "fix(web): show takeover overlay on every route"
```

---

### Task 4: Gate Render Auto-Deploy on CI

**Files:**
- Modify: `render.yaml:9`

**Interfaces:**
- Consumes: the existing GitHub Actions `test` job on pushes to `main`.
- Produces: Render automatic deployments only after detected CI checks pass.

- [ ] **Step 1: Change the native Blueprint setting**

Replace:

```yaml
autoDeployTrigger: commit
```

with:

```yaml
autoDeployTrigger: checksPass
```

- [ ] **Step 2: Verify the exact deployment trigger**

Run:

```powershell
Select-String -Path render.yaml -Pattern 'autoDeployTrigger'
```

Expected:

```text
autoDeployTrigger: checksPass
```

Confirm `.github/workflows/test.yml` still runs on `push` to `main` and its single job contains `npm test`, frontend lint, build, and `npm audit --omit=dev`.

- [ ] **Step 3: Commit**

```powershell
git add render.yaml
git commit -m "ops: wait for CI before Render deploys"
```

---

### Task 5: Record the Fixes and Run Final Verification

**Files:**
- Modify: `CODEBASE_SECURITY_REVIEW.md`

**Interfaces:**
- Consumes: verified behavior from Tasks 1–4.
- Produces: accurate solved statuses and remediation notes for high findings 3–5.

- [ ] **Step 1: Run fresh complete verification**

Run:

```powershell
npm test
npm run lint --workspace platform/web
npm run build
npm audit
npm audit --omit=dev
git -c safe.directory=D:/OnlineGames diff --check
```

Expected: every command exits zero; tests have zero failures, lint has zero warnings, build succeeds, and both audits report zero known vulnerabilities.

- [ ] **Step 2: Update finding 3**

Change the English heading to:

```markdown
### 3. Solved (formerly High): superseded Socket.IO connections remained authorized
```

Add this status paragraph:

```markdown
**Status: Solved on 2026-07-31.** `onWithSession()` now requires the incoming
socket to match the session's current `socketId`, so every session-bound room
and game event rejects a superseded connection at one common authorization
point. The takeover overlay is mounted above all frontend routes. An integration
test proves that the old socket cannot rename or take a seat after takeover,
while the current socket can still rename normally.
```

- [ ] **Step 3: Update finding 4**

Change the English heading to:

```markdown
### 4. Solved (formerly High): join and chat rate limits are now per session
```

Add this status paragraph:

```markdown
**Status: Solved on 2026-07-31.** Join and chat limiters now live in the shared
server handler context and use the signed `playerId` as their key. Concurrent
or replacement sockets therefore consume one 20-join-per-minute budget and one
10-chat-per-ten-seconds budget. Integration tests cover concurrent join
attempts, chat after takeover, and independent-player budgets.
```

- [ ] **Step 4: Update finding 5**

Change the English heading to:

```markdown
### 5. Solved (formerly High operational risk): Render now waits for CI
```

Add this status paragraph:

```markdown
**Status: Solved on 2026-07-31.** `render.yaml` now uses
`autoDeployTrigger: checksPass`. Automatic deployments wait for the existing
GitHub Actions job, which runs the full tests, frontend lint, production build,
and production dependency audit. Manual operator-triggered deployments remain
an explicit administrative override.
```

- [ ] **Step 5: Update remediation steps 1, 3, and 4**

Replace the three English headings with:

```markdown
### Step 1: Completed - gate production deployment on CI

### Step 3: Completed - enforce one active socket per player

### Step 4: Completed - make join and chat limits truly session-scoped
```

Start each corresponding English paragraph with:

```markdown
Completed on 2026-07-31.
```

Preserve the remaining open remediation steps and all existing UTF-8 Chinese content.

- [ ] **Step 6: Recheck documentation and worktree scope**

Run:

```powershell
git -c safe.directory=D:/OnlineGames diff --check
git -c safe.directory=D:/OnlineGames status --short
git -c safe.directory=D:/OnlineGames diff -- CODEBASE_SECURITY_REVIEW.md
```

Expected: no whitespace errors; only planned implementation/report files plus the preserved `.codegraph/daemon.pid` change appear.

- [ ] **Step 7: Commit the report**

```powershell
git add CODEBASE_SECURITY_REVIEW.md
git commit -m "docs: mark security findings 3-5 solved"
```

- [ ] **Step 8: Produce the handoff**

Report:

- the root cause and consequence of each finding;
- one rejected malicious example and one accepted valid example for issues 3 and 4;
- the automatic-deployment failure/pass example for issue 5;
- the final test, lint, build, and audit evidence;
- the verified live inactive-tab browser flow;
- the unchanged single-process and manual-deploy boundaries;
- English and Chinese explanations.
