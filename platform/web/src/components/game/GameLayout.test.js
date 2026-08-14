import { expect, test, vi } from 'vitest';
import { readFileSync } from 'node:fs';

vi.mock('react', () => ({
    useState: initial => [typeof initial === 'function' ? initial() : initial, vi.fn()],
}));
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

function findAll(element, predicate, found = []) {
    if (element == null || typeof element !== 'object') return found;
    if (predicate(element)) found.push(element);
    const children = element.props?.children;
    for (const child of Array.isArray(children) ? children : [children]) {
        findAll(child, predicate, found);
    }
    return found;
}

test('uses the xl board-first shell only when compact intel is supplied', () => {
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

test('uses board-first selectors and grid declarations for both landscape stage overrides', () => {
    const css = readFileSync(new URL('./chromeTheme.css', import.meta.url), 'utf8');

    expect(css).toMatch(
        /@media \(max-width: 1279px\) and \(max-height: 600px\) and \(orientation: landscape\) \{\s*\[data-chrome="treasure-hunt"\]\[data-layout="board-first"\] \.gl-game-stage/,
    );
    expect(css).toMatch(
        /@media \(min-width: 768px\) and \(max-width: 1279px\) and \(orientation: landscape\) and \(min-height: 601px\) \{\s*\[data-chrome="treasure-hunt"\]\[data-layout="board-first"\] \.gl-game-stage[\s\S]*grid-template-areas: "intel board" "intel action"/,
    );
    expect(css).toContain('grid-template-areas: "intel board action"');
});

test('treasure-hunt board slot stacks the winner banner above the board', () => {
    const css = readFileSync(new URL('./chromeTheme.css', import.meta.url), 'utf8');

    expect(css).toMatch(
        /\[data-chrome="treasure-hunt"\] \.gl-board-slot \{[^}]*flex-direction: column;[^}]*align-items: center;/,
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
