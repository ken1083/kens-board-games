import { beforeEach, expect, test, vi } from 'vitest';
import { CLIENT_EVENTS } from '@shared/events';

const harness = vi.hoisted(() => ({
    effectCleanup: [],
    emitCallback: null,
    hookIndex: 0,
    runEffects: true,
    states: [],
    navigate: vi.fn(),
    setLastRoomContext: vi.fn(),
    socket: {
        emit: vi.fn((event, _payload, callback) => {
            if (event === CLIENT_EVENTS.REJOIN_ROOM) harness.emitCallback = callback;
        }),
        off: vi.fn(),
        on: vi.fn(),
        timeout: vi.fn(() => harness.socket),
    },
}));

vi.mock('react', () => ({
    useCallback: callback => callback,
    useEffect: effect => {
        if (harness.runEffects) harness.effectCleanup.push(effect());
    },
    useMemo: callback => callback(),
    useRef: value => ({ current: value }),
    useState: initial => {
        const index = harness.hookIndex++;
        if (!(index in harness.states)) {
            harness.states[index] = typeof initial === 'function' ? initial() : initial;
        }
        return [harness.states[index], value => {
            harness.states[index] = typeof value === 'function'
                ? value(harness.states[index])
                : value;
        }];
    },
}));

vi.mock('../core/services/socket', () => ({
    SOCKET_ACK_TIMEOUT_MS: 8_000,
    clearLastRoomContext: vi.fn(),
    setLastRoomContext: harness.setLastRoomContext,
    socket: harness.socket,
}));
vi.mock('react-router', () => ({
    useNavigate: () => harness.navigate,
    useParams: () => ({ gameId: 'marrakech', roomId: 'ABCD' }),
}));
vi.mock('@shared/game-registry', () => ({
    getEnabledGames: () => [{ id: 'marrakech' }],
}));
vi.mock('@hooks/useIdentity', () => ({ useIdentity: () => 'player-1' }));
vi.mock('../core/contexts/DialogContext', () => ({ useDialog: () => ({ showToast: vi.fn() }) }));
vi.mock('../core/contexts/RoomContext', () => ({
    useRoom: () => ({ removeActiveRoom: vi.fn(), updateActiveRoom: vi.fn() }),
}));
vi.mock('../components/ThemeToggle', () => ({ default: () => null }));
vi.mock('lucide-react', () => ({
    Check: () => null, Copy: () => null, Crown: () => null, Eye: () => null,
    HelpCircle: () => null, Home: () => null, LogOut: () => null, Pencil: () => null,
    Play: () => null, Settings2: () => null, UserPlus: () => null, ArrowLeft: () => null,
}));

import Room from './Room.jsx';

function renderRoom() {
    harness.hookIndex = 0;
    return Room();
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

beforeEach(() => {
    harness.effectCleanup = [];
    harness.emitCallback = null;
    harness.hookIndex = 0;
    harness.runEffects = true;
    harness.states = [];
    vi.clearAllMocks();
});

test('persists Room context only after a successful rejoin acknowledgement', () => {
    renderRoom();

    expect(harness.setLastRoomContext).not.toHaveBeenCalled();
    expect(harness.emitCallback).toEqual(expect.any(Function));

    harness.emitCallback(null, { success: true });
    expect(harness.setLastRoomContext).toHaveBeenCalledWith({
        roomId: 'ABCD',
        gameId: 'marrakech',
    });
});

test('shows Room timeout recovery controls that retry or go back', () => {
    renderRoom();
    harness.emitCallback(new Error('operation has timed out'));
    harness.runEffects = false;
    let tree = renderRoom();

    expect(findAll(tree, node => node.props?.role === 'alert')).toHaveLength(1);
    findAll(tree, node => node.type === 'button' && node.props.children === '重试')[0]
        .props.onClick();
    expect(harness.socket.emit).toHaveBeenCalledTimes(2);

    harness.emitCallback(new Error('operation has timed out'));
    tree = renderRoom();
    findAll(tree, node => node.type === 'button' && node.props.children === '返回游戏菜单')[0]
        .props.onClick();
    expect(harness.navigate).toHaveBeenCalledWith('/marrakech');
});
