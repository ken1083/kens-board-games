import { expect, test, vi } from 'vitest';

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
