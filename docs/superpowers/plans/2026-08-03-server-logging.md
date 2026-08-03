# Server-Wide Operational Logging Implementation Plan

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:subagent-driven-development (recommended) or superpowers:executing-plans to implement this plan task-by-task. Steps use checkbox (`- [ ]`) syntax for tracking.

**Goal:** Replace partial free-form server console output with complete, redacted, structured operational logs and once-per-minute resource snapshots on Render stdout.

**Architecture:** Keep `platform/server/src/utils/logger.js` as the only logger import and back it with Pino JSON output. Socket handlers emit one final event per meaningful outcome; a small standard-library metrics module aggregates high-volume counters and Node process gauges. Render remains the only production destination, with no files or second transport.

**Tech Stack:** Node.js 22.22.x ESM/CJS bootstrap, Pino 10.3.x, Express 4, Socket.IO 4, Node `crypto`/`perf_hooks`, Vitest 4, Render Free Web Service.

## Global Constraints

- Node must remain `>=22.22.0 <23`; `render.yaml` stays pinned to `22.22.0`.
- Add only `pino`; do not add `pino-http`, `pino-pretty`, OpenTelemetry, Prometheus, or a log provider SDK.
- Emit newline-delimited JSON to stdout. The bootstrap fatal fallback may write the same schema to stderr.
- Do not create application log files, rotation, a persistent disk, a database, or another transport.
- Production retention remains Render Hobby's seven days; external 30-day streaming is a documented future trigger, not implementation scope.
- Production defaults to `info`; non-production defaults to `debug`; valid `LOG_LEVEL` values are `debug`, `info`, `warn`, `error`, and `fatal`.
- Every event includes `time`, `level`, `service`, `environment`, `release`, `instanceId`, `event`, and `result`.
- Never log cookies, headers, signed sessions, secrets, player display names, raw IPs, chat text, action payloads, room/player arrays, authoritative/projected game state, hands, roles, cards, private messages, or RNG state.
- Log the final owner outcome once. Do not log successful health/static/session requests, routine persistence writes, individual reactions, or system/private chat text.
- All outbound state remains routed through `GameDispatcher.getStateForPlayer()` or `viewRoomForPlayer()`; logging must never bypass redaction to inspect state.
- Existing Socket.IO application event names remain in `shared/events.js`; operational log event names are server-local strings and do not belong there.
- Keep handler registration through `safeOn`/`onWithSession`, preserve stable `playerId` session keys and stale-socket guards, and preserve persistence triggers for state changes.
- Preserve UTF-8 and use `apply_patch`; do not rewrite source with PowerShell pipelines.
- No frontend source changes are planned. If implementation expands to browser telemetry or UI, stop and run the repository's frontend-change workflow first.
- Work only in `D:\OnlineGames\.worktrees\server-logging-design`; do not stage the main checkout's `.codegraph/daemon.pid` or `.playwright-mcp/` changes.
- Approved design: `docs/superpowers/specs/2026-08-02-server-logging-design.md`.

---

## File Structure

- `platform/server/src/utils/logger.js`: Pino configuration, base fields, redaction, and `createLogger()` test seam.
- `platform/server/src/utils/logger.test.mjs`: parsed-JSON logger contract and redaction tests.
- `platform/server/src/utils/operationalMetrics.js`: counter template, one-minute gauges, memory and event-loop delay, lifecycle.
- `platform/server/src/utils/operationalMetrics.test.mjs`: deterministic snapshot, reset, timer, and histogram tests.
- `platform/server/src/start.cjs`: pre-import fatal JSON fallback and process fatal monitor.
- `platform/server/src/index.js`: process/HTTP/transport lifecycle, counters, metrics start/stop.
- `platform/server/src/middlewares/security.js`: raw-address fingerprint helper.
- `platform/server/src/middlewares/auth.js`: structured authentication rejection.
- `platform/server/src/handlers/context.js`: socket child logger, session/takeover/timeout/backstop logging and shared counters.
- `platform/server/src/handlers/roomHandlers.js`: all room outcomes.
- `platform/server/src/handlers/gameHandlers.js`: all game/action/chat outcomes and reaction counters.
- `platform/server/src/handlers/devHandlers.js`: safe development seed event.
- `platform/server/src/core/RoomManager.js`: stable internal reason metadata and removal of duplicate logs.
- `platform/server/src/core/GameDispatcher.js`: one aggregate engine-load event.
- `platform/server/src/core/RoomPersistence.js`: explicit persistence status and failure/recovery transitions.
- `games/treasure-hunt/backend/engine.js`: remove the backend's direct console log and local timestamp helper.
- `server-logging-source.test.mjs`: repository guard for forbidden runtime consoles and required event inventory.
- `CLAUDE.md`, `DEPLOY_RENDER.md`, `CODEBASE_SECURITY_REVIEW.md`, `render.yaml`: developer and production operations guidance.

## Event Coverage Map

| Task | Events implemented |
| --- | --- |
| Task 3 | `server.started`, `server.stop_requested`, `server.stopped`, `server.fatal`, `game_engines.loaded`, `http.request_failed`, `socket.connection_rejected`, `socket.authentication_rejected`, `socket.connected`, `security.rate_limited` (`socket_event`) |
| Task 4 | `socket.disconnected`, `session.takeover`, `socket.event_rejected`, `socket.handler_failed`, `security.rate_limited` (`join_session`, `join_address`), `room.created`, `room.joined`, `room.rejoined`, `room.left`, `room.player_offline`, `room.host_transferred`, `room.destroyed`, `room.renamed`, `room.settings_changed`, `room.seat_changed` |
| Task 5 | `game.started`, `game.restarted`, `game.ended`, `game.completed`, `game.action`, `game.timeout`, `chat.message`, `security.rate_limited` (`chat_session`), `dev.state_seeded`; reaction accepted/dropped/invalid counts feed `ops.snapshot` |
| Task 6 | `persistence.configured`, `persistence.loaded`, `persistence.room_skipped`, `persistence.write_failed`, `persistence.recovered`, `persistence.shutdown_write_failed` |
| Task 2/3 | `ops.snapshot` |

---

### Task 1: Structured Logger Foundation

**Files:**
- Modify: `platform/server/package.json:1`
- Modify: `package-lock.json`
- Replace: `platform/server/src/utils/logger.js:1`
- Replace: `platform/server/src/utils/logger.test.mjs:1`

**Interfaces:**
- Produces: `createLogger({ env?: Record<string,string>, destination?: NodeJS.WritableStream }): pino.Logger`.
- Produces: default configured Pino logger with `debug/info/warn/error/fatal/child/flush`.
- Every later task calls `logger.<level>({ event, result, ...allowlistedFields })`; the first argument is always a plain safe object, never a message string plus arbitrary data.

- [ ] **Step 1: Replace the old formatter tests with failing JSON contract tests**

Use an in-memory writable and parse each line. The test must cover base fields, Render context, local fallback, string levels, level filtering, error serialization, and top-level sensitive-key redaction:

```js
import { Writable } from 'node:stream';
import { describe, expect, it } from 'vitest';
import { createLogger } from './logger.js';

function capture(env = {}) {
    const chunks = [];
    const destination = new Writable({
        write(chunk, _encoding, done) {
            chunks.push(chunk.toString());
            done();
        },
    });
    const logger = createLogger({ env, destination });
    const records = () => chunks.join('').trim().split('\n').filter(Boolean).map(JSON.parse);
    return { logger, records };
}

describe('structured logger', () => {
    it('emits required Render context with string levels and ISO UTC time', () => {
        const { logger, records } = capture({
            NODE_ENV: 'production',
            RENDER_GIT_COMMIT: '83815e6a1b2c9999',
            RENDER_INSTANCE_ID: 'srv-instance',
        });
        logger.info({ event: 'game.action', result: 'success', roomId: 'A7K2' });

        expect(records()).toEqual([expect.objectContaining({
            level: 'info',
            service: 'onlinegames-server',
            environment: 'production',
            release: '83815e6a1b2c',
            instanceId: 'srv-instance',
            event: 'game.action',
            result: 'success',
            roomId: 'A7K2',
        })]);
        expect(new Date(records()[0].time).toISOString()).toBe(records()[0].time);
    });

    it('defaults production to info and honors a valid LOG_LEVEL', () => {
        const production = capture({ NODE_ENV: 'production' });
        production.logger.debug({ event: 'hidden.debug', result: 'success' });
        expect(production.records()).toEqual([]);

        const incident = capture({ NODE_ENV: 'production', LOG_LEVEL: 'debug' });
        incident.logger.debug({ event: 'visible.debug', result: 'success' });
        expect(incident.records()[0].event).toBe('visible.debug');
    });

    it('redacts forbidden fields and serializes Error under err', () => {
        const { logger, records } = capture({ NODE_ENV: 'test' });
        logger.error({
            event: 'test.redaction',
            result: 'failed',
            playerId: 'safe-player',
            headers: { cookie: 'kb_session=secret' },
            payload: { token: 'secret' },
            gameState: { hiddenCards: ['x'] },
            chatText: 'private words',
            err: new TypeError('safe internal failure'),
        });

        expect(records()[0]).toMatchObject({
            headers: '[REDACTED]',
            payload: '[REDACTED]',
            gameState: '[REDACTED]',
            chatText: '[REDACTED]',
            err: { type: 'TypeError', message: 'safe internal failure' },
        });
        expect(JSON.stringify(records()[0])).not.toContain('kb_session');
        expect(JSON.stringify(records()[0])).not.toContain('hiddenCards');
        expect(records()[0].err.stack).toContain('TypeError');
    });
});
```

- [ ] **Step 2: Run the logger test and confirm the old module fails the new contract**

Run:

```text
npx vitest run platform/server/src/utils/logger.test.mjs
```

Expected: FAIL because `createLogger` is not exported and the old output is not JSON.

- [ ] **Step 3: Install the single approved dependency**

Run:

```text
npm install pino@^10.3.1 --workspace platform/server
```

Expected: `platform/server/package.json` gains `pino`; the root lockfile changes; no nested lockfile is created.

- [ ] **Step 4: Implement the minimum Pino configuration**

Replace `logger.js` with this shape:

```js
import pino from 'pino';

const LEVELS = new Set(['debug', 'info', 'warn', 'error', 'fatal']);
const SENSITIVE = [
    'headers', 'cookie', 'session', 'token', 'secret', 'payload', 'actionData',
    'gameState', 'chatText', 'privateMessages',
    '*.headers', '*.cookie', '*.session', '*.token', '*.secret', '*.payload',
    '*.actionData', '*.gameState', '*.chatText', '*.privateMessages',
];

export function createLogger({ env = process.env, destination = process.stdout } = {}) {
    const fallback = env.NODE_ENV === 'production' ? 'info' : 'debug';
    const level = LEVELS.has(env.LOG_LEVEL) ? env.LOG_LEVEL : fallback;
    return pino({
        level,
        timestamp: pino.stdTimeFunctions.isoTime,
        formatters: { level: label => ({ level: label }) },
        base: {
            service: 'onlinegames-server',
            environment: env.NODE_ENV || 'development',
            release: env.RENDER_GIT_COMMIT?.slice(0, 12) || 'local',
            instanceId: env.RENDER_INSTANCE_ID || `local-${process.pid}`,
        },
        serializers: { err: pino.stdSerializers.err },
        redact: { paths: SENSITIVE, censor: '[REDACTED]' },
    }, destination);
}

export default createLogger();
```

Do not retain `formatTimestamp`, ANSI color codes, arbitrary `data`, or direct console dispatch.

- [ ] **Step 5: Run the focused logger tests and production dependency audit**

Run:

```text
npx vitest run platform/server/src/utils/logger.test.mjs
npm audit --omit=dev
```

Expected: logger tests PASS; production audit reports zero vulnerabilities.

- [ ] **Step 6: Commit the logger foundation**

```text
git add package.json package-lock.json platform/server/package.json platform/server/src/utils/logger.js platform/server/src/utils/logger.test.mjs
git commit -m "feat(server): add structured JSON logger"
```

---

### Task 2: Operational Counters and Minute Snapshot

**Files:**
- Create: `platform/server/src/utils/operationalMetrics.js`
- Create: `platform/server/src/utils/operationalMetrics.test.mjs`

**Interfaces:**
- Produces: `createOperationalCounters(): OperationalCounters`.
- Produces: `createOperationalMetrics({ io, roomManager, ctx, persistence, counters, logger, intervalMs?, memoryUsage?, histogram? })` returning `{ start(), stop(), emitSnapshot() }`.
- `counters` remains the same top-level object for its lifetime; snapshot reset uses `Object.assign(counters, createOperationalCounters())` so all holders see new nested counters.
- Task 3 constructs counters before transport admission and passes the same object to persistence, handler context, and metrics.

- [ ] **Step 1: Write deterministic failing metrics tests**

```js
import { describe, expect, it, vi } from 'vitest';
import { createOperationalCounters, createOperationalMetrics } from './operationalMetrics.js';

function room(gameType, status, online) {
    return { gameType, status, players: online.map(value => ({ online: value })) };
}

it('emits gauges, interval counters, memory, and event-loop milliseconds', () => {
    const records = [];
    const counters = createOperationalCounters();
    counters.gameActions.success = 2;
    counters.rateLimitDrops.reaction = 3;
    counters.reactions.accepted = 8;
    counters.reactions.dropped = 3;
    const histogram = {
        percentile: n => n === 50 ? 10_100_000 : 22_400_000,
        max: 31_800_000,
        enable: vi.fn(), disable: vi.fn(), reset: vi.fn(),
    };
    const metrics = createOperationalMetrics({
        io: { engine: { clientsCount: 8 } },
        roomManager: { rooms: new Map([
            ['catan:A', room('catan', 'playing', [true, false])],
            ['no_thanks:B', room('no_thanks', 'lobby', [true])],
        ]) },
        ctx: { roomTimers: new Map([['catan:A', 1]]) },
        persistence: { status: 'disabled' },
        counters,
        logger: { info: value => records.push(value) },
        memoryUsage: () => ({ rss: 90, heapUsed: 30, heapTotal: 45, external: 2 }),
        histogram,
    });

    const record = metrics.emitSnapshot();
    expect(record).toMatchObject({
        event: 'ops.snapshot', result: 'success', liveSockets: 8,
        roomsTotal: 2, roomsByGame: { catan: 1, no_thanks: 1 }, activeGames: 1,
        retainedMembers: 3, onlineMembers: 2, turnTimers: 1,
        persistence: 'disabled',
        memory: { rssBytes: 90, heapUsedBytes: 30, heapTotalBytes: 45, externalBytes: 2 },
        eventLoopDelayMs: { p50: 10.1, p99: 22.4, max: 31.8 },
        counters: { gameActions: { success: 2 }, reactions: { accepted: 8, dropped: 3 } },
    });
    expect(records).toEqual([record]);
    expect(histogram.reset).toHaveBeenCalledOnce();
    expect(counters.gameActions.success).toBe(0);
});

it('starts one unreferenced interval and disables it cleanly', () => {
    vi.useFakeTimers();
    const timer = { unref: vi.fn() };
    const setIntervalSpy = vi.spyOn(global, 'setInterval').mockReturnValue(timer);
    const clearIntervalSpy = vi.spyOn(global, 'clearInterval').mockImplementation(() => {});
    const histogram = { percentile: () => 0, max: 0, enable: vi.fn(), disable: vi.fn(), reset: vi.fn() };
    const metrics = createOperationalMetrics({
        io: { engine: { clientsCount: 0 } }, roomManager: { rooms: new Map() },
        ctx: { roomTimers: new Map() }, persistence: { status: 'disabled' },
        counters: createOperationalCounters(), logger: { info: vi.fn() }, histogram,
    });
    metrics.start();
    metrics.stop();
    expect(histogram.enable).toHaveBeenCalledOnce();
    expect(timer.unref).toHaveBeenCalledOnce();
    expect(clearIntervalSpy).toHaveBeenCalledWith(timer);
    expect(histogram.disable).toHaveBeenCalledOnce();
    setIntervalSpy.mockRestore(); clearIntervalSpy.mockRestore(); vi.useRealTimers();
});
```

- [ ] **Step 2: Run the metrics tests and confirm the module is missing**

Run:

```text
npx vitest run platform/server/src/utils/operationalMetrics.test.mjs
```

Expected: FAIL with module-not-found for `operationalMetrics.js`.

- [ ] **Step 3: Implement counters and snapshot collection with Node standard library**

Use the exact counter shape below; later tasks must not invent additional unbounded labels:

```js
import { monitorEventLoopDelay } from 'node:perf_hooks';

export function createOperationalCounters() {
    return {
        connectionsAccepted: 0,
        connectionsRejected: { origin: 0, capacity: 0, rateLimit: 0 },
        roomActions: { success: 0, rejected: 0 },
        gameActions: { success: 0, rejected: 0, failed: 0 },
        rateLimitDrops: { socketEvent: 0, join: 0, chat: 0, reaction: 0 },
        reactions: { accepted: 0, dropped: 0, invalid: 0 },
        persistenceWriteFailures: 0,
        staleSocketEvents: 0,
    };
}

const ms = nanoseconds => Number.isFinite(nanoseconds)
    ? Math.round(nanoseconds / 100_000) / 10
    : 0;

export function createOperationalMetrics({
    io, roomManager, ctx, persistence, counters, logger,
    intervalMs = 60_000,
    memoryUsage = process.memoryUsage,
    histogram = monitorEventLoopDelay({ resolution: 20 }),
}) {
    let timer = null;

    function emitSnapshot() {
        const rooms = [...roomManager.rooms.values()];
        const roomsByGame = {};
        let retainedMembers = 0;
        let onlineMembers = 0;
        let activeGames = 0;
        for (const room of rooms) {
            roomsByGame[room.gameType] = (roomsByGame[room.gameType] || 0) + 1;
            retainedMembers += room.players?.length || 0;
            onlineMembers += room.players?.filter(player => player.online).length || 0;
            if (room.status === 'playing') activeGames++;
        }
        const memory = memoryUsage();
        const intervalCounters = structuredClone(counters);
        const record = {
            event: 'ops.snapshot', result: 'success', intervalSeconds: intervalMs / 1000,
            uptimeSeconds: Math.floor(process.uptime()),
            liveSockets: io.engine.clientsCount,
            roomsTotal: rooms.length, roomsByGame, activeGames,
            retainedMembers, onlineMembers, turnTimers: ctx.roomTimers.size,
            persistence: persistence.status,
            memory: {
                rssBytes: memory.rss, heapUsedBytes: memory.heapUsed,
                heapTotalBytes: memory.heapTotal, externalBytes: memory.external,
            },
            eventLoopDelayMs: {
                p50: ms(histogram.percentile(50)),
                p99: ms(histogram.percentile(99)),
                max: ms(histogram.max),
            },
            counters: intervalCounters,
        };
        logger.info(record);
        Object.assign(counters, createOperationalCounters());
        histogram.reset();
        return record;
    }

    return {
        emitSnapshot,
        start() {
            if (timer) return;
            histogram.enable();
            timer = setInterval(emitSnapshot, intervalMs);
            timer.unref?.();
        },
        stop() {
            if (timer) clearInterval(timer);
            timer = null;
            histogram.disable();
        },
    };
}
```

- [ ] **Step 4: Run focused metrics and logger tests**

Run:

```text
npx vitest run platform/server/src/utils/logger.test.mjs platform/server/src/utils/operationalMetrics.test.mjs
```

Expected: both files PASS and no open-handle warning appears.

- [ ] **Step 5: Commit operational metrics**

```text
git add platform/server/src/utils/operationalMetrics.js platform/server/src/utils/operationalMetrics.test.mjs
git commit -m "feat(server): add operational log snapshots"
```

---

### Task 3: Process, HTTP, Transport, Authentication, and Engine Lifecycle

**Files:**
- Modify: `platform/server/src/start.cjs:1`
- Modify: `platform/server/src/index.js:1`
- Modify: `platform/server/src/middlewares/security.js:1`
- Modify: `platform/server/src/middlewares/security.test.mjs:1`
- Modify: `platform/server/src/middlewares/auth.js:1`
- Modify: `platform/server/src/middlewares/auth.test.mjs:1`
- Modify: `platform/server/src/core/GameDispatcher.js:14`
- Modify: `platform/server/src/core/RoomManager.js:59`
- Modify: `platform/server/src/index.integration.test.mjs:1`
- Create: `platform/server/src/start.test.mjs`

**Interfaces:**
- Consumes: logger and metrics interfaces from Tasks 1–2.
- Produces: `fingerprintClientAddress(request): string` in `security.js`, returning 12 lowercase hex characters.
- Produces: `writeBootstrapFatal(err, reason, write?)` exported by `start.cjs` for testing.
- Produces: one module-level `counters` object and `operationalMetrics` lifecycle exported from `index.js` for focused tests.
- `authenticateSocket()` keeps its existing call signature.

- [ ] **Step 1: Add failing fingerprint and bootstrap-fatal tests**

Add to `security.test.mjs`:

```js
it('fingerprints the normalized address without exposing it', () => {
    const request = { headers: { 'x-forwarded-for': '203.0.113.9, 10.0.0.1' } };
    expect(fingerprintClientAddress(request)).toMatch(/^[a-f0-9]{12}$/);
    expect(fingerprintClientAddress(request)).toBe(fingerprintClientAddress(request));
    expect(fingerprintClientAddress(request)).not.toContain('203.0.113.9');
});
```

Create `start.test.mjs` using `createRequire` so the CJS file is tested without starting the server:

```js
import { createRequire } from 'node:module';
import { expect, it } from 'vitest';

const require = createRequire(import.meta.url);
const { writeBootstrapFatal } = require('./start.cjs');

it('writes one structured fatal bootstrap record', () => {
    let output = '';
    const err = Object.assign(new Error("Cannot find package 'socket.io'"), {
        code: 'ERR_MODULE_NOT_FOUND',
    });
    writeBootstrapFatal(err, 'module_not_found', value => { output += value; });
    const record = JSON.parse(output);
    expect(record).toMatchObject({
        level: 'fatal', service: 'onlinegames-server', event: 'server.fatal',
        result: 'failed', reason: 'module_not_found',
        errorCode: 'ERR_MODULE_NOT_FOUND',
        err: { type: 'Error', message: "Cannot find package 'socket.io'" },
    });
});
```

- [ ] **Step 2: Run the focused tests to verify missing exports**

Run:

```text
npx vitest run platform/server/src/start.test.mjs platform/server/src/middlewares/security.test.mjs
```

Expected: FAIL because `writeBootstrapFatal` and `fingerprintClientAddress` do not exist.

- [ ] **Step 3: Implement the fingerprint and testable bootstrap fatal writer**

In `security.js`, use Node crypto and the already-normalized address:

```js
import { createHash } from 'node:crypto';

export function fingerprintClientAddress(request) {
    return createHash('sha256').update(clientAddress(request)).digest('hex').slice(0, 12);
}
```

Refactor `start.cjs` so importing it in a test does not start the server:

```js
let runtimeLogger = null;

function writeBootstrapFatal(err, reason, write = value => process.stderr.write(value)) {
    const record = {
        time: new Date().toISOString(), level: 'fatal', service: 'onlinegames-server',
        environment: process.env.NODE_ENV || 'development',
        release: process.env.RENDER_GIT_COMMIT?.slice(0, 12) || 'local',
        instanceId: process.env.RENDER_INSTANCE_ID || `local-${process.pid}`,
        event: 'server.fatal', result: 'failed', reason,
        errorCode: err?.code,
        err: { type: err?.name || 'Error', message: err?.message || String(err), stack: err?.stack },
    };
    write(`${JSON.stringify(record)}\n`);
}

module.exports = { writeBootstrapFatal };

if (require.main === module) {
    process.on('uncaughtExceptionMonitor', (err, origin) => {
        const fields = { event: 'server.fatal', result: 'failed', reason: origin, err };
        if (runtimeLogger) runtimeLogger.fatal(fields);
        else writeBootstrapFatal(err, origin);
    });
    import('./index.js')
        .then(mod => { runtimeLogger = mod.logger; return mod.start(); })
        .catch(err => {
            const reason = err?.code === 'ERR_MODULE_NOT_FOUND' ? 'module_not_found' : 'startup_failed';
            if (runtimeLogger) runtimeLogger.fatal({ event: 'server.fatal', result: 'failed', reason, err });
            else writeBootstrapFatal(err, reason);
            process.exitCode = 1;
        });
}
```

- [ ] **Step 4: Add failing structured lifecycle assertions to existing tests**

In `auth.test.mjs`, spy on the root logger around the existing invalid-session case and assert:

```js
const warn = vi.spyOn(logger, 'warn').mockImplementation(() => {});
authenticateSocket(secret)(socket, next);
expect(warn).toHaveBeenCalledWith(expect.objectContaining({
    event: 'socket.authentication_rejected', result: 'rejected',
    reason: 'invalid_session', clientKey: expect.stringMatching(/^[a-f0-9]{12}$/),
}));
warn.mockRestore();
```

In `index.integration.test.mjs`, add a reusable root/child capture helper and extend the existing connection, capacity, and event-limit tests:

```js
function captureLogs() {
    const records = [];
    const methods = ['debug', 'info', 'warn', 'error', 'fatal'];
    const spies = methods.map(level => vi.spyOn(logger, level)
        .mockImplementation(fields => records.push({ level, ...fields })));
    const child = vi.spyOn(logger, 'child').mockImplementation(bindings => Object.fromEntries(
        methods.map(level => [level, fields => records.push({ level, ...bindings, ...fields })]),
    ));
    return { records, restore: () => { child.mockRestore(); spies.forEach(spy => spy.mockRestore()); } };
}
```

Assertions must cover:

```js
expect(records).toContainEqual(expect.objectContaining({
    event: 'socket.connected', result: 'success', playerId: 'pA', socketId: expect.any(String),
}));
expect(records).toContainEqual(expect.objectContaining({
    event: 'socket.connection_rejected', result: 'rejected', reason: 'capacity', current: 8, limit: 8,
}));
expect(records).toContainEqual(expect.objectContaining({
    event: 'security.rate_limited', result: 'rejected', scope: 'socket_event', effect: 'disconnected',
}));
```

Add a focused server lifecycle unit assertion by spying on `logger.info`, calling `start(0)`/`stop()` in the existing integration lifecycle, and checking `server.started` and `server.stopped`. Do not assert wall-clock duration values beyond `expect.any(Number)`.

- [ ] **Step 5: Run lifecycle tests and confirm free-form logging fails the assertions**

Run:

```text
npx vitest run platform/server/src/start.test.mjs platform/server/src/middlewares/auth.test.mjs platform/server/src/middlewares/security.test.mjs platform/server/src/index.integration.test.mjs
```

Expected: FAIL on missing structured event objects.

- [ ] **Step 6: Wire counters, metrics, structured admission, auth, HTTP, and lifecycle events**

In `index.js`:

```js
const counters = createOperationalCounters();
// allowRequest: increment the matching connectionsRejected key before done(false).
// io connection: counters.connectionsAccepted++.
// packet rejection: counters.rateLimitDrops.socketEvent++.

const ctx = createHandlerContext({
    io, roomManager, gameDispatcher, counters,
    onRoomsMutated: () => persistence.scheduleSave(),
});
const operationalMetrics = createOperationalMetrics({
    io, roomManager, ctx, persistence, counters, logger,
});
```

Replace transport strings with structured objects using `fingerprintClientAddress(req)`. At authenticated connection:

```js
socket.data.log = logger.child({ playerId, socketId: socket.id });
counters.connectionsAccepted++;
socket.data.log.info({
    event: 'socket.connected', result: 'success',
    activeRoomCount: playerRooms.length, liveSockets: io.engine.clientsCount,
});
```

Add request timing without access logs:

```js
app.use((req, _res, next) => { req.startedAt = performance.now(); next(); });
// Existing routes remain here.
app.use((err, req, res, _next) => {
    const statusCode = 500;
    logger.error({
        event: 'http.request_failed', result: 'failed', method: req.method,
        path: req.path, statusCode,
        durationMs: Math.round(performance.now() - req.startedAt), err,
    });
    if (!res.headersSent) res.status(statusCode).json({ error: 'internal server error' });
});
```

In `start()` measure the full duration, call `operationalMetrics.start()` only after listening, and emit:

```js
logger.info({
    event: 'server.started', result: 'success', port: server.address().port,
    games: Object.keys(gameDispatcher.engines).length,
    persistence: persistence.status, logLevel: logger.level,
    durationMs: Math.round(performance.now() - startedAt),
});
```

In signal handling emit `server.stop_requested`; in `stop()` call `operationalMetrics.stop()`, close existing resources, emit `server.stopped` with duration and persistence status, then `logger.flush()` when present. Export `logger`, `counters`, and `operationalMetrics` for tests.

In `auth.js`, replace the free-form warning with `socket.authentication_rejected` and `clientKey`; do not log cookie presence or verification detail.

In `GameDispatcher.initialize()`, collect enabled IDs and emit one `game_engines.loaded` record with count and duration after the loop. Remove per-engine success lines. Remove the RoomManager registry-loaded line because `server.started` supersedes it.

- [ ] **Step 7: Run focused lifecycle tests and the complete suite**

Run:

```text
npx vitest run platform/server/src/start.test.mjs platform/server/src/middlewares/auth.test.mjs platform/server/src/middlewares/security.test.mjs platform/server/src/index.integration.test.mjs
npm test
```

Expected: focused files PASS; all repository tests PASS.

- [ ] **Step 8: Commit process and transport logging**

```text
git add platform/server/src/start.cjs platform/server/src/start.test.mjs platform/server/src/index.js platform/server/src/middlewares/security.js platform/server/src/middlewares/security.test.mjs platform/server/src/middlewares/auth.js platform/server/src/middlewares/auth.test.mjs platform/server/src/core/GameDispatcher.js platform/server/src/core/RoomManager.js platform/server/src/index.integration.test.mjs
git commit -m "feat(server): log process and socket lifecycle"
```

---

### Task 4: Session and Room Outcome Logging

**Files:**
- Modify: `platform/server/src/handlers/context.js:19`
- Modify: `platform/server/src/handlers/context.test.mjs:1`
- Modify: `platform/server/src/handlers/roomHandlers.js:18`
- Modify: `platform/server/src/core/RoomManager.js:138`
- Modify: `platform/server/src/core/RoomManager.test.mjs:1`
- Modify: `platform/server/src/index.integration.test.mjs:240`

**Interfaces:**
- Consumes: `ctx.counters` and `socket.data.log` created in Task 3.
- `createSocketBinder()` logs the first missing/stale session rejection per socket and increments `staleSocketEvents` afterward.
- `RoomManager.joinRoom/takeSeat/leaveSeat` add stable `code` values without changing existing client-facing `error` strings.
- `RoomManager.leaveRoom()` adds optional `hostTransfer: { previousHostId, playerId }`.
- Room logs contain IDs and validated public settings only; never names, payloads, room objects, or player arrays.

- [ ] **Step 1: Add failing RoomManager result-metadata tests**

Extend `RoomManager.test.mjs` with exact stable codes:

```js
it('returns stable internal codes for rejected joins and seats', () => {
    const manager = new RoomManager();
    manager.gameRegistry = [{ id: 'test', gamePlay: { minPlayers: 2, maxPlayers: 2 } }];
    const room = manager.createRoom('host', 's1', 'Host', 'test', 'AAAA');
    room.players.push(...Array.from({ length: 19 }, (_, i) => ({
        playerId: `p${i}`, socketId: null, name: `P${i}`, online: false,
        seated: false, seatIndex: null,
    })));
    expect(manager.joinRoom('AAAA', 'overflow', 's2', 'Overflow', 'test'))
        .toMatchObject({ code: 'member_capacity', error: expect.any(String) });
    expect(manager.takeSeat('test', 'AAAA', 'host', 99))
        .toMatchObject({ success: false, code: 'invalid_seat' });
});

it('reports host transfer metadata from leaveRoom', () => {
    const manager = new RoomManager();
    manager.gameRegistry = [{ id: 'test', gamePlay: { maxPlayers: 2 } }];
    manager.createRoom('host', 's1', 'Host', 'test', 'AAAA');
    manager.joinRoom('AAAA', 'next', 's2', 'Next', 'test');
    expect(manager.leaveRoom('test', 'AAAA', 'host')).toMatchObject({
        destroyed: false,
        hostTransfer: { previousHostId: 'host', playerId: 'next' },
    });
});
```

- [ ] **Step 2: Add one failing integration flow that covers successful room events**

Use `captureLogs()` from Task 3 and two real clients. Perform create, join,
rejoin, rename, settings, take/leave seat, host leave, and final room
destruction. Assert the event fields, plus explicit absence of names:

```js
const events = records.filter(record => record.event?.startsWith('room.'));
expect(events).toEqual(expect.arrayContaining([
    expect.objectContaining({ event: 'room.created', result: 'success', creation: 'explicit' }),
    expect.objectContaining({ event: 'room.joined', result: 'success', joinType: 'new_member' }),
    expect.objectContaining({ event: 'room.rejoined', result: 'success' }),
    expect.objectContaining({ event: 'room.renamed', result: 'success' }),
    expect.objectContaining({ event: 'room.settings_changed', result: 'success' }),
    expect.objectContaining({ event: 'room.seat_changed', result: 'success', action: 'take' }),
    expect.objectContaining({ event: 'room.seat_changed', result: 'success', action: 'leave' }),
    expect.objectContaining({ event: 'room.host_transferred', result: 'success' }),
    expect.objectContaining({ event: 'room.left', result: 'success' }),
    expect.objectContaining({ event: 'room.destroyed', result: 'success', reason: 'empty' }),
]));
expect(JSON.stringify(events)).not.toContain('Alice');
expect(JSON.stringify(events)).not.toContain('Bob');
```

Add separate focused branches for room capacity, member capacity, malformed ID,
game-in-progress join, failed rejoin, rejected settings, and occupied seat. Use
the exact `reason` values in the approved design.

- [ ] **Step 3: Add failing context tests for takeover, stale events, handler failure, and disconnect presence**

Use small fake sockets that record registered callbacks. The assertions must include:

```js
expect(records).toContainEqual(expect.objectContaining({
    event: 'session.takeover', result: 'success', previousSocketId: 'old', socketId: 'new',
}));
expect(records).toContainEqual(expect.objectContaining({
    event: 'socket.event_rejected', result: 'rejected', reason: 'stale_socket',
}));
expect(records).toContainEqual(expect.objectContaining({
    event: 'socket.handler_failed', result: 'failed', clientEvent: 'BROKEN', err: expect.any(Error),
}));
```

For disconnect integration, assert a current socket produces both
`socket.disconnected` and `room.player_offline`, while a superseded socket
produces only `socket.disconnected` with `sessionState: 'stale'`.

- [ ] **Step 4: Run room/context tests and verify they fail before instrumentation**

Run:

```text
npx vitest run platform/server/src/core/RoomManager.test.mjs platform/server/src/handlers/context.test.mjs platform/server/src/index.integration.test.mjs
```

Expected: FAIL on missing codes, host-transfer metadata, and structured room/session events.

- [ ] **Step 5: Add stable RoomManager metadata without changing client messages**

Use these codes:

```js
// joinRoom
return { error: '这个房间已满（包括观战者）', code: 'member_capacity' };
return { error: '❌ 这个房间的游戏早就开始了，不可硬闯！', code: 'game_in_progress' };

// takeSeat / leaveSeat
// room_not_found, game_in_progress, invalid_seat, member_not_found,
// seat_occupied, already_unseated
return { success: false, code: 'seat_occupied', error: '❌ 该座位已被占用' };
```

In `leaveRoom()`, capture the old host before mutation and return:

```js
const previousHostId = room.hostId;
// existing removal and host reassignment
const hostTransfer = previousHostId === playerId && room.hostId !== previousHostId
    ? { previousHostId, playerId: room.hostId }
    : undefined;
return { destroyed: false, room, hostTransfer };
```

Delete remaining free-form room success/capacity logger calls; handlers now own final outcomes.

- [ ] **Step 6: Instrument session binder and disconnect exactly once**

In `notifyTakeover`, log only when a live old socket is actually notified.
In `onWithSession`, distinguish missing from stale, use a per-socket flag to
emit one warning, and increment `ctx.counters.staleSocketEvents` for every
rejection.

Replace the current `onWithSession('disconnect', ...)` with `safeOn` and manual
current-session resolution:

```js
safeOn('disconnect', reason => {
    const session = playerSessions.get(playerId);
    const current = session?.socketId === socket.id;
    socket.data.log.info({
        event: 'socket.disconnected', result: 'success', reason,
        sessionState: current ? 'current' : 'stale',
        gameType: current ? session.gameType : undefined,
        roomId: current ? session.roomId : undefined,
        roomEffect: current ? 'marked_offline' : 'none',
    });
    if (!current) return;
    const room = roomManager.markPlayerOffline(session.gameType, session.roomId, playerId);
    playerSessions.delete(playerId);
    if (room) {
        socket.data.log.info({
            event: 'room.player_offline', result: 'success',
            gameType: session.gameType, roomId: session.roomId,
            reason: 'socket_disconnect', roomStatus: room.status,
        });
        emitPerPlayer(room, SERVER_EVENTS.ROOM_UPDATED, view => view);
    }
});
```

- [ ] **Step 7: Instrument every room final outcome and update counters**

At each return branch in `roomHandlers.js`, log the approved event/reason before
the callback. Increment `roomActions.success` for successful client room
operations and `roomActions.rejected` for rejected ones.

Key non-duplication rules in code:

```js
// Explicit create: room.created only.
// Join that auto-creates: room.created with creation='join_missing_room', not room.joined.
// Last member leaves: room.destroyed, not room.left plus room.destroyed.
// Host leaves with members remaining: room.left and distinct room.host_transferred.
// Same-game eviction: room.left with leaveType='joined_other_room'.
```

For validated public settings, build a fresh allowlisted object:

```js
const loggedSettings = {
    ...(Object.hasOwn(newSettings, 'maxPlayers') && { maxPlayers: room.settings.maxPlayers }),
    ...(Object.hasOwn(newSettings, 'mode') && { mode: room.settings.mode }),
};
socket.data.log.info({
    event: 'room.settings_changed', result: 'success',
    gameType: session.gameType, roomId: session.roomId,
    changedKeys: Object.keys(loggedSettings), settings: loggedSettings,
});
```

Do not pass `payload`, `newSettings`, `room`, `players`, `playerName`, `newName`,
or localized error strings to the logger.

- [ ] **Step 8: Run focused room/context tests and the full suite**

Run:

```text
npx vitest run platform/server/src/core/RoomManager.test.mjs platform/server/src/handlers/context.test.mjs platform/server/src/index.integration.test.mjs
npm test
```

Expected: focused tests PASS; full suite PASS; no user names or room objects appear in captured logs.

- [ ] **Step 9: Commit room and session logging**

```text
git add platform/server/src/handlers/context.js platform/server/src/handlers/context.test.mjs platform/server/src/handlers/roomHandlers.js platform/server/src/core/RoomManager.js platform/server/src/core/RoomManager.test.mjs platform/server/src/index.integration.test.mjs
git commit -m "feat(server): log room and session outcomes"
```

---

### Task 5: Game, Timeout, Chat, Reaction, and Development Logging

**Files:**
- Modify: `platform/server/src/handlers/gameHandlers.js:1`
- Modify: `platform/server/src/handlers/context.js:119`
- Modify: `platform/server/src/handlers/devHandlers.js:1`
- Modify: `platform/server/src/index.integration.test.mjs:299`
- Modify: `platform/server/src/catan.integration.test.mjs:1`
- Modify: `games/treasure-hunt/backend/engine.js:25`

**Interfaces:**
- Consumes: socket child logger and counters from Tasks 2–4.
- Adds local `safeActionType(actionData): string`, returning a maximum 64-character string or `unknown`.
- Engine result error text remains client-facing only. Logs use `res.code` when available and otherwise `rule_rejected`.
- A winner transition is detected with a before/after boolean; no winner object or state enters logs.

- [ ] **Step 1: Add failing integration assertions for game lifecycle and actions**

Extend the existing real-socket flows rather than creating a second harness.
Capture logs around start, accepted action, rejected action, restart, end, and an
engine-throw test:

```js
expect(records).toEqual(expect.arrayContaining([
    expect.objectContaining({ event: 'game.started', result: 'success', gameType, roomId, durationMs: expect.any(Number) }),
    expect.objectContaining({ event: 'game.action', result: 'success', actionType: expect.any(String), durationMs: expect.any(Number) }),
    expect.objectContaining({ event: 'game.action', result: 'rejected', reason: 'rule_rejected' }),
    expect.objectContaining({ event: 'game.restarted', result: 'success' }),
    expect.objectContaining({ event: 'game.ended', result: 'success', reason: 'host_request' }),
]));
```

Use the existing synthetic engine throw at `index.integration.test.mjs:299` to assert:

```js
expect(records).toContainEqual(expect.objectContaining({
    event: 'game.started', result: 'failed', reason: 'engine_exception',
    err: expect.any(Error), durationMs: expect.any(Number),
}));
expect(room.status).toBe('lobby');
```

Add a malicious action example containing forged resources, a token, and fake
state. Assert the logged `game.action` contains only `actionType`, IDs, result,
reason/code, and duration; stringify captured records and prove the forged
values are absent.

- [ ] **Step 2: Add failing timeout, chat, reaction, completion, and dev-seed assertions**

Use a fake dispatcher in `context.test.mjs` for timeout success/failure:

```js
expect(records).toContainEqual(expect.objectContaining({
    event: 'game.timeout', result: 'success', gameType: 'catan', roomId: 'AAAA',
}));
expect(records).toContainEqual(expect.objectContaining({
    event: 'game.timeout', result: 'failed', reason: 'engine_exception', err: expect.any(Error),
}));
```

In integration tests:

```js
expect(records).toContainEqual(expect.objectContaining({
    event: 'chat.message', result: 'success', characterCount: 18,
}));
expect(JSON.stringify(records)).not.toContain('private chat words');
```

Exercise reactions directly through registered handlers or real sockets and assert only counters change:

```js
expect(counters.reactions).toEqual({ accepted: 1, dropped: 1, invalid: 1 });
expect(counters.rateLimitDrops.reaction).toBe(1);
expect(records.some(record => record.event === 'reaction.sent')).toBe(false);
```

For a synthetic state transition where `winner` changes from absent to present,
assert one `game.completed` with `completionSource: 'game_action'` and no winner
object. In development mode, assert successful `DEV_SEED_STATE` emits
`dev.state_seeded` and omits `gameState`.

- [ ] **Step 3: Run focused game/context tests and verify they fail**

Run:

```text
npx vitest run platform/server/src/handlers/context.test.mjs platform/server/src/index.integration.test.mjs platform/server/src/catan.integration.test.mjs
```

Expected: FAIL on missing structured game/chat/dev events and reaction counters.

- [ ] **Step 4: Implement action normalization and one final log per game branch**

At the top of `gameHandlers.js`:

```js
const ACTION_TYPE_MAX = 64;
function safeActionType(actionData) {
    return typeof actionData?.type === 'string' && actionData.type
        ? actionData.type.slice(0, ACTION_TYPE_MAX)
        : 'unknown';
}
```

For `GAME_ACTION`, measure with `performance.now()`, snapshot only winner
presence, and log exactly one final action result:

```js
const actionType = safeActionType(actionData);
const startedAt = performance.now();
const hadWinner = Boolean(room.gameState?.winner);
try {
    const res = gameDispatcher.processGameAction(room.gameType, room.gameState, playerId, actionData);
    if (res?.error) {
        ctx.counters.gameActions.rejected++;
        socket.data.log.info({
            event: 'game.action', result: 'rejected',
            gameType: session.gameType, roomId: session.roomId, actionType,
            reason: 'rule_rejected', ...(res.code && { errorCode: res.code }),
            durationMs: Math.round(performance.now() - startedAt),
        });
        socket.emit(SERVER_EVENTS.GAME_ERROR, res.error);
        return;
    }
    ctx.counters.gameActions.success++;
    socket.data.log.info({
        event: 'game.action', result: 'success',
        gameType: session.gameType, roomId: session.roomId, actionType,
        durationMs: Math.round(performance.now() - startedAt),
    });
    if (!hadWinner && room.gameState?.winner) {
        socket.data.log.info({
            event: 'game.completed', result: 'success',
            gameType: session.gameType, roomId: session.roomId,
            reason: 'winner_declared', completionSource: 'game_action',
        });
    }
    // Preserve existing system/private messages, deadline refresh, redacted emit, timer.
} catch (err) {
    ctx.counters.gameActions.failed++;
    socket.data.log.error({
        event: 'game.action', result: 'failed',
        gameType: session.gameType, roomId: session.roomId, actionType,
        reason: 'engine_exception', durationMs: Math.round(performance.now() - startedAt), err,
    });
    socket.emit(SERVER_EVENTS.GAME_ERROR, '❌ 操作失败：服务端处理时出错');
}
```

Apply the same owner pattern to `START_GAME`, `RESTART_GAME`, and `END_GAME`:
successful and expected rejected outcomes are `info`; caught engine exceptions
are `error`; do not let `safeOn` duplicate owned failures.

- [ ] **Step 5: Implement timeout, chat, reaction, completion, and dev logging**

In `handleTurnTimeout`, log success or owned error with duration. Detect the
winner transition before/after `processTimeout()` and emit `game.completed`
with `completionSource: 'timeout'` when needed.

For chat:

```js
if (typeof text !== 'string' || !text.trim()) {
    socket.data.log.debug({ event: 'chat.message', result: 'rejected', reason: 'invalid_or_empty', gameType, roomId });
    return;
}
const emittedText = text.substring(0, 100);
// Existing emit uses emittedText.
socket.data.log.info({
    event: 'chat.message', result: 'success', gameType, roomId,
    characterCount: emittedText.length,
});
```

Keep rate-limited chat as only `security.rate_limited` with `scope:
'chat_session'`; increment chat counters and do not also emit `chat.message`.

For reactions, increment `invalid` before returning on failed sanitization,
`dropped` plus `rateLimitDrops.reaction` on limiter rejection, and `accepted`
before broadcast. Do not log the reaction key or a per-reaction event.

For dev seeding, emit one debug event after successful redacted state broadcast:

```js
socket.data.log.debug({
    event: 'dev.state_seeded', result: 'success', gameType, roomId,
});
```

- [ ] **Step 6: Remove Treasure Hunt's direct logger bypass**

Delete its local `formatTimestamp()` helper if unused after removing the direct
`console.error`. Keep the existing safe engine return:

```js
if (executorIdx === -1) return { error: '你不在游戏中！' };
```

The server handler now emits the safe `game.action` rejection; it must not log
the submitted ID or `gameState.players`.

- [ ] **Step 7: Run focused game tests and the full suite**

Run:

```text
npx vitest run platform/server/src/handlers/context.test.mjs platform/server/src/index.integration.test.mjs platform/server/src/catan.integration.test.mjs games/treasure-hunt/backend/engine.test.js
npm test
```

Expected: focused tests PASS; full suite PASS; malicious payload, chat text, reaction key, and hidden state are absent from captured logs.

- [ ] **Step 8: Commit game and chat logging**

```text
git add platform/server/src/handlers/gameHandlers.js platform/server/src/handlers/context.js platform/server/src/handlers/devHandlers.js platform/server/src/handlers/context.test.mjs platform/server/src/index.integration.test.mjs platform/server/src/catan.integration.test.mjs games/treasure-hunt/backend/engine.js games/treasure-hunt/backend/engine.test.js
git commit -m "feat(server): log game and chat outcomes"
```

---

### Task 6: Persistence Health and Recovery Logging

**Files:**
- Modify: `platform/server/src/core/RoomPersistence.js:26`
- Modify: `platform/server/src/core/RoomPersistence.test.mjs:1`
- Modify: `platform/server/src/persistence.integration.test.mjs:1`
- Modify: `platform/server/src/index.js:78`

**Interfaces:**
- `RoomPersistence.status` is always one of `disabled`, `healthy`, or `failed`.
- Constructor accepts optional `onWriteFailure = () => {}` solely to increment the bounded operational counter.
- `saveNow({ shutdown = false } = {})` preserves the public promise/recovery semantics and logs state transitions itself.
- `load()` keeps returning the restored room count.

- [ ] **Step 1: Add failing persistence event tests using logger spies**

Add helpers:

```js
import logger from '../utils/logger.js';
import { vi } from 'vitest';

function capturePersistenceLogs() {
    const records = [];
    const spies = ['info', 'warn', 'error'].map(level =>
        vi.spyOn(logger, level).mockImplementation(fields => records.push({ level, ...fields })));
    return { records, restore: () => spies.forEach(spy => spy.mockRestore()) };
}
```

Extend current cases to assert:

```js
expect(records).toContainEqual(expect.objectContaining({
    event: 'persistence.configured', result: 'disabled', reason: 'empty_snapshot_path',
}));
expect(records).toContainEqual(expect.objectContaining({
    event: 'persistence.loaded', result: 'missing', roomCount: 0,
}));
expect(records).toContainEqual(expect.objectContaining({
    event: 'persistence.loaded', result: 'restored', roomCount: 1,
}));
expect(records).toContainEqual(expect.objectContaining({
    event: 'persistence.loaded', result: 'rejected', reason: 'invalid_json',
}));
expect(records).toContainEqual(expect.objectContaining({
    event: 'persistence.loaded', result: 'rejected', reason: 'unsupported_snapshot',
}));
expect(records).toContainEqual(expect.objectContaining({
    event: 'persistence.room_skipped', result: 'rejected', reason: 'unknown_game_type',
}));
```

Create a read-error case by making `snapshotPath` a directory and assert
`persistence.loaded` with `result: 'failed'`, `reason: 'read_error'`, and `err`.

- [ ] **Step 2: Add a failing failure-transition/recovery test**

Extend the existing "later save runs" test:

```js
const onWriteFailure = vi.fn();
const persistence = new RoomPersistence({
    filePath: blockedSnapshot,
    onWriteFailure,
});
// First save rejects.
expect(persistence.status).toBe('failed');
expect(records.filter(r => r.event === 'persistence.write_failed')).toHaveLength(1);
expect(onWriteFailure).toHaveBeenCalledOnce();
// A second failure increments but does not repeat the transition line.
await expect(persistence.saveNow()).rejects.toThrow();
expect(records.filter(r => r.event === 'persistence.write_failed')).toHaveLength(1);
expect(onWriteFailure).toHaveBeenCalledTimes(2);
// Repair, save, and assert exactly one recovery.
await expect(persistence.saveNow()).resolves.toBeUndefined();
expect(persistence.status).toBe('healthy');
expect(records.filter(r => r.event === 'persistence.recovered')).toHaveLength(1);
```

Add a separate `stop()` failure test asserting one
`persistence.shutdown_write_failed` and final `status: 'failed'`.

- [ ] **Step 3: Run persistence tests and verify missing events/status**

Run:

```text
npx vitest run platform/server/src/core/RoomPersistence.test.mjs platform/server/src/persistence.integration.test.mjs
```

Expected: FAIL because persistence has no public status or structured transitions.

- [ ] **Step 4: Implement explicit configuration and load outcomes**

In the constructor:

```js
constructor({ filePath, debounceMs = 1000, onWriteFailure = () => {} } = {}) {
    // existing fields
    this.status = this.enabled ? 'healthy' : 'disabled';
    this.onWriteFailure = onWriteFailure;
    logger.info(this.enabled
        ? { event: 'persistence.configured', result: 'success', storage: 'filesystem', debounceMs }
        : { event: 'persistence.configured', result: 'disabled', reason: 'empty_snapshot_path' });
}
```

Measure `load()` with `performance.now()`. Distinguish `ENOENT` from other read
failures, then emit exactly one final load record plus per-valid-ID skipped room
records. Count malformed entries without valid IDs in `invalidRooms` on the
final load record rather than logging each one.

Do not include the snapshot path, raw file, room object, players, or game state.

- [ ] **Step 5: Implement write failure, recovery, and shutdown transitions**

Preserve the caught internal queue tail, but observe the returned write:

```js
async saveNow({ shutdown = false } = {}) {
    if (!this.enabled || !this.roomManager) return;
    const startedAt = performance.now();
    const previousStatus = this.status;
    const write = this._writeChain.then(async () => {
        // existing JSON stringify, mkdir, tmp write, rename
    });
    this._writeChain = write.catch(() => {});
    try {
        await write;
        this.status = 'healthy';
        if (previousStatus === 'failed') {
            logger.info({
                event: 'persistence.recovered', result: 'recovered',
                previousState: 'failed', durationMs: Math.round(performance.now() - startedAt),
            });
        }
    } catch (err) {
        this.status = 'failed';
        this.onWriteFailure();
        const fields = {
            event: shutdown ? 'persistence.shutdown_write_failed' : 'persistence.write_failed',
            result: 'failed',
            reason: shutdown ? 'final_snapshot_write' : 'snapshot_write',
            durationMs: Math.round(performance.now() - startedAt), err,
        };
        if (shutdown || previousStatus !== 'failed') logger.error(fields);
        throw err;
    }
}
```

Change scheduled save to `.catch(() => {})` because `saveNow()` now owns the
log. Change `stop()` to call `saveNow({ shutdown: true })` and swallow only after
that method logs the shutdown failure.

In `index.js`, construct persistence with:

```js
const persistence = new RoomPersistence({
    filePath: resolveSnapshotPath(),
    onWriteFailure: () => { counters.persistenceWriteFailures++; },
});
```

- [ ] **Step 6: Run persistence tests and the complete suite**

Run:

```text
npx vitest run platform/server/src/core/RoomPersistence.test.mjs platform/server/src/persistence.integration.test.mjs
npm test
```

Expected: focused tests PASS; full suite PASS; routine successful writes emit no line.

- [ ] **Step 7: Commit persistence observability**

```text
git add platform/server/src/core/RoomPersistence.js platform/server/src/core/RoomPersistence.test.mjs platform/server/src/persistence.integration.test.mjs platform/server/src/index.js
git commit -m "feat(server): log persistence health transitions"
```

---

### Task 7: Static Coverage Guards and Operations Documentation

**Files:**
- Create: `server-logging-source.test.mjs`
- Modify: `render.yaml:1`
- Modify: `CLAUDE.md:237`
- Modify: `DEPLOY_RENDER.md:1`
- Modify: `CODEBASE_SECURITY_REVIEW.md:28`

**Interfaces:**
- Produces: a repository-level event inventory that fails when a required event disappears from runtime source.
- Produces: a runtime console guard covering server and game backends, excluding tests and the Pino implementation itself.
- Deployment adds only `LOG_LEVEL=info`; no secret or destination configuration.

- [ ] **Step 1: Write the failing source guard and complete event inventory**

Create `server-logging-source.test.mjs`:

```js
import fs from 'node:fs';
import path from 'node:path';
import { describe, expect, it } from 'vitest';

const gameBackendRoots = fs.readdirSync('games', { withFileTypes: true })
    .filter(entry => entry.isDirectory())
    .map(entry => path.join('games', entry.name, 'backend'))
    .filter(fs.existsSync);
const roots = ['platform/server/src', ...gameBackendRoots];
function runtimeFiles(root) {
    const result = [];
    for (const entry of fs.readdirSync(root, { withFileTypes: true })) {
        const full = path.join(root, entry.name);
        if (entry.isDirectory()) result.push(...runtimeFiles(full));
        else if (/\.(js|cjs)$/.test(entry.name) && !entry.name.includes('.test.')) result.push(full);
    }
    return result;
}

const files = roots.flatMap(runtimeFiles);
const sources = files.map(file => [file, fs.readFileSync(file, 'utf8')]);
const requiredEvents = [
    'server.started', 'server.stop_requested', 'server.stopped', 'server.fatal',
    'game_engines.loaded', 'http.request_failed', 'ops.snapshot',
    'socket.connection_rejected', 'socket.authentication_rejected', 'socket.connected',
    'socket.disconnected', 'session.takeover', 'socket.event_rejected',
    'socket.handler_failed', 'security.rate_limited',
    'room.created', 'room.joined', 'room.rejoined', 'room.left',
    'room.player_offline', 'room.host_transferred', 'room.destroyed',
    'room.renamed', 'room.settings_changed', 'room.seat_changed',
    'game.started', 'game.restarted', 'game.ended', 'game.completed',
    'game.action', 'game.timeout', 'chat.message',
    'persistence.configured', 'persistence.loaded', 'persistence.room_skipped',
    'persistence.write_failed', 'persistence.recovered',
    'persistence.shutdown_write_failed', 'dev.state_seeded',
];

describe('server logging source contract', () => {
    it('contains every approved operational event', () => {
        const all = sources.map(([, source]) => source).join('\n');
        for (const event of requiredEvents) expect(all, event).toContain(`'${event}'`);
    });

    it('has no runtime console calls outside the logger package', () => {
        const offenders = sources
            .filter(([file]) => !file.endsWith(path.join('utils', 'logger.js')))
            .filter(([, source]) => /console\.(log|info|warn|error|debug|trace)\s*\(/.test(source))
            .map(([file]) => file);
        expect(offenders).toEqual([]);
    });
});
```

This root construction covers every existing `games/*/backend` directory while
excluding frontend development code from the server-only guard.

- [ ] **Step 2: Run the source guard and verify current bypasses fail**

Run:

```text
npx vitest run server-logging-source.test.mjs
```

Expected before final cleanup: FAIL if any old server/game-backend console call or missing event remains.

- [ ] **Step 3: Remove remaining free-form log strings and direct consoles**

Run this read-only audit:

```text
rg -n "console\.(log|info|warn|error|debug|trace)|logger\.(info|warn|error|debug|fatal)\(\s*[`'\"]" platform/server/src games/*/backend -g "*.js" -g "*.cjs"
```

Expected after cleanup: no runtime console calls and no logger call whose first
argument is a string. `start.cjs` uses `process.stderr.write`, which is allowed.

If the source guard identifies a legacy structured-equivalent message, replace
it with the owner event already listed in the coverage map; do not add a new
event name.

- [ ] **Step 4: Configure the production default level in Render**

Add under `render.yaml` `envVars`:

```yaml
      - key: LOG_LEVEL
        value: info
```

Do not add a log path, endpoint, API key, or file mount.

- [ ] **Step 5: Replace developer logging guidance with exact safe usage**

Update `CLAUDE.md` Logging section to include:

```js
logger.info({
    event: 'game.action',
    result: 'success',
    gameType,
    roomId,
    playerId,
    socketId: socket.id,
    actionType,
    durationMs,
});
```

State explicitly: first argument is a safe object; no message string, payload,
room, state, chat, headers, cookies, names, or credentials. Document
`LOG_LEVEL=debug` as temporary incident configuration.

- [ ] **Step 6: Add the Render operations runbook**

Update `DEPLOY_RENDER.md` with these exact operational facts:

```text
- Destination: Render Logs page via process stdout.
- Retention: 7 days on the Hobby workspace.
- Default: LOG_LEVEL=info; temporarily set debug, redeploy, then restore info.
- No application log files exist.
- Start investigation with level:error or level:fatal.
- Narrow by release and instanceId, then playerId/gameType/roomId.
- Compare the nearest ops.snapshot for sockets, rooms, memory, event-loop delay, and drops.
- persistence.write_failed without a later persistence.recovered means persistence remains unhealthy.
- Configure a Render workspace log stream with 30-day external retention only after a real incident is discovered too late for the 7-day window.
```

Update `CODEBASE_SECURITY_REVIEW.md` by removing the now-completed structured
logging/metrics Priority 1 block. Keep the unrelated capacity-measurement and
hidden-state future work unchanged.

- [ ] **Step 7: Run source guard, complete tests, lint/build, and audits**

Run in this order:

```text
npx vitest run server-logging-source.test.mjs
npm test
npm run lint --workspace platform/web
npm run build
npm audit
npm audit --omit=dev
```

Expected:

```text
source guard: PASS
all Vitest files/tests: PASS
frontend lint: exit 0 with zero warnings
Vite production build: exit 0
full audit: 0 vulnerabilities
production audit: 0 vulnerabilities
```

- [ ] **Step 8: Run a local production log smoke check**

Start the built app with a valid temporary production configuration and capture
stdout in the terminal. Use a 32+ character temporary secret only in the
process environment; do not write it to a file:

```text
$env:NODE_ENV='production'
$env:RENDER_EXTERNAL_URL='http://127.0.0.1:3000'
$env:SESSION_SECRET='local-production-smoke-secret-32-chars'
$env:LOG_LEVEL='info'
npm start
```

In a second terminal request `/healthz` and `/api/session`, connect one normal
client through an existing integration/dev scenario, create a room, and stop
with Ctrl+C. Verify:

```text
- every application line parses as one JSON object;
- server.started, socket.connected, room.created, server.stop_requested, and server.stopped appear;
- successful /healthz and /api/session do not create access lines;
- no Set-Cookie value, SESSION_SECRET, player display name, chat text, payload, or gameState appears;
- no application log file is created.
```

Clear the four temporary environment variables when the smoke ends.

- [ ] **Step 9: Commit guards and operations documentation**

```text
git add server-logging-source.test.mjs render.yaml CLAUDE.md DEPLOY_RENDER.md CODEBASE_SECURITY_REVIEW.md
git commit -m "docs(ops): document structured server logs"
```

---

### Task 8: Final Spec-Coverage Review

**Files:**
- Modify only if evidence finds a gap: files already listed in Tasks 1–7.
- Verify: `docs/superpowers/specs/2026-08-02-server-logging-design.md`

**Interfaces:**
- Consumes every event and verification command from Tasks 1–7.
- Produces no new abstraction, dependency, event name, or destination.

- [ ] **Step 1: Compare implementation against every catalog heading**

Run:

```text
rg -n '^#### `' docs/superpowers/specs/2026-08-02-server-logging-design.md
rg -n "event:\s*'" platform/server/src games/*/backend -g "*.js" -g "*.cjs"
```

For each of the 39 runtime event names in `requiredEvents`, confirm:

```text
1. one owner call site exists;
2. the source guard lists it;
3. at least one behavioral test asserts it or its bounded aggregate;
4. the fields match the spec example;
5. no forbidden data object is passed nearby.
```

If a gap exists, add the smallest missing owner assertion and implementation in
the task's existing test/source file, rerun that focused test, then continue.

- [ ] **Step 2: Re-run final verification from a clean process**

Run:

```text
npm test
npm run lint --workspace platform/web
npm run build
npm audit
npm audit --omit=dev
git diff --check main...HEAD
git status --short
```

Expected: tests/lint/build/audits all succeed, diff check is empty, and status is
clean. If a verification fix was required, commit it before checking status:

```text
git add -u
git commit -m "fix(server): complete logging coverage"
```

- [ ] **Step 3: Record implementation evidence in the handoff**

The final handoff must report actual command counts/output, the commit list,
the production-smoke events observed, and any deliberately skipped external
streaming. Do not claim a check that was not run in the final implementation
session.

---

## Plan Self-Review Checklist

- Spec coverage: Tasks 1–8 map all approved events, destinations, retention,
  privacy boundaries, counters, failure transitions, docs, and verification.
- Dependency scope: only Pino is added.
- Type/signature consistency: `createLogger`, `createOperationalCounters`,
  `createOperationalMetrics`, `fingerprintClientAddress`, `writeBootstrapFatal`,
  `RoomPersistence.status`, and `saveNow({ shutdown })` are defined before use.
- State safety: no task changes client authority, projection, session keys,
  stale-socket checks, or persistence triggers.
- Noise safety: reactions and repeated failures are bounded; HTTP successes and
  routine writes stay silent.
- Sensitive-data safety: every implementation task names forbidden objects and
  includes a negative assertion.
- No frontend scope: lint/build remain verification only.
