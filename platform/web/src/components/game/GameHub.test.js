import { afterEach, beforeEach, expect, test, vi } from 'vitest';

const harness = vi.hoisted(() => ({ effects: [], stateIndex: 0, stateOverrides: [] }));

vi.mock('react', () => ({
    useEffect: effect => harness.effects.push(effect),
    useRef: initial => ({ current: initial }),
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
    harness.effects = [];
    harness.stateIndex = 0;
    harness.stateOverrides = [];
});

afterEach(() => {
    vi.unstubAllGlobals();
});

test('board-first mobile Hub is a bounded left panel so pending actions remain reachable', () => {
    const tree = GameHub({ chatLog: [], rules: {}, isMobileModalOpen: true, setMobileModalOpen: vi.fn(), boardFirst: true });

    const [modal] = findAll(tree, node => node.props?.className?.includes('z-50'));
    expect(modal.props.className).toContain('left-4');
    expect(modal.props.className).toContain('max-w-[24rem]');
    expect(modal.props.className).not.toContain('inset-0');
});

test('board-first mobile Hub uses a bounded 70dvh panel below the 64px top nav', () => {
    const tree = GameHub({ chatLog: [], rules: {}, isMobileModalOpen: true, setMobileModalOpen: vi.fn(), boardFirst: true });

    const [modal] = findAll(tree, node => node.props?.className?.includes('z-50'));
    expect(modal.props.className).toContain('top-16');
    expect(modal.props.className).toContain('h-[70dvh]');
    expect(modal.props.className).not.toContain('h-[60dvh]');
});

test('board-first mobile Hub uses rounded clipping and centers close control', () => {
    const tree = GameHub({ chatLog: [], rules: {}, isMobileModalOpen: true, setMobileModalOpen: vi.fn(), boardFirst: true });

    const [modal] = findAll(tree, node => node.props?.className?.includes('z-50'));
    expect(modal.props.className).toContain('rounded-2xl');
    expect(modal.props.className).toContain('overflow-hidden');

    const close = findAll(modal, node => node.props?.['aria-label'] === '关闭聊天和规则')[0];
    expect(close.props.className).toContain('items-center');
    expect(close.props.className).toContain('justify-center');
});

test('default mobile Hub remains the existing full-screen modal', () => {
    const tree = GameHub({ chatLog: [], rules: {}, isMobileModalOpen: true, setMobileModalOpen: vi.fn() });

    const [modal] = findAll(tree, node => node.props?.className?.includes('z-50'));
    expect(modal.props.className).toContain('inset-0');
});

test.each([
    ['board-first', true],
    ['default', false],
])('%s mobile Hub has labelled modal-dialog semantics', (_name, boardFirst) => {
    const tree = GameHub({
        chatLog: [],
        rules: {},
        isMobileModalOpen: true,
        setMobileModalOpen: vi.fn(),
        boardFirst,
    });
    const [modal] = findAll(tree, node => node.props?.className?.includes('z-50'));

    expect(modal.props.role).toBe('dialog');
    expect(modal.props['aria-label']).toBe('聊天和规则');
    expect(modal.props['aria-modal']).toBe('true');
    expect(modal.props.tabIndex).toBe(-1);
});

test('opening the mobile Hub moves focus inside and Escape closes it', () => {
    const trigger = { focus: vi.fn(), isConnected: true };
    let keydownHandler;
    vi.stubGlobal('document', {
        activeElement: trigger,
        addEventListener: vi.fn((event, handler) => {
            if (event === 'keydown') keydownHandler = handler;
        }),
        removeEventListener: vi.fn(),
    });
    const setMobileModalOpen = vi.fn();
    const tree = GameHub({
        chatLog: [],
        rules: {},
        isMobileModalOpen: true,
        setMobileModalOpen,
        boardFirst: true,
    });
    const [modal] = findAll(tree, node => node.props?.className?.includes('z-50'));
    const focus = vi.fn();
    modal.props.ref.current = { focus };

    const cleanup = harness.effects.at(-1)();
    expect(focus).toHaveBeenCalledOnce();
    keydownHandler({ key: 'Escape' });
    expect(setMobileModalOpen).toHaveBeenCalledWith(false);
    cleanup();
});

test('closing the mobile Hub returns focus to its still-connected trigger', () => {
    const trigger = { focus: vi.fn(), isConnected: true };
    vi.stubGlobal('document', {
        activeElement: trigger,
        addEventListener: vi.fn(),
        removeEventListener: vi.fn(),
    });
    const tree = GameHub({
        chatLog: [],
        rules: {},
        isMobileModalOpen: true,
        setMobileModalOpen: vi.fn(),
        boardFirst: true,
    });
    const [modal] = findAll(tree, node => node.props?.className?.includes('z-50'));
    modal.props.ref.current = { focus: vi.fn() };

    const cleanup = harness.effects.at(-1)();
    cleanup();

    expect(trigger.focus).toHaveBeenCalledOnce();
});

test('mobile Hub traps focus and makes the surrounding game inert while open', () => {
    const trigger = { focus: vi.fn(), isConnected: true };
    const first = { focus: vi.fn() };
    const last = { focus: vi.fn() };
    const stage = { inert: false };
    const desktopHub = { inert: false };
    const shell = { children: [] };
    const wrapper = { children: [], parentElement: shell };
    let keydownHandler;
    const documentStub = {
        activeElement: trigger,
        addEventListener: vi.fn((event, handler) => {
            if (event === 'keydown') keydownHandler = handler;
        }),
        removeEventListener: vi.fn(),
    };
    vi.stubGlobal('document', documentStub);
    const tree = GameHub({
        chatLog: [],
        rules: {},
        isMobileModalOpen: true,
        setMobileModalOpen: vi.fn(),
        boardFirst: true,
    });
    const [modal] = findAll(tree, node => node.props?.className?.includes('z-50'));
    const dialog = {
        parentElement: wrapper,
        closest: () => shell,
        contains: element => element === first || element === last,
        querySelectorAll: () => [first, last],
    };
    wrapper.children = [desktopHub, dialog];
    shell.children = [stage, wrapper];
    modal.props.ref.current = dialog;

    const cleanup = harness.effects.at(-1)();
    expect(first.focus).toHaveBeenCalledOnce();
    expect(stage.inert).toBe(true);
    expect(desktopHub.inert).toBe(true);

    documentStub.activeElement = last;
    const forwardTab = { key: 'Tab', shiftKey: false, preventDefault: vi.fn() };
    keydownHandler(forwardTab);
    expect(forwardTab.preventDefault).toHaveBeenCalledOnce();
    expect(first.focus).toHaveBeenCalledTimes(2);

    documentStub.activeElement = first;
    const backwardTab = { key: 'Tab', shiftKey: true, preventDefault: vi.fn() };
    keydownHandler(backwardTab);
    expect(backwardTab.preventDefault).toHaveBeenCalledOnce();
    expect(last.focus).toHaveBeenCalledOnce();

    cleanup();
    expect(stage.inert).toBe(false);
    expect(desktopHub.inert).toBe(false);
    expect(trigger.focus).toHaveBeenCalledOnce();
});

test('crossing the responsive breakpoint closes the mobile Hub', () => {
    const trigger = { focus: vi.fn(), isConnected: true };
    let mediaChangeHandler;
    const mediaQuery = {
        addEventListener: vi.fn((event, handler) => {
            if (event === 'change') mediaChangeHandler = handler;
        }),
        removeEventListener: vi.fn(),
    };
    vi.stubGlobal('window', { matchMedia: vi.fn(() => mediaQuery) });
    vi.stubGlobal('document', {
        activeElement: trigger,
        addEventListener: vi.fn(),
        removeEventListener: vi.fn(),
    });
    const setMobileModalOpen = vi.fn();
    const tree = GameHub({
        chatLog: [],
        rules: {},
        isMobileModalOpen: true,
        setMobileModalOpen,
        boardFirst: true,
    });
    const [modal] = findAll(tree, node => node.props?.className?.includes('z-50'));
    modal.props.ref.current = {
        closest: () => null,
        focus: vi.fn(),
        querySelectorAll: () => [],
    };

    const cleanup = harness.effects.at(-1)();
    expect(window.matchMedia).toHaveBeenCalledWith('(min-width: 1280px)');
    mediaChangeHandler({ matches: true });
    expect(setMobileModalOpen).toHaveBeenCalledWith(false);
    cleanup();
    expect(mediaQuery.removeEventListener).toHaveBeenCalledWith('change', mediaChangeHandler);
});

test('mobile Hub trigger and panel actions are at least 44px', () => {
    const tree = GameHub({
        chatLog: [],
        rules: {},
        isMobileModalOpen: true,
        setMobileModalOpen: vi.fn(),
        showMobileTrigger: true,
    });
    const [trigger] = findAll(tree, node => node.type === 'button' && node.props?.className?.includes('fixed bottom-6'));
    const [modal] = findAll(tree, node => node.props?.className?.includes('z-50'));
    const actions = findAll(modal, node => node.type === 'button');

    expect(trigger.props.className).toContain('w-14');
    expect(trigger.props.className).toContain('h-14');
    expect(actions).toHaveLength(3);
    for (const action of actions) {
        expect(action.props.className).toContain('min-h-11');
        expect(action.props.className).toContain('min-w-11');
    }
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
