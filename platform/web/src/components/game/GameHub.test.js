import { afterEach, beforeEach, expect, test, vi } from 'vitest';

const harness = vi.hoisted(() => ({ effects: [], stateIndex: 0, stateOverrides: [], desktop: false, refs: [], refIndex: 0 }));

vi.mock('react', () => ({
    useEffect: effect => harness.effects.push(effect),
    useRef: initial => harness.refs[harness.refIndex++] ||= { current: initial },
    useCallback: callback => callback,
    useSyncExternalStore: () => harness.desktop,
    useState: initial => {
        const index = harness.stateIndex++;
        const override = harness.stateOverrides[index];
        const value = override === undefined ? initial : override;
        return [value, next => { harness.stateOverrides[index] = typeof next === 'function' ? next(harness.stateOverrides[index] ?? value) : next; }];
    },
}));
vi.mock('lucide-react', () => ({ Menu: () => null, MessageSquare: () => null, ScrollText: () => null, X: () => null }));
vi.mock('@utils/utils', () => ({ cn: (...classes) => classes.filter(Boolean).join(' ') }));
vi.mock('./ChatPanel', () => ({ ChatPanel: () => null }));
vi.mock('./RulesPanel', () => ({ RulesPanel: () => null }));
vi.mock('../../i18n/useCopy.js', async () => {
    const { translate } = await import('../../i18n/runtime.js');
    return { useCopy: () => key => translate(key, 'zh-CN') };
});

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
    harness.desktop = false;
    harness.refs = []; harness.refIndex = 0;
});

afterEach(() => {
    vi.unstubAllGlobals();
});

test('board-first mobile Hub is a bounded left panel so pending actions remain reachable', () => {
    const tree = GameHub({ chatLog: [], rules: {}, isMobileModalOpen: true, setMobileModalOpen: vi.fn(), boardFirst: true });

    const [modal] = findAll(tree, node => node.props?.['data-gamehub-panel'] !== undefined);
    expect(modal.props.className).toContain('left-4');
    expect(modal.props.className).toContain('max-w-[24rem]');
    expect(modal.props.className).not.toContain('inset-0');
});

test('board-first mobile Hub uses a bounded 75dvh panel with an 8px top gap', () => {
    const tree = GameHub({ chatLog: [], rules: {}, isMobileModalOpen: true, setMobileModalOpen: vi.fn(), boardFirst: true });

    const [modal] = findAll(tree, node => node.props?.['data-gamehub-panel'] !== undefined);
    expect(modal.props.className).toContain('top-2');
    expect(modal.props.className).toContain('h-[75dvh]');
    expect(modal.props.className).not.toContain('h-[60dvh]');
});

test('board-first mobile Hub uses rounded clipping and centers close control', () => {
    const tree = GameHub({ chatLog: [], rules: {}, isMobileModalOpen: true, setMobileModalOpen: vi.fn(), boardFirst: true });

    const [modal] = findAll(tree, node => node.props?.['data-gamehub-panel'] !== undefined);
    expect(modal.props.className).toContain('rounded-2xl');
    expect(modal.props.className).toContain('overflow-hidden');

    const close = findAll(modal, node => node.props?.['aria-label'] === '关闭聊天和规则')[0];
    expect(close.props.className).toContain('items-center');
    expect(close.props.className).toContain('justify-center');
});

test('default mobile Hub retains its existing bottom margin', () => {
    const tree = GameHub({ chatLog: [], rules: {}, isMobileModalOpen: true, setMobileModalOpen: vi.fn() });

    const [modal] = findAll(tree, node => node.props?.['data-gamehub-panel'] !== undefined);
    expect(modal.props.className).toContain('bottom-24');
});

test('failed sends retain the draft and retry identity across Hub close and desktop remount', async () => {
    let resolve;
    const onSendChat = vi.fn(() => new Promise(done => { resolve = done; }));
    const props = { chatLog: [], rules: {}, isMobileModalOpen: true, setMobileModalOpen: vi.fn(), onSendChat };
    const panel = overrides => {
        harness.stateIndex = harness.refIndex = 0;
        return findAll(GameHub({ ...props, ...overrides }), node => node.props?.draft !== undefined)[0];
    };
    panel().props.onDraftChange('保留并重试');
    const first = panel().props.onSendChat('保留并重试');
    expect(panel().props.draft).toBe('保留并重试');
    expect(panel().props.sendState.status).toBe('sending');
    panel().props.onSendChat('保留并重试');
    expect(onSendChat).toHaveBeenCalledOnce();
    resolve({ success: false, error: '网络断开' }); await first;
    expect(panel().props.sendState.error).toBe('网络断开');
    panel({ isMobileModalOpen: false });
    harness.desktop = true;
    const reopened = panel({ isMobileModalOpen: false });
    expect(reopened.props.draft).toBe('保留并重试');
    expect(reopened.props.sendState.status).toBe('error');
    const retry = reopened.props.onSendChat('保留并重试');
    expect(onSendChat.mock.calls[1]).toEqual(onSendChat.mock.calls[0]);
    resolve({ success: true }); await retry;
    expect(panel({ isMobileModalOpen: false }).props.draft).toBe('');
    expect(panel({ isMobileModalOpen: false }).props.sendState.status).toBe('idle');
});

test('backdrop consumes the dismissing click before an underlying game action', () => {
    const close = vi.fn();
    const tree = GameHub({ chatLog: [], rules: {}, isMobileModalOpen: true, setMobileModalOpen: close, boardFirst: true });
    const [backdrop] = findAll(tree, node => node.props?.['data-gamehub-backdrop'] !== undefined);
    expect(backdrop).toBeDefined();
    const event = { preventDefault: vi.fn(), stopPropagation: vi.fn() };
    backdrop.props.onClick(event);
    expect(event.preventDefault).toHaveBeenCalledOnce();
    expect(event.stopPropagation).toHaveBeenCalledOnce();
    expect(close).toHaveBeenCalledWith(false);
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
    modal.props.ref.current = { focus, querySelectorAll: () => [] };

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

test('a touch opener restores focus without duplicating its button in the modal', () => {
    vi.stubGlobal('document', { activeElement: {}, addEventListener: vi.fn(), removeEventListener: vi.fn() });
    const trigger = { focus: vi.fn(), isConnected: true, className: 'nt-fab', getClientRects: () => [{}], getBoundingClientRect: () => ({ left: 310, top: 750, width: 56, height: 56 }) };
    const tree = GameHub({ chatLog: [], rules: {}, isMobileModalOpen: true, setMobileModalOpen: vi.fn() });
    const [modal] = findAll(tree, node => node.props?.role === 'dialog');
    expect(findAll(modal, node => node.props?.['aria-label'] === '收起聊天和规则')).toHaveLength(0);
    const shell = { querySelectorAll: () => [trigger] };
    modal.props.ref.current = { style: {}, closest: () => shell, focus: vi.fn() };
    const cleanup = harness.effects.at(-1)();
    cleanup();
    expect(trigger.focus).toHaveBeenCalledOnce();
    expect(trigger.focus).toHaveBeenCalledWith({ preventScroll: true });
});

test('focus returns to the clicked invoker when the shell has two visible Hub buttons', () => {
    vi.stubGlobal('document', { activeElement: {}, addEventListener: vi.fn(), removeEventListener: vi.fn() });
    const nav = { getClientRects: () => [{}] };
    const fab = { className: 'clicked-fab', isConnected: true, focus: vi.fn(), getClientRects: () => [{}], getBoundingClientRect: () => ({ left: 310, top: 730, width: 54, height: 54 }) };
    let capture;
    const shell = { querySelectorAll: () => [nav, fab], addEventListener: (_event, handler) => { capture = handler; }, removeEventListener: vi.fn() };
    const tree = GameHub({ chatLog: [], rules: {}, isMobileModalOpen: true, setMobileModalOpen: vi.fn() });
    const [desktop] = findAll(tree, node => node.props?.className?.includes('gl-hub'));
    desktop.props.ref.current = { closest: () => shell };
    harness.effects[1]();
    capture({ target: { closest: () => fab } });
    const [modal] = findAll(tree, node => node.props?.role === 'dialog');
    modal.props.ref.current = { style: {}, closest: () => shell, focus: vi.fn() };
    const cleanup = harness.effects.at(-1)();
    cleanup();
    expect(fab.focus).toHaveBeenCalledOnce();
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

test.each([
    ['chat', { side: ['bg-blue-600', 'text-neutral-500'], tabs: ['text-blue-600', 'text-neutral-600'] }],
    ['rules', { side: ['text-neutral-500', 'bg-[#7a6a48]'], tabs: ['text-neutral-600', 'text-[#7a6a48]'] }],
])('Chat and Rules icons stay readable while %s is selected', (activeTab, expected) => {
    const classesOf = (props, labels) => {
        harness.stateIndex = 0; harness.refIndex = 0;
        harness.stateOverrides = [activeTab];
        const tree = GameHub({ chatLog: [], rules: {}, setIsCollapsed: vi.fn(), setMobileModalOpen: vi.fn(), ...props });
        return labels.map(label => findAll(tree, node => node.type === 'button' && node.props['aria-label'] === label)[0].props.className.split(' '));
    };
    const side = classesOf({ isCollapsed: true }, ['打开聊天', '打开规则']);
    const tabs = classesOf({ isCollapsed: false }, ['切换到聊天', '切换到规则']);
    side.forEach((classes, i) => expect(classes).toContain(expected.side[i]));
    tabs.forEach((classes, i) => expect(classes).toContain(expected.tabs[i]));

    harness.stateIndex = 0; harness.refIndex = 0;
    const [sheet] = findAll(GameHub({ chatLog: [], rules: {}, isMobileModalOpen: true, setMobileModalOpen: vi.fn() }), node => node.props?.['data-gamehub-panel'] !== undefined);
    findAll(sheet, node => node.type === 'button').slice(0, 2)
        .forEach((button, i) => expect(button.props.className.split(' ')).toContain(expected.tabs[i]));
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
