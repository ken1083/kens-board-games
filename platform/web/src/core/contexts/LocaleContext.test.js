import { afterEach, beforeEach, expect, it, vi } from 'vitest';

const hooks = vi.hoisted(() => ({ state: undefined, effects: [], callback: null }));
vi.mock('react', () => ({
    createContext: value => ({ Provider: 'provider', value }),
    useContext: context => context.value,
    useState(initial) {
        if (hooks.state === undefined) hooks.state = typeof initial === 'function' ? initial() : initial;
        return [hooks.state, value => { hooks.state = value; }];
    },
    useEffect: effect => { hooks.effects.push(effect); },
    useMemo: factory => factory(),
    useCallback: callback => { hooks.callback ??= callback; return hooks.callback; },
}));
import { LocaleProvider } from './LocaleContext.jsx';

let storage;
let listeners;
beforeEach(() => {
    hooks.state = undefined; hooks.effects = []; hooks.callback = null;
    storage = { getItem: vi.fn(() => null), setItem: vi.fn() };
    listeners = new Map();
    vi.stubGlobal('document', { documentElement: { lang: '' } });
    vi.stubGlobal('window', {
        localStorage: storage,
        navigator: { languages: ['fr-FR', 'zh-HK'] },
        addEventListener: vi.fn((name, callback) => listeners.set(name, callback)),
        removeEventListener: vi.fn(),
    });
});
afterEach(() => vi.unstubAllGlobals());

function render(props = {}) {
    hooks.effects = [];
    const tree = LocaleProvider(props);
    const cleanups = hooks.effects.map(effect => effect()).filter(Boolean);
    return { value: tree.props.value, cleanup: () => cleanups.forEach(cleanup => cleanup()) };
}

it('prefers saved locale and writes document language and storage after changes', () => {
    storage.getItem.mockReturnValue('en-US');
    const first = render();
    expect(first.value.locale).toBe('en');
    expect(document.documentElement.lang).toBe('en');
    first.value.setLocale('zh-TW');
    const next = render();
    expect(next.value.locale).toBe('zh-TW');
    expect(next.value.setLocale).toBe(first.value.setLocale);
    expect(storage.setItem).toHaveBeenLastCalledWith('boardgames.locale', 'zh-TW');
    expect(document.documentElement.lang).toBe('zh-TW');
    next.value.setLocale('fr');
    expect(render().value.locale).toBe('zh-TW');
});

it('keeps working when local storage reads and writes throw', () => {
    storage.getItem.mockImplementation(() => { throw new Error('blocked'); });
    storage.setItem.mockImplementation(() => { throw new Error('blocked'); });
    const { value } = render();
    expect(value.locale).toBe('zh-TW');
    value.setLocale('en');
    expect(render().value.locale).toBe('en');
});

it('updates across tabs and removes the same storage listener', () => {
    const { cleanup } = render();
    const listener = listeners.get('storage');
    listener({ key: 'unrelated', newValue: 'en' });
    expect(hooks.state).toBe('zh-TW');
    listener({ key: 'boardgames.locale', newValue: 'en' });
    expect(hooks.state).toBe('en');
    listener({ key: 'boardgames.locale', newValue: null });
    expect(hooks.state).toBe('zh-TW');
    cleanup();
    expect(window.removeEventListener).toHaveBeenCalledWith('storage', listener);
});

it('uses the review override and initializes without window', () => {
    expect(render({ initialLocale: 'zh-CN' }).value.locale).toBe('zh-CN');
    hooks.state = undefined;
    vi.stubGlobal('window', undefined);
    // Server rendering evaluates state initializers but never runs effects.
    expect(LocaleProvider({}).props.value.locale).toBe('en');
    expect(storage.getItem).not.toHaveBeenCalled();
});
