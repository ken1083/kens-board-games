import { it, expect, vi, afterEach } from 'vitest';
import { createHandlerContext } from './context.js';
import { createTimer, addTimerTime, cancelTimer, resetTimer } from '../../../../shared/gameTimer.js';
import { CLIENT_EVENTS, SERVER_EVENTS } from '../../../../shared/events.js';
import { registerGameHandlers } from './gameHandlers.js';
import logger from '../utils/logger.js';

/** Restore real clocks and spies after every isolated scheduler check. */
afterEach(() => { vi.useRealTimers(); vi.restoreAllMocks(); });

/** Build a second, minimal game using only the shared timer contract. */
function fixture(processTimeout = vi.fn()) {
    vi.useFakeTimers();
    vi.setSystemTime(1000);
    const room = { id: 'TIME', gameType: 'test-game', status: 'playing', players: [], gameState: { turnTimer: createTimer(1000, 1000) } };
    const rooms = new Map([['test-game:TIME', room]]);
    const saved = vi.fn();
    const ctx = createHandlerContext({
        io: {}, counters: {}, onRoomsMutated: saved,
        roomManager: {
            /** Look up the currently registered room, including replacement. */
            getRoom(game, id) { return rooms.get(`${game}:${id}`); },
        },
        gameDispatcher: { processTimeout },
    });
    return { room, rooms, ctx, saved, processTimeout };
}

it.each([
    [{ phase: 'END_GAME', winnerId: 'catan-player' }, 'winner_declared'],
    [{ phase: 'ENDED', winnerIds: [] }, 'game_finished'],
])('logs a timeout completion for terminal state %j', (ending, reason) => {
    const info = vi.spyOn(logger, 'info').mockImplementation(() => {});
    const { ctx, room } = fixture((_game, state) => {
        Object.assign(state, ending);
        return { success: true };
    });
    expect(ctx.settleExpiredTimer(room, 2000)).toBe(true);
    const completions = () => info.mock.calls.map(([record]) => record)
        .filter(record => record.event === 'game.completed');
    expect(completions()).toEqual([expect.objectContaining({
        gameType: 'test-game', roomId: 'TIME', reason, completionSource: 'timeout',
    })]);
    expect(ctx.settleExpiredTimer(room, 2000)).toBe(false);
    expect(completions()).toHaveLength(1);
});

/** Normal actions and timeout actions deliver each private line only to its recipient. */
it.each([false, true])('delivers private notifications without public leakage, timeout=%s', timeout => {
    const result = { success: true, chatMessages: ['public steal'], privateMessages: [
        { playerIds: ['thief'], text: 'stole WOOD' },
        { playerIds: ['victim'], text: 'lost WOOD' },
    ] };
    const { room, ctx, saved } = fixture(/** Return game-owned private notifications. */ () => result);
    room.players = ['thief', 'victim', 'other', 'spectator'].map(/** Give every viewer a distinct transport. */
        playerId => ({ playerId, socketId: `${playerId}-socket` }));
    room.gameState.players = ['thief', 'victim', 'other'].map(/** Declare the engine's actual participants. */ id => ({ id }));
    const deliveries = [];
    ctx.io.to = /** Record actual outbound payloads by destination. */ target => ({
        /** Capture a delivery without a networking dependency. */
        emit(event, payload) { deliveries.push({ target, event, payload }); },
    });
    ctx.gameDispatcher.getStateForPlayer = /** Return visibly projected state for each viewer. */
        (_game, _state, viewer) => ({ viewer });
    if (timeout) ctx.settleExpiredTimer(room, 2000);
    else {
        const handlers = {};
        const socket = { id: 'thief-socket', emit: vi.fn(),
            data: { log: { debug: vi.fn(), info: vi.fn(), warn: vi.fn(), error: vi.fn() } },
            /** Capture authenticated game-event registration. */
            on(event, callback) { handlers[event] = callback; },
        };
        ctx.counters.gameActions = { rejected: 0, success: 0 };
        ctx.playerSessions.set('thief', { socketId: socket.id, roomId: room.id, gameType: room.gameType });
        ctx.gameDispatcher.processGameAction = /** Return the same messages through the normal action path. */ () => result;
        ctx.gameDispatcher.refreshTurnDeadline = vi.fn();
        registerGameHandlers(ctx, socket, 'thief');
        handlers[CLIENT_EVENTS.GAME_ACTION]({ type: 'STEAL' });
    }
    const chats = deliveries.filter(/** Separate notifications from projected state. */ entry => entry.event === SERVER_EVENTS.NEW_CHAT_MESSAGE);
    expect(chats.map(/** Assert destination and secrecy together. */ ({ target, payload }) => [target, payload.text, Boolean(payload.isPrivate)]))
        .toEqual([['test-game:TIME', 'public steal', false], ['thief-socket', 'stole WOOD', true], ['victim-socket', 'lost WOOD', true]]);
    expect(deliveries.filter(/** Inspect per-player state independently of private chat. */ entry => entry.event === SERVER_EVENTS.GAME_STATE_UPDATED)
        .map(/** Check each destination receives its own view. */ ({ target, payload }) => [target, payload.viewer]))
        .toEqual(room.players.map(/** Derive only routing identities from the fixture. */ player => [player.socketId, player.playerId]));
    // Chat storage may persist each notification in addition to the projected state.
    expect(saved).toHaveBeenCalled();
    ctx.clearTurnTimer('test-game:TIME');
});

/** Verify exact-boundary settlement and once-only game notification. */
it('settles at the deadline once and persists even without a game hook', () => {
    const { room, ctx, saved, processTimeout } = fixture();
    expect(ctx.settleExpiredTimer(room, 1999)).toBe(false);
    expect(ctx.settleExpiredTimer(room, 2000)).toBe(true);
    expect(ctx.settleExpiredTimer(room, 2001)).toBe(false);
    expect(processTimeout).toHaveBeenCalledOnce();
    expect(saved).toHaveBeenCalledOnce();
    expect(room.gameState.turnTimer.status).toBe('expired');
    expect(ctx.roomTimers.size).toBe(0);
});

/** Verify extension updates scheduler identity and rejects the old callback. */
it('invalidates an old callback after adding time', () => {
    const { room, ctx, processTimeout } = fixture();
    const spy = vi.spyOn(global, 'setTimeout');
    ctx.armTurnTimer(room);
    const oldCallback = spy.mock.calls[0][0];
    addTimerTime(room.gameState.turnTimer, 1000, 1500);
    ctx.armTurnTimer(room);
    oldCallback();
    vi.advanceTimersByTime(1000);
    expect(processTimeout).not.toHaveBeenCalled();
    vi.advanceTimersByTime(1000);
    expect(processTimeout).toHaveBeenCalledOnce();
});

/** Verify deletion and state replacement cannot mutate an obsolete game. */
it('ignores stale callbacks after state replacement or room deletion', () => {
    const { room, rooms, ctx, processTimeout } = fixture();
    const spy = vi.spyOn(global, 'setTimeout');
    ctx.armTurnTimer(room);
    const oldCallback = spy.mock.calls[0][0];
    room.gameState = { turnTimer: createTimer(5000, 1000) };
    oldCallback();
    ctx.armTurnTimer(room);
    rooms.clear();
    vi.advanceTimersByTime(10000);
    expect(processTimeout).not.toHaveBeenCalled();
    expect(ctx.roomTimers.size).toBe(0);
});

/** Revision, timer identity and room identity each protect against obsolete wake-ups. */
it('invalidates callbacks after reset, timer replacement, and room replacement', () => {
    const { room, rooms, ctx, processTimeout } = fixture();
    const spy = vi.spyOn(global, 'setTimeout');
    ctx.armTurnTimer(room);
    const beforeReset = spy.mock.calls.at(-1)[0];
    resetTimer(room.gameState.turnTimer, 5000, 1000);
    ctx.armTurnTimer(room);
    beforeReset();
    const beforeTimerReplacement = spy.mock.calls.at(-1)[0];
    room.gameState.turnTimer = createTimer(5000, 1000);
    beforeTimerReplacement();
    ctx.armTurnTimer(room);
    rooms.set('test-game:TIME', { ...room, gameState: { turnTimer: createTimer(5000, 1000) } });
    vi.advanceTimersByTime(5000);
    expect(processTimeout).not.toHaveBeenCalled();
    expect(ctx.roomTimers.size).toBe(0);
});

/** A legacy hook retaining its old deadline cannot recursively expire forever. */
it('settles a legacy deadline once when a hook makes no progress', () => {
    const { room, ctx, processTimeout } = fixture();
    delete room.gameState.turnTimer;
    room.gameState.turnDeadline = 2000;
    ctx.armTurnTimer(room);
    vi.advanceTimersByTime(1000);
    expect(processTimeout).toHaveBeenCalledOnce();
    expect(room.gameState.turnDeadline).toBeNull();
    expect(ctx.roomTimers.size).toBe(0);
});

/** Verify cancellation and missing/failed handlers never busy-loop. */
it('stops after cancellation, a missing hook, or a failed hook', () => {
    const { room, ctx } = fixture();
    ctx.armTurnTimer(room);
    cancelTimer(room.gameState.turnTimer);
    ctx.armTurnTimer(room);
    expect(ctx.roomTimers.size).toBe(0);
    const missing = fixture();
    missing.ctx.gameDispatcher.processTimeout = undefined;
    missing.ctx.armTurnTimer(missing.room);
    vi.advanceTimersByTime(1000);
    expect(missing.room.gameState.turnTimer.status).toBe('expired');
    expect(missing.ctx.roomTimers.size).toBe(0);
    const failed = fixture(/** Simulate a game refusing its automatic operation. */ () => ({ error: 'invalid move' }));
    failed.ctx.armTurnTimer(failed.room);
    vi.advanceTimersByTime(1000);
    expect(failed.ctx.roomTimers.size).toBe(0);
    expect(failed.saved).toHaveBeenCalled();
    const thrown = fixture(/** Simulate an exception without exposing private details. */ () => { throw new Error('private engine detail'); });
    thrown.ctx.armTurnTimer(thrown.room);
    vi.advanceTimersByTime(1000);
    expect(thrown.ctx.roomTimers.size).toBe(0);
    expect(thrown.saved).toHaveBeenCalled();
});

/** Verify Node's maximum timeout delay does not cause premature expiration. */
it('chunks long delays and rechecks the authoritative clock', () => {
    const { room, ctx, processTimeout } = fixture();
    room.gameState.turnTimer = createTimer(2147484647, 1000);
    const spy = vi.spyOn(global, 'setTimeout');
    ctx.armTurnTimer(room);
    expect(spy.mock.calls[0][1]).toBe(2147483647);
    vi.advanceTimersByTime(2147483647);
    expect(processTimeout).not.toHaveBeenCalled();
    vi.advanceTimersByTime(1000);
    expect(processTimeout).toHaveBeenCalledOnce();
});

/** Reject a late player action before it can affect the next automatic phase. */
it('settles an expired budget before accepting a player action', () => {
    const { room, ctx, processTimeout } = fixture();
    room.gameState.players = [{ id: 'player' }];
    const handlers = {};
    const socket = {
        id: 'player-socket', emit: vi.fn(),
        data: { log: { debug: vi.fn(), info: vi.fn(), warn: vi.fn(), error: vi.fn() } },
        /** Register the named application-event callback for direct delivery. */
        on(event, callback) { handlers[event] = callback; },
    };
    ctx.counters.gameActions = { rejected: 0, success: 0 };
    ctx.playerSessions.set('player', { socketId: socket.id, roomId: room.id, gameType: room.gameType });
    ctx.gameDispatcher.processGameAction = vi.fn();
    ctx.gameDispatcher.refreshTurnDeadline = vi.fn();
    registerGameHandlers(ctx, socket, 'player');
    vi.setSystemTime(2001);
    handlers[CLIENT_EVENTS.GAME_ACTION]({ type: 'MOVE' });
    expect(processTimeout).toHaveBeenCalledOnce();
    expect(ctx.gameDispatcher.processGameAction).not.toHaveBeenCalled();
    expect(socket.emit).toHaveBeenCalledWith(SERVER_EVENTS.GAME_ERROR, '操作计时已结束，请重试', 'action_expired');
});
