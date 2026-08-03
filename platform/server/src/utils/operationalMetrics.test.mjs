import { describe, expect, it, vi } from 'vitest';
import { createOperationalCounters, createOperationalMetrics } from './operationalMetrics.js';

function room(gameType, status, online) {
    return { gameType, status, players: online.map(value => ({ online: value })) };
}

describe('operational metrics', () => {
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
});
