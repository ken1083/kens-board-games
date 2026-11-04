import { beforeEach, expect, test, vi } from 'vitest';
import { CLIENT_EVENTS } from '@shared/events';
import { CATAN_VARIANTS } from '@games/catan/shared/variants.js';
import catanSpec from '@games/catan/gameSpec.json';
import battleLineSpec from '@games/battle-line/gameSpec.json';
vi.mock('../i18n/P01Provider.jsx', async () => {
    const { formatP01 } = await import('../i18n/p01.js');
    return { useP01Copy: () => (key, params) => formatP01(key, 'zh-CN', params) };
});

const harness = vi.hoisted(() => ({
    effectCleanup: [],
    emitCallback: null,
    hookIndex: 0,
    runEffects: true,
    states: [],
    gameId: 'marrakech',
    gameDef: { id: 'marrakech' },
    navigate: vi.fn(),
    showToast: vi.fn(),
    setLastRoomContext: vi.fn(),
    subscribeToConnection: null,
    socket: {
        connected: true,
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
    useSyncExternalStore: (subscribe, getSnapshot) => {
        harness.subscribeToConnection = subscribe;
        return getSnapshot();
    },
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
    useParams: () => ({ gameId: harness.gameId, roomId: 'ABCD' }),
}));
vi.mock('@shared/game-registry', () => ({
    getEnabledGames: () => [harness.gameDef],
}));
vi.mock('@hooks/useIdentity', () => ({ useIdentity: () => 'player-1' }));
vi.mock('../core/contexts/DialogContext', () => ({ useDialog: () => ({ showToast: harness.showToast }) }));
vi.mock('../core/contexts/RoomContext', () => ({
    useRoom: () => ({ removeActiveRoom: vi.fn(), updateActiveRoom: vi.fn() }),
}));
vi.mock('../components/SettingsButton.jsx', () => ({ default: () => null }));
vi.mock('lucide-react', () => ({
    Check: () => null, Copy: () => null, Crown: () => null, Eye: () => null,
    HelpCircle: () => null, Home: () => null, LogOut: () => null, Pencil: () => null,
    Play: () => null, Settings2: () => null, UserPlus: () => null, ArrowLeft: () => null,
    WifiOff: () => null,
}));

import Room from './Room.jsx';

function renderRoom() {
    harness.hookIndex = 0;
    return Room();
}

function findAll(element, predicate, found = []) {
    if (element == null || typeof element !== 'object') return found;
    if (Array.isArray(element)) {
        element.forEach(child => findAll(child, predicate, found));
        return found;
    }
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
    harness.gameId = 'marrakech';
    harness.gameDef = { id: 'marrakech' };
    harness.subscribeToConnection = null;
    harness.socket.connected = true;
    vi.clearAllMocks();
});

function settingsTree({ hostId = 'player-2', status = 'lobby', gameId = 'catan' } = {}) {
    harness.gameId = gameId;
    harness.gameDef = {
        ...(gameId === 'catan' ? catanSpec : battleLineSpec),
        variants: gameId === 'catan' ? CATAN_VARIANTS : [],
    };
    harness.states[0] = {
        id: 'ABCD', hostId, status, players: [],
        settings: { maxPlayers: gameId === 'catan' ? 3 : 2, mode: 'CLASSIC', [gameId]: { goalVp: null } },
    };
    harness.runEffects = false;
    const rows = findAll(renderRoom(), node => ['SettingRow', 'VariantRow'].includes(node.type?.name));
    function expand(node) {
        if (Array.isArray(node)) return node.map(expand);
        if (!node?.props) return node;
        if (['SettingRow', 'VariantRow', 'EnumSlider', 'NumberSlider', 'Toggle'].includes(node.type?.name)) {
            return expand(node.type(node.props));
        }
        return { ...node, props: { ...node.props, children: expand(node.props.children) } };
    }
    return expand(rows);
}

test('non-hosts see host controls and choices but changes never alter local values or emit settings', () => {
    const tree = settingsTree();
    expect(findAll(tree, node => node.type === 'details')).toHaveLength(0);
    const selects = findAll(tree, node => node.type === 'select');
    expect(selects).toHaveLength(3);
    expect(selects.every(node => !node.props.disabled)).toBe(true);
    const labels = findAll(tree, node => node.type === 'option').map(node => [node.props.children].flat().join(''));
    expect(labels).toEqual(expect.arrayContaining(['2 人', '3 人', '4 人']));
    expect(labels).toEqual(expect.arrayContaining(CATAN_VARIANTS.find(v => v.key === 'map').options.map(o => o.label)));
    const statesBefore = [...harness.states];
    expect(harness.showToast).not.toHaveBeenCalled();
    selects[0].props.onChange({ target: { value: '4' } });
    selects[1].props.onChange({ target: { value: 'MALAYSIA' } });
    findAll(tree, node => node.type === 'input').forEach(node => node.props.onChange({ target: { value: '5' } }));
    findAll(tree, node => node.props?.role === 'switch' || node.props?.children === '默认')
        .forEach(node => node.props.onClick());
    expect(harness.states).toEqual(statesBefore);
    const modes = settingsTree({ gameId: 'battle-line' });
    const modeLabels = findAll(modes, node => node.type === 'option').map(node => node.props.children);
    expect(modeLabels).toEqual(expect.arrayContaining(['Classic', 'Tactics']));
    findAll(modes, node => node.type === 'select')[1].props.onChange({ target: { value: 'TACTICS' } });
    expect(harness.socket.emit).not.toHaveBeenCalled();
    expect(harness.showToast).toHaveBeenCalledTimes(11);
    expect(harness.showToast.mock.calls.every(call => call[0] === '只有房主能修改房间设定' && call[1] === 'error')).toBe(true);
});

test('hosts still edit lobby settings using the existing socket payloads', () => {
    const tree = settingsTree({ hostId: 'player-1' });
    expect(findAll(tree, node => node.type === 'details')).toHaveLength(0);
    const selects = findAll(tree, node => node.type === 'select');
    selects[0].props.onChange({ target: { value: '4' } });
    selects[1].props.onChange({ target: { value: 'MALAYSIA' } });
    const modes = settingsTree({ hostId: 'player-1', gameId: 'battle-line' });
    findAll(modes, node => node.type === 'select')[1].props.onChange({ target: { value: 'TACTICS' } });
    expect(harness.socket.emit.mock.calls).toEqual([
        [CLIENT_EVENTS.CHANGE_SETTINGS, { maxPlayers: 4 }],
        [CLIENT_EVENTS.CHANGE_SETTINGS, { catan: { map: 'MALAYSIA' } }],
        [CLIENT_EVENTS.CHANGE_SETTINGS, { mode: 'TACTICS' }],
    ]);
    expect(harness.showToast).not.toHaveBeenCalled();
});

test('hosts can only inspect settings after the game starts', () => {
    const tree = settingsTree({ hostId: 'player-1', status: 'playing' });
    expect(findAll(tree, node => node.type === 'select')).toHaveLength(3);
    const statesBefore = [...harness.states];
    findAll(tree, node => node.type === 'select')[0].props.onChange({ target: { value: '4' } });
    findAll(tree, node => node.type === 'input').forEach(node => node.props.onChange({ target: { value: '5' } }));
    findAll(tree, node => node.props?.role === 'switch' || node.props?.children === '默认')
        .forEach(node => node.props.onClick());
    expect(harness.states).toEqual(statesBefore);
    expect(harness.socket.emit).not.toHaveBeenCalled();
    expect(harness.showToast).toHaveBeenCalledTimes(9);
    expect(harness.showToast).toHaveBeenLastCalledWith('游戏进行中不能修改房间设定', 'error');
});

test('losing edit permission displays confirmed slider values instead of pending host previews', () => {
    const hostTree = settingsTree({ hostId: 'player-1' });
    findAll(hostTree, node => node.type === 'input')
        .forEach(node => node.props.onChange({ target: { value: '5' } }));
    const readonlyTree = settingsTree();
    expect(findAll(readonlyTree, node => node.type === 'input').map(node => node.props.value)).toEqual([7, 10, 6]);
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

test('shows a server refusal instead of leaving the old room link loading forever', () => {
    renderRoom();
    const error = '该游戏暂不可用，请返回大厅选择其他游戏';
    harness.emitCallback(null, { success: false, error });
    harness.runEffects = false;
    const tree = renderRoom();
    expect(findAll(tree, node => node.props?.role === 'alert')).toHaveLength(1);
    expect(findAll(tree, node => node.type === 'p' && node.props.children === error)).toHaveLength(1);
    expect(harness.setLastRoomContext).not.toHaveBeenCalled();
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

test('shows one persistent connection reminder when an open Room disconnects', () => {
    harness.states[0] = {
        id: 'ABCD', hostId: 'player-1', status: 'lobby', players: [],
        settings: { maxPlayers: 2, mode: 'CLASSIC' },
    };
    harness.runEffects = false;
    const reminders = tree => findAll(tree, node => node.props?.['data-room-connection-status'] !== undefined);
    expect(reminders(renderRoom())).toHaveLength(0);

    harness.socket.connected = false;
    const disconnected = reminders(renderRoom());
    expect(disconnected).toHaveLength(1);
    expect(findAll(disconnected, node => node.props?.children === '连接已断开，正在重连…')).toHaveLength(1);

    harness.socket.connected = true;
    expect(reminders(renderRoom())).toHaveLength(0);
});

test('uses matching connection listeners and removes only its own callbacks', () => {
    harness.runEffects = false;
    renderRoom();
    const notify = vi.fn();
    const unsubscribe = harness.subscribeToConnection(notify);
    expect(harness.socket.on).toHaveBeenCalledWith('connect', notify);
    expect(harness.socket.on).toHaveBeenCalledWith('disconnect', notify);
    unsubscribe();
    expect(harness.socket.off.mock.calls).toEqual([
        ['connect', notify], ['disconnect', notify],
    ]);
});
