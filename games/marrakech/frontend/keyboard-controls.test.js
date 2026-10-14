import { expect, test, vi } from 'vitest';
import { handleMarrakechKeyDown } from './keyboard-controls.js';

function fixture(key = 'Enter') {
    const document = { body: {}, documentElement: {}, querySelectorAll: () => [] };
    const cell = {
        dataset: { marrakechCell: '3-3' }, disabled: false, focus: vi.fn(),
        getAttribute: () => 'true',
        closest: selector => selector === '[data-marrakech-cell]' ? cell : null,
    };
    const next = { disabled: false, focus: vi.fn() };
    const board = { ownerDocument: document, contains: item => item === cell, querySelector: vi.fn(() => next) };
    const direction = { getAttribute: () => 'true', focus: vi.fn(), closest: selector => selector === '[data-marrakech-direction]' ? direction : null };
    const otherDirection = { focus: vi.fn() };
    const button = { disabled: false, click: vi.fn() };
    const actions = {
        contains: item => item === direction || item === button,
        querySelector: selector => selector === '[data-marrakech-confirm]' ? button : null,
        querySelectorAll: () => [direction, otherDirection],
    };
    const cancel = vi.fn();
    const event = { key, target: cell, preventDefault: vi.fn() };
    return { event, document, cell, next, board, actions, button, cancel, direction, otherDirection };
}

test.each(['cell', 'direction', 'background'])('Enter confirms a selected %s through the visible enabled action', target => {
    const f = fixture();
    f.event.target = target === 'cell' ? f.cell : target === 'direction' ? f.direction : f.document.body;
    handleMarrakechKeyDown(f.event, f);
    expect(f.button.click).toHaveBeenCalledOnce();
    expect(f.event.preventDefault).toHaveBeenCalledOnce();
});

test.each(['cell', 'direction'])('unselected %s retains native Enter/Space selection', target => {
    const f = fixture();
    f.event.target = f[target];
    f[target].getAttribute = () => 'false';
    handleMarrakechKeyDown(f.event, f);
    f.event.key = ' ';
    handleMarrakechKeyDown(f.event, f);
    expect(f.button.click).not.toHaveBeenCalled();
    expect(f.event.preventDefault).not.toHaveBeenCalled();
});

test('partial rug selection retains native Enter toggling but Escape clears it', () => {
    const f = fixture();
    f.button.disabled = true;
    handleMarrakechKeyDown(f.event, f);
    expect(f.event.preventDefault).not.toHaveBeenCalled();
    f.event.key = 'Escape';
    handleMarrakechKeyDown(f.event, f);
    expect(f.cancel).toHaveBeenCalledOnce();
    expect(f.event.preventDefault).toHaveBeenCalledOnce();
});

test.each([
    ['ArrowUp', '2-3'], ['ArrowDown', '4-3'], ['ArrowLeft', '3-2'], ['ArrowRight', '3-4'],
])('%s moves grid focus without selecting', (key, coordinate) => {
    const f = fixture(key);
    handleMarrakechKeyDown(f.event, f);
    expect(f.board.querySelector).toHaveBeenCalledWith(`[data-marrakech-cell="${coordinate}"]`);
    expect(f.next.focus).toHaveBeenCalledOnce();
    expect(f.button.click).not.toHaveBeenCalled();
});

test('grid arrows skip unavailable squares without wrapping', () => {
    const f = fixture('ArrowRight');
    f.board.querySelector.mockReturnValueOnce({ disabled: true }).mockReturnValueOnce(f.next);
    handleMarrakechKeyDown(f.event, f);
    expect(f.board.querySelector).toHaveBeenLastCalledWith('[data-marrakech-cell="3-5"]');
    f.cell.dataset.marrakechCell = '3-6';
    f.board.querySelector.mockClear();
    handleMarrakechKeyDown(f.event, f);
    expect(f.board.querySelector).not.toHaveBeenCalled();
});

test('direction arrows move focus without choosing or confirming', () => {
    const f = fixture('ArrowRight');
    f.event.target = f.direction;
    handleMarrakechKeyDown(f.event, f);
    expect(f.otherDirection.focus).toHaveBeenCalledOnce();
    expect(f.button.click).not.toHaveBeenCalled();
});

test.each([
    { defaultPrevented: true }, { repeat: true }, { isComposing: true }, { keyCode: 229 },
    { ctrlKey: true }, { altKey: true }, { metaKey: true }, { shiftKey: true },
])('unsafe events cannot confirm: %j', flags => {
    const f = fixture();
    Object.assign(f.event, flags);
    handleMarrakechKeyDown(f.event, f);
    expect(f.button.click).not.toHaveBeenCalled();
});

test.each(['input', 'activeInput', 'dialog', 'animation', 'unrelated'])('does not act during %s', boundary => {
    const f = fixture();
    if (boundary === 'input') f.event.target = { closest: selector => selector.includes('input') ? {} : null };
    if (boundary === 'activeInput') f.document.activeElement = { closest: () => ({}) };
    if (boundary === 'dialog') f.document.querySelectorAll = () => [{ getClientRects: () => [{}] }];
    if (boundary === 'animation') f.actions.querySelector = () => ({});
    if (boundary === 'unrelated') f.event.target = { closest: () => null };
    handleMarrakechKeyDown(f.event, f);
    expect(f.button.click).not.toHaveBeenCalled();
});
