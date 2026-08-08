import { beforeEach, expect, test, vi } from 'vitest';

const harness = vi.hoisted(() => ({ stateIndex: 0, stateOverrides: [] }));

vi.mock('react', () => ({
    useEffect: vi.fn(),
    useState: initial => {
        const override = harness.stateOverrides[harness.stateIndex++];
        return [override === undefined ? initial : override, vi.fn()];
    },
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

beforeEach(() => {
    harness.stateIndex = 0;
    harness.stateOverrides = [];
});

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

test('icon-only Hub controls expose accessible names in collapsed and bounded paths', () => {
    const baseProps = {
        chatLog: [],
        rules: {},
        setIsCollapsed: vi.fn(),
        setMobileModalOpen: vi.fn(),
    };
    const collapsedTree = GameHub({
        ...baseProps,
        boardFirst: true,
        isCollapsed: true,
        isMobileModalOpen: true,
        showMobileTrigger: true,
    });
    const expandedTree = GameHub({ ...baseProps, isCollapsed: false });

    for (const label of [
        '展开游戏中心',
        '打开聊天',
        '打开规则',
        '打开聊天和规则',
        '关闭聊天和规则',
    ]) {
        expect(findAll(collapsedTree, node => node.props?.['aria-label'] === label)).toHaveLength(1);
    }
    for (const label of ['收起游戏中心', '切换到聊天', '切换到规则']) {
        expect(findAll(expandedTree, node => node.props?.['aria-label'] === label)).toHaveLength(1);
    }
});

test('board-first unread indicator stays static while the default indicator may bounce', () => {
    const props = {
        chatLog: [{}],
        rules: {},
        isCollapsed: true,
        setIsCollapsed: vi.fn(),
        showMobileTrigger: false,
    };
    harness.stateOverrides = ['chat', 0];
    const boardFirstTree = GameHub({ ...props, boardFirst: true });
    const [boardFirstUnread] = findAll(
        boardFirstTree,
        node => node.props?.className?.includes('bg-red-500'),
    );

    harness.stateIndex = 0;
    const defaultTree = GameHub(props);
    const [defaultUnread] = findAll(
        defaultTree,
        node => node.props?.className?.includes('bg-red-500'),
    );

    expect(boardFirstUnread.props.className).not.toContain('animate-bounce');
    expect(defaultUnread.props.className).toContain('animate-bounce');
});
