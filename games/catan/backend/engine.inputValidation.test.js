import { describe, it, expect } from 'vitest';
import engine from './engine.js';
import { ACTIONS, PHASES, DEV_CARDS, ERRORS } from '../shared/constants.js';

function mainState() {
    const state = engine.initializeGame(
        ['a', 'b', 'c'].map(playerId => ({ playerId, name: playerId })),
        { settings: { catan: { redTokensNotAdjacent: false } } },
        { rng: () => 0 },
    );
    state.phase = PHASES.MAIN_PHASE;
    state.players[0].resources.WOOD = 8;
    state.players[1].resources.ORE = 3;
    return state;
}

function rejectUnchanged(state, type, payload, error) {
    const before = structuredClone(state);
    const action = JSON.parse(JSON.stringify({ type, payload }));
    expect(engine.processAction(state, 'a', action)).toEqual({ error });
    expect(state).toEqual(before);
}

describe('Catan resource input validation', () => {
    const invalidNames = ['constructor', '__proto__', 'toString', ['WOOD'], {}, null, 1];

    it.each(invalidNames.map(value => [value]))('rejects invalid bank give/want %j without changing state', value => {
        for (const payload of [{ give: value, want: 'ORE' }, { give: 'WOOD', want: value }]) {
            rejectUnchanged(mainState(), ACTIONS.TRADE_WITH_BANK, payload, ERRORS.INVALID_BANK_TRADE);
        }
    });

    it.each(['constructor', '__proto__', 'toString'])('rejects %s in trade and discard bags', key => {
        const bag = { [key]: 4 };
        for (const payload of [{ give: bag, want: { ORE: 1 } }, { give: { WOOD: 1 }, want: bag }]) {
            rejectUnchanged(mainState(), ACTIONS.PROPOSE_TRADE, payload, ERRORS.INVALID_TRADE);
        }
        const state = mainState();
        state.phase = PHASES.WAIT_DISCARD;
        state.pendingDiscards = { a: 4 };
        rejectUnchanged(state, ACTIONS.DISCARD_CARDS, { discards: bag }, ERRORS.INVALID_DISCARD);
    });

    it.each([[], null, 'WOOD', { WOOD: '4' }, { WOOD: -1 }, { WOOD: 0.5 }].map(value => [value]))(
        'rejects malformed resource bags %j', bag => {
            rejectUnchanged(mainState(), ACTIONS.PROPOSE_TRADE,
                { give: bag, want: { ORE: 1 } }, ERRORS.INVALID_TRADE);
            const state = mainState();
            state.phase = PHASES.WAIT_DISCARD;
            state.pendingDiscards = { a: 4 };
            rejectUnchanged(state, ACTIONS.DISCARD_CARDS, { discards: bag }, ERRORS.INVALID_DISCARD);
        },
    );

    it.each(invalidNames.map(value => [value]))('rejects invalid picker resource %j without consuming the choice/card', value => {
        const gold = mainState();
        gold.pendingGoldChoices = { a: 1 };
        rejectUnchanged(gold, ACTIONS.PICK_GOLD_RESOURCE, { resource: value }, ERRORS.INVALID_GOLD_PICK);
        for (const cardType of [DEV_CARDS.MONOPOLY, DEV_CARDS.YEAR_OF_PLENTY]) {
            const state = mainState();
            state.players[0].devCards = [{ type: cardType, boughtThisTurn: false }];
            rejectUnchanged(state, ACTIONS.PLAY_DEV_CARD,
                { cardType, resource: value, resources: ['WOOD', value] }, ERRORS.INVALID_DEV_CARD_PLAY);
        }
    });

    it('still discards actual resources and advances only after the required payment', () => {
        const state = mainState();
        state.phase = PHASES.WAIT_DISCARD;
        state.pendingDiscards = { a: 4 };
        const beforeBank = state.bank.WOOD;
        const result = engine.processAction(state, 'a', {
            type: ACTIONS.DISCARD_CARDS, payload: { discards: { WOOD: 4, ORE: 0 } },
        });
        expect(result.success).toBe(true);
        expect(state.players[0].resources.WOOD).toBe(4);
        expect(state.bank.WOOD).toBe(beforeBank + 4);
        expect(state.pendingDiscards).toBeUndefined();
    });

    it('pays four WOOD and receives one ORE in a valid bank trade', () => {
        const state = mainState();
        const result = engine.processAction(state, 'a', {
            type: ACTIONS.TRADE_WITH_BANK, payload: { give: 'WOOD', want: 'ORE' },
        });
        expect(result.success).toBe(true);
        expect(state.players[0].resources.WOOD).toBe(4);
        expect(state.players[0].resources.ORE).toBe(1);
        expect(state.bank.WOOD).toBe(23);
        expect(state.bank.ORE).toBe(18);
    });
});
