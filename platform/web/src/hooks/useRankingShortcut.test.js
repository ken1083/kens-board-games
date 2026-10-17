import { expect, it, vi } from 'vitest';
import { handleRankingEnter } from './useRankingShortcut.js';

function setup() {
    const body = { closest: () => null };
    const doc = { body, documentElement: {}, activeElement: body, querySelectorAll: () => [] };
    const root = { contains: node => !node?.outside };
    const button = { ownerDocument: doc, disabled: false, getClientRects: () => [1], closest: () => root, click: vi.fn() };
    const press = extra => {
        const event = { key: 'Enter', target: body, preventDefault: vi.fn(), ...extra };
        handleRankingEnter(event, button);
        return event;
    };
    return { doc, button, press };
}

it('terminal Enter opens the visible ranking entry without game actions or participant permission', () => {
    const ui = setup();
    expect(ui.press().preventDefault).toHaveBeenCalledOnce();
    expect(ui.button.click).toHaveBeenCalledOnce();
});

it.each([
    { key: ' ' }, { repeat: true }, { isComposing: true }, { keyCode: 229 },
    { ctrlKey: true }, { altKey: true }, { metaKey: true }, { shiftKey: true }, { defaultPrevented: true },
    { target: { outside: true } }, { target: { closest: () => ({}) } },
])('ranking Enter respects its key and focus boundary: %j', guard => {
    const ui = setup();
    ui.press(guard);
    expect(ui.button.click).not.toHaveBeenCalled();
});

it.each(['disabled', 'hidden', 'overlay', 'editable-focus', 'no-game-root'])('does not open rankings while %s', condition => {
    const ui = setup();
    if (condition === 'disabled') ui.button.disabled = true;
    if (condition === 'hidden') ui.button.getClientRects = () => [];
    if (condition === 'overlay') ui.doc.querySelectorAll = () => [{ getClientRects: () => [1] }];
    if (condition === 'editable-focus') ui.doc.activeElement = { closest: () => ({}) };
    if (condition === 'no-game-root') ui.button.closest = () => null;
    ui.press();
    expect(ui.button.click).not.toHaveBeenCalled();
});

it('missing or unmounted terminal entries cannot open a ranking', () => {
    expect(() => handleRankingEnter({ key: 'Enter' }, null)).not.toThrow();
});
