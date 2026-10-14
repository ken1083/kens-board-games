import { expect, test, vi } from 'vitest';
import { handleTreasureHuntKeyDown } from './keyboard-controls.js';

function fixture(key = 'Enter') {
    const document = { body: {}, documentElement: {}, querySelectorAll: () => [] };
    const cell = {
        dataset: { r: '5', c: '5' }, disabled: false,
        getAttribute: () => 'true', focus: vi.fn(),
        closest: selector => selector === '[data-treasure-cell]' ? cell : null,
    };
    const next = { disabled: false, focus: vi.fn() };
    const board = { ownerDocument: document, contains: element => element === cell, querySelector: vi.fn(() => next) };
    const button = { disabled: false, click: vi.fn() };
    const cancel = vi.fn();
    const event = { key, target: cell, preventDefault: vi.fn() };
    return { event, cell, next, document, board, button, cancel };
}

test('Enter confirms an already selected grid cell through the existing action button', () => {
    const f = fixture();
    handleTreasureHuntKeyDown(f.event, f);
    expect(f.button.click).toHaveBeenCalledOnce();
    expect(f.event.preventDefault).toHaveBeenCalledOnce();
});

test('Enter on an unselected cell preserves native selection instead of submitting the previous cell', () => {
    const f = fixture();
    f.cell.getAttribute = () => 'false';
    handleTreasureHuntKeyDown(f.event, f);
    expect(f.button.click).not.toHaveBeenCalled();
    expect(f.event.preventDefault).not.toHaveBeenCalled();
});

test.each([
    ['ArrowUp', '4', '5'], ['ArrowDown', '6', '5'],
    ['ArrowLeft', '5', '4'], ['ArrowRight', '5', '6'],
])('%s moves focus without selecting or submitting', (key, r, c) => {
    const f = fixture(key);
    handleTreasureHuntKeyDown(f.event, f);
    expect(f.board.querySelector).toHaveBeenCalledWith(`[data-treasure-cell][data-r="${r}"][data-c="${c}"]`);
    expect(f.next.focus).toHaveBeenCalledOnce();
    expect(f.button.click).not.toHaveBeenCalled();
});

test('directional focus skips disabled cells but stops at the board edge', () => {
    const f = fixture('ArrowRight');
    f.board.querySelector.mockReturnValueOnce({ disabled: true }).mockReturnValueOnce(f.next);
    handleTreasureHuntKeyDown(f.event, f);
    expect(f.board.querySelector).toHaveBeenLastCalledWith('[data-treasure-cell][data-r="5"][data-c="7"]');
    expect(f.next.focus).toHaveBeenCalledOnce();
    f.cell.dataset.c = '9';
    f.board.querySelector.mockClear();
    handleTreasureHuntKeyDown(f.event, f);
    expect(f.board.querySelector).not.toHaveBeenCalled();
});

test('Enter from page background confirms, while a focused unrelated control keeps its native action', () => {
    const f = fixture();
    f.event.target = f.document.body;
    handleTreasureHuntKeyDown(f.event, f);
    expect(f.button.click).toHaveBeenCalledOnce();
    f.button.click.mockClear();
    f.event.target = { closest: () => null };
    handleTreasureHuntKeyDown(f.event, f);
    expect(f.button.click).not.toHaveBeenCalled();
});

test('Escape cancels a pending selection without confirming it', () => {
    const f = fixture('Escape');
    handleTreasureHuntKeyDown(f.event, f);
    expect(f.cancel).toHaveBeenCalledOnce();
    expect(f.button.click).not.toHaveBeenCalled();
});

test.each([
    { defaultPrevented: true }, { isComposing: true }, { keyCode: 229 },
    { ctrlKey: true }, { altKey: true }, { metaKey: true }, { shiftKey: true }, { repeat: true },
])('does not submit an unsafe keyboard event: %j', flags => {
    const f = fixture();
    Object.assign(f.event, flags);
    handleTreasureHuntKeyDown(f.event, f);
    expect(f.button.click).not.toHaveBeenCalled();
});

test.each(['input', 'dialog', 'disabled'])('does not act behind %s', boundary => {
    const f = fixture();
    if (boundary === 'input') f.event.target = { closest: selector => selector.includes('input') ? {} : null };
    if (boundary === 'dialog') f.document.querySelectorAll = () => [{ getClientRects: () => [{}] }];
    if (boundary === 'disabled') f.button.disabled = true;
    handleTreasureHuntKeyDown(f.event, f);
    expect(f.button.click).not.toHaveBeenCalled();
});
