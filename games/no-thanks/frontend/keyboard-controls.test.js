import { expect, it, vi } from 'vitest';
import { handleNoThanksKeyDown } from './keyboard-controls.js';
import engine from '../backend/engine.js';
import { ACTIONS, GAME_PHASES } from '../shared/constants.js';

function setup() {
    const state = engine.initializeGame(['a', 'b', 'c'].map(id => ({ playerId: id, name: id })), {}, { rng: () => 0 });
    const player = state.players[state.currentPlayerIndex];
    let busy = false, locked = false;
    const actions = [];
    const body = { closest: () => null };
    const doc = { body, documentElement: {}, activeElement: body, querySelectorAll: () => [] };
    const buttons = Object.fromEntries([['pass', ACTIONS.PASS_CARD], ['take', ACTIONS.TAKE_CARD]].map(([name, type]) => [name, {
        get disabled() { return busy || state.phase !== GAME_PHASES.PLAYING || state.players[state.currentPlayerIndex].id !== player.id
            || (type === ACTIONS.PASS_CARD && player.chips === 0); },
        click: vi.fn(() => {
            const request = { type, payload: { roundId: state.roundId, actionSeq: state.actionSeq } };
            expect(engine.processAction(state, player.id, request).success).toBe(true);
            actions.push(request);
            busy = true;
        }),
    }]));
    const root = { ownerDocument: doc, contains: target => !target?.outside,
        querySelector: selector => buttons[selector.match(/"(.*?)"/)[1]] };
    const press = (key, extra = {}) => {
        const event = { key, target: doc.activeElement, preventDefault: vi.fn(), ...extra };
        handleNoThanksKeyDown(event, { root, locked });
        return event;
    };
    return { state, player, doc, root, buttons, actions, press, lock: () => { locked = true; } };
}

it.each(['n', 'N'])('%s refuses through the same legal engine action as the button', key => {
    const ui = setup();
    const chips = ui.player.chips;
    const event = ui.press(key);
    expect(ui.actions.map(action => action.type)).toEqual([ACTIONS.PASS_CARD]);
    expect(ui.player.chips).toBe(chips - 1);
    expect(ui.state.currentCardChips).toBe(1);
    expect(event.preventDefault).toHaveBeenCalledOnce();
});

it.each(['t', 'T'])('%s takes the card once while the request is pending', key => {
    const ui = setup();
    const card = ui.state.currentCard;
    ui.press(key); ui.press(key);
    expect(ui.actions.map(action => action.type)).toEqual([ACTIONS.TAKE_CARD]);
    expect(ui.player.cards).toEqual([card]);
});

it('N cannot refuse without chips, while T can still take', () => {
    const ui = setup();
    ui.player.chips = 0;
    ui.press('n');
    expect(ui.actions).toEqual([]);
    ui.press('t');
    expect(ui.actions.map(action => action.type)).toEqual([ACTIONS.TAKE_CARD]);
});

it.each(['waiting', 'finished', 'locked', 'missing-button'])('does not submit while %s', condition => {
    const ui = setup();
    if (condition === 'waiting') ui.state.currentPlayerIndex = (ui.state.currentPlayerIndex + 1) % 3;
    if (condition === 'finished') ui.state.phase = GAME_PHASES.GAME_OVER;
    if (condition === 'locked') ui.lock();
    if (condition === 'missing-button') { delete ui.buttons.pass; delete ui.buttons.take; }
    ui.press('n'); ui.press('t');
    expect(ui.actions).toEqual([]);
});

it.each([
    { repeat: true }, { isComposing: true }, { keyCode: 229 }, { ctrlKey: true },
    { altKey: true }, { metaKey: true }, { shiftKey: true }, { defaultPrevented: true },
])('ignores guarded key events: %j', extra => {
    const ui = setup();
    ui.press('n', extra); ui.press('t', extra);
    expect(ui.actions).toEqual([]);
});

it.each(['target', 'focus'])('preserves editable and navigation controls via event %s', source => {
    const ui = setup();
    const control = { closest: () => ({}) };
    if (source === 'focus') ui.doc.activeElement = control;
    const event = ui.press('t', source === 'target' ? { target: control } : { target: ui.doc.body });
    expect(ui.actions).toEqual([]);
    expect(event.preventDefault).not.toHaveBeenCalled();
});

it('pauses for visible overlays but ignores hidden overlay nodes', () => {
    const ui = setup();
    let visible = true;
    ui.doc.querySelectorAll = () => [{ getClientRects: () => visible ? [{}] : [] }];
    ui.press('t'); expect(ui.actions).toEqual([]);
    visible = false;
    ui.press('t'); expect(ui.actions).toHaveLength(1);
});

it('does not act outside the game root', () => {
    const ui = setup();
    ui.press('t', { target: { outside: true } });
    expect(ui.actions).toEqual([]);
});

it.each(['Enter', ' ', 'Tab', 'Escape', 'o', 'p', 'ArrowRight'])('leaves %s to native or shared controls', key => {
    const ui = setup();
    const event = ui.press(key);
    expect(ui.actions).toEqual([]);
    expect(event.preventDefault).not.toHaveBeenCalled();
});

it.each(['Enter', ' '])('blocks native %s repeats only on game-action buttons', key => {
    const ui = setup();
    const action = { closest: selector => selector === '[data-nt-action]' ? ui.buttons.take : null };
    const repeated = ui.press(key, { target: action, repeat: true });
    expect(repeated.preventDefault).toHaveBeenCalledOnce();
    expect(ui.press(key, { target: action }).preventDefault).not.toHaveBeenCalled();
    expect(ui.press(key, { repeat: true }).preventDefault).not.toHaveBeenCalled();
    expect(ui.actions).toEqual([]);
});
