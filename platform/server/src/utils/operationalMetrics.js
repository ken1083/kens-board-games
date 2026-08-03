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
