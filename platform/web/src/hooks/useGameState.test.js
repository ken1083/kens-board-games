import { beforeEach, expect, test, vi } from 'vitest';
import { CLIENT_EVENTS, SERVER_EVENTS } from '@shared/events';
import { useGameState } from './useGameState.js';

const harness = vi.hoisted(() => ({
    cleanup: null,
    emitCallback: null,
    lastRoomContext: null,
    listeners: new Map(),
    setErrorMsg: vi.fn(),
    socket: {
        connected: false,
        connect: vi.fn(() => {
            harness.socket.connected = true;
            if (harness.lastRoomContext) {
                harness.socket.emit(CLIENT_EVENTS.REJOIN_ROOM, harness.lastRoomContext);
            }
        }),
        timeout: vi.fn(() => harness.socket),
        emit: vi.fn((event, _payload, callback) => {
            if (event === CLIENT_EVENTS.REJOIN_ROOM && typeof callback === 'function') {
                harness.emitCallback = callback;
            }
        }),
        off: vi.fn(),
        on: vi.fn((event, handler) => harness.listeners.set(event, handler)),
    },
}));

vi.mock('react', () => ({
    default: {},
    createContext: vi.fn(() => ({ Provider: 'room-provider' })),
    useCallback: vi.fn(callback => callback),
    useContext: vi.fn(),
    useEffect: vi.fn(effect => { harness.cleanup = effect(); }),
    useEffectEvent: vi.fn(callback => callback),
    useRef: vi.fn(value => ({ current: value })),
    useState: vi.fn(initial => [
        typeof initial === 'function' ? initial() : initial,
        initial === '' ? harness.setErrorMsg : vi.fn(),
    ]),
}));

vi.mock('@services/socket', () => ({
    clearLastRoomContext: vi.fn(() => { harness.lastRoomContext = null; }),
    setLastRoomContext: vi.fn(context => { harness.lastRoomContext = context; }),
    SOCKET_ACK_TIMEOUT_MS: 8_000,
    socket: harness.socket,
}));

vi.mock('../core/services/socket', () => ({
    clearLastRoomContext: vi.fn(() => { harness.lastRoomContext = null; }),
    setLastRoomContext: vi.fn(context => { harness.lastRoomContext = context; }),
    SOCKET_ACK_TIMEOUT_MS: 8_000,
    socket: harness.socket,
}));

vi.mock('@hooks/useIdentity', () => ({ useIdentity: () => 'player-1' }));

import { RoomProvider } from '../core/contexts/RoomContext.jsx';

beforeEach(() => {
    harness.cleanup = null;
    harness.emitCallback = null;
    harness.lastRoomContext = null;
    harness.listeners.clear();
    harness.socket.connected = false;
    vi.clearAllMocks();
});

test('saves game room context only after a successful initial rejoin acknowledgement', () => {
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
    expect(harness.socket.connect).not.toHaveBeenCalled();
    expect(harness.emitCallback).toEqual(expect.any(Function));
    expect(harness.lastRoomContext).toBeNull();

    harness.emitCallback(null, { success: true });
    expect(harness.lastRoomContext).toEqual({ roomId: 'ABCD', gameId: 'marrakech' });

    const handler = harness.listeners.get(SERVER_EVENTS.REJOIN_FAILED);
    expect(handler).toEqual(expect.any(Function));
    handler();
    expect(onBackToRoom).toHaveBeenCalledOnce();
    expect(onBackToLobby).not.toHaveBeenCalled();

    harness.cleanup();
    expect(harness.socket.off).toHaveBeenCalledWith(SERVER_EVENTS.REJOIN_FAILED, handler);
});

test('live dev routes rejoin the room identified by their initial game state', () => {
    useGameState({
        gameId: 'catan',
        initialGameState: { roomId: 'abcd' },
        onBackToLobby: vi.fn(),
    });

    expect(harness.socket.emit).toHaveBeenCalledWith(
        CLIENT_EVENTS.REJOIN_ROOM,
        { roomId: 'ABCD', gameId: 'catan' },
        expect.any(Function),
    );
});

test('shows an error when initial rejoin acknowledgement times out', () => {
    useGameState({
        roomId: 'ABCD',
        gameId: 'marrakech',
        initialGameState: {},
        onBackToLobby: vi.fn(),
        onBackToRoom: vi.fn(),
    });

    harness.emitCallback(new Error('operation has timed out'));

    expect(harness.setErrorMsg).toHaveBeenCalledWith(
        '连接服务器超时，请检查网络后重试',
    );
    expect(harness.lastRoomContext).toBeNull();
});

test('does not save game room context when the initial rejoin acknowledgement fails', () => {
    useGameState({
        roomId: 'ABCD',
        gameId: 'marrakech',
        initialGameState: {},
        onBackToLobby: vi.fn(),
        onBackToRoom: vi.fn(),
    });

    harness.emitCallback(null, { success: false });

    expect(harness.lastRoomContext).toBeNull();
});

test('ignores a successful initial rejoin acknowledgement after unmount', () => {
    useGameState({
        roomId: 'ABCD',
        gameId: 'marrakech',
        initialGameState: {},
        onBackToLobby: vi.fn(),
        onBackToRoom: vi.fn(),
    });

    harness.cleanup();
    harness.emitCallback(null, { success: true });

    expect(harness.lastRoomContext).toBeNull();
});

test('ignores a timed-out initial rejoin acknowledgement after unmount', () => {
    useGameState({
        roomId: 'ABCD',
        gameId: 'marrakech',
        initialGameState: {},
        onBackToLobby: vi.fn(),
        onBackToRoom: vi.fn(),
    });

    harness.cleanup();
    harness.emitCallback(new Error('operation has timed out'));

    expect(harness.setErrorMsg).not.toHaveBeenCalled();
});

test('a disconnected game route under RoomProvider emits exactly one initial rejoin', () => {
    useGameState({
        roomId: 'ABCD',
        gameId: 'marrakech',
        initialGameState: {},
        onBackToLobby: vi.fn(),
        onBackToRoom: vi.fn(),
    });

    RoomProvider({ children: null });

    expect(harness.socket.connect).toHaveBeenCalledOnce();
    expect(harness.socket.emit).toHaveBeenCalledTimes(1);
    expect(harness.socket.emit).toHaveBeenCalledWith(
        CLIENT_EVENTS.REJOIN_ROOM,
        { roomId: 'ABCD', gameId: 'marrakech' },
        expect.any(Function),
    );
});
