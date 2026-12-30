import { expect, test, vi } from 'vitest';
import { readFileSync } from 'node:fs';

vi.mock('react', () => ({
    useState: initial => [typeof initial === 'function' ? initial() : initial, vi.fn()],
}));
vi.mock('../../i18n/useCopy.js', async () => {
    const { translate } = await import('../../i18n/runtime.js');
    return { useCopy: () => (key, params) => translate(key, 'zh-CN', params) };
});
vi.mock('./GameTopNav', () => ({ GameTopNav: () => null }));
vi.mock('./GameHub', () => ({ GameHub: () => null }));
vi.mock('./GameErrorBanner', () => ({ GameErrorBanner: () => null }));
vi.mock('lucide-react', () => ({ Users: () => null, X: () => null }));
vi.mock('@utils/utils', () => ({ cn: (...classes) => classes.filter(Boolean).join(' ') }));

import { GameLayout } from './GameLayout.jsx';
import { GameTopNav } from './GameTopNav';

const baseProps = {
    gameDef: { name_ch: 'Game', name_en: 'Game' },
    roomId: 'ABCD',
    chatLog: [],
    rules: {},
};

test('game page grows with its content instead of trapping navigation outside a stage scroller', () => {
    const tree = GameLayout({ ...baseProps, boardFirst: true });
    expect(tree.props.className).toContain('min-h-[100dvh]');
    expect(tree.props.className.split(/\s+/)).not.toContain('h-[100dvh]');
    expect(findAll(tree, node => node.props?.className?.includes('gl-game-stage'))[0].props.className)
        .not.toContain('overflow-y-auto');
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

test('uses the xl board-first shell when compact intel is supplied', () => {
    const tree = GameLayout({
        ...baseProps,
        intelSlot: 'desktop intel',
        compactIntelSlot: 'compact intel',
        boardSlot: 'board',
        actionSlot: 'action',
    });

    expect(tree.props['data-layout']).toBe('board-first');
    expect(tree.props.className.split(/\s+/)).toContain('xl:grid');
    expect(tree.props.className.split(/\s+/)).not.toContain('lg:grid');
    expect(findAll(tree, node => node.props?.className?.includes('gl-compact-intel')))
        .toHaveLength(1);
    expect(findAll(tree, node => node.props?.className?.includes('gl-board-slot')))
        .toHaveLength(1);
    expect(findAll(tree, node => node.props?.className?.includes('gl-action-slot')))
        .toHaveLength(1);
});

test('the desktop intel column title follows the page language', () => {
    const tree = GameLayout({ ...baseProps, intelSlot: 'desktop intel', compactIntelSlot: 'compact intel' });
    const title = findAll(tree, node => node.props?.className?.includes('gl-bar-title'))[0];
    expect(title.props.children).toBe('玩家信息');
});

test('Marrakech receives the board-first chrome contract and generic stage hooks', () => {
    const tree = GameLayout({
        ...baseProps,
        theme: 'marrakech',
        compactIntelSlot: 'compact intel',
        boardSlot: 'board',
        actionSlot: 'action',
    });
    const css = readFileSync(new URL('./chromeTheme.css', import.meta.url), 'utf8');

    expect(tree.props['data-chrome']).toBe('marrakech');
    expect(tree.props['data-layout']).toBe('board-first');
    expect(tree.props.className.split(/\s+/)).toContain('xl:grid');
    expect(findAll(tree, node => node.props?.className?.includes('gl-compact-intel')))
        .toHaveLength(1);
    expect(findAll(tree, node => node.props?.className?.includes('gl-board-slot')))
        .toHaveLength(1);
    expect(findAll(tree, node => node.props?.className?.includes('gl-action-slot')))
        .toHaveLength(1);
    expect(css).toContain('[data-layout="board-first"] .gl-game-stage');
    expect(css).toContain('[data-layout="board-first"] .gl-compact-intel');
    expect(css).toContain('[data-layout="board-first"] .gl-board-slot');
    expect(css).toContain('[data-layout="board-first"] .gl-action-slot');
});

test('keeps the existing lg shell when compact intel is absent', () => {
    const tree = GameLayout({
        ...baseProps,
        intelSlot: 'desktop intel',
        boardSlot: 'board',
        actionSlot: 'action',
    });

    expect(tree.props['data-layout']).toBeUndefined();
    expect(tree.props.className).toContain('lg:grid');
    expect(findAll(tree, node => node.props?.className?.includes('gl-compact-intel')))
        .toHaveLength(0);
});

test('allows a game without compact intel to opt into the board-first shell', () => {
    const tree = GameLayout({
        ...baseProps,
        boardFirst: true,
        hideIntel: true,
        boardSlot: 'board',
        actionSlot: 'action',
    });

    expect(tree.props['data-layout']).toBe('board-first');
    expect(tree.props['data-hub']).toBe('collapsed');
    expect(tree.props.className.split(/\s+/)).toContain('xl:grid');
    expect(findAll(tree, node => node.props?.className?.includes('gl-compact-intel')))
        .toHaveLength(0);
    expect(findAll(tree, node => node.props?.className?.includes('gl-board-slot')))
        .toHaveLength(1);
    expect(findAll(tree, node => node.props?.className?.includes('gl-action-slot')))
        .toHaveLength(1);
});

test('omits Hub layout state when the Hub is hidden', () => {
    const tree = GameLayout({
        ...baseProps,
        boardFirst: true,
        hideIntel: true,
        hideHub: true,
        boardSlot: 'board',
        actionSlot: 'action',
    });

    expect(tree.props['data-hub']).toBeUndefined();
});

test('board-first games without intel reserve desktop columns for only the board and Hub', () => {
    const tree = GameLayout({
        ...baseProps,
        boardFirst: true,
        hideIntel: true,
        boardSlot: 'board',
        actionSlot: 'action',
    });
    const classes = tree.props.className.split(/\s+/);

    expect(classes).toContain('xl:grid-cols-[minmax(0,1fr)_80px]');
    expect(classes).not.toContain('xl:grid-cols-[clamp(260px,22vw,320px)_minmax(0,1fr)_80px]');
});

test('forwards available room content to shared navigation', () => {
    const tree = GameLayout({ ...baseProps, roomSettings: '设置', keyBindings: '帮助' });
    const [topNav] = findAll(tree, node => node.type === GameTopNav);
    expect(topNav.props.roomSettings).toBe('设置');
    expect(topNav.props.keyBindings).toBe('帮助');
});

test('does not provide a board-first Hub callback when the Hub is hidden', () => {
    const tree = GameLayout({
        ...baseProps,
        compactIntelSlot: 'compact intel',
        boardSlot: 'board',
        actionSlot: 'action',
        hideHub: true,
    });

    const [topNav] = findAll(tree, node => node.type === GameTopNav);
    expect(topNav.props.onOpenHub).toBeUndefined();
});

test('keeps every non-desktop board-first viewport stacked with intel above the board', () => {
    const css = readFileSync(new URL('./chromeTheme.css', import.meta.url), 'utf8');

    expect(css).toContain('grid-template-areas: "intel" "board" "action"');
    expect(css).toContain('[data-layout="board-first"] .gl-game-stage');
    expect(css).not.toContain('[data-chrome="treasure-hunt"][data-layout="board-first"] .gl-game-stage');
    expect(css).not.toContain('grid-template-areas: "intel board" "intel action"');
    expect(css).not.toContain('grid-template-areas: "intel board action"');
});

test('Marrakech board scales by viewport height without crossing its playability floor', () => {
    const css = readFileSync(new URL('./chromeTheme.css', import.meta.url), 'utf8');

    expect(css).toMatch(/@media \(max-width: 639px\)[\s\S]*?\[data-chrome="marrakech"\] \[data-board="marrakech"\][\s\S]*?width: min\(100%, max\(21\.25rem, calc\(100dvh - 29rem\)\)\);/);
    expect(css).toMatch(/@media \(min-width: 640px\) and \(max-width: 1279px\)[\s\S]*?\[data-chrome="marrakech"\] \[data-board="marrakech"\][\s\S]*?width: min\(100%, max\(25\.25rem, calc\(100dvh - 22\.75rem\)\)\);/);
    expect(css).toMatch(/@media \(min-width: 1280px\)[\s\S]*?\[data-chrome="marrakech"\] \[data-board="marrakech"\][\s\S]*?width: min\(100%, max\(25\.25rem, calc\(100dvh - 16\.5rem\)\)\);/);
    expect(css).not.toMatch(/\[data-chrome="marrakech"\] \[data-board="marrakech"\]\s*\{\s*width: min\(100%, calc\(100dvh - 5rem\)\);/);
});

test('board-first board slots stack their contents above the board', () => {
    const css = readFileSync(new URL('./chromeTheme.css', import.meta.url), 'utf8');

    expect(css).toMatch(
        /\[data-layout="board-first"\] \.gl-board-slot \{[^}]*flex-direction: column;[^}]*align-items: center;/,
    );
});

test('treasure-hunt player names use scoped single-line horizontal scrolling', () => {
    const css = readFileSync(new URL('./chromeTheme.css', import.meta.url), 'utf8');
    const rule = css.match(/\[data-chrome="treasure-hunt"\] \.th-player-name \{([^}]*)\}/)?.[1];

    expect(rule).toContain('overflow-x: auto');
    expect(rule).toContain('overflow-y: hidden');
    expect(rule).toContain('white-space: nowrap');
    expect(rule).toContain('scrollbar-width: thin');
});
