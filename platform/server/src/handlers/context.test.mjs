import { describe, expect, it, vi } from 'vitest';
import { createHandlerContext, createSocketBinder } from './context.js';
import { registerDevHandlers } from './devHandlers.js';
import { registerRoomHandlers } from './roomHandlers.js';
import { createOperationalCounters } from '../utils/operationalMetrics.js';
import logger from '../utils/logger.js';
import { CLIENT_EVENTS, SERVER_EVENTS } from '../../../../shared/events.js';
import { GameDispatcher } from '../core/GameDispatcher.js';

function fakeSocket(id, records) {
    const handlers = {};
    return {
        id,
        emit: vi.fn(),
        data: {
            log: Object.fromEntries(['debug', 'info', 'warn', 'error']
                .map(level => [level, fields => records.push({ level, ...fields })])),
        },
        on: (event, handler) => { handlers[event] = handler; },
        handlers,
    };
}

it('omits stale game state outside playing status', () => {
    const dispatcher = new GameDispatcher();
    dispatcher.registerGameEngine('safe', { getStateForPlayer: state => ({ count: state.count }) });
    const room = { id: 'TEST', gameType: 'safe', status: 'lobby', gameState: { secret: 'PRIVATE', count: 3 } };
    const ctx = createHandlerContext({ io: {}, roomManager: {}, gameDispatcher: dispatcher });
    expect(ctx.viewRoomForPlayer(room, 'alice').gameState).toBeNull();
    expect(room.gameState.secret).toBe('PRIVATE');
});

it('answers a failed broadcast projection without sending state or throwing from a timer', () => {
    const emit = vi.fn();
    const dispatcher = new GameDispatcher();
    dispatcher.registerGameEngine('safe', { getStateForPlayer() { throw new Error('PRIVATE'); } });
    const room = { id: 'TEST', gameType: 'safe', status: 'playing',
        players: [{ playerId: 'alice', socketId: 'socket' }], gameState: { secret: 'PRIVATE' } };
    const ctx = createHandlerContext({ io: { to: () => ({ emit }) }, roomManager: {}, gameDispatcher: dispatcher });
    const error = vi.spyOn(logger, 'error').mockImplementation(() => {});
    try {
        expect(() => ctx.emitPerPlayer(room, SERVER_EVENTS.GAME_STATE_UPDATED, view => view.gameState)).not.toThrow();
        expect(emit).toHaveBeenCalledWith(SERVER_EVENTS.GAME_ERROR, '游戏状态暂时无法同步，请稍后重试', 'state_sync_failed');
        expect(emit.mock.calls.some(([event]) => event === SERVER_EVENTS.GAME_STATE_UPDATED)).toBe(false);
        expect(JSON.stringify(emit.mock.calls)).not.toContain('PRIVATE');
    } finally { error.mockRestore(); }
});

it('marks every shared system broadcast as system, including rejoin and restart notices', () => {
    const emit = vi.fn();
    const room = { id: 'TEST', gameType: 'for-sale' };
    const ctx = createHandlerContext({ io: { to: () => ({ emit }) }, roomManager: { getRoom: () => room }, gameDispatcher: {} });
    ctx.sendSystemChat('for-sale:TEST', '重新加入');
    ctx.sendSystemChat('for-sale:TEST', '重开', { systemType: 'restart' });
    expect(emit.mock.calls.map(([, message]) => message)).toEqual([
        expect.objectContaining({ sender: '系统', text: '重新加入', time: expect.any(Number), isSystem: true, seq: 1 }),
        expect.objectContaining({ sender: '系统', text: '重开', time: expect.any(Number), isSystem: true, systemType: 'restart', seq: 2 }),
    ]);
});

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

    it('lets only the current dev host destroy its scenario room', () => {
        const previous = process.env.NODE_ENV;
        const records = [];
        const socket = fakeSocket('host-socket', records);
        const room = {
            id: 'AAAA', gameType: 'catan', hostId: 'host',
            players: [{ playerId: 'host' }, { playerId: 'bot' }],
        };
        const destroyRoom = vi.fn(() => room);
        const clearTurnTimer = vi.fn();
        const notifyRoomsMutated = vi.fn();
        const socketsLeave = vi.fn();
        const ctx = {
            counters: createOperationalCounters(),
            roomManager: {
                getRoom: vi.fn(() => room), destroyRoom,
                findRoomsByPlayerId: vi.fn(() => []),
            },
            gameDispatcher: {}, emitPerPlayer: vi.fn(), armTurnTimer: vi.fn(),
            viewRoomsForPlayer: rooms => rooms,
            playerSessions: new Map([
                ['host', { gameType: 'catan', roomId: 'AAAA', socketId: 'host-socket' }],
                ['bot', { gameType: 'catan', roomId: 'AAAA', socketId: 'bot-socket' }],
            ]),
            clearTurnTimer, notifyRoomsMutated,
            io: { in: vi.fn(() => ({ socketsLeave })) },
        };
        const callback = vi.fn();
        try {
            process.env.NODE_ENV = 'development';
            registerDevHandlers(ctx, socket, 'host');

            socket.handlers[CLIENT_EVENTS.DEV_DESTROY_ROOM]({ gameType: 'catan', roomId: 'AAAA' }, callback);

            expect(destroyRoom).toHaveBeenCalledWith('catan', 'AAAA');
            expect(ctx.playerSessions.size).toBe(0);
            expect(clearTurnTimer).toHaveBeenCalledWith('catan:AAAA');
            expect(socketsLeave).toHaveBeenCalledWith('catan:AAAA');
            expect(notifyRoomsMutated).toHaveBeenCalledOnce();
            expect(socket.emit).toHaveBeenCalledWith(SERVER_EVENTS.ACTIVE_ROOMS_INFO, []);
            expect(callback).toHaveBeenCalledWith({ success: true });
        } finally {
            if (previous === undefined) delete process.env.NODE_ENV;
            else process.env.NODE_ENV = previous;
        }
    });

    it('destroys an aborted old room without deleting the replacement session', () => {
        const previous = process.env.NODE_ENV;
        const socket = fakeSocket('host-socket', []);
        const oldRoom = {
            id: 'OLD1', gameType: 'catan', hostId: 'host',
            players: [{ playerId: 'host' }, { playerId: 'old-bot' }],
        };
        const playerSessions = new Map([
            ['host', { gameType: 'catan', roomId: 'NEW1', socketId: 'host-socket' }],
            ['old-bot', { gameType: 'catan', roomId: 'OLD1', socketId: 'bot-socket' }],
        ]);
        const destroyRoom = vi.fn(() => oldRoom);
        const ctx = {
            counters: createOperationalCounters(), playerSessions,
            roomManager: {
                getRoom: vi.fn((gameType, roomId) => roomId === 'OLD1' ? oldRoom : null),
                destroyRoom,
                findRoomsByPlayerId: vi.fn(() => [{ id: 'NEW1' }]),
            },
            viewRoomsForPlayer: rooms => rooms,
            clearTurnTimer: vi.fn(), notifyRoomsMutated: vi.fn(),
            io: { in: vi.fn(() => ({ socketsLeave: vi.fn() })) },
        };
        try {
            process.env.NODE_ENV = 'development';
            registerDevHandlers(ctx, socket, 'host');

            socket.handlers[CLIENT_EVENTS.DEV_DESTROY_ROOM](
                { gameType: 'catan', roomId: 'OLD1' },
                vi.fn(),
            );

            expect(destroyRoom).toHaveBeenCalledWith('catan', 'OLD1');
            expect(playerSessions.get('host')?.roomId).toBe('NEW1');
            expect(playerSessions.has('old-bot')).toBe(false);
            expect(socket.emit).toHaveBeenCalledWith(
                SERVER_EVENTS.ACTIVE_ROOMS_INFO,
                [{ id: 'NEW1' }],
            );
        } finally {
            if (previous === undefined) delete process.env.NODE_ENV;
            else process.env.NODE_ENV = previous;
        }
    });

    it.each([
        [true, 'destroys'],
        [false, 'keeps'],
    ])('host disconnect: devScenario=%s %s the room', (devScenario) => {
        const room = { id: 'AAAA', gameType: 'catan', hostId: 'host', devScenario,
            players: [{ playerId: 'host' }, { playerId: 'bot' }] };
        const socket = fakeSocket('host-socket', []);
        const ctx = {
            counters: createOperationalCounters(),
            roomManager: {
                getRoom: vi.fn(() => room), destroyRoom: vi.fn(() => room),
                markPlayerOffline: vi.fn(() => room),
            },
            playerSessions: new Map([
                ['host', { gameType: 'catan', roomId: 'AAAA', socketId: 'host-socket' }],
                ['bot', { gameType: 'catan', roomId: 'AAAA', socketId: 'bot-socket' }],
            ]),
            clearTurnTimer: vi.fn(), notifyRoomsMutated: vi.fn(), emitPerPlayer: vi.fn(),
            io: { in: vi.fn(() => ({ socketsLeave: vi.fn() })) },
        };
        registerRoomHandlers(ctx, socket, 'host');

        socket.handlers.disconnect('transport close');

        expect(ctx.roomManager.destroyRoom).toHaveBeenCalledTimes(devScenario ? 1 : 0);
        expect(ctx.roomManager.markPlayerOffline).toHaveBeenCalledTimes(devScenario ? 0 : 1);
        expect(ctx.playerSessions.has('bot')).toBe(!devScenario);
    });

    // The host is seated mid-game, so an ordinary room is only marked offline and waits for them.
    it.each([
        [true, 'host', true],
        [true, 'bot', false],
        [false, 'host', false],
    ])('LEAVE_ROOM: devScenario=%s, %s leaves, room destroyed=%s', (devScenario, leaver, destroyed) => {
        const room = { id: 'AAAA', gameType: 'catan', hostId: 'host', status: 'playing', devScenario,
            players: [{ playerId: 'host' }, { playerId: 'bot' }] };
        const socket = fakeSocket(`${leaver}-socket`, []);
        socket.leave = vi.fn();
        const ctx = {
            counters: createOperationalCounters(),
            roomManager: {
                getRoom: vi.fn(() => room), destroyRoom: vi.fn(() => room),
                leaveRoom: vi.fn(() => ({ destroyed: false, room, markedOffline: true })),
                findRoomsByPlayerId: vi.fn(() => []),
            },
            playerSessions: new Map([
                ['host', { gameType: 'catan', roomId: 'AAAA', socketId: 'host-socket' }],
                ['bot', { gameType: 'catan', roomId: 'AAAA', socketId: 'bot-socket' }],
            ]),
            viewRoomsForPlayer: rooms => rooms,
            clearTurnTimer: vi.fn(), notifyRoomsMutated: vi.fn(), emitPerPlayer: vi.fn(),
            io: { in: vi.fn(() => ({ socketsLeave: vi.fn() })) },
        };
        registerRoomHandlers(ctx, socket, leaver);

        socket.handlers[CLIENT_EVENTS.LEAVE_ROOM]();

        expect(ctx.roomManager.destroyRoom).toHaveBeenCalledTimes(destroyed ? 1 : 0);
        expect(ctx.roomManager.leaveRoom).toHaveBeenCalledTimes(destroyed ? 0 : 1);
        expect(ctx.playerSessions.size).toBe(destroyed ? 0 : 1);
        expect(socket.emit).toHaveBeenCalledWith(SERVER_EVENTS.ACTIVE_ROOMS_INFO, []);
    });

    it('rejects dev-room destruction from a non-host member', () => {
        const previous = process.env.NODE_ENV;
        const socket = fakeSocket('member-socket', []);
        const destroyRoom = vi.fn();
        const callback = vi.fn();
        const ctx = {
            counters: createOperationalCounters(),
            roomManager: {
                getRoom: vi.fn(() => ({ id: 'AAAA', gameType: 'catan', hostId: 'host' })),
                destroyRoom,
            },
            playerSessions: new Map([['member', {
                gameType: 'catan', roomId: 'AAAA', socketId: 'member-socket',
            }]]),
        };
        try {
            process.env.NODE_ENV = 'development';
            registerDevHandlers(ctx, socket, 'member');

            socket.handlers[CLIENT_EVENTS.DEV_DESTROY_ROOM]({ gameType: 'catan', roomId: 'AAAA' }, callback);

            expect(destroyRoom).not.toHaveBeenCalled();
            expect(callback).toHaveBeenCalledWith({ success: false });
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
        expect(callback).toHaveBeenCalledWith({ success: false, code: 'not_connected_to_room', error: '❌ 未连接到房间' });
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
