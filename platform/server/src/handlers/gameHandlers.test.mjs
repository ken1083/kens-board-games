import { beforeAll, expect, it, vi } from 'vitest';
import { registerGameHandlers } from './gameHandlers.js';
import { GameDispatcher } from '../core/GameDispatcher.js';
import { createOperationalCounters } from '../utils/operationalMetrics.js';
import { GAME_REGISTRY } from '../../../../shared/game-registry.js';
import { CLIENT_EVENTS, SERVER_EVENTS } from '../../../../shared/events.js';
import { appendChatMessage } from '../core/ChatHistory.js';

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
        chatSessionLimiter: { allow: vi.fn(() => true) },
    };
    ctx.sendChatMessage = (targetRoom, message) => ctx.io.to(`${targetRoom.gameType}:${targetRoom.id}`)
        .emit(SERVER_EVENTS.NEW_CHAT_MESSAGE, appendChatMessage(targetRoom, message));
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
            expect(socket.emit).toHaveBeenCalledWith(SERVER_EVENTS.GAME_ERROR, '❌ 观战者不能执行游戏操作', 'spectator_action');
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
    expect(ctx.sendSystemChat).toHaveBeenCalledWith('for-sale:TEST', '房主重开了游戏。', {
        systemType: 'restart', message: { code: 'restart' },
    });
    expect(ctx.sendSystemChat.mock.invocationCallOrder[0]).toBeLessThan(ctx.emitPerPlayer.mock.invocationCallOrder[0]);
});

it('forwards a For Sale engine rejection code with its legacy text', () => {
    const { room, socket, handlers } = harness('for-sale', 'p0');
    room.gameState.currentPlayerIndex = 0;
    const before = structuredClone(room.gameState);
    handlers[CLIENT_EVENTS.GAME_ACTION]({ type: 'BID', payload: { amount: 0 } });
    expect(socket.emit).toHaveBeenCalledWith(SERVER_EVENTS.GAME_ERROR,
        'Bid must be a positive whole number of Bills', 'for_sale_invalid_bid');
    expect(room.gameState).toEqual(before);
});

it('adds initial public records after the restart separator and once on start', () => {
    const { room, ctx, handlers } = harness('for-sale');
    handlers[CLIENT_EVENTS.RESTART_GAME]();
    expect(ctx.sendSystemChat.mock.calls.map(([, , metadata]) => metadata.message.code))
        .toEqual(['restart', 'forSaleGameStarted', 'forSalePropertiesRevealed']);
    room.status = 'lobby';
    ctx.sendSystemChat.mockClear();
    handlers[CLIENT_EVENTS.START_GAME]({}, () => {});
    expect(ctx.sendSystemChat.mock.calls.map(([, , metadata]) => metadata.message.code))
        .toEqual(['forSaleGameStarted', 'forSalePropertiesRevealed']);
});

it('uses the room member name for a legacy player-reentered event', () => {
    const { ctx, handlers } = harness('for-sale', 'p0');
    handlers[CLIENT_EVENTS.PLAYER_REJOINED]({ playerName: 'Forged name' });
    expect(ctx.sendSystemChat).toHaveBeenCalledExactlyOnceWith('for-sale:TEST', 'Player 0 已重新进入游戏。', {
        message: { code: 'playerReentered', params: { playerName: 'Player 0' } },
    });
});

it.each(['for-sale', 'battle-line'])('takes %s chat identity/color/seat only from the authenticated participant, never from the payload', gameId => {
    const { room, ctx, handlers } = harness(gameId, 'p0');
    const broadcast = vi.fn(); ctx.io.to = () => ({ emit: broadcast });
    handlers[CLIENT_EVENTS.CHAT_MESSAGE]({ text: 'hello', requestId: 'identity', senderId: 'p1', senderColor: 'red', senderSeat: 9, isSystem: true });
    expect(broadcast).toHaveBeenCalledWith(SERVER_EVENTS.NEW_CHAT_MESSAGE, expect.objectContaining({
        sender: 'Player 0', senderId: 'p0', senderColor: Object.values(room.gameState.players)[0].color,
        senderSeat: 0, text: 'hello', time: expect.any(Number),
    }));
});

it('sends the Catan board tone rather than the CSS named color in chat', () => {
    const { ctx, handlers } = harness('catan', 'p0');
    const broadcast = vi.fn(); ctx.io.to = () => ({ emit: broadcast });
    handlers[CLIENT_EVENTS.CHAT_MESSAGE]({ text: 'hello', requestId: 'catan-color' });
    expect(broadcast).toHaveBeenCalledWith(SERVER_EVENTS.NEW_CHAT_MESSAGE,
        expect.objectContaining({ senderColor: 'oklch(0.55 0.20 25)' }));
});

it('acknowledges a complete 100-character message without cutting emoji in half', () => {
    const { ctx, handlers } = harness('for-sale', 'p0');
    const broadcast = vi.fn(); ctx.io.to = () => ({ emit: broadcast });
    const ack = vi.fn();
    const text = '😀'.repeat(100);
    handlers[CLIENT_EVENTS.CHAT_MESSAGE]({ text, requestId: 'send-1' }, ack);
    expect(ack).toHaveBeenCalledWith({ success: true });
    expect(broadcast).toHaveBeenCalledWith(SERVER_EVENTS.NEW_CHAT_MESSAGE, expect.objectContaining({ text }));
});

it.each(['中'.repeat(101), '😀'.repeat(101)])('rejects overlong chat instead of broadcasting truncated content', text => {
    const { ctx, handlers } = harness('for-sale', 'p0');
    const broadcast = vi.fn(); ctx.io.to = () => ({ emit: broadcast });
    const ack = vi.fn();
    handlers[CLIENT_EVENTS.CHAT_MESSAGE]({ text, requestId: 'too-long' }, ack);
    expect(ack).toHaveBeenCalledWith(expect.objectContaining({ success: false, code: 'message_too_long', error: expect.stringContaining('100') }));
    expect(broadcast).not.toHaveBeenCalled();
});

it('answers chat rate limits and stale sessions with a useful failure', () => {
    const { ctx, handlers } = harness('for-sale', 'p0');
    ctx.chatSessionLimiter.allow.mockReturnValue(false);
    const ack = vi.fn();
    handlers[CLIENT_EVENTS.CHAT_MESSAGE]({ text: '保留草稿', requestId: 'limited' }, ack);
    expect(ack).toHaveBeenCalledWith(expect.objectContaining({ success: false, code: 'rate_limited', error: expect.stringContaining('频繁') }));
    ctx.playerSessions.get('p0').socketId = 'replacement';
    ack.mockClear();
    handlers[CLIENT_EVENTS.CHAT_MESSAGE]({ text: '保留草稿', requestId: 'stale' }, ack);
    expect(ack).toHaveBeenCalledWith(expect.objectContaining({ success: false, error: expect.stringContaining('房间') }));
});

it('acknowledges a retry once without rebroadcasting or consuming the rate limit', () => {
    const { ctx, handlers } = harness('for-sale', 'p0');
    const broadcast = vi.fn(); ctx.io.to = () => ({ emit: broadcast });
    const payload = { text: '确认丢失后重试', requestId: 'same-message' };
    const ack = vi.fn();
    handlers[CLIENT_EVENTS.CHAT_MESSAGE](payload, ack);
    ctx.chatSessionLimiter.allow.mockReturnValue(false);
    handlers[CLIENT_EVENTS.CHAT_MESSAGE](payload, ack);
    expect(ack.mock.calls).toEqual([[{ success: true }], [{ success: true }]]);
    expect(broadcast).toHaveBeenCalledOnce();
    expect(ctx.chatSessionLimiter.allow).toHaveBeenCalledOnce();
    const changed = vi.fn();
    handlers[CLIENT_EVENTS.CHAT_MESSAGE]({ ...payload, text: '不同内容' }, changed);
    expect(changed).toHaveBeenCalledWith(expect.objectContaining({ success: false, code: 'request_id_reused' }));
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
