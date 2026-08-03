import { describe, expect, it, vi } from 'vitest';
import { createHandlerContext, createSocketBinder } from './context.js';
import { registerDevHandlers } from './devHandlers.js';
import { createOperationalCounters } from '../utils/operationalMetrics.js';
import logger from '../utils/logger.js';
import { CLIENT_EVENTS } from '../../../../shared/events.js';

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

describe('development handler boundary', () => {
    it('silently ignores a null seed payload in production', () => {
        const previous = process.env.NODE_ENV;
        const records = [];
        const socket = fakeSocket('socket', records);
        try {
            process.env.NODE_ENV = 'production';
            registerDevHandlers({ counters: createOperationalCounters() }, socket, 'player');

            socket.handlers[CLIENT_EVENTS.DEV_SEED_STATE](null);

            expect(records).toEqual([]);
        } finally {
            if (previous === undefined) delete process.env.NODE_ENV;
            else process.env.NODE_ENV = previous;
        }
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

describe('turn timeout outcomes', () => {
    it('logs a successful timeout and a winner transition without state', async () => {
        vi.useFakeTimers();
        const records = [];
        const info = vi.spyOn(logger, 'info').mockImplementation(fields => records.push(fields));
        const room = {
            id: 'AAAA', gameType: 'catan', status: 'playing', players: [],
            gameState: { turnDeadline: Date.now(), winner: null, privateState: 'TIMEOUT_STATE_SECRET' },
        };
        const ctx = createHandlerContext({
            io: {}, roomManager: {}, counters: createOperationalCounters(),
            gameDispatcher: {
                processTimeout: (_gameType, state) => {
                    state.winner = { id: 'TIMEOUT_WINNER_SECRET' };
                    state.turnDeadline = null;
                    return { success: true };
                },
            },
        });

        try {
            ctx.armTurnTimer(room);
            await vi.runAllTimersAsync();

            expect(records).toEqual(expect.arrayContaining([
                expect.objectContaining({
                    event: 'game.timeout', result: 'success', gameType: 'catan', roomId: 'AAAA',
                    durationMs: expect.any(Number),
                }),
                expect.objectContaining({
                    event: 'game.completed', result: 'success', gameType: 'catan', roomId: 'AAAA',
                    reason: 'winner_declared', completionSource: 'timeout',
                }),
            ]));
            expect(JSON.stringify(records)).not.toContain('TIMEOUT_STATE_SECRET');
            expect(JSON.stringify(records)).not.toContain('TIMEOUT_WINNER_SECRET');
        } finally {
            info.mockRestore();
            vi.useRealTimers();
        }
    });

    it('owns and logs timeout engine exceptions', async () => {
        vi.useFakeTimers();
        const records = [];
        const error = vi.spyOn(logger, 'error').mockImplementation(fields => records.push(fields));
        const room = {
            id: 'AAAA', gameType: 'catan', status: 'playing', players: [],
            gameState: { turnDeadline: Date.now() },
        };
        const ctx = createHandlerContext({
            io: {}, roomManager: {}, counters: createOperationalCounters(),
            gameDispatcher: { processTimeout: () => { throw new Error('timeout boom'); } },
        });

        try {
            ctx.armTurnTimer(room);
            await vi.runAllTimersAsync();

            expect(records).toContainEqual(expect.objectContaining({
                event: 'game.timeout', result: 'failed', reason: 'engine_exception',
                gameType: 'catan', roomId: 'AAAA', err: expect.any(Error),
                durationMs: expect.any(Number),
            }));
        } finally {
            error.mockRestore();
            vi.useRealTimers();
        }
    });
});
