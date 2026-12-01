import { beforeEach, afterEach, expect, test, vi } from 'vitest';

const hooks = vi.hoisted(() => ({ index: 0, refIndex: 0, states: [], refs: [], effects: [], frames: [] }));
vi.mock('react', () => ({
    useState(initial) {
        const index = hooks.index++;
        if (!(index in hooks.states)) hooks.states[index] = typeof initial === 'function' ? initial() : initial;
        return [hooks.states[index], value => { hooks.states[index] = typeof value === 'function' ? value(hooks.states[index]) : value; }];
    },
    useRef(initial) { return hooks.refs[hooks.refIndex++] ||= { current: initial }; },
    useId: () => 'chat-feedback',
    useCallback: callback => callback,
    useLayoutEffect(effect) { hooks.effects.push(effect); },
    useEffect(effect) { hooks.effects.push(effect); },
}));
vi.mock('./InlineGlyph.jsx', () => ({ parseInlineTokens: text => text }));
vi.mock('../../core/contexts/LocaleContext.jsx', () => ({ useLocale: () => ({ locale: 'zh-CN' }) }));
vi.mock('../../i18n/useCopy.js', async () => {
    const { translate } = await import('../../i18n/runtime.js');
    return { useCopy: namespace => (key, options) => translate(key.includes(':') ? key : namespace + ':' + key, 'zh-CN', options) };
});
vi.mock('lucide-react', () => ({ Send: () => null, LoaderCircle: () => null, RotateCcw: () => null, ChevronsDownUp: () => null, ChevronsUpDown: () => null }));
import { ChatPanel } from './ChatPanel.jsx';

function find(tree, predicate) {
    if (!tree || typeof tree !== 'object') return undefined;
    if (predicate(tree)) return tree;
    const children = tree.props?.children;
    for (const child of Array.isArray(children) ? children.flat() : [children]) {
        const result = find(child, predicate);
        if (result) return result;
    }
}
function render(props, node, input) {
    hooks.index = hooks.refIndex = 0; hooks.effects = [];
    const tree = ChatPanel(props);
    const scroller = find(tree, item => item.props?.['data-chat-scroll'] !== undefined);
    expect(scroller).toBeDefined();
    scroller.props.ref.current = node;
    if (input) find(tree, item => item.type === 'textarea').props.ref.current = input;
    hooks.effects.forEach(effect => effect());
    hooks.frames.splice(0).forEach(frame => frame());
    return { tree, scroller };
}
beforeEach(() => {
    hooks.states = []; hooks.refs = []; hooks.frames = [];
    vi.stubGlobal('requestAnimationFrame', frame => { hooks.frames.push(frame); return hooks.frames.length; });
    vi.stubGlobal('cancelAnimationFrame', () => {});
    vi.stubGlobal('document', { visibilityState: 'visible', addEventListener: vi.fn(), removeEventListener: vi.fn() });
});

test('composer includes borders in its auto height and only scrolls after reaching the height cap', () => {
    const node = { scrollTop: 0, scrollHeight: 0, clientHeight: 250 };
    let contentHeight = 44;
    const input = {
        style: { height: '44px' },
        get offsetHeight() { return Number.parseFloat(this.style.height); },
        get clientHeight() { return this.offsetHeight - 2; },
        get scrollHeight() { return Math.max(contentHeight, this.clientHeight); },
    };
    render({ chatLog: [], draft: '' }, node, input);
    expect(input.scrollHeight).toBeLessThanOrEqual(input.clientHeight);
    render({ chatLog: [], draft: '一行消息' }, node, input);
    expect(input.scrollHeight).toBeLessThanOrEqual(input.clientHeight);
    contentHeight = 164;
    render({ chatLog: [], draft: '多行消息' }, node, input);
    expect(input.offsetHeight).toBe(100);
    expect(input.scrollHeight).toBeGreaterThan(input.clientHeight);
    contentHeight = 44;
    render({ chatLog: [], draft: '' }, node, input);
    expect(input.scrollHeight).toBeLessThanOrEqual(input.clientHeight);
});

test('composer reflows after the sidebar grows without changing the draft', () => {
    const observers = [];
    vi.stubGlobal('ResizeObserver', class {
        constructor(callback) { this.callback = callback; observers.push(this); }
        observe(node) { this.node = node; }
        disconnect() {}
    });
    let contentHeight = 68;
    const input = {
        style: { height: '44px' }, offsetWidth: 120,
        get offsetHeight() { return Number.parseFloat(this.style.height); },
        get clientHeight() { return this.offsetHeight - 2; },
        get scrollHeight() { return Math.max(contentHeight, this.clientHeight); },
    };
    render({ chatLog: [], draft: '保持同一条草稿' }, { scrollTop: 0, scrollHeight: 0, clientHeight: 250 }, input);
    const observer = observers.find(item => item.node === input);
    expect(observer).toBeDefined();
    input.offsetWidth = 280; contentHeight = 44;
    observer.callback();
    expect(input.offsetHeight).toBe(46);
    expect(input.scrollHeight).toBeLessThanOrEqual(input.clientHeight);
});
afterEach(() => vi.unstubAllGlobals());

test('new messages preserve the old-message position until the reader jumps to latest', () => {
    const scrollStateRef = { current: { top: 120, following: false } };
    const node = { scrollTop: 0, scrollHeight: 800, clientHeight: 250 };
    const onRead = vi.fn();
    const props = { chatLog: [{ text: '旧消息' }, { text: '新消息' }], readCount: 1, scrollStateRef, onRead };
    const { tree } = render(props, node);
    expect(node.scrollTop).toBe(120);
    expect(onRead).not.toHaveBeenCalled();
    const jump = find(tree, item => item.type === 'button' && item.props?.['data-chat-jump'] !== undefined);
    expect(jump).toBeDefined(); jump.props.onClick();
    expect(node.scrollTop).toBe(800);
    expect(onRead).toHaveBeenCalledWith(2);
});
test('only a visible chat following latest marks incoming messages as read', () => {
    const node = { scrollTop: 0, scrollHeight: 800, clientHeight: 250 };
    const onRead = vi.fn();
    const props = { chatLog: [{ text: '消息' }, { text: '系统', isSystem: true }], isVisible: false, onRead };
    render(props, node);
    expect(node.scrollTop).toBe(0); expect(onRead).not.toHaveBeenCalled();
    render({ ...props, isVisible: true }, node);
    expect(node.scrollTop).toBe(800); expect(onRead).toHaveBeenCalledWith(1);
});
test('scrolling away from latest remembers the position for a later mount', () => {
    const scrollStateRef = { current: { top: 0, following: true } };
    const node = { scrollTop: 0, scrollHeight: 800, clientHeight: 250 };
    const { scroller } = render({ chatLog: [], scrollStateRef }, node);
    node.scrollTop = 150; scroller.props.onScroll({ currentTarget: node });
    expect(scrollStateRef.current).toEqual({ top: 150, following: false });
});

test('restores the same visible message after older entries are evicted, and falls back to the oldest when its anchor expires', () => {
    const scrollStateRef = { current: { top: 150, following: false, anchorId: 'entry-20', anchorOffset: -5 } };
    const entry = { dataset: { chatEntry: 'entry-20' }, getBoundingClientRect: () => ({ top: 45, bottom: 85 }) };
    const node = { scrollTop: 150, scrollHeight: 800, clientHeight: 250,
        querySelectorAll: () => [entry], getBoundingClientRect: () => ({ top: 100 }) };
    render({ chatLog: [{ id: 'entry-20', seq: 20 }], scrollStateRef }, node);
    expect(node.scrollTop).toBe(100);
    node.querySelectorAll = () => [];
    render({ chatLog: [{ id: 'entry-21', seq: 21 }], scrollStateRef }, node);
    expect(node.scrollTop).toBe(0);
});
test('IME confirmation does not submit a chat message', () => {
    const onSendChat = vi.fn();
    const node = { scrollTop: 0, scrollHeight: 0, clientHeight: 250 };
    const { tree } = render({ chatLog: [], draft: '正在输入', onSendChat, onDraftChange: vi.fn() }, node);
    const input = find(tree, item => item.type === 'textarea');
    input.props.onKeyDown({ key: 'Enter', isComposing: true, preventDefault: vi.fn() });
    expect(onSendChat).not.toHaveBeenCalled();
});

test('a send confirmation uses the latest read count after its message arrives', async () => {
    let confirm;
    const onSendChat = () => new Promise(resolve => { confirm = resolve; });
    const onRead = vi.fn();
    const props = { chatLog: [{ text: '旧消息' }], draft: '新消息', onSendChat, onRead };
    const node = { scrollTop: 0, scrollHeight: 800, clientHeight: 250 };
    const { tree } = render(props, node);
    const send = find(tree, item => item.props?.['aria-label'] === '发送消息');
    const sending = send.props.onClick({ preventDefault() {} });
    render({ ...props, chatLog: [...props.chatLog, { text: '新消息' }] }, node);
    confirm({ success: true }); await sending;
    expect(onRead.mock.calls.at(-1)).toEqual([2]);
});

test('returning to a foreground tab marks the visible latest messages as read', () => {
    document.visibilityState = 'hidden';
    const onRead = vi.fn();
    const node = { scrollTop: 0, scrollHeight: 800, clientHeight: 250 };
    render({ chatLog: [{ text: '新消息' }], onRead }, node);
    expect(onRead).not.toHaveBeenCalled();
    const listener = document.addEventListener.mock.calls.find(([name]) => name === 'visibilitychange')?.[1];
    expect(listener).toBeTypeOf('function');
    document.visibilityState = 'visible';
    listener();
    expect(onRead).toHaveBeenCalledWith(1);
});

test('system-only viewing and foreground/scroll events retain unread, while jumping restores a human view and preferences survive remount', () => {
    const displayStateRef = { current: { preferences: { filter: 'system', folded: true, expanded: [] }, scroll: {} } };
    const onRead = vi.fn();
    const scrollStateRef = { current: { top: 0, following: true } };
    const node = { scrollTop: 0, scrollHeight: 800, clientHeight: 250 };
    const props = { chatLog: [{ id: 'human', seq: 1, text: 'new' }, { id: 'system', seq: 2, isSystem: true, text: 'record' }], readCount: 0, onRead, displayStateRef, scrollStateRef };
    let result = render(props, node);
    result.scroller.props.onScroll({ currentTarget: node });
    document.addEventListener.mock.calls.find(([name]) => name === 'visibilitychange')[1]();
    expect(onRead).not.toHaveBeenCalled();
    const jump = find(result.tree, item => item.props?.['data-chat-jump'] !== undefined);
    expect(jump.props['aria-label']).toContain('条新聊天');
    jump.props.onClick();
    render(props, node);
    expect(onRead).toHaveBeenLastCalledWith(1);
    expect(displayStateRef.current.preferences.filter).toBe('chat');
    expect(displayStateRef.current.preferences.folded).toBe(true);
    hooks.states = []; hooks.refs = [];
    result = render(props, node);
    expect(find(result.tree, item => item.props?.['data-chat-filter'] === 'chat').props['aria-pressed']).toBe(true);
});

test('a pending send acknowledgement uses the current filter and waits for all/latest to render before clearing unread', async () => {
    let confirm;
    const onRead = vi.fn();
    const displayStateRef = { current: { preferences: { filter: 'all', folded: false, expanded: [] }, scroll: {} } };
    const props = { chatLog: [{ id: 'old', seq: 1 }], draft: 'send', readCount: 1, displayStateRef, onRead,
        onSendChat: () => new Promise(resolve => { confirm = resolve; }) };
    const node = { scrollTop: 0, scrollHeight: 800, clientHeight: 250 };
    let result = render(props, node);
    const sending = find(result.tree, item => item.props?.['aria-label'] === '发送消息').props.onClick({ preventDefault() {} });
    find(result.tree, item => item.props?.['data-chat-filter'] === 'system').props.onClick();
    const incoming = { ...props, chatLog: [...props.chatLog, { id: 'new', seq: 2, text: 'incoming' }] };
    render(incoming, node); onRead.mockClear();
    confirm({ success: true }); await sending;
    expect(displayStateRef.current.preferences.filter).toBe('all');
    expect(onRead).not.toHaveBeenCalled();
    result = render(incoming, node);
    expect(find(result.tree, item => item.props?.['data-chat-filter'] === 'all').props['aria-pressed']).toBe(true);
    expect(onRead).toHaveBeenLastCalledWith(2);
});

test('send confirmation updates Hub-owned preferences after the original panel has unmounted', async () => {
    let confirm;
    let preferences = { filter: 'all', folded: false, expanded: [] };
    const displayStateRef = { current: { preferences, scroll: {} } };
    const onDisplayChange = next => { preferences = next; };
    const node = { scrollTop: 0, scrollHeight: 800, clientHeight: 250 };
    const props = { chatLog: [], draft: 'send', displayStateRef, onDisplayChange,
        onSendChat: () => new Promise(resolve => { confirm = resolve; }) };
    const first = render({ ...props, displayPreferences: preferences }, node);
    const sending = find(first.tree, item => item.props?.['aria-label'] === '发送消息').props.onClick({ preventDefault() {} });
    find(first.tree, item => item.props?.['data-chat-filter'] === 'system').props.onClick();
    first.scroller.props.ref.current = null;
    hooks.states = []; hooks.refs = [];
    render({ ...props, displayPreferences: preferences }, node);
    confirm({ success: true }); await sending;
    const remounted = render({ ...props, displayPreferences: preferences }, node);
    expect(preferences.filter).toBe('all');
    expect(find(remounted.tree, item => item.props?.['data-chat-filter'] === 'all').props['aria-pressed']).toBe(true);
});
