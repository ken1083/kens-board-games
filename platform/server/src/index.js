// MODULE_NOT_FOUND hint lives in start.cjs (npm scripts entry point). It can
// only run before imports if it's in a CJS file that dynamic-imports this one;
// ESM static imports are hoisted above any in-file top-level code, so a
// `process.on` here would register too late to catch import-time failures.

import express from 'express';
import http from 'http';
import { Server } from 'socket.io';
import path from 'path';
import { fileURLToPath, pathToFileURL } from 'url';
import roomManager from './core/RoomManager.js';
import gameDispatcher from './core/GameDispatcher.js';
import { RoomPersistence, resolveSnapshotPath } from './core/RoomPersistence.js';
import logger from './utils/logger.js';
import { createOperationalCounters, createOperationalMetrics } from './utils/operationalMetrics.js';
import { SERVER_EVENTS } from '../../../shared/events.js';
import { GAME_REGISTRY } from '../../../shared/game-registry.js';
import { createHandlerContext, registerTimeHandlers } from './handlers/context.js';
import { registerRoomHandlers } from './handlers/roomHandlers.js';
import { registerGameHandlers } from './handlers/gameHandlers.js';
import { registerDevHandlers } from './handlers/devHandlers.js';
import { authenticateSocket, createDevelopmentSessionHandler, createSessionHandler, developmentSessionsEnabled, getSessionSecret } from './middlewares/auth.js';
import { clientAddress, createFixedWindowLimiter, fingerprintClientAddress, isAllowedOrigin, securityHeaders, validateProductionConfig } from './middlewares/security.js';
import { MAX_LIVE_SOCKETS } from './resourceLimits.js';

const __filename = fileURLToPath(import.meta.url);
const __dirname = path.dirname(__filename);

const app = express();
const sessionSecret = getSessionSecret(process.env);
const secureCookies = process.env.RENDER_EXTERNAL_URL?.startsWith('https://') === true;

app.use((req, _res, next) => { req.startedAt = performance.now(); next(); });
app.use(securityHeaders);
app.get('/api/session', createSessionHandler(sessionSecret, secureCookies));
app.get('/healthz', (_req, res) => res.json({ ok: true }));
const developmentSessions = developmentSessionsEnabled();
if (developmentSessions) app.get('/api/dev/session', createDevelopmentSessionHandler(sessionSecret));

// 提供前端静态文件(HTML/CSS/JS) (针对 LAN 部署)
const distPath = path.join(__dirname, '../../web/dist');
app.use(express.static(distPath));

// Fallback for React Router. A path-free middleware works on Express 4 and 5
// (Express 5 rejects the bare '*' route); like app.get, it serves GET and HEAD.
app.use((req, res, next) => {
    if (req.method !== 'GET' && req.method !== 'HEAD') return next();
    res.sendFile(path.join(distPath, 'index.html'));
});

function handleRequestError(err, req, res, _next) {
    const statusCode = 500;
    logger.error({
        event: 'http.request_failed', result: 'failed', method: req.method,
        path: req.path, statusCode,
        durationMs: Math.round(performance.now() - req.startedAt), err,
    });
    if (!res.headersSent) res.status(statusCode).json({ error: 'internal server error' });
}

app.use(handleRequestError);

const server = http.createServer(app);
const connectionLimiter = createFixedWindowLimiter({ limit: 30, windowMs: 60_000 });
const counters = createOperationalCounters();

const io = new Server(server, {
    maxHttpBufferSize: 16 * 1024,
    cors: {
        origin: (origin, done) => done(null, isAllowedOrigin(origin, process.env)),
        methods: ['GET', 'POST']
    },
    allowRequest: (req, done) => {
        const address = clientAddress(req);
        const clientKey = fingerprintClientAddress(req);
        if (!isAllowedOrigin(req.headers.origin, process.env)) {
            counters.connectionsRejected.origin++;
            logger.warn({
                event: 'socket.connection_rejected', result: 'rejected',
                reason: 'origin', clientKey,
            });
            return done('forbidden origin', false);
        }
        if (io.engine.clientsCount >= MAX_LIVE_SOCKETS) {
            counters.connectionsRejected.capacity++;
            logger.warn({
                event: 'socket.connection_rejected', result: 'rejected',
                reason: 'capacity', clientKey,
                current: io.engine.clientsCount, limit: MAX_LIVE_SOCKETS,
            });
            return done('server capacity reached', false);
        }
        if (process.env.NODE_ENV === 'production' && !connectionLimiter.allow(address)) {
            counters.connectionsRejected.rateLimit++;
            logger.warn({
                event: 'socket.connection_rejected', result: 'rejected',
                reason: 'connection_rate_limit', clientKey, limit: 30, windowMs: 60_000,
            });
            return done('too many connections', false);
        }
        return done(null, true);
    },
});

io.engine.on('connection', (rawSocket) => {
    if (io.engine.clientsCount <= MAX_LIVE_SOCKETS) return;
    counters.connectionsRejected.capacity++;
    logger.warn({
        event: 'socket.connection_rejected', result: 'rejected', reason: 'capacity_overflow',
        current: io.engine.clientsCount, limit: MAX_LIVE_SOCKETS,
    });
    rawSocket.close();
});

io.use(authenticateSocket(sessionSecret, developmentSessions));

// Room snapshot persistence — server restarts no longer kill running games.
// Disabled under NODE_ENV=test unless ROOM_SNAPSHOT_PATH is set explicitly.
const persistence = new RoomPersistence({
    filePath: resolveSnapshotPath(),
    onWriteFailure: () => { counters.persistenceWriteFailures++; },
});
persistence.attach(roomManager);

// Shared per-server state (playerSessions, turn timers) + broadcast helpers.
// All socket event handlers live in ./handlers/ and register through this
// context; see handlers/context.js for the safeOn / onWithSession wrappers.
// onRoomsMutated: every state-changing broadcast schedules a debounced snapshot.
const ctx = createHandlerContext({
    io, roomManager, gameDispatcher, counters,
    onRoomsMutated: () => persistence.scheduleSave(),
});
const operationalMetrics = createOperationalMetrics({
    io, roomManager, ctx, persistence, counters, logger,
});

/** Bind one authenticated transport to the shared room, game and clock handlers. */
io.on('connection', (socket) => {
    const { playerId } = socket.data;
    socket.data.log = logger.child({ playerId, socketId: socket.id });
    const packetLimiter = createFixedWindowLimiter({ limit: 120, windowMs: 10_000 });
    socket.use((_, next) => {
        if (packetLimiter.allow('socket')) return next();
        counters.rateLimitDrops.socketEvent++;
        socket.data.log.warn({
            event: 'security.rate_limited', result: 'rejected', scope: 'socket_event',
            limit: 120, windowMs: 10_000, effect: 'disconnected',
        });
        socket.disconnect(true);
    });
    const playerRooms = roomManager.findRoomsByPlayerId(playerId);
    counters.connectionsAccepted++;
    socket.data.log.info({
        event: 'socket.connected', result: 'success',
        activeRoomCount: playerRooms.length, liveSockets: io.engine.clientsCount,
    });
    socket.emit(SERVER_EVENTS.GAMES_AVAILABLE, Object.keys(gameDispatcher.engines));
    socket.emit(SERVER_EVENTS.ACTIVE_ROOMS_INFO, ctx.viewRoomsForPlayer(playerRooms, playerId));

    registerRoomHandlers(ctx, socket, playerId);
    registerTimeHandlers(ctx, socket, playerId);
    registerGameHandlers(ctx, socket, playerId);
    registerDevHandlers(ctx, socket, playerId);
});

// ─────────────────────────────────────────────────────────────────────────
// Lifecycle: start() / stop()
// Exporting these lets integration tests start and tear down the server
// cleanly (no leaked sweep timer / open sockets between test files).
// ─────────────────────────────────────────────────────────────────────────

let sweepIntervalHandle = null;
let shutdownPromise = null;

/** Start the server and recover game-owned timers before arming restored rooms. */
async function start(port = process.env.PORT || 3000) {
    shutdownPromise = null;
    const startedAt = performance.now();
    validateProductionConfig(process.env);
    await roomManager.initialize();
    await gameDispatcher.initialize();
    roomManager.gameRegistry = GAME_REGISTRY.filter(game => game.enabled && gameDispatcher.getGameEngine(game.id));

    // 恢复上次进程的房间快照（无快照 / 损坏 / 版本不符 → 空启动）。
    // 恢复出的 playing 房间需要重新武装回合计时器：旧 deadline 多半已过期，
    // armTurnTimer 会立即触发一次超时自动操作（掷骰/弃牌等），属预期行为。
    const restored = persistence.load();
    if (restored > 0) {
        for (const room of roomManager.rooms.values()) {
            if (room.status === 'playing') {
                // Migrate saved budgets before expiry consumes the legacy deadline.
                gameDispatcher.refreshTurnDeadline(room.gameType, room.gameState);
                ctx.armTurnTimer(room);
            }
        }
    }

    await new Promise((resolve) => {
        server.listen(port, () => {
            resolve();
        });
    });
    operationalMetrics.start();

    // H5: 周期性扫描，销毁所有玩家都长时间离线的房间。
    // 默认阈值 24h、扫描间隔 1h — 友好对待长会话（朋友局开几个小时是正常）。
    // 测试或本地调试可通过 env var 缩短。
    const threshold = Number(process.env.ROOM_OFFLINE_TIMEOUT_MS) || 24 * 60 * 60 * 1000;
    const interval = Number(process.env.ROOM_SWEEP_INTERVAL_MS) || 60 * 60 * 1000;
    sweepIntervalHandle = setInterval(() => {
        const destroyed = roomManager.sweepInactiveRooms(threshold);
        if (destroyed.length > 0) {
            for (const d of destroyed) {
                ctx.clearTurnTimer(`${d.gameType}:${d.roomId}`);
                logger.info({
                    event: 'room.destroyed', result: 'success',
                    gameType: d.gameType, roomId: d.roomId,
                    reason: 'all_members_offline', offlineThresholdMs: threshold,
                });
            }
            persistence.scheduleSave();   // 快照同步剔除被回收的房间
        }
    }, interval);
    // 守护进程定时器：在 Node 单线程退出时不阻塞进程结束（无活跃句柄即可退出）
    if (sweepIntervalHandle.unref) sweepIntervalHandle.unref();

    // 优雅停机：Ctrl+C / kill 时先把房间快照落盘再退出（覆盖 node index.js
    // 与 start.cjs 两种启动路径；测试环境不注册，避免干扰 vitest 进程管理）。
    if (process.env.NODE_ENV !== 'test') {
        for (const sig of ['SIGINT', 'SIGTERM']) {
            process.once(sig, () => {
                stopOnSignal(sig).finally(() => process.exit(0));
            });
        }
    }

    logger.info({
        event: 'server.started', result: 'success', port: server.address().port,
        games: Object.keys(gameDispatcher.engines).length,
        persistence: persistence.status, logLevel: logger.level,
        durationMs: Math.round(performance.now() - startedAt),
    });

    return server;
}

function stopOnSignal(signal) {
    if (!shutdownPromise) {
        logger.info({ event: 'server.stop_requested', result: 'success', signal });
    }
    return stop(signal);
}

function stop(signal) {
    return shutdownPromise ||= stopOnce(signal);
}

async function stopOnce(signal) {
    const startedAt = performance.now();
    operationalMetrics.stop();
    if (sweepIntervalHandle) {
        clearInterval(sweepIntervalHandle);
        sweepIntervalHandle = null;
    }
    for (const h of ctx.roomTimers.values()) clearTimeout(h);
    ctx.roomTimers.clear();
    connectionLimiter.clear();
    ctx.joinAddressLimiter.clear();
    ctx.joinSessionLimiter.clear();
    ctx.chatSessionLimiter.clear();
    ctx.reactionLimiter.clear();
    await persistence.stop();   // 取消待写任务并把最终状态落盘
    await new Promise((resolve) => io.close(() => resolve()));
    await new Promise((resolve) => {
        if (!server.listening) return resolve();
        server.close(() => resolve());
    });
    logger.info({
        event: 'server.stopped', result: 'success', signal,
        persistence: persistence.status,
        durationMs: Math.round(performance.now() - startedAt),
    });
    logger.flush?.();
}

// 仅在直接 `node index.js` 启动时自启；被 require/import (测试) 时不自启。
// In ESM, the equivalent of `require.main === module` is comparing
// `import.meta.url` with the URL form of the entry script. start.cjs uses
// dynamic import('./index.js'), so this branch evaluates false there too —
// start.cjs handles invoking start() explicitly.
if (import.meta.url === pathToFileURL(process.argv[1]).href) {
    start();
}

export {
    app, server, io, start, stop, stopOnSignal, handleRequestError,
    roomManager, gameDispatcher,
    logger, counters, operationalMetrics,
};
