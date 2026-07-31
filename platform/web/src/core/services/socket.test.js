import { expect, test, vi } from 'vitest';

const harness = vi.hoisted(() => {
    const socket = {
        emit: vi.fn(),
        on: vi.fn(),
    };
    socket.emit.mockReturnValue(socket);
    return {
        socket,
        io: vi.fn(() => socket),
    };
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
