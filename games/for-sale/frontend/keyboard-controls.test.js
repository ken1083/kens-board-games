import { describe, expect, it, vi } from 'vitest';
import engine from '../backend/engine.js';
import { ACTIONS, PHASES } from '../shared/constants.js';
import { getBidLimits } from './model.js';
import { handleForSaleKeyDown } from './keyboard-controls.js';

function setup(phase = PHASES.BUYING) {
    const game = engine.initializeGame(['A', 'B', 'C'].map(id => ({ playerId: id, name: id })), {}, { rng: () => 0 });
    game.phase = phase;
    const player = game.players[0];
    if (phase === PHASES.SELLING) player.properties = [3, 18, 27];
    let amount = 1, selected = null, locked = false;
    const actions = [];
    const commit = action => {
        expect(engine.processAction(game, 'A', action).success).toBe(true);
        actions.push(action);
        locked = true;
    };
    const buyingDisabled = () => locked || game.phase !== PHASES.BUYING || game.currentPlayerIndex !== 0;
    const sellingDisabled = () => locked || game.phase !== PHASES.SELLING || player.playedProperty !== null;
    const button = (disabled, click) => ({
        get disabled() { return disabled(); }, click,
        closest(selector) { return selector.startsWith('button') || selector.startsWith('.fs-controls') ? this : null; },
    });
    const buttons = {
        increase: button(() => buyingDisabled() || amount >= getBidLimits(game, player).max, () => amount++),
        decrease: button(() => buyingDisabled() || amount <= getBidLimits(game, player).min, () => amount--),
        bid: button(() => buyingDisabled() || amount < getBidLimits(game, player).min || amount > getBidLimits(game, player).max,
            () => commit({ type: ACTIONS.BID, payload: { amount } })),
        pass: button(buyingDisabled, () => commit({ type: ACTIONS.PASS, payload: {} })),
        play: button(() => sellingDisabled() || selected === null,
            () => commit({ type: ACTIONS.PLAY_PROPERTY, payload: { property: selected } })),
    };
    const rankings = {
        click: vi.fn(),
        closest(selector) {
            return selector.startsWith('button') || selector === '.fs-controls button, .fs-property-button' ? this : null;
        },
    };
    const document = { activeElement: null, querySelectorAll: () => [] };
    const cards = [3, 18, 27].map(property => ({
        get disabled() { return sellingDisabled(); },
        get selected() { return selected === property; },
        focus() { document.activeElement = this; },
        scrollIntoView: vi.fn(),
        closest(selector) { return selector.startsWith('button') || selector.startsWith('.fs-controls') ? this : null; },
    }));
    const hand = {
        contains: target => cards.includes(target),
        querySelectorAll: () => cards.filter(card => !card.disabled),
        querySelector: () => cards.find(card => card.selected),
    };
    const root = {
        ownerDocument: document,
        contains: target => target?.outside !== true,
        querySelector: selector => selector === '.fs-hand' ? hand
            : selector === '.fs-rankings-button' ? rankings : buttons[selector.match(/"(.*?)"/)[1]],
    };
    const press = (key, extra = {}) => {
        const event = { key, target: document.activeElement, preventDefault: vi.fn(), ...extra };
        handleForSaleKeyDown(event, { root, phase: game.phase, locked, clearSelection: () => { selected = null; } });
        return event;
    };
    return { game, player, actions, buttons, cards, document, rankings, press,
        get amount() { return amount; }, get selected() { return selected; },
        select: value => { selected = value; }, lock: () => { locked = true; },
    };
}

describe('For Sale keyboard actions', () => {
    it.each([false, true])('Enter from terminal game content opens rankings with spectator lock=%s', spectator => {
        const ui = setup(PHASES.GAME_OVER);
        if (spectator) ui.lock();
        const event = ui.press('Enter');
        expect(ui.rankings.click).toHaveBeenCalledOnce();
        expect(event.preventDefault).toHaveBeenCalledOnce();
        expect(ui.actions).toEqual([]);
    });

    it.each(['Enter', ' '])('spectator rankings retain native focused %j activation', key => {
        const ui = setup(PHASES.GAME_OVER);
        ui.lock();
        ui.document.activeElement = ui.rankings;
        expect(ui.press(key).preventDefault).not.toHaveBeenCalled();
        expect(ui.actions).toEqual([]);
    });

    it.each(['overlay', 'input', 'navigation', 'repeat', 'ime', 'ctrl', 'shift', 'outside'])('terminal Enter respects %s', guard => {
        const ui = setup(PHASES.GAME_OVER);
        const extra = {};
        if (guard === 'overlay') ui.document.querySelectorAll = () => [{ getClientRects: () => [1] }];
        if (guard === 'input') extra.target = { closest: selector => selector.startsWith('input') ? {} : null };
        if (guard === 'navigation') extra.target = { closest: selector => selector.startsWith('button') ? {} : null };
        if (guard === 'repeat') extra.repeat = true;
        if (guard === 'ime') extra.isComposing = true;
        if (guard === 'ctrl') extra.ctrlKey = true;
        if (guard === 'shift') extra.shiftKey = true;
        if (guard === 'outside') extra.target = { outside: true };
        ui.press('Enter', extra);
        expect(ui.rankings.click).not.toHaveBeenCalled();
        expect(ui.actions).toEqual([]);
    });

    it('changes the bid in whole Bills within the same limits as the buttons', () => {
        const ui = setup();
        ui.press('-'); expect(ui.amount).toBe(1);
        ui.press('+', { shiftKey: true }); expect(ui.amount).toBe(2);
        ui.press('-'); expect(ui.amount).toBe(1);
        for (let i = 0; i < 40; i++) ui.press('+');
        expect(ui.amount).toBe(28);
        expect(ui.actions).toEqual([]);
    });

    it.each([['=', false], ['+', true]])('%s increases by one Bill and respects the maximum', (key, shiftKey) => {
        const ui = setup();
        ui.press(key, { shiftKey }); expect(ui.amount).toBe(2);
        for (let i = 0; i < 40; i++) ui.press(key, { shiftKey });
        expect(ui.amount).toBe(28);
        ui.press('Enter');
        expect(ui.actions).toEqual([{ type: ACTIONS.BID, payload: { amount: 28 } }]);
        expect(ui.player).toMatchObject({ bills: 0, bid: 28 });
    });

    it.each([['-', false], ['_', true]])('%s decreases by one Bill and respects the minimum', (key, shiftKey) => {
        const ui = setup();
        ui.press('+'); ui.press('+');
        ui.press(key, { shiftKey }); expect(ui.amount).toBe(2);
        ui.press(key, { shiftKey }); ui.press(key, { shiftKey });
        expect(ui.amount).toBe(1);
        ui.press('Enter');
        expect(ui.actions).toEqual([{ type: ACTIONS.BID, payload: { amount: 1 } }]);
        expect(ui.player).toMatchObject({ bills: 27, bid: 1 });
    });

    it('Enter sends exactly one legal bid through the engine', () => {
        const ui = setup();
        ui.press('+'); ui.press('Enter'); ui.press('Enter');
        expect(ui.actions).toEqual([{ type: ACTIONS.BID, payload: { amount: 2 } }]);
        expect(ui.player).toMatchObject({ bills: 26, bid: 2 });
    });

    it.each(['p', 'P'])('%s passes explicitly even when no bid is affordable', key => {
        const ui = setup();
        ui.player.bills = 0;
        ui.press('Enter'); expect(ui.actions).toEqual([]);
        ui.press(key);
        expect(ui.actions).toEqual([{ type: ACTIONS.PASS, payload: {} }]);
        expect(ui.player.properties).toHaveLength(1);
    });

    it.each([PHASES.SELLING, PHASES.GAME_OVER, 'other-turn', 'locked'])('buying shortcuts cannot act in %s', condition => {
        const ui = setup();
        if (condition === 'other-turn') ui.game.currentPlayerIndex = 1;
        else if (condition === 'locked') ui.lock();
        else ui.game.phase = condition;
        for (const key of ['=', '+', '-', '_', 'p', 'Enter']) ui.press(key);
        expect(ui.actions).toEqual([]);
        expect(ui.amount).toBe(1);
    });

    it('arrows only focus cards, reveal them locally and stop at the hand boundaries', () => {
        const ui = setup(PHASES.SELLING);
        ui.press('ArrowRight'); expect(ui.document.activeElement).toBe(ui.cards[0]);
        ui.press('ArrowRight'); expect(ui.document.activeElement).toBe(ui.cards[1]);
        ui.press('ArrowRight'); ui.press('ArrowRight');
        expect(ui.document.activeElement).toBe(ui.cards[2]);
        expect(ui.cards[2].scrollIntoView).toHaveBeenCalledWith({ block: 'nearest', inline: 'nearest' });
        ui.press('ArrowLeft'); expect(ui.document.activeElement).toBe(ui.cards[1]);
        expect(ui.selected).toBeNull();
        expect(ui.actions).toEqual([]);
    });

    it('Escape cancels only the local selection, then Enter submits the selected owned card', () => {
        const ui = setup(PHASES.SELLING);
        ui.select(18); ui.press('Escape'); expect(ui.selected).toBeNull();
        ui.press('Enter'); expect(ui.actions).toEqual([]);
        ui.select(27); ui.press('Enter');
        expect(ui.actions).toEqual([{ type: ACTIONS.PLAY_PROPERTY, payload: { property: 27 } }]);
        expect(ui.player.playedProperty).toBe(27);
    });

    it('keeps navigation Enter native instead of submitting the game action', () => {
        const ui = setup(PHASES.SELLING);
        ui.select(18);
        const event = ui.press('Enter', { target: { closest: selector => selector.startsWith('button') ? {} : null } });
        expect(ui.actions).toEqual([]);
        expect(event.preventDefault).not.toHaveBeenCalled();
    });

    it.each(['increase', 'decrease', 'pass', 'bid'])('Enter on %s confirms Bid without activating the focused control', control => {
        const ui = setup();
        ui.press('+');
        ui.document.activeElement = ui.buttons[control];
        const event = ui.press('Enter');
        expect(ui.actions).toEqual([{ type: ACTIONS.BID, payload: { amount: 2 } }]);
        expect(ui.amount).toBe(2);
        expect(event.preventDefault).toHaveBeenCalledOnce();
    });

    it('Enter on a different property submits the selection and never selects the focused property', () => {
        const ui = setup(PHASES.SELLING);
        ui.select(18);
        ui.document.activeElement = ui.cards[2];
        const event = ui.press('Enter');
        expect(ui.actions).toEqual([{ type: ACTIONS.PLAY_PROPERTY, payload: { property: 18 } }]);
        expect(ui.selected).toBe(18);
        expect(event.preventDefault).toHaveBeenCalledOnce();
    });

    it('Enter without a selection prevents native property selection', () => {
        const ui = setup(PHASES.SELLING);
        ui.document.activeElement = ui.cards[1];
        const event = ui.press('Enter');
        expect(ui.selected).toBeNull();
        expect(ui.actions).toEqual([]);
        expect(event.preventDefault).toHaveBeenCalledOnce();
    });

    it('Enter on Pass cannot fall back to Pass when Bid is unaffordable', () => {
        const ui = setup();
        ui.player.bills = 0;
        ui.document.activeElement = ui.buttons.pass;
        const event = ui.press('Enter');
        expect(ui.actions).toEqual([]);
        expect(event.preventDefault).toHaveBeenCalledOnce();
    });

    it.each(['locked', 'submitted', 'overlay', 'repeat', 'ime', 'ctrl', 'shift'])('Enter cannot activate a property while %s', guard => {
        const ui = setup(PHASES.SELLING);
        ui.select(18);
        ui.document.activeElement = ui.cards[2];
        const extra = {};
        if (guard === 'locked') ui.lock();
        if (guard === 'submitted') ui.player.playedProperty = 18;
        if (guard === 'overlay') ui.document.querySelectorAll = () => [{ getClientRects: () => [1] }];
        if (guard === 'repeat') extra.repeat = true;
        if (guard === 'ime') extra.isComposing = true;
        if (guard === 'ctrl') extra.ctrlKey = true;
        if (guard === 'shift') extra.shiftKey = true;
        const event = ui.press('Enter', extra);
        expect(ui.actions).toEqual([]);
        expect(ui.selected).toBe(18);
        expect(event.preventDefault).toHaveBeenCalledOnce();
    });

    it('Space on a game control retains native activation', () => {
        const ui = setup(PHASES.SELLING);
        ui.document.activeElement = ui.cards[1];
        expect(ui.press(' ').preventDefault).not.toHaveBeenCalled();
        expect(ui.actions).toEqual([]);
    });

    it('leaves arrow navigation on other focused controls alone', () => {
        const ui = setup(PHASES.SELLING);
        ui.document.activeElement = { closest: () => ({}) };
        const event = ui.press('ArrowRight');
        expect(event.preventDefault).not.toHaveBeenCalled();
    });

    it.each([
        { defaultPrevented: true }, { repeat: true }, { isComposing: true }, { keyCode: 229 },
        { ctrlKey: true }, { altKey: true }, { metaKey: true },
        { target: { outside: true } }, { target: { closest: selector => selector.startsWith('input') ? {} : null } },
    ])('ignores guarded gameplay events %j', guard => {
        const ui = setup();
        for (const key of ['=', '+', '-', '_', 'p', 'Enter']) ui.press(key, guard);
        expect(ui.actions).toEqual([]);
        expect(ui.amount).toBe(1);
    });

    it('still ignores unrelated Shift combinations', () => {
        const ui = setup();
        for (const key of ['P', 'Enter', 'ArrowRight']) ui.press(key, { shiftKey: true });
        expect(ui.actions).toEqual([]);
        expect(ui.amount).toBe(1);
    });

    it('does not trigger background actions underneath a visible menu or dialog', () => {
        const ui = setup();
        ui.document.querySelectorAll = () => [{ getClientRects: () => [1] }];
        for (const key of ['=', '+', '-', '_', 'p', 'Enter']) ui.press(key);
        expect(ui.actions).toEqual([]);
        expect(ui.amount).toBe(1);
    });

    it.each(['locked', 'submitted'])('sale selection and submission stay disabled when %s', condition => {
        const ui = setup(PHASES.SELLING);
        ui.select(18);
        if (condition === 'locked') ui.lock();
        else ui.player.playedProperty = 18;
        ui.press('ArrowRight'); ui.press('Escape'); ui.press('Enter');
        expect(ui.actions).toEqual([]);
        expect(ui.selected).toBe(18);
        expect(ui.document.activeElement).toBeNull();
    });
});
