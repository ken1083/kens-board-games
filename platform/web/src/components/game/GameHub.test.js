import { expect, test, vi } from 'vitest';

vi.mock('react', () => ({
    useEffect: vi.fn(),
    useState: initial => [initial, vi.fn()],
}));
vi.mock('lucide-react', () => ({ Menu: () => null, MessageSquare: () => null, ScrollText: () => null, X: () => null }));
vi.mock('@utils/utils', () => ({ cn: (...classes) => classes.filter(Boolean).join(' ') }));
vi.mock('./ChatPanel', () => ({ ChatPanel: () => null }));
vi.mock('./RulesPanel', () => ({ RulesPanel: () => null }));

import { GameHub } from './GameHub.jsx';

function findAll(element, predicate, found = []) {
    if (element == null || typeof element !== 'object') return found;
    if (predicate(element)) found.push(element);
    const children = element.props?.children;
    for (const child of Array.isArray(children) ? children : [children]) findAll(child, predicate, found);
    return found;
}

test('board-first mobile Hub is a bounded left panel so pending actions remain reachable', () => {
    const tree = GameHub({ chatLog: [], rules: {}, isMobileModalOpen: true, setMobileModalOpen: vi.fn(), boardFirst: true });

    const [modal] = findAll(tree, node => node.props?.className?.includes('z-50'));
    expect(modal.props.className).toContain('left-4');
    expect(modal.props.className).toContain('max-w-[24rem]');
    expect(modal.props.className).not.toContain('inset-0');
});

test('default mobile Hub remains the existing full-screen modal', () => {
    const tree = GameHub({ chatLog: [], rules: {}, isMobileModalOpen: true, setMobileModalOpen: vi.fn() });

    const [modal] = findAll(tree, node => node.props?.className?.includes('z-50'));
    expect(modal.props.className).toContain('inset-0');
});
