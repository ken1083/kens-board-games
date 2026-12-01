import { afterEach, expect, test, vi } from 'vitest';

const hooks = vi.hoisted(() => ({ effects: [] }));
vi.mock('react', () => ({ useEffect: effect => hooks.effects.push(effect) }));
import SettingsShortcut from './SettingsShortcut.jsx';

afterEach(() => { hooks.effects = []; vi.unstubAllGlobals(); });

function setup({ game = false, overlay = false, input = false } = {}) {
    const gear = { getClientRects: () => game ? [] : [{}], disabled: false, click: vi.fn(), focus: vi.fn() };
    const menuEntry = { getClientRects: () => [], disabled: false, click: vi.fn() };
    const more = { getClientRects: () => [{}], focus: vi.fn() };
    const document = {
        activeElement: { closest: () => input ? {} : null },
        querySelectorAll: vi.fn(selector => selector.includes('dialog') ? [{ getClientRects: () => overlay ? [{}] : [] }]
            : selector.includes('settings-trigger') ? [gear] : selector.includes('popovertarget') ? [more] : [menuEntry]),
        querySelector: vi.fn(() => game ? menuEntry : null),
        addEventListener: vi.fn(), removeEventListener: vi.fn(),
    };
    vi.stubGlobal('document', document);
    SettingsShortcut();
    const cleanup = hooks.effects.at(-1)();
    const listener = document.addEventListener.mock.calls[0][1];
    const press = overrides => { const event = { key: 's', preventDefault: vi.fn(), ...overrides }; listener(event); return event; };
    return { gear, menuEntry, more, document, cleanup, listener, press };
}

test('S clicks one visible settings entry and cleanup removes the exact handler', () => {
    const { gear, document, cleanup, listener, press } = setup();
    expect(press().preventDefault).toHaveBeenCalledOnce();
    expect(gear.focus).toHaveBeenCalledOnce();
    expect(gear.click).toHaveBeenCalledOnce();
    press({ key: 'o' });
    expect(gear.click).toHaveBeenCalledOnce();
    cleanup();
    expect(document.removeEventListener).toHaveBeenCalledWith('keydown', listener);
});

test('in-game S uses the existing menu entry with More as focus anchor', () => {
    const { menuEntry, more, press } = setup({ game: true });
    press();
    expect(more.focus).toHaveBeenCalledOnce();
    expect(menuEntry.click).toHaveBeenCalledOnce();
});

test.each(['repeat', 'isComposing', 'defaultPrevented', 'ctrlKey', 'altKey', 'metaKey', 'shiftKey'])('S ignores %s', flag => {
    const { gear, press } = setup();
    expect(press({ [flag]: true }).preventDefault).not.toHaveBeenCalled();
    expect(gear.click).not.toHaveBeenCalled();
});

test('input, IME fallback, and visible overlays keep their keyboard behavior', () => {
    for (const options of [{ input: true }, { overlay: true }, {}]) {
        const { gear, press } = setup(options);
        const event = press(Object.keys(options).length ? {} : { keyCode: 229 });
        expect(event.preventDefault).not.toHaveBeenCalled();
        expect(gear.click).not.toHaveBeenCalled();
    }
    const { gear, press } = setup();
    press({ target: { closest: () => ({}) } });
    expect(gear.click).not.toHaveBeenCalled();
});
