import { expect, test, vi } from 'vitest';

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

test('keeps Socket.IO default transports and disables only auto-connect', async () => {
    const { SOCKET_ACK_TIMEOUT_MS } = await import('./socket.js');

    expect(harness.io).toHaveBeenCalledWith('', {
        autoConnect: false,
    });
    expect(SOCKET_ACK_TIMEOUT_MS).toBe(8_000);
});
