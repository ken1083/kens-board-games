import { describe, expect, it, vi } from 'vitest';
import { createHandlerContext, createSocketBinder } from './context.js';
import { createOperationalCounters } from '../utils/operationalMetrics.js';

function fakeSocket(id, records) {
    const handlers = {};
    return {
        id,
        data: {
            log: Object.fromEntries(['debug', 'info', 'warn', 'error']
                .map(level => [level, fields => records.push({ level, ...fields })])),
        },
        on: (event, handler) => { handlers[event] = handler; },
        handlers,
    };
}

describe('handler context resource limits', () => {
    it('bounds reaction cooldown state to 500 identities', () => {
        const ctx = createHandlerContext({
            io: {},
            roomManager: {},
            gameDispatcher: {},
        });

        for (let i = 0; i < 500; i++) {
            expect(ctx.reactionLimiter.allow(`player-${i}`)).toBe(true);
        }
        expect(ctx.reactionLimiter.allow('player-overflow')).toBe(false);
    });
});

describe('handler context session outcomes', () => {
    it('logs a takeover only when a live previous socket is notified', () => {
        const records = [];
        const oldSocket = { connected: true, emit: vi.fn() };
        const ctx = createHandlerContext({
            io: { sockets: { sockets: new Map([['old', oldSocket]]) } },
            roomManager: {}, gameDispatcher: {}, counters: createOperationalCounters(),
        });
        ctx.playerSessions.set('player', {
            gameType: 'test', roomId: 'AAAA', socketId: 'old',
        });
        const currentSocket = fakeSocket('new', records);

        ctx.notifyTakeover('player', currentSocket);

        expect(records).toContainEqual(expect.objectContaining({
            event: 'session.takeover', result: 'success', previousSocketId: 'old', socketId: 'new',
        }));
    });

    it('logs the first stale event and counts every stale rejection', () => {
        const records = [];
        const counters = createOperationalCounters();
        const ctx = createHandlerContext({
            io: {}, roomManager: {}, gameDispatcher: {}, counters,
        });
        ctx.playerSessions.set('player', { socketId: 'current' });
        const socket = fakeSocket('stale', records);
        const callback = vi.fn();
        createSocketBinder(ctx, socket, 'player').onWithSession('ACTION', vi.fn());

        socket.handlers.ACTION({}, callback);
        socket.handlers.ACTION({}, callback);

        expect(records.filter(record => record.event === 'socket.event_rejected')).toEqual([
            expect.objectContaining({
                event: 'socket.event_rejected', result: 'rejected', reason: 'stale_socket',
                clientEvent: 'ACTION',
            }),
        ]);
        expect(counters.staleSocketEvents).toBe(2);
        expect(callback).toHaveBeenCalledWith({ success: false, error: '❌ 未连接到房间' });
    });

    it('distinguishes a missing session from a stale socket', () => {
        const records = [];
        const ctx = createHandlerContext({
            io: {}, roomManager: {}, gameDispatcher: {}, counters: createOperationalCounters(),
        });
        const socket = fakeSocket('new', records);
        createSocketBinder(ctx, socket, 'player').onWithSession('ACTION', vi.fn());

        socket.handlers.ACTION({}, vi.fn());

        expect(records).toContainEqual(expect.objectContaining({
            event: 'socket.event_rejected', result: 'rejected', reason: 'missing_session',
        }));
    });

    it('logs an unexpected handler failure through the socket logger', () => {
        const records = [];
        const ctx = createHandlerContext({
            io: {}, roomManager: {}, gameDispatcher: {}, counters: createOperationalCounters(),
        });
        const socket = fakeSocket('socket', records);
        createSocketBinder(ctx, socket, 'player').safeOn('BROKEN', () => {
            throw new Error('boom');
        });

        socket.handlers.BROKEN({}, vi.fn());

        expect(records).toContainEqual(expect.objectContaining({
            event: 'socket.handler_failed', result: 'failed', clientEvent: 'BROKEN',
            err: expect.any(Error),
        }));
    });
});
