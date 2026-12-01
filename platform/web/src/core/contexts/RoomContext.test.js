import { beforeEach, expect, test, vi } from 'vitest';
import { SERVER_EVENTS } from '@shared/events';
import { RoomProvider } from './RoomContext.jsx';

const harness = vi.hoisted(() => ({
    cleanup: null,
    hookIndex: 0,
    locale: 'zh-CN',
    listeners: new Map(),
    order: [],
    states: [],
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
                { id: 'ABCD', gameType: 'battle-line' },
            ]);
        }),
    },
}));

vi.mock('react', () => ({
    default: {},
    createContext: vi.fn(() => ({ Provider: 'room-provider' })),
    useContext: vi.fn(),
    useState: vi.fn(initial => {
        const index = harness.hookIndex++;
        if (!(index in harness.states)) {
            harness.states[index] = typeof initial === 'function' ? initial() : initial;
        }
        return [harness.states[index], value => {
            const next = typeof value === 'function' ? value(harness.states[index]) : value;
            harness.states[index] = next;
            if (index === 0) harness.setActiveRooms(next);
        }];
    }),
    useEffect: vi.fn(effect => { harness.cleanup = effect(); }),
    useCallback: vi.fn(callback => callback),
}));

vi.mock('@hooks/useIdentity', () => ({
    useIdentity: vi.fn(() => 'player-1'),
}));

vi.mock('../../i18n/useCopy.js', async () => {
    const { translate } = await import('../../i18n/runtime.js');
    return { useCopy: () => key => translate(key, harness.locale) };
});

vi.mock('../services/socket', () => ({
    socket: harness.socket,
}));

beforeEach(() => {
    harness.cleanup = null;
    harness.hookIndex = 0;
    harness.locale = 'zh-CN';
    harness.listeners.clear();
    harness.order.length = 0;
    harness.states = [];
    vi.clearAllMocks();
});

function renderProvider() {
    harness.hookIndex = 0;
    return RoomProvider({ children: null });
}

function findAll(element, predicate, found = []) {
    if (element == null || typeof element !== 'object') return found;
    if (predicate(element)) found.push(element);
    const children = element.props?.children;
    for (const child of Array.isArray(children) ? children : [children]) {
        findAll(child, predicate, found);
    }
    return found;
}

test('subscribes to initial room events before connecting', () => {
    renderProvider();

    expect(harness.order).toEqual([
        `on:${SERVER_EVENTS.ACTIVE_ROOMS_INFO}`,
        `on:${SERVER_EVENTS.ROOM_UPDATED}`,
        `on:${SERVER_EVENTS.GAMES_AVAILABLE}`,
        'on:connect_error',
        'on:connect',
        'connect',
    ]);
    expect(harness.setActiveRooms).toHaveBeenCalledWith([
        { id: 'ABCD', gameType: 'battle-line' },
    ]);

    harness.cleanup();
    expect(harness.socket.off).toHaveBeenCalledWith(
        SERVER_EVENTS.ACTIVE_ROOMS_INFO,
        harness.listeners.get(SERVER_EVENTS.ACTIVE_ROOMS_INFO),
    );
    expect(harness.socket.off).toHaveBeenCalledWith(
        'connect_error',
        harness.listeners.get('connect_error'),
    );
    expect(harness.socket.off).toHaveBeenCalledWith(
        'connect',
        harness.listeners.get('connect'),
    );
});

test('keeps availability pending until the server reports it and clears stale IDs on reconnect', () => {
    let tree = renderProvider();
    const provider = () => findAll(tree, element => element.type === 'room-provider')[0];
    expect(provider().props.value.availableGameIds).toBeNull();
    harness.listeners.get(SERVER_EVENTS.GAMES_AVAILABLE)(['catan']);
    tree = renderProvider();
    expect(provider().props.value.availableGameIds).toEqual(['catan']);
    harness.listeners.get('connect')();
    tree = renderProvider();
    expect(provider().props.value.availableGameIds).toBeNull();
    harness.cleanup();
    expect(harness.socket.off).toHaveBeenCalledWith(SERVER_EVENTS.GAMES_AVAILABLE, expect.any(Function));
});

test('shows socket capacity and clears it after connecting', () => {
    let tree = renderProvider();
    expect(findAll(tree, node => node.props?.role === 'alert')).toHaveLength(0);

    harness.listeners.get('connect_error')({
        context: {
            responseText: JSON.stringify({ code: 4, message: 'server capacity reached' }),
        },
    });
    tree = renderProvider();
    expect(findAll(tree, node => node.props?.role === 'alert')[0].props.children)
        .toBe('服务器当前连接人数已满，请稍后重试。');

    harness.locale = 'en';
    tree = renderProvider();
    expect(findAll(tree, node => node.props?.role === 'alert')[0].props.children)
        .toBe('The server has reached its connection limit. Please try again shortly.');

    harness.listeners.get('connect')();
    tree = renderProvider();
    expect(findAll(tree, node => node.props?.role === 'alert')).toHaveLength(0);
});

test('does not report unrelated connection errors as socket capacity', () => {
    harness.listeners.clear();
    renderProvider();
    harness.listeners.get('connect_error')({
        context: {
            responseText: JSON.stringify({ code: 4, message: 'forbidden origin' }),
        },
    });

    const tree = renderProvider();
    expect(findAll(tree, node => node.props?.role === 'alert')).toHaveLength(0);
});
