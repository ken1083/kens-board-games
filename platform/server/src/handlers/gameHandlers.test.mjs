import { beforeAll, expect, it, vi } from 'vitest';
import { registerGameHandlers } from './gameHandlers.js';
import { GameDispatcher } from '../core/GameDispatcher.js';
import { createOperationalCounters } from '../utils/operationalMetrics.js';
import { GAME_REGISTRY } from '../../../../shared/game-registry.js';
import { CLIENT_EVENTS, SERVER_EVENTS } from '../../../../shared/events.js';

const dispatcher = new GameDispatcher();
beforeAll(() => dispatcher.initialize());

function harness(gameId, viewerId = 'spectator') {
    const def = GAME_REGISTRY.find(game => game.id === gameId);
    const count = def.gamePlay.minPlayers;
    const players = Array.from({ length: count }, (_, i) => ({
        playerId: `p${i}`, name: `Player ${i}`, seated: true, seatIndex: i,
    }));
    const room = { id: 'TEST', gameType: gameId, status: 'playing', hostId: 'spectator',
        players: [...players, { playerId: 'spectator', seated: false }],
        settings: { maxPlayers: count },
    };
    room.gameState = dispatcher.initializeGame(gameId, players, room);
    const handlers = {};
    const socket = { id: 'socket', emit: vi.fn(), on: (event, fn) => { handlers[event] = fn; },
        data: { log: Object.fromEntries(['info', 'debug', 'warn', 'error'].map(level => [level, vi.fn()])) },
    };
    const ctx = {
        io: { to: () => ({ emit: vi.fn() }) },
        roomManager: { getRoom: () => room, getSeatedPlayers: () => players },
        gameDispatcher: dispatcher,
        playerSessions: new Map([[viewerId, { gameType: gameId, roomId: 'TEST', socketId: 'socket' }]]),
        counters: createOperationalCounters(),
        emitPerPlayer: vi.fn(), sendSystemChat: vi.fn(), clearTurnTimer: vi.fn(), armTurnTimer: vi.fn(),
        settleExpiredTimer: vi.fn(() => false), sendPrivateSystemMessages: vi.fn(),
    };
    registerGameHandlers(ctx, socket, viewerId);
    return { room, socket, ctx, handlers };
}

it.each(GAME_REGISTRY.filter(game => game.enabled).map(game => game.id))(
    '%s rejects an unseated host game action before dispatch, without changing state', gameId => {
        const { room, socket, ctx, handlers } = harness(gameId);
        const before = structuredClone(room.gameState);
        const dispatch = vi.spyOn(dispatcher, 'processGameAction');
        try {
            handlers[CLIENT_EVENTS.GAME_ACTION]({ type: 'BID', payload: { amount: 1 }, playerId: 'p0' });
            expect(socket.emit).toHaveBeenCalledWith(SERVER_EVENTS.GAME_ERROR, '❌ 观战者不能执行游戏操作');
            expect(dispatch).not.toHaveBeenCalled();
            expect(ctx.settleExpiredTimer).not.toHaveBeenCalled();
            expect(room.gameState).toEqual(before);
            expect(ctx.counters.gameActions.rejected).toBe(1);
        } finally { dispatch.mockRestore(); }
    },
);

it('still lets an unseated host restart a game with the seated players', () => {
    const { room, ctx, handlers } = harness('for-sale');
    handlers[CLIENT_EVENTS.RESTART_GAME]();
    expect(room.gameState.players.map(player => player.id)).toEqual(['p0', 'p1', 'p2']);
    expect(ctx.emitPerPlayer).toHaveBeenCalledWith(room, SERVER_EVENTS.GAME_STARTED, expect.any(Function));
});

it('accepts an actual participant bid and broadcasts its resulting state', () => {
    const { room, ctx, socket, handlers } = harness('for-sale', 'p0');
    room.gameState.currentPlayerIndex = 0;
    handlers[CLIENT_EVENTS.GAME_ACTION]({ type: 'BID', payload: { amount: 1 } });
    expect(socket.emit).not.toHaveBeenCalled();
    expect(room.gameState.players[0].bid).toBe(1);
    expect(ctx.settleExpiredTimer).toHaveBeenCalledWith(room, expect.any(Number));
    expect(ctx.emitPerPlayer).toHaveBeenCalledWith(room, SERVER_EVENTS.GAME_STATE_UPDATED, expect.any(Function));
});
