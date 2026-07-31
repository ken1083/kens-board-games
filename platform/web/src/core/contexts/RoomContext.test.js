import { beforeEach, expect, test, vi } from 'vitest';
import { SERVER_EVENTS } from '@shared/events';
import { RoomProvider } from './RoomContext.jsx';

const harness = vi.hoisted(() => ({
    cleanup: null,
    listeners: new Map(),
    order: [],
    setActiveRooms: vi.fn(),
    socket: {
        connected: false,
        on: vi.fn((event, handler) => {
            harness.order.push(`on:${event}`);
            harness.listeners.set(event, handler);
        }),
        off: vi.fn(),
        connect: vi.fn(() => {
            harness.order.push('connect');
            harness.listeners.get(SERVER_EVENTS.ACTIVE_ROOMS_INFO)?.([
                { id: 'ABCD', gameType: 'battle_line' },
            ]);
        }),
    },
}));

vi.mock('react', () => ({
    default: {},
    createContext: vi.fn(() => ({ Provider: 'room-provider' })),
    useContext: vi.fn(),
    useState: vi.fn(() => [[], harness.setActiveRooms]),
    useEffect: vi.fn(effect => { harness.cleanup = effect(); }),
    useCallback: vi.fn(callback => callback),
}));

vi.mock('@hooks/useIdentity', () => ({
    useIdentity: vi.fn(() => 'player-1'),
}));

vi.mock('../services/socket', () => ({
    socket: harness.socket,
}));

beforeEach(() => {
    harness.cleanup = null;
    harness.listeners.clear();
    harness.order.length = 0;
    vi.clearAllMocks();
});

test('subscribes to initial room events before connecting', () => {
    RoomProvider({ children: null });

    expect(harness.order).toEqual([
        `on:${SERVER_EVENTS.ACTIVE_ROOMS_INFO}`,
        `on:${SERVER_EVENTS.ROOM_UPDATED}`,
        'connect',
    ]);
    expect(harness.setActiveRooms).toHaveBeenCalledWith([
        { id: 'ABCD', gameType: 'battle_line' },
    ]);

    harness.cleanup();
    expect(harness.socket.off).toHaveBeenCalledWith(
        SERVER_EVENTS.ACTIVE_ROOMS_INFO,
        harness.listeners.get(SERVER_EVENTS.ACTIVE_ROOMS_INFO),
    );
});
