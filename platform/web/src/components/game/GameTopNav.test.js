import { expect, test, vi } from 'vitest';

const harness = vi.hoisted(() => ({ confirm: vi.fn(async () => true) }));

vi.mock('@core/contexts/DialogContext', () => ({
    useDialog: () => ({ confirm: harness.confirm }),
}));
vi.mock('../ThemeToggle', () => ({ default: function ThemeToggle() { return null; } }));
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
}));

import { GameTopNav } from './GameTopNav.jsx';

test('Catan desktop and phone share one More containing help and confirmed host/lobby actions', async () => {
    const callbacks = { onRestartGame: vi.fn(), onEndGame: vi.fn(), onBackToLobby: vi.fn(), onOpenKeyBindings: vi.fn() };
    const tree = GameTopNav({ boardFirst: true, isHost: true, ...callbacks });
    expect(findAll(tree, node => node.type === 'button' && node.props?.['aria-label'] === '更多操作')).toHaveLength(2);
    const [menu] = findAll(tree, node => node.props?.id === 'game-more-menu');
    expect(findAll(tree, node => node.props?.id === 'game-more-menu')).toHaveLength(1);
    const help = findAll(menu, node => node.props?.onClick === callbacks.onOpenKeyBindings)[0];
    expect(help).toBeDefined();
    expect(findAll(tree.props.children[1], node => node.type === 'button' && node.props?.title === '返回大厅')).toHaveLength(0);
    const actions = findAll(menu, node => node.type === 'button' && node.props?.onClick !== callbacks.onOpenKeyBindings);
    harness.confirm.mockResolvedValueOnce(false);
    await actions[0].props.onClick();
    expect(callbacks.onRestartGame).not.toHaveBeenCalled();
    for (let i = 0; i < actions.length; i++) await actions[i].props.onClick();
    expect(callbacks.onRestartGame).toHaveBeenCalledOnce();
    expect(callbacks.onEndGame).toHaveBeenCalledOnce();
    expect(callbacks.onBackToLobby).toHaveBeenCalledOnce();
});

test('More always offers room copying and only renders a supplied meaningful mode', () => {
    for (const mode of [undefined, 'TACTICS']) {
        const tree = GameTopNav({ boardFirst: true, roomId: 'ABCD', gameModeLabel: mode });
        const menu = findAll(tree, node => node.props?.id === 'game-more-menu')[0];
        expect(findAll(menu, node => node.type?.name === 'RoomCodeButton')[0].props.roomId).toBe('ABCD');
        expect(findAll(menu, node => node.type === 'span' && node.props.children === '模式')).toHaveLength(mode ? 1 : 0);
    }
});

test('optional game action appears immediately before the mobile hub button', () => {
    const extra = { type: 'button', props: { 'aria-label': 'dock side' } };
    const tree = GameTopNav({ boardFirst: true, onOpenHub: vi.fn(), actionsBeforeHub: extra });
    const buttons = findAll(tree.props.children[0], node => node.type === 'button');
    expect(buttons[0]).toBe(extra);
    expect(buttons[1].props.onClick).toBeDefined();
    expect(buttons[1].props['aria-label']).toBe('打开聊天和规则');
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
    expect(options).toHaveLength(3);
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
    expect(findAll(menu, node => node.type === 'button')).toHaveLength(1);
});

test('More actions center labels in the space after their icons', () => {
    const tree = GameTopNav({
        gameDef: { name_ch: 'Game', name_en: 'Game' },
        roomId: 'ABCD',
        isHost: true,
        boardFirst: true,
        onOpenHub: vi.fn(),
    });
    const mobileNav = tree.props.children[0];
    const menu = findAll(mobileNav, node => node.props?.id === 'game-more-menu')[0];
    const options = findAll(menu, node => node.type === 'button');

    for (const option of options) {
        expect(option.props.className).toContain('grid-cols-[1rem_1fr]');
        const label = option.props.children.find(child => child?.type === 'span');
        expect(label.props.className).toContain('justify-self-center');
        expect(label.props.className).toContain('text-center');
    }
});

test('default mobile nav preserves its legacy compact control geometry', () => {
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
        expect(target.props.className).not.toContain('min-h-11');
        expect(target.props.className).not.toContain('min-w-11');
    }
    expect(mobileNav.props.children[0].props.className).toBe('flex items-center gap-2 overflow-hidden');
    expect(mobileNav.props.children[1].props.className).toBe('flex gap-2');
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
        expect(findAll(menu, node => node.type === 'button')).toHaveLength(3);
        expect(findAll(desktop, node => node.type === 'button' && node.props?.title === '返回大厅')).toHaveLength(0);
    }
});
