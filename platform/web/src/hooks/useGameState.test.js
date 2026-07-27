import { beforeEach, expect, test, vi } from 'vitest';
import { SERVER_EVENTS } from '@shared/events';
import { useGameState } from './useGameState.js';

const harness = vi.hoisted(() => ({
    cleanup: null,
    listeners: new Map(),
    socket: {
        connected: true,
        emit: vi.fn(),
        off: vi.fn(),
        on: vi.fn((event, handler) => harness.listeners.set(event, handler)),
    },
}));

vi.mock('react', () => ({
    useEffect: vi.fn(effect => { harness.cleanup = effect(); }),
    useRef: vi.fn(value => ({ current: value })),
    useState: vi.fn(initial => [typeof initial === 'function' ? initial() : initial, vi.fn()]),
}));

vi.mock('@services/socket', () => ({
    clearLastRoomContext: vi.fn(),
    setLastRoomContext: vi.fn(),
    socket: harness.socket,
}));

beforeEach(() => {
    harness.cleanup = null;
    harness.listeners.clear();
    vi.clearAllMocks();
});

test('REJOIN_FAILED returns an active game to its room and cleans up', () => {
    const onBackToLobby = vi.fn();
    const onBackToRoom = vi.fn();

    useGameState({
        roomId: 'ABCD',
        gameId: 'marrakech',
        initialGameState: {},
        onBackToLobby,
        onBackToRoom,
    });

    const handler = harness.listeners.get(SERVER_EVENTS.REJOIN_FAILED);
    expect(handler).toEqual(expect.any(Function));

    handler();
    expect(onBackToRoom).toHaveBeenCalledOnce();
    expect(onBackToLobby).not.toHaveBeenCalled();

    harness.cleanup();
    expect(harness.socket.off).toHaveBeenCalledWith(SERVER_EVENTS.REJOIN_FAILED, handler);
});
