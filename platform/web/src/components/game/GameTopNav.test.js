import { expect, test, vi } from 'vitest';

const harness = vi.hoisted(() => ({ confirm: vi.fn(async () => true) }));

vi.mock('@core/contexts/DialogContext', () => ({
    useDialog: () => ({ confirm: harness.confirm }),
}));
vi.mock('../ThemeToggle', () => ({ default: function ThemeToggle() { return null; } }));
vi.mock('lucide-react', () => ({
    Home: () => null,
    MessageSquare: () => null,
    MoreVertical: () => null,
    RotateCcw: () => null,
    Users: () => null,
    XCircle: () => null,
}));

import { GameTopNav } from './GameTopNav.jsx';

function findAll(element, predicate, found = []) {
    if (element == null || typeof element !== 'object') return found;
    if (predicate(element)) found.push(element);
    const children = element.props?.children;
    for (const child of Array.isArray(children) ? children : [children]) {
        findAll(child, predicate, found);
    }
    return found;
}

test('board-first mobile nav exposes chat and puts host actions in details', () => {
    const tree = GameTopNav({
        gameDef: { name_ch: '寻宝之战', name_en: 'Treasure Hunt' },
        roomId: '4HFY',
        isHost: true,
        boardFirst: true,
        onOpenHub: vi.fn(),
    });

    expect(findAll(tree, node => node.type === 'details')).toHaveLength(1);
    expect(findAll(tree, node => node.props?.['aria-label'] === '打开聊天和规则'))
        .toHaveLength(1);
    expect(findAll(tree, node => node.props?.title === '玩家信息')).toHaveLength(0);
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
        node => node.type === 'button' || node.type === 'summary' || node.type?.name === 'ThemeToggle',
    );

    expect(targets.length).toBeGreaterThan(0);
    for (const target of targets) {
        expect(target.props.className).toContain('min-h-11');
        expect(target.props.className).toContain('min-w-11');
    }
    expect(mobileNav.props.children[0].props.className).toContain('min-w-0');
    expect(mobileNav.props.children[1].props.className).toContain('shrink-0');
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
