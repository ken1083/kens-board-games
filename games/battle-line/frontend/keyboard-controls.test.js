import { expect, test } from 'vitest';
import { handleBattleLineKeyDown, syncBattleLineTabStops } from './keyboard-controls.js';

function fixture(key, positions = [[0, 0], [0, 1], [2, 0], [2, 1]]) {
    const document = { body: {}, documentElement: {}, querySelectorAll: () => [] };
    const controls = positions.map(([lane, row]) => ({
        dataset: { blGroup: 'targets', blLane: String(lane), blRow: String(row) },
        disabled: false, tabIndex: -1, getClientRects: () => [1],
        closest(selector) { return selector === '[data-bl-group]' ? this : null; },
        focus() { document.activeElement = this; }, parentElement: null,
    }));
    controls[0].tabIndex = 0;
    document.activeElement = controls[0];
    const board = { ownerDocument: document, contains: target => controls.includes(target), querySelectorAll: () => controls };
    const button = { disabled: false, click() { document.submitted = true; }, ownerDocument: document };
    const actions = { ownerDocument: document, contains: target => target === button, querySelectorAll: () => [], querySelector: () => button };
    const event = { key, target: controls[0], preventDefault() { this.defaultPrevented = true; } };
    const cancel = () => { document.selection = null; };
    document.selection = 'pending';
    return { document, controls, board, actions, event, cancel };
}

test('target arrows skip empty battlefields, keep stack position and never select or submit', () => {
    const f = fixture('ArrowRight');
    f.event.target = f.controls[1];
    handleBattleLineKeyDown(f.event, f);
    expect(f.document.activeElement).toBe(f.controls[3]);
    expect(f.controls.map(control => control.tabIndex)).toEqual([-1, -1, -1, 0]);
    expect(f.document.selection).toBe('pending');
    expect(f.document.submitted).toBeUndefined();
    f.event = { ...f.event, key: 'ArrowUp', target: f.controls[3], defaultPrevented: false };
    handleBattleLineKeyDown(f.event, f);
    expect(f.document.activeElement).toBe(f.controls[2]);
});

test('navigation skips disabled choices and does not wrap at the last battlefield', () => {
    const f = fixture('ArrowRight');
    f.controls[2].disabled = true;
    f.controls[3].disabled = true;
    handleBattleLineKeyDown(f.event, f);
    expect(f.document.activeElement).toBe(f.controls[0]);
    expect(f.event.defaultPrevented).toBe(true);
});

test('tab stops retain focus within each collection and leave unavailable collections out', () => {
    const f = fixture('Tab');
    f.controls[0].disabled = true;
    f.controls[2].dataset.blGroup = 'hand';
    f.controls[3].dataset.blGroup = 'hand';
    f.document.activeElement = f.controls[3];
    syncBattleLineTabStops([f.board, f.actions]);
    expect(f.controls.map(control => control.tabIndex)).toEqual([-1, 0, -1, 0]);
});

test('Escape clears only local selection', () => {
    const f = fixture('Escape');
    handleBattleLineKeyDown(f.event, f);
    expect(f.document.selection).toBeNull();
    expect(f.document.submitted).toBeUndefined();
});

test.each(['hand', 'flags', 'decks', 'targets', 'discard'])('Enter on %s submits the main action without toggling the choice', group => {
    const f = fixture('Enter');
    f.controls[0].dataset.blGroup = group;
    handleBattleLineKeyDown(f.event, f);
    expect(f.document.submitted).toBe(true);
    expect(f.event.defaultPrevented).toBe(true);
    expect(f.document.selection).toBe('pending');
});

test('Enter with a disabled main action suppresses native choice activation', () => {
    const f = fixture('Enter');
    f.actions.querySelector().disabled = true;
    handleBattleLineKeyDown(f.event, f);
    expect(f.document.submitted).toBeUndefined();
    expect(f.event.defaultPrevented).toBe(true);
    expect(f.document.selection).toBe('pending');
});

test('Space on a choice keeps native selection without submitting', () => {
    const f = fixture(' ');
    handleBattleLineKeyDown(f.event, f);
    expect(f.document.submitted).toBeUndefined();
    expect(f.event.defaultPrevented).not.toBe(true);
});

test.each(['repeat', 'isComposing', 'ctrlKey', 'altKey', 'metaKey', 'shiftKey'])('%s blocks native selection and game navigation', guard => {
    const f = fixture('Enter');
    f.event[guard] = true;
    handleBattleLineKeyDown(f.event, f);
    expect(f.event.defaultPrevented).toBe(true);
    expect(f.document.submitted).toBeUndefined();
    expect(f.document.selection).toBe('pending');
});

test('visible overlays pause cancellation while hidden overlays do not', () => {
    const f = fixture('Escape');
    f.document.querySelectorAll = () => [{ getClientRects: () => [1] }];
    handleBattleLineKeyDown(f.event, f);
    expect(f.document.selection).toBe('pending');
    f.document.querySelectorAll = () => [{ getClientRects: () => [] }];
    handleBattleLineKeyDown(f.event, f);
    expect(f.document.selection).toBeNull();
});
