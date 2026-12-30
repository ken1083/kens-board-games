import { afterEach, beforeEach, expect, test, vi } from 'vitest';
import { CLIENT_EVENTS, SERVER_EVENTS } from '@shared/events';
import { CATAN_VARIANTS } from '@games/catan/shared/variants.js';
import catanSpec from '@games/catan/gameSpec.json';
import battleLineSpec from '@games/battle-line/gameSpec.json';
vi.mock('../i18n/useCopy.js', async () => {
    const { translate } = await import('../i18n/runtime.js');
    return { useCopy: () => (key, params) => translate(key, 'zh-CN', params) };
});

const harness = vi.hoisted(() => ({
    effectCleanup: [],
    emitCallback: null,
    hookIndex: 0,
    runEffects: true,
    states: [],
    refs: [],
    refIndex: 0,
    gameId: 'marrakech',
    roomId: 'ABCD',
    gameDef: { id: 'marrakech' },
    navigate: vi.fn(),
    showToast: vi.fn(),
    copyText: vi.fn(),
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
    useRef: value => {
        const index = harness.refIndex++;
        if (!(index in harness.refs)) harness.refs[index] = { current: value };
        return harness.refs[index];
    },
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
    useParams: () => ({ gameId: harness.gameId, roomId: harness.roomId }),
}));
vi.mock('@shared/game-registry', () => ({
    getEnabledGames: () => [harness.gameDef],
}));
vi.mock('@hooks/useIdentity', () => ({ useIdentity: () => 'player-1' }));
vi.mock('../core/contexts/LocaleContext.jsx', () => ({ useLocale: () => ({ locale: 'zh-CN' }) }));
vi.mock('../core/contexts/DialogContext', () => ({ useDialog: () => ({ showToast: harness.showToast }) }));
vi.mock('../lib/copyText', () => ({ copyText: harness.copyText }));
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
    harness.refIndex = 0;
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
    harness.refs = [];
    harness.gameId = 'marrakech';
    harness.roomId = 'ABCD';
    harness.gameDef = { id: 'marrakech' };
    harness.subscribeToConnection = null;
    harness.socket.connected = true;
    vi.clearAllMocks();
});
afterEach(() => { vi.unstubAllGlobals(); });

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
    expect(modeLabels).toEqual(expect.arrayContaining(['经典', '战术']));
    findAll(modes, node => node.type === 'select')[1].props.onChange({ target: { value: 'TACTICS' } });
    expect(harness.socket.emit).not.toHaveBeenCalled();
    expect(harness.showToast).toHaveBeenCalledTimes(11);
    expect(harness.showToast.mock.calls).toEqual(Array.from({ length: 11 }, () => [
        { key: 'room:configuration.hostOnlyError' }, 'error',
    ]));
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
    expect(harness.showToast).toHaveBeenLastCalledWith({ key: 'room:configuration.lockedDuringGame' }, 'error');
});

test('losing edit permission displays confirmed slider values instead of pending host previews', () => {
    const hostTree = settingsTree({ hostId: 'player-1' });
    findAll(hostTree, node => node.type === 'input')
        .forEach(node => node.props.onChange({ target: { value: '5' } }));
    const readonlyTree = settingsTree();
    const inputs = findAll(readonlyTree, node => node.type === 'input');
    expect(inputs.map(node => node.props.value)).toEqual([7, 10, 6]);
    expect(inputs[2].props['aria-valuetext']).toBe('无限制');
});

test('persists Room context only after a successful rejoin acknowledgement', () => {
    renderRoom();

    expect(harness.setLastRoomContext).not.toHaveBeenCalled();
    expect(harness.emitCallback).toEqual(expect.any(Function));

    harness.emitCallback(null, { success: true });
    expect(harness.setLastRoomContext).toHaveBeenCalledWith({
        roomId: 'ABCD',
        gameId: 'marrakech',
    }, expect.any(Function));
});

test('shows a reconnect rejection even when the previous Room snapshot is still present', () => {
    const receive = openWaitingRoom();
    harness.emitCallback(null, { success: true });
    const [, rejoin] = harness.setLastRoomContext.mock.calls.at(-1);
    rejoin();
    expect(button(renderRoom(), '开始游戏')).toBeUndefined();

    harness.emitCallback(null, { success: false, code: 'game_unavailable' });
    const [error] = findAll(renderRoom(), node => node.props?.role === 'alert');
    expect(error.props.children).toBe('该游戏暂不可用，请返回大厅选择其他游戏');

    button(renderRoom(), '重试').props.onClick();
    receive(waitingRoom());
    harness.emitCallback(null, { success: true });
    expect(button(renderRoom(), '开始游戏')).toBeDefined();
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

test.each([
    ['ab01', '/marrakech', { replace: true, state: { roomCode: 'AB01' } },
        { key: 'menu:room.codePrefilled', params: { roomCode: 'AB01' } }, 'info'],
    ['AB-1', '/marrakech', { replace: true }, { key: 'room:feedback.roomOrMemberMissing' }, 'error'],
])('a refused room link %s returns to the menu, keeping only a valid code', (roomId, path, options, message, type) => {
    harness.roomId = roomId;
    renderRoom();
    harness.socket.on.mock.calls.find(([event]) => event === SERVER_EVENTS.REJOIN_FAILED)[1]();
    expect(harness.navigate).toHaveBeenCalledExactlyOnceWith(path, options);
    expect(harness.showToast).toHaveBeenCalledExactlyOnceWith(message, type);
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

function waitingRoom({ hostId = 'player-1', offline = false } = {}) {
    return {
        id: 'ABCD', hostId, status: 'lobby', settings: { maxPlayers: 3 },
        players: ['Mira', 'Lee', 'June'].map((name, seatIndex) => ({
            playerId: `player-${seatIndex + 2}`, name, seated: true, seatIndex,
            online: !offline || seatIndex !== 1,
        })).concat({ playerId: 'player-1', name: 'Ken', seated: false, online: true }),
    };
}

function openWaitingRoom(snapshot = waitingRoom()) {
    renderRoom();
    const receive = harness.socket.on.mock.calls.find(([event]) => event === SERVER_EVENTS.ROOM_UPDATED)[1];
    receive(snapshot);
    harness.runEffects = false;
    harness.socket.emit.mockClear();
    return receive;
}

function button(tree, label) {
    return findAll(tree, node => node.type === 'button' && [node.props.children].flat().includes(label))[0];
}

const inviteButton = () => findAll(renderRoom(), node => node.type === 'button'
    && node.props?.['aria-label'] === '复制房间 ABCD 的邀请链接')[0];

test('the header room code copies a link that opens this room and says so', async () => {
    vi.stubGlobal('window', { location: { origin: 'https://games.example' } });
    openWaitingRoom();
    await inviteButton().props.onClick();
    expect(harness.copyText).toHaveBeenCalledExactlyOnceWith('https://games.example/marrakech/ABCD');
    expect(harness.showToast).toHaveBeenCalledExactlyOnceWith({ key: 'room:inviteCopied' }, 'success');
});

test('copy failure stores a translation key so an active notice can follow language changes', async () => {
    vi.stubGlobal('window', { location: { origin: 'https://games.example' } });
    openWaitingRoom();
    harness.copyText.mockRejectedValueOnce(new Error('Clipboard denied'));
    await inviteButton().props.onClick();
    expect(harness.showToast).toHaveBeenCalledExactlyOnceWith({ key: 'common:copyFailed' }, 'error');
});

test('remembers a nickname changed inside the room', () => {
    const setItem = vi.fn();
    vi.stubGlobal('window', { localStorage: { setItem } });
    openWaitingRoom();
    harness.states[1] = true;
    harness.states[2] = ' Mira ';
    button(renderRoom(), '保存').props.onClick();
    expect(setItem).toHaveBeenCalledExactlyOnceWith('boardgames.nickname', 'Mira');
});

test('identifies the unseated host in the own card and spectator list', () => {
    openWaitingRoom();
    const tree = renderRoom();
    expect(findAll(tree, node => node.props?.children === '房主')).toHaveLength(2);
});

test('warns about offline seated members before starting and allows cancellation or confirmation', () => {
    openWaitingRoom(waitingRoom({ offline: true }));
    let tree = renderRoom();
    expect(findAll(tree, node => node.props?.children === '离线')).toHaveLength(1);
    button(tree, '开始游戏').props.onClick();
    expect(harness.socket.emit).not.toHaveBeenCalled();
    tree = renderRoom();
    button(tree, '继续等待').props.onClick();
    expect(harness.socket.emit).not.toHaveBeenCalled();
    button(renderRoom(), '开始游戏').props.onClick();
    button(renderRoom(), '仍然开始').props.onClick();
    expect(harness.socket.emit).toHaveBeenCalledWith(CLIENT_EVENTS.START_GAME, {}, expect.any(Function));
});

test('confirms impacted seats before shrink and only notifies after a server snapshot', () => {
    const receive = openWaitingRoom();
    let tree = renderRoom();
    const rows = findAll(tree, node => node.type?.name === 'SettingRow');
    rows[0].props.editor.props.onChange({ target: { value: '2' } });
    expect(harness.socket.emit).not.toHaveBeenCalled();
    button(renderRoom(), '取消').props.onClick();
    expect(harness.socket.emit).not.toHaveBeenCalled();
    rows[0].props.editor.props.onChange({ target: { value: '2' } });
    button(renderRoom(), '确认修改').props.onClick();
    expect(harness.socket.emit).toHaveBeenCalledWith(CLIENT_EVENTS.CHANGE_SETTINGS, { maxPlayers: 2 });
    expect(findAll(renderRoom(), node => node.props?.['data-room-seat-notice'] !== undefined)).toHaveLength(0);
    const updated = waitingRoom();
    updated.settings.maxPlayers = 2;
    updated.players[2] = { ...updated.players[2], seated: false, seatIndex: null };
    receive(updated);
    tree = renderRoom();
    expect(findAll(tree, node => node.props?.['data-room-seat-notice'] !== undefined)).toHaveLength(1);
});

test('tells an affected player about a lost seat and clears the notice after reseating', () => {
    const original = waitingRoom({ hostId: 'player-2' });
    original.players[2] = { ...original.players[2], seated: false, seatIndex: null };
    original.players[3] = { ...original.players[3], seated: true, seatIndex: 2 };
    const receive = openWaitingRoom(original);
    const updated = structuredClone(original);
    updated.settings.maxPlayers = 2;
    updated.players[3] = { ...updated.players[3], seated: false, seatIndex: null };
    receive(updated);
    expect(findAll(renderRoom(), node => node.props?.['data-room-seat-notice'] !== undefined)).toHaveLength(1);
    updated.players[0] = { ...updated.players[0], seated: false, seatIndex: null };
    updated.players[3] = { ...updated.players[3], seated: true, seatIndex: 0 };
    receive(structuredClone(updated));
    expect(findAll(renderRoom(), node => node.props?.['data-room-seat-notice'] !== undefined)).toHaveLength(0);
});

test('rejects stale shrink and start confirmations after losing host permission', () => {
    const receive = openWaitingRoom(waitingRoom({ offline: true }));
    button(renderRoom(), '开始游戏').props.onClick();
    receive(waitingRoom({ hostId: 'player-2', offline: true }));
    button(renderRoom(), '仍然开始').props.onClick();
    expect(harness.socket.emit).not.toHaveBeenCalled();
    receive(waitingRoom());
    findAll(renderRoom(), node => node.type?.name === 'SettingRow')[0].props.editor.props.onChange({ target: { value: '2' } });
    receive(waitingRoom({ hostId: 'player-2' }));
    button(renderRoom(), '确认修改').props.onClick();
    expect(harness.socket.emit).not.toHaveBeenCalled();
});

test('nickname keyboard ignores composition then submits a normal Enter once', () => {
    openWaitingRoom();
    harness.states[1] = true;
    harness.states[2] = ' 中文名 ';
    const input = () => findAll(renderRoom(), node => node.type === 'input' && node.props.maxLength === 15)[0];
    for (const key of ['Enter', 'Escape']) {
        input().props.onKeyDown({ key, nativeEvent: { isComposing: true } });
        expect(input()).toBeDefined();
        input().props.onKeyDown({ key, nativeEvent: { keyCode: 229 } });
        expect(input()).toBeDefined();
    }
    expect(harness.socket.emit).not.toHaveBeenCalled();
    input().props.onKeyDown({ key: 'Enter', nativeEvent: {} });
    expect(harness.socket.emit).toHaveBeenCalledWith(CLIENT_EVENTS.RENAME, '中文名');
    expect(harness.socket.emit).toHaveBeenCalledTimes(1);
});

test('keeps a seated host shrink result visible through subsequent member updates', () => {
    const original = waitingRoom();
    original.players[0] = { ...original.players[0], seated: false, seatIndex: null };
    original.players[3] = { ...original.players[3], seated: true, seatIndex: 0 };
    const receive = openWaitingRoom(original);
    const updated = structuredClone(original);
    updated.settings.maxPlayers = 2;
    updated.players[2] = { ...updated.players[2], seated: false, seatIndex: null };
    receive(updated);
    expect(findAll(renderRoom(), node => node.props?.['data-room-seat-notice'] !== undefined)).toHaveLength(1);
    const renamed = structuredClone(updated);
    renamed.players[1].name = 'Lee renamed';
    receive(renamed);
    expect(findAll(renderRoom(), node => node.props?.['data-room-seat-notice'] !== undefined)).toHaveLength(1);
});

test('does not confirm an old room action after the route changes', () => {
    openWaitingRoom();
    findAll(renderRoom(), node => node.type?.name === 'SettingRow')[0].props.editor.props.onChange({ target: { value: '2' } });
    harness.roomId = 'EFGH';
    button(renderRoom(), '确认修改').props.onClick();
    expect(harness.socket.emit).not.toHaveBeenCalled();
});
