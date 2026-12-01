import { afterEach, beforeEach, expect, it, vi } from 'vitest';

const hooks = vi.hoisted(() => ({ refs: [], index: 0, effects: [], locale: 'en', setLocale: vi.fn(), setTheme: vi.fn() }));
vi.mock('react', () => ({
    useRef: initial => hooks.refs[hooks.index++] ||= { current: initial },
    useId: () => 'settings-test',
    useLayoutEffect: effect => hooks.effects.push(effect),
}));
vi.mock('../core/contexts/LocaleContext.jsx', () => ({ useLocale: () => ({ locale: hooks.locale, setLocale: hooks.setLocale }) }));
vi.mock('../i18n/useCopy.js', async () => {
    const { resources } = await import('../i18n/resources.js');
    return { useCopy: (namespace = 'common') => key => key.split('.').reduce((value, part) => value[part], resources[hooks.locale][namespace]) };
});
vi.mock('../core/contexts/ThemeContext', () => ({ useTheme: () => ({ theme: 'light', setTheme: hooks.setTheme }) }));
vi.mock('lucide-react', () => ({ X: () => null, Sun: () => null, Moon: () => null, Palette: () => null, Languages: () => null, Settings: () => null }));
import SettingsPanel from './SettingsPanel.jsx';

function findAll(tree, predicate) {
    if (!tree || typeof tree !== 'object') return [];
    const children = tree.props?.children;
    return [...(predicate(tree) ? [tree] : []), ...(Array.isArray(children) ? children.flat() : [children]).flatMap(child => findAll(child, predicate))];
}
function focusable(visible = true) {
    return { isConnected: true, getClientRects: () => visible ? [{}] : [], matches: () => false, closest: () => null, focus: vi.fn() };
}
let trigger;
let more;
let title;
let dialog;
let frames;
let otherDialog;
beforeEach(() => {
    hooks.refs = []; hooks.index = 0; hooks.effects = []; hooks.locale = 'en';
    vi.clearAllMocks();
    trigger = focusable(); more = focusable(); title = focusable(); frames = []; otherDialog = null;
    dialog = { showModal: vi.fn(), close: vi.fn(), querySelector: () => title, getBoundingClientRect: () => ({ left: 10, right: 400, top: 10, bottom: 500 }) };
    vi.stubGlobal('document', { activeElement: trigger, querySelector: () => otherDialog, querySelectorAll: () => [more] });
    vi.stubGlobal('requestAnimationFrame', callback => frames.push(callback));
});
afterEach(() => vi.unstubAllGlobals());

function render() {
    const onClose = vi.fn();
    const tree = SettingsPanel({ onClose });
    tree.props.ref.current = dialog;
    const cleanup = hooks.effects[0]();
    return { tree, onClose, cleanup };
}

it('opens a native modal, focuses its title, and returns focus after close', () => {
    const { cleanup } = render();
    expect(dialog.showModal).toHaveBeenCalledOnce();
    expect(title.focus).toHaveBeenCalledWith({ preventScroll: true });
    cleanup(); frames.forEach(frame => frame());
    expect(dialog.close).toHaveBeenCalledOnce();
    expect(trigger.focus).toHaveBeenCalledOnce();
});

it('returns focus to More when its popover entry is hidden and respects another modal', () => {
    trigger.getClientRects = () => [];
    const { cleanup } = render();
    cleanup(); frames.splice(0).forEach(frame => frame());
    expect(more.focus).toHaveBeenCalledOnce();
    otherDialog = {};
    cleanup(); frames.splice(0).forEach(frame => frame());
    expect(more.focus).toHaveBeenCalledOnce();
});

it('changes the global language from the dropdown and theme from its switch', () => {
    const { tree } = render();
    findAll(tree, node => node.type === 'select')[0].props.onChange({ target: { value: 'zh-TW' } });
    findAll(tree, node => node.props?.role === 'switch')[0].props.onClick();
    expect(hooks.setLocale).toHaveBeenCalledWith('zh-TW');
    expect(hooks.setTheme).toHaveBeenCalledWith('dark');
});

it('dismisses Escape except during IME composition', () => {
    const { tree, onClose } = render();
    const preventDefault = vi.fn();
    tree.props.onCompositionStart();
    tree.props.onKeyDownCapture({ key: 'Escape', nativeEvent: { isComposing: true }, preventDefault });
    tree.props.onCancel({ preventDefault });
    expect(onClose).not.toHaveBeenCalled();
    tree.props.onCompositionEnd();
    tree.props.onCancel({ preventDefault });
    expect(onClose).toHaveBeenCalledOnce();
    expect(preventDefault).toHaveBeenCalled();
});

it('wraps Tab and Shift+Tab around the close button, theme switch and language dropdown', () => {
    const { tree } = render();
    const close = { ...focusable(), tabIndex: 0 };
    const hidden = { ...focusable(false), tabIndex: 0 };
    const disabled = { ...focusable(), tabIndex: 0, matches: () => true };
    const themeSwitch = { ...focusable(), tabIndex: 0, type: 'button' };
    const languageSelect = { ...focusable(), tabIndex: 0, type: 'select-one' };
    dialog.querySelectorAll = () => [title, close, hidden, disabled, themeSwitch, languageSelect];
    const key = shiftKey => ({ key: 'Tab', shiftKey, currentTarget: dialog, preventDefault: vi.fn() });
    document.activeElement = languageSelect;
    const forward = key(false);
    tree.props.onKeyDownCapture(forward);
    expect(forward.preventDefault).toHaveBeenCalledOnce();
    expect(close.focus).toHaveBeenCalledOnce();
    document.activeElement = close;
    const backward = key(true);
    tree.props.onKeyDownCapture(backward);
    expect(backward.preventDefault).toHaveBeenCalledOnce();
    expect(languageSelect.focus).toHaveBeenCalledOnce();
    expect(hidden.focus).not.toHaveBeenCalled();
    expect(disabled.focus).not.toHaveBeenCalled();
    expect(themeSwitch.focus).not.toHaveBeenCalled();
    document.activeElement = title;
    tree.props.onKeyDownCapture(key(false));
    expect(close.focus).toHaveBeenCalledTimes(2);
    tree.props.onKeyDownCapture(key(true));
    expect(languageSelect.focus).toHaveBeenCalledTimes(2);
});

it('lets the native language picker handle Tab while an option has focus', () => {
    const { tree } = render();
    const option = { tagName: 'OPTION' };
    document.activeElement = option;
    dialog.contains = node => node === option;
    const query = vi.fn();
    dialog.querySelectorAll = query;
    for (const shiftKey of [false, true]) {
        const preventDefault = vi.fn();
        tree.props.onKeyDownCapture({ key: 'Tab', shiftKey, currentTarget: dialog, preventDefault });
        expect(preventDefault).not.toHaveBeenCalled();
    }
    expect(query).not.toHaveBeenCalled();
});

it('closes only when a pointer press and release are both outside the dialog bounds', () => {
    const { tree, onClose } = render();
    const inside = { target: dialog, currentTarget: dialog, clientX: 20, clientY: 20 };
    const outside = { ...inside, clientX: 0, clientY: 0 };
    tree.props.onPointerDown(inside); tree.props.onPointerUp(inside); tree.props.onClick(inside);
    tree.props.onPointerDown(inside); tree.props.onPointerUp(outside); tree.props.onClick(outside);
    expect(onClose).not.toHaveBeenCalled();
    tree.props.onPointerDown(outside); tree.props.onPointerUp(outside); tree.props.onClick(outside);
    expect(onClose).toHaveBeenCalledOnce();
});
