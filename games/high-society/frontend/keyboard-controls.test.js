import { describe, expect, it, vi } from 'vitest';
import engine from '../backend/engine.js';
import { createRng } from '../../../shared/rng.js';
import { handleHighSocietyKeyDown } from './keyboard-controls.js';

function setup({ committed = false, reverse = false } = {}) {
    const game = engine.initializeGame(['A', 'B', 'C'].map(playerId => ({ playerId, name: playerId })), {}, { rng: createRng(reverse ? 17 : 1) });
    game.active = game.starter = 0;
    const player = game.players[0];
    if (committed) {
        player.bid = [6]; player.money = player.money.filter(value => value !== 6);
        game.players[1].bid = [8]; game.players[1].money = game.players[1].money.filter(value => value !== 8);
        game.highBid = 8; game.highBidder = 1;
    }
    let selected = [], locked = false, overlay = false;
    const actions = [];
    const doc = { body: {}, documentElement: {}, activeElement: null, querySelectorAll: () => overlay ? [{ getClientRects: () => [1] }] : [] };
    const button = (kind, click) => ({
        kind, click, get disabled() { return locked; },
        closest(selector) {
            if (selector.startsWith('input')) return null;
            if (selector.startsWith('button')) return this;
            if (selector.startsWith('.hsm-money')) return kind === 'nav' ? null : this;
            return null;
        },
    });
    const submit = type => {
        const action = { type, payload: { actionSeq: game.actionSeq, ...(type === 'BID' ? { cards: selected } : {}) } };
        expect(engine.processAction(game, 'A', action).success).toBe(true);
        actions.push(action); locked = true;
    };
    const bid = button('bid', () => submit('BID'));
    Object.defineProperty(bid, 'disabled', { get: () => locked || !selected.length || selected.reduce((a, b) => a + b, 0) + player.bid.reduce((a, b) => a + b, 0) <= game.highBid });
    const pass = button('pass', () => submit('PASS'));
    const chips = player.money.toSorted((a, b) => a - b).map(value => ({
        ...button('chip'), value,
        focus() { doc.activeElement = this; }, scrollIntoView: vi.fn(),
    }));
    const wallet = { contains: target => chips.includes(target), querySelectorAll: () => locked ? [] : chips,
        querySelector: () => chips.find(chip => selected.includes(chip.value)) };
    const root = { ownerDocument: doc, contains: target => [bid, pass, ...chips].includes(target),
        querySelector: selector => selector === '.hsm-money' ? wallet : selector.includes('"bid"') ? bid : selector.includes('"pass"') ? pass : null };
    const press = (key, target = doc.body, extra = {}) => {
        doc.activeElement = target;
        const event = { key, target, preventDefault: vi.fn(), ...extra };
        handleHighSocietyKeyDown(event, { root, locked, clearSelection: () => { selected = []; } });
        return event;
    };
    return { game, player, actions, chips, bid, pass, doc, press,
        select: values => { selected = values; }, selection: () => selected,
        lock: () => { locked = true; }, overlay: () => { overlay = true; } };
}

describe('High Society game shortcuts', () => {
    it.each(['chip', 'pass', 'blank'])('Enter submits the selected bid when focus is on %s', focus => {
        const h = setup({ committed: true }); h.select([4]);
        h.press('Enter', focus === 'chip' ? h.chips[0] : focus === 'pass' ? h.pass : h.doc.body);
        expect(h.actions).toMatchObject([{ type: 'BID', payload: { cards: [4] } }]);
        expect(h.player.bid).toEqual([6, 4]);
    });
    it('does not turn Enter into Pass when Bid is unavailable', () => {
        const h = setup({ committed: true });
        const before = structuredClone(h.game);
        expect(h.press('Enter', h.pass).preventDefault).toHaveBeenCalled();
        expect(h.game).toEqual(before); expect(h.actions).toEqual([]);
    });
    it.each([false, true])('P uses the real pass action in reverse=%s', reverse => {
        const h = setup({ committed: true, reverse });
        h.press('p');
        expect(h.actions).toMatchObject([{ type: 'PASS' }]);
        expect(h.player.money).toContain(6);
        if (reverse) expect(h.player.pendingFauxPas).toBe(true);
        else expect(h.game.passed).toContain(0);
    });
    it('Escape clears draft chips while preserving the committed bid and engine state', () => {
        const h = setup({ committed: true }); h.select([4]);
        const before = structuredClone(h.game);
        h.press('Escape', h.chips[0]);
        expect(h.selection()).toEqual([]); expect(h.game).toEqual(before);
    });
    it('arrows move focus without selecting, and Space remains native', () => {
        const h = setup();
        h.press('ArrowRight'); expect(h.doc.activeElement).toBe(h.chips[0]);
        h.press('ArrowRight', h.chips[0]); expect(h.doc.activeElement).toBe(h.chips[1]);
        h.press('ArrowLeft', h.chips[1]); expect(h.doc.activeElement).toBe(h.chips[0]);
        expect(h.press(' ', h.chips[0]).preventDefault).not.toHaveBeenCalled();
        expect(h.selection()).toEqual([]); expect(h.actions).toEqual([]);
    });
    it.each([{ repeat: true }, { isComposing: true }, { keyCode: 229 }, { ctrlKey: true }, { altKey: true }, { metaKey: true }, { shiftKey: true }])('blocks modified/repeated activation %j', extra => {
        const h = setup(); h.select([1]);
        expect(h.press('Enter', h.chips[0], extra).preventDefault).toHaveBeenCalled();
        h.press('p', h.pass, extra); expect(h.actions).toEqual([]);
    });
    it('blocks locked and modal gameplay without preventing native navigation or input', () => {
        const h = setup(); h.select([1]); h.lock();
        h.press('Enter', h.pass); h.press('p'); expect(h.actions).toEqual([]);
        const m = setup(); m.select([1]); m.overlay();
        m.press('Enter', m.chips[0]); m.press('p'); expect(m.actions).toEqual([]);
        const n = setup(); n.select([1]);
        const input = { closest: selector => selector.startsWith('input') ? input : null };
        expect(n.press('Enter', input).preventDefault).not.toHaveBeenCalled();
        const nav = { closest: selector => selector.startsWith('button') ? nav : null };
        n.press('Enter', nav); expect(n.actions).toEqual([]);
    });
});
