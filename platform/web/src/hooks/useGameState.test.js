import { beforeEach, expect, test, vi } from 'vitest';
import { CLIENT_EVENTS, SERVER_EVENTS } from '@shared/events';
import { useGameState } from './useGameState.js';

const harness = vi.hoisted(() => ({
    cleanup: null,
    listeners: new Map(),
    timeoutError: null,
    setErrorMsg: vi.fn(),
    socket: {
        connected: false,
        connect: vi.fn(),
        timeout: vi.fn(() => harness.socket),
        emit: vi.fn((event, _payload, callback) => {
            if (event === CLIENT_EVENTS.REJOIN_ROOM && typeof callback === 'function') {
                callback(harness.timeoutError, { success: true });
            }
        }),
        off: vi.fn(),
        on: vi.fn((event, handler) => harness.listeners.set(event, handler)),
    },
}));

vi.mock('react', () => ({
    useEffect: vi.fn(effect => { harness.cleanup = effect(); }),
    useRef: vi.fn(value => ({ current: value })),
    useState: vi.fn(initial => [
        typeof initial === 'function' ? initial() : initial,
        initial === '' ? harness.setErrorMsg : vi.fn(),
    ]),
}));

vi.mock('@services/socket', () => ({
    clearLastRoomContext: vi.fn(),
    setLastRoomContext: vi.fn(),
    SOCKET_ACK_TIMEOUT_MS: 8_000,
    socket: harness.socket,
}));

beforeEach(() => {
    harness.cleanup = null;
    harness.listeners.clear();
    harness.timeoutError = null;
    vi.clearAllMocks();
});

test('subscribes before the provider connects and sends a bounded rejoin', () => {
    const onBackToLobby = vi.fn();
    const onBackToRoom = vi.fn();

    useGameState({
        roomId: 'ABCD',
        gameId: 'marrakech',
        initialGameState: {},
        onBackToLobby,
        onBackToRoom,
    });

    expect(harness.socket.connect).not.toHaveBeenCalled();
    expect(harness.socket.timeout).toHaveBeenCalledWith(8_000);
    expect(harness.socket.emit).toHaveBeenCalledWith(
        CLIENT_EVENTS.REJOIN_ROOM,
        { roomId: 'ABCD', gameId: 'marrakech' },
        expect.any(Function),
    );

    const handler = harness.listeners.get(SERVER_EVENTS.REJOIN_FAILED);
    expect(handler).toEqual(expect.any(Function));
    handler();
    expect(onBackToRoom).toHaveBeenCalledOnce();
    expect(onBackToLobby).not.toHaveBeenCalled();

    harness.cleanup();
    expect(harness.socket.off).toHaveBeenCalledWith(SERVER_EVENTS.REJOIN_FAILED, handler);
});

test('shows an error when initial rejoin acknowledgement times out', () => {
    harness.timeoutError = new Error('operation has timed out');

    useGameState({
        roomId: 'ABCD',
        gameId: 'marrakech',
        initialGameState: {},
        onBackToLobby: vi.fn(),
        onBackToRoom: vi.fn(),
    });

    expect(harness.setErrorMsg).toHaveBeenCalledWith(
        '连接服务器超时，请检查网络后重试',
    );
});
