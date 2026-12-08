import { expect, test, vi } from 'vitest';
import { CLIENT_EVENTS } from '@shared/events';

const harness = vi.hoisted(() => {
    const realEmit = vi.fn();
    const socket = {
        emit: realEmit,
        on: vi.fn(),
    };
    realEmit.mockReturnValue(socket);
    return {
        socket,
        realEmit,
        io: vi.fn(() => socket),
    };
});

test('maintenance emits bypass preview mode without unblocking game actions', async () => {
    const { emitSocketMaintenance, setPreviewMode, socket } = await import('./socket.js');
    harness.realEmit.mockClear();
    setPreviewMode(true);

    socket.emit('GAME_ACTION', { type: 'PASS' });
    emitSocketMaintenance('DEV_DESTROY_ROOM', { gameType: 'catan', roomId: 'AAAA' });

    expect(harness.realEmit).toHaveBeenCalledOnce();
    expect(harness.realEmit).toHaveBeenCalledWith(
        'DEV_DESTROY_ROOM',
        { gameType: 'catan', roomId: 'AAAA' },
    );
    setPreviewMode(false);
});

vi.mock('socket.io-client', () => ({
    io: harness.io,
}));

test('preview emits consume transport modifiers so the next live acknowledgement stays normal', async () => {
    const { setPreviewMode, socket } = await import('./socket.js');
    harness.realEmit.mockClear();
    setPreviewMode(true);
    // Equivalent to timeout(8000).volatile.emit(...) from a game subscription.
    socket.flags = { timeout: 8_000, volatile: true };
    socket.emit(CLIENT_EVENTS.REJOIN_ROOM, { roomId: 'DEV' }, vi.fn());
    expect(harness.realEmit).not.toHaveBeenCalled();
    expect(socket.flags).toEqual({});
    setPreviewMode(false);
    socket.emit(CLIENT_EVENTS.JOIN_OR_CREATE_ROOM, {}, vi.fn());
    expect(harness.realEmit).toHaveBeenCalledOnce();
});

// Vitest clears mock calls before each test, so tests that inspect import-time calls load a fresh module.
test('keeps Socket.IO default transports and disables only auto-connect', async () => {
    vi.resetModules();
    const { SOCKET_ACK_TIMEOUT_MS } = await import('./socket.js');

    expect(harness.io).toHaveBeenCalledWith('', {
        autoConnect: false,
    });
    expect(SOCKET_ACK_TIMEOUT_MS).toBe(8_000);
});

test('reconnect runs the Room request owner once instead of sending a second fire-and-forget request', async () => {
    vi.resetModules();
    const { setLastRoomContext, clearLastRoomContext } = await import('./socket.js');
    const connect = harness.socket.on.mock.calls.find(([event]) => event === 'connect')[1];
    const context = { roomId: 'ABCD', gameId: 'marrakech' };
    const rejoin = vi.fn();
    harness.realEmit.mockClear();
    try {
        setLastRoomContext(context, rejoin);
        connect();
        expect(rejoin).toHaveBeenCalledOnce();
        expect(harness.realEmit).not.toHaveBeenCalled();

        setLastRoomContext(context);
        connect();
        expect(harness.realEmit).toHaveBeenCalledExactlyOnceWith(CLIENT_EVENTS.REJOIN_ROOM, context);
    } finally {
        clearLastRoomContext();
    }
});
