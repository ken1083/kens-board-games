import { afterEach, beforeEach, expect, test, vi } from 'vitest';
vi.mock('../../i18n/useCopy.js', async () => {
    const { translate } = await import('../../i18n/runtime.js');
    return { useCopy: () => (key, params) => translate(key, 'zh-CN', params) };
});

const harness = vi.hoisted(() => ({ confirm: vi.fn(async () => true), showToast: vi.fn(), copyText: vi.fn(), mode: null, members: null, roomTab: false, setOpen: vi.fn(), effects: [] }));

vi.mock('react', async importOriginal => ({
    ...await importOriginal(),
    useContext: () => ({ mode: harness.mode, members: harness.members, viewerId: 'viewer' }),
    useState: () => [harness.roomTab, harness.setOpen],
    useEffect: callback => { harness.effects.push(callback); },
}));

beforeEach(() => { harness.mode = null; harness.members = null; harness.roomTab = false; harness.setOpen.mockClear(); harness.showToast.mockClear(); harness.copyText.mockReset(); harness.effects = []; });
afterEach(() => vi.unstubAllGlobals());

vi.mock('@core/contexts/DialogContext', () => ({
    useDialog: () => ({ confirm: harness.confirm, showToast: harness.showToast }),
}));
vi.mock('../../lib/copyText', () => ({ copyText: harness.copyText }));
vi.mock('../SettingsPanel.jsx', () => ({ default: function SettingsPanel() { return null; } }));
vi.mock('../../core/contexts/LocaleContext.jsx', () => ({ useLocale: () => ({ locale: 'zh-CN' }) }));
vi.mock('lucide-react', () => ({
    Check: () => null,
    Copy: () => null,
    Home: () => null,
    MessageSquare: () => null,
    MoreVertical: () => null,
    RotateCcw: () => null,
    Users: () => null,
    Keyboard: () => null,
    XCircle: () => null,
    Eye: () => null,
    X: () => null,
    Settings: () => null,
}));

import { GameTopNav } from './GameTopNav.jsx';
import { getEnabledGames } from '@shared/game-registry';

test('More room-code copy failure stores the same language-independent error descriptor', async () => {
    const tree = GameTopNav({ roomId: 'ABCD' });
    const component = findAll(tree, node => node.type?.name === 'RoomCodeButton')[0];
    harness.copyText.mockRejectedValueOnce(new Error('Clipboard denied'));
    const popover = {};
    await component.type(component.props).props.onClick({ currentTarget: { closest: () => popover } });
    expect(harness.copyText).toHaveBeenCalledWith('ABCD', popover);
    expect(harness.showToast).toHaveBeenCalledWith({ key: 'common:copyFailed' }, 'error');
});

function roomShortcut() {
    const doc = { addEventListener: vi.fn(), removeEventListener: vi.fn(), querySelectorAll: vi.fn(() => []), activeElement: null };
    vi.stubGlobal('document', doc);
    GameTopNav({});
    const cleanup = harness.effects.at(-1)?.();
    return { doc, cleanup, press: overrides => {
        const event = { key: 'o', preventDefault: vi.fn(), ...overrides };
        doc.addEventListener.mock.calls[0]?.[1](event);
        return event;
    } };
}

test('O opens members without changing P, and removes the exact listener on cleanup', () => {
    const { doc, press, cleanup } = roomShortcut();
    const event = press();
    expect(event.preventDefault).toHaveBeenCalledOnce();
    expect(harness.setOpen).toHaveBeenCalledWith('members');
    harness.setOpen.mockClear();
    press({ key: 'p' });
    expect(harness.setOpen).not.toHaveBeenCalled();
    cleanup();
    expect(doc.removeEventListener).toHaveBeenCalledWith('keydown', doc.addEventListener.mock.calls[0][1]);
});

test.each(['repeat', 'isComposing', 'defaultPrevented', 'ctrlKey', 'altKey', 'metaKey', 'shiftKey'])('O ignores %s', flag => {
    const { press } = roomShortcut();
    expect(press({ [flag]: true }).preventDefault).not.toHaveBeenCalled();
    expect(harness.setOpen).not.toHaveBeenCalled();
});

test('O ignores editable focus/targets, IME fallback and visible overlays, but not hidden overlays', () => {
    const { doc, press } = roomShortcut();
    const editable = { closest: () => ({}) };
    press({ target: editable });
    doc.activeElement = editable;
    press();
    doc.activeElement = null;
    press({ keyCode: 229 });
    doc.querySelectorAll.mockReturnValue([{ getClientRects: () => [{}] }]);
    press();
    expect(harness.setOpen).not.toHaveBeenCalled();
    doc.querySelectorAll.mockReturnValue([{ getClientRects: () => [] }]);
    press();
    expect(harness.setOpen).toHaveBeenCalledOnce();
});

test('O is inactive without room content or while the panel is open', () => {
    harness.members = undefined;
    expect(roomShortcut().doc.addEventListener).not.toHaveBeenCalled();
    harness.members = [];
    harness.roomTab = 'settings';
    expect(roomShortcut().doc.addEventListener).not.toHaveBeenCalled();
});

test('Catan desktop and phone share one More containing help and confirmed host/lobby actions', async () => {
    const callbacks = { onRestartGame: vi.fn(), onEndGame: vi.fn(), onBackToLobby: vi.fn() };
    const tree = GameTopNav({ boardFirst: true, isHost: true, keyBindings: { type: 'p', props: { children: '真实快捷键' } }, ...callbacks });
    expect(findAll(tree, node => node.type === 'button' && node.props?.['aria-label'] === '更多操作')).toHaveLength(2);
    const [menu] = findAll(tree, node => node.props?.id === 'game-more-menu');
    expect(findAll(tree, node => node.props?.id === 'game-more-menu')).toHaveLength(1);
    const help = findAll(menu, node => node.props?.children?.[1]?.props?.children === '快捷键')[0];
    expect(help).toBeDefined();
    expect(findAll(tree.props.children[1], node => node.type === 'button' && node.props?.title === '返回大厅')).toHaveLength(0);
    const actions = findAll(menu, node => node.type === 'button' && node.props?.['aria-haspopup'] !== 'dialog');
    harness.confirm.mockResolvedValueOnce(false);
    await actions[0].props.onClick();
    expect(callbacks.onRestartGame).not.toHaveBeenCalled();
    for (let i = 0; i < actions.length; i++) await actions[i].props.onClick();
    expect(callbacks.onRestartGame).toHaveBeenCalledOnce();
    expect(callbacks.onEndGame).toHaveBeenCalledOnce();
    expect(callbacks.onBackToLobby).toHaveBeenCalledOnce();
});

test('all registered games put room copying in More on both nav layouts, with no inline metadata', () => {
    for (const gameDef of getEnabledGames()) {
        for (const boardFirst of [false, true]) {
            const tree = GameTopNav({ gameDef, boardFirst, roomId: 'ABCD', isHost: true });
            const menu = findAll(tree, node => node.props?.id === 'game-more-menu')[0];
            expect(findAll(menu, node => node.type?.name === 'RoomCodeButton')[0].props.roomId).toBe('ABCD');
            for (const nav of tree.props.children.slice(0, 2)) {
                expect(findAll(nav, node => node.props?.['aria-label'] === '更多操作')).toHaveLength(1);
                expect(findAll(nav, node => node.props?.className?.includes('gl-nav-meta'))).toHaveLength(0);
                expect(findAll(nav, node => ['重开一局', '终止游戏'].includes(node.props?.title))).toHaveLength(0);
            }
        }
    }
});

test('registered session modes appear in settings and not More, never from a game label override', () => {
    harness.roomTab = 'settings';
    for (const gameDef of getEnabledGames()) {
        const modes = gameDef.gamePlay.gameModes;
        for (const mode of modes) {
            harness.mode = mode;
            const tree = GameTopNav({ gameDef, roomId: 'ABCD', gameModeLabel: 'FAKE' });
            const menu = findAll(tree, node => node.props?.id === 'game-more-menu')[0];
            const labels = findAll(menu, node => node.type === 'span' && node.props.children === '模式');
            expect(labels).toHaveLength(0);
            expect(findAll(menu, node => node.type === 'span' && node.props.children === 'FAKE')).toHaveLength(0);
            if (modes.length > 1) {
                expect(findAll(menu, node => node.type === 'span' && node.props.children === mode)).toHaveLength(0);
            }
            const panel = findAll(tree, node => node.type?.name === 'RoomPanel')[0];
            const rows = findAll(panel.props.roomSettings, node => node.type?.name === 'RoomSettingsList')[0].props.rows;
            const modeName = { CLASSIC: '经典', TACTICS: '战术' }[mode];
            expect(rows.filter(row => row.key === 'mode').map(row => row.value)).toEqual(modes.length > 1 ? [modeName] : []);
        }
    }
});

test.each([
    ['CLASSIC', '经典', '经典模式只使用 60 张部队牌。'],
    ['TACTICS', '战术', '战术模式使用 60 张部队牌和 10 张战术牌。'],
])('Battle Line %s settings explain the actual mode in a disclosure', (mode, name, description) => {
    harness.mode = mode;
    harness.roomTab = 'settings';
    const gameDef = getEnabledGames().find(game => game.id === 'battle-line');
    const tree = GameTopNav({ gameDef });
    const panel = findAll(tree, node => node.type?.name === 'RoomPanel')[0];
    const rows = findAll(panel.props.roomSettings, node => node.type?.name === 'RoomSettingsList')[0].props.rows;
    const setting = rows.find(row => row.key === 'mode');
    expect(setting.value).toBe(name);
    expect(setting.description).toContain(description);
});

test('optional game action appears immediately before the mobile hub button', () => {
    const extra = { type: 'button', props: { 'aria-label': 'dock side' } };
    const tree = GameTopNav({ boardFirst: true, onOpenHub: vi.fn(), actionsBeforeHub: extra });
    const buttons = findAll(tree.props.children[0], node => node.type === 'button');
    expect(buttons[0]).toBe(extra);
    expect(buttons[1].props.onClick).toBeDefined();
    expect(buttons[1].props['aria-label']).toBe('打开聊天和规则');
});

test('available room entries open their matching tab on both nav layouts', () => {
    for (const boardFirst of [false, true]) {
        const tree = GameTopNav({ boardFirst, roomSettings: '只读设置', keyBindings: '真实快捷键' });
        const menu = findAll(tree, node => node.props?.id === 'game-more-menu')[0];
        const buttons = findAll(menu, node => node.props?.['aria-haspopup'] === 'dialog' && node.props?.['data-open-settings'] === undefined);
        expect(buttons.map(button => button.props.children[1].props.children)).toEqual(['成员', '房间设置', '快捷键']);
        buttons.forEach((button, index) => {
            button.props.onClick();
            expect(harness.setOpen).toHaveBeenLastCalledWith(['members', 'settings', 'keys'][index]);
        });
        expect(findAll(menu, node => node.type === 'details')).toHaveLength(0);
    }
});

test('missing room content does not produce an entry', () => {
    harness.members = undefined;
    const tree = GameTopNav({ roomSettings: null, keyBindings: null });
    expect(findAll(tree, node => node.props?.['aria-haspopup'] === 'dialog' && node.props?.['data-open-settings'] === undefined)).toHaveLength(0);
});

test('every game offers settings with actual participants, excluding observers and retaining offline players', () => {
    harness.roomTab = 'settings';
    harness.members = [
        { id: 'viewer', role: 'participant', online: true },
        { id: 'offline', role: 'participant', online: false },
        { id: 'observer', role: 'spectator', online: true },
    ];
    for (const gameDef of getEnabledGames()) {
        const tree = GameTopNav({ gameDef });
        const panel = findAll(tree, node => node.type?.name === 'RoomPanel')[0];
        const settings = findAll(panel.props.roomSettings, node => node.type?.name === 'RoomSettingsList')[0];
        expect(settings.props.rows[0]).toMatchObject({ key: 'players', value: '2 人' });
        expect(findAll(tree, node => node.type === 'span' && node.props.children === '房间设置')).toHaveLength(1);
    }
});

test('settings show the current registered mode and unknown roster count stays unknown', () => {
    harness.roomTab = 'settings';
    harness.mode = 'TACTICS';
    const gameDef = getEnabledGames().find(game => game.id === 'battle-line');
    const panel = findAll(GameTopNav({ gameDef }), node => node.type?.name === 'RoomPanel')[0];
    const settings = findAll(panel.props.roomSettings, node => node.type?.name === 'RoomSettingsList')[0];
    expect(settings.props.rows[0].value).toBe('—');
    expect(settings.props.rows[1]).toMatchObject({ key: 'mode', value: '战术' });
});

function findAll(element, predicate, found = []) {
    if (element == null || typeof element !== 'object') return found;
    if (predicate(element)) found.push(element);
    const children = element.props?.children;
    for (const child of Array.isArray(children) ? children : [children]) {
        findAll(child, predicate, found);
    }
    return found;
}

test('board-first mobile nav exposes chat and puts host actions in a top-layer popover', () => {
    const tree = GameTopNav({
        gameDef: { name_ch: '寻宝之战', name_en: 'Treasure Hunt' },
        roomId: '4HFY',
        isHost: true,
        boardFirst: true,
        onOpenHub: vi.fn(),
    });

    expect(findAll(tree, node => node.props?.id === 'game-more-menu')).toHaveLength(1);
    expect(findAll(tree, node => node.props?.['aria-label'] === '打开聊天和规则'))
        .toHaveLength(1);
    expect(findAll(tree, node => node.props?.title === '玩家信息')).toHaveLength(0);
});

test('board-first More trigger targets a fixed native popover above game content', () => {
    const tree = GameTopNav({
        gameDef: { name_ch: 'Game', name_en: 'Game' },
        roomId: 'ABCD',
        isHost: true,
        boardFirst: true,
        onOpenHub: vi.fn(),
    });
    const mobileNav = tree.props.children[0];
    const trigger = findAll(mobileNav, node => node.props?.['aria-label'] === '更多操作')[0];
    const menu = findAll(tree, node => node.props?.id === 'game-more-menu')[0];

    expect(trigger.type).toBe('button');
    expect(trigger.props.popoverTarget).toBe('game-more-menu');
    expect(menu.props.popover).toBe('auto');
    expect(menu.props.className).toContain('fixed');
    expect(menu.props.className).toContain('z-[100]');
});

test('board-first mobile nav keeps every trigger and overflow action at least 44px', () => {
    const tree = GameTopNav({
        gameDef: { name_ch: 'Game', name_en: 'Game', supportsTheme: true },
        roomId: 'ABCD',
        isHost: true,
        boardFirst: true,
        onOpenHub: vi.fn(),
    });
    const mobileNav = tree.props.children[0];
    const targets = findAll(
        mobileNav,
        node => node.type === 'button' || node.type?.name === 'ThemeToggle',
    );

    expect(targets.length).toBeGreaterThan(0);
    for (const target of targets) {
        expect(target.props.className).toContain('min-h-11');
        expect(target.props.className).toContain('min-w-11');
    }
    expect(mobileNav.props.children[0].props.className).toContain('min-w-0');
    expect(mobileNav.props.children[1].props.className).toContain('shrink-0');
});

test('board-first mobile nav centers chat and keeps every More action icon-labelled', () => {
    const tree = GameTopNav({
        gameDef: { name_ch: 'Game', name_en: 'Game' },
        roomId: 'ABCD',
        isHost: true,
        boardFirst: true,
        onOpenHub: vi.fn(),
    });
    const mobileNav = tree.props.children[0];
    const chatButton = findAll(mobileNav, node => node.props?.['aria-label'] === '打开聊天和规则')[0];
    expect(chatButton.props.className).toContain('items-center');
    expect(chatButton.props.className).toContain('justify-center');

    const menu = findAll(tree, node => node.props?.id === 'game-more-menu')[0];
    const options = findAll(menu, node => node.type === 'button');
    expect(options).toHaveLength(5);
    for (const option of options) {
        expect(option.props.className).toContain('items-center');
        expect(option.props.className).toContain('gap-2');
        const children = Array.isArray(option.props.children) ? option.props.children : [option.props.children];
        expect(children.some(child => child && typeof child === 'object' && typeof child.type === 'function')).toBe(true);
        expect(children.some(child => child?.type === 'span' && typeof child.props?.children === 'string')).toBe(true);
    }
});

test('board-first mobile nav keeps Lobby in More for non-host players', () => {
    const tree = GameTopNav({
        gameDef: { name_ch: 'Game', name_en: 'Game' },
        roomId: 'ABCD',
        boardFirst: true,
        onOpenHub: vi.fn(),
    });
    const menu = findAll(tree, node => node.props?.id === 'game-more-menu')[0];
    expect(menu).toBeDefined();
    expect(findAll(menu, node => node.type === 'button')).toHaveLength(3);
});

test('More actions align labels at the start of the column after their icons', () => {
    const tree = GameTopNav({
        gameDef: { name_ch: 'Game', name_en: 'Game' },
        roomId: 'ABCD',
        isHost: true,
        boardFirst: true,
        onOpenHub: vi.fn(),
    });
    const menu = findAll(tree, node => node.props?.id === 'game-more-menu')[0];
    const options = findAll(menu, node => node.type === 'button');

    for (const option of options) {
        expect(option.props.className).toContain('grid-cols-[1rem_1fr]');
        expect(option.props.className).toContain('text-left');
        const label = option.props.children.find(child => child?.type === 'span');
        expect(label.props.className ?? '').not.toMatch(/justify-self-center|text-center/);
    }
});

test('default mobile nav also gives shared controls 44px targets and room for game names', () => {
    const tree = GameTopNav({
        gameDef: { name_ch: 'Game', name_en: 'Game', supportsTheme: true },
        roomId: 'ABCD',
        isHost: true,
        onToggleIntel: vi.fn(),
    });
    const mobileNav = tree.props.children[0];
    const targets = findAll(
        mobileNav,
        node => node.type === 'button' || node.type?.name === 'ThemeToggle',
    );

    expect(targets.length).toBeGreaterThan(0);
    for (const target of targets) {
        expect(target.props.className).toContain('min-h-11');
        expect(target.props.className).toContain('min-w-11');
    }
    expect(mobileNav.props.children[0].props.className).toContain('min-w-0');
    expect(mobileNav.props.children[1].props.className).toContain('shrink-0');
});

test('default mobile nav keeps the existing player intel action', () => {
    const tree = GameTopNav({
        gameDef: { name_ch: 'Game', name_en: 'Game' },
        roomId: 'ABCD',
        onToggleIntel: vi.fn(),
    });

    expect(findAll(tree, node => node.props?.title === '玩家信息')).toHaveLength(1);
});

test('board-first mobile nav omits chat when no Hub callback is available', () => {
    const tree = GameTopNav({
        gameDef: { name_ch: '寻宝之战', name_en: 'Treasure Hunt' },
        roomId: '4HFY',
        boardFirst: true,
    });

    expect(findAll(tree, node => node.props?.['aria-label'] === '打开聊天和规则'))
        .toHaveLength(0);
});

test('every game desktop uses the shared More, independently of keyboard help', () => {
    for (const boardFirst of [false, true]) {
        const tree = GameTopNav({ boardFirst, isHost: true });
        const desktop = tree.props.children[1];
        expect(findAll(desktop, node => node.type === 'button' && node.props?.popoverTarget === 'game-more-menu')).toHaveLength(1);
        const menu = findAll(tree, node => node.props?.id === 'game-more-menu')[0];
        expect(menu).toBeDefined();
        expect(findAll(menu, node => node.type === 'button')).toHaveLength(5);
        expect(findAll(desktop, node => node.type === 'button' && node.props?.title === '返回大厅')).toHaveLength(0);
    }
});

test('members precede shortcuts, include offline members, and use the current host identity', () => {
    harness.members = [{ id: 'viewer', isHost: true, online: true }, { id: 'observer', online: false }];
    const keyBindings = '真实快捷键';
    const tree = GameTopNav({ isHost: false, keyBindings });
    const menu = findAll(tree, node => node.props?.id === 'game-more-menu')[0];
    const buttons = findAll(menu, node => node.type === 'button' && node.props?.['data-open-settings'] === undefined);
    expect(buttons[0].props.children[1].props.children).toBe('成员 · 2');
    buttons[1].props.onClick();
    expect(harness.setOpen).toHaveBeenCalledWith('keys');
    expect(buttons[0].props.popoverTargetAction).toBe('hide');
    buttons[0].props.onClick();
    expect(harness.setOpen).toHaveBeenCalledWith('members');
    expect(findAll(menu, node => node.type === 'span' && node.props?.children === '重开一局')).toHaveLength(1);
    harness.members[0].isHost = false;
    expect(findAll(GameTopNav({ isHost: true }), node => node.type === 'span' && node.props?.children === '重开一局')).toHaveLength(0);
});
