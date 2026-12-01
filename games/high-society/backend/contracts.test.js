import { describe, it, expect } from 'vitest';
import engine from './engine.js';
import { createRng } from '../../../shared/rng.js';
import { MONEY_DECK } from '../shared/constants.js';

const players = ['A', 'B', 'C'].map(playerId => ({ playerId, name: playerId }));
const cash = player => player.money.reduce((sum, value) => sum + value, 0);
const act = (state, type, extra = {}, id = state.players[state.active].id) =>
    engine.processAction(state, id, { type, payload: { ...extra, actionSeq: state.actionSeq ?? 0 } });

function fixedStarterState(seed = 1, roomData = {}) {
    const state = engine.initializeGame(players, roomData, { rng: createRng(seed) });
    state.starter = 0; state.active = 0;
    return state;
}

function fauxPasState(roomData = {}) {
    const state = fixedStarterState(17, roomData);
    for (const id of ['lux3', 'lux8']) {
        const index = state.deck.findIndex(card => card.id === id);
        state.players[0].tableau.push(state.deck.splice(index, 1)[0]);
    }
    return state;
}

describe('High Society authoritative action contract', () => {
    it('publishes only newly accepted log entries to the shared chat history', () => {
        const state = fixedStarterState();
        const logStart = state.log.length;
        const result = act(state, 'BID', { cards: [1, 2] });
        expect(result.chatMessages).toEqual([{
            text: 'A 出价至 $3,000。',
            message: { code: 'highSociety.bid', params: { name: 'A', amount: 3 } },
        }]);
        expect(result.chatMessages).toEqual(state.log.slice(logStart));
        const before = state.log.slice();
        expect(act(state, 'BID', { cards: [1, 1] })).not.toHaveProperty('chatMessages');
        expect(state.log).toEqual(before);
    });

    it('rejects a repeated reverse PASS after the same actor becomes the next starter', () => {
        const state = fixedStarterState(17);
        const action = { type: 'PASS', payload: { actionSeq: state.actionSeq ?? 0 } };
        expect(engine.processAction(state, 'A', action)).toMatchObject({ success: true });
        expect(state.current.id).toBe('lux6');
        const before = structuredClone(state);
        expect(engine.processAction(state, 'A', action)).toHaveProperty('error');
        expect(state).toEqual(before);
        expect(act(state, 'BID', { cards: [1, 2] })).toMatchObject({ success: true });
    });

    it.each([undefined, null, -1, 0.5, '0', 99])('rejects missing or invalid sequence %s without mutation', actionSeq => {
        const state = fixedStarterState();
        const before = structuredClone(state);
        expect(engine.processAction(state, 'A', { type: 'BID', payload: { cards: [1], actionSeq } }))
            .toHaveProperty('error');
        expect(state).toEqual(before);
    });

    it.each([[10, 10], [1, '2'], [1, null], [1, 1000], [], [1, {}], [1, 2.5]])(
        'rejects illegal money cards %j without spending or advancing the sequence', cards => {
            const state = fixedStarterState();
            const before = structuredClone(state);
            expect(act(state, 'BID', { cards })).toHaveProperty('error');
            expect(state).toEqual(before);
        },
    );
});

describe('automatic Faux Pas resolution', () => {
    it('removes the lowest luxury and continues immediately', () => {
        const state = fauxPasState();
        expect(state).not.toHaveProperty('settings');
        expect(act(state, 'PASS')).toMatchObject({ success: true });
        expect(state.players[0].tableau.map(card => card.id)).toEqual(['lux8']);
        expect(state.current.id).toBe('lux6');
        expect(state.phase).toBe('AUCTION');
        expect(state.discard).toContainEqual({ status: 'fauxpas' });
    });

    it('settles payments and discards automatically even with an obsolete CHOOSE room setting', () => {
        const state = fauxPasState({ settings: { 'high-society': { fauxPasDiscard: 'CHOOSE' } } });
        for (const cards of [[4], [6], [8]]) expect(act(state, 'BID', { cards })).toMatchObject({ success: true });
        expect(act(state, 'PASS')).toMatchObject({ success: true });
        expect(state.phase).toBe('AUCTION');
        expect(state.current.id).toBe('lux6');
        expect(state).not.toHaveProperty('pendingDiscard');
        expect(state.players[0].tableau.map(card => card.id)).toEqual(['lux8']);
        expect(state.players.map(cash)).toEqual([106, 100, 98]);
        expect(state.players.every(player => player.bid.length === 0)).toBe(true);
        const before = structuredClone(state);
        expect(act(state, 'DISCARD_LUXURY', { cardId: 'lux8' })).toHaveProperty('error');
        expect(state).toEqual(before);
        expect(state.active).toBe(0);
    });

    it('discards before immediately ending on the fourth green card in the same action', () => {
        const state = fauxPasState();
        const index = state.deck.findIndex(card => card.id === 'prestige1');
        state.deck.unshift(state.deck.splice(index, 1)[0]);
        state.greenCount = 3;
        expect(act(state, 'PASS')).toMatchObject({ success: true });
        expect(state.phase).toBe('ENDED');
        expect(state.greenCount).toBe(4);
        expect(state.players[0].tableau.map(card => card.id)).toEqual(['lux8']);
    });

    it('defers Faux Pas when there are no luxuries, then voids the next luxury', () => {
        const state = fixedStarterState(17);
        expect(act(state, 'PASS')).toMatchObject({ success: true });
        expect(state.players[0].pendingFauxPas).toBe(true);
        expect(state.phase).toBe('AUCTION');
        expect(act(state, 'BID', { cards: [1] })).toMatchObject({ success: true });
        expect(act(state, 'PASS')).toMatchObject({ success: true });
        const result = act(state, 'PASS');
        expect(result).toMatchObject({ success: true });
        expect(result.chatMessages.map(entry => entry.message)).toEqual([
            { code: 'highSociety.passed', params: { name: 'C', amount: 0 } },
            { code: 'highSociety.luxuryWon', params: { name: 'A', amount: 1, value: 6 } },
            { code: 'highSociety.luxuryDiscardedByFauxPas', params: { name: 'A', value: 6 } },
        ]);
        expect(state.players[0].pendingFauxPas).toBe(false);
        expect(state.players[0].tableau).toEqual([]);
        expect(state.discard).toContainEqual({ status: 'lux6' });
        expect(state.discard).toContainEqual({ status: 'fauxpas' });
    });

});

describe('spent money stays hidden', () => {
    it('publishes the payment total and won card together without the spent money cards', () => {
        const state = fixedStarterState();
        expect(act(state, 'BID', { cards: [1, 2] })).toMatchObject({ success: true });
        expect(act(state, 'PASS')).toMatchObject({ success: true });
        const result = act(state, 'PASS');
        expect(result.chatMessages.map(entry => entry.message)).toEqual([
            { code: 'highSociety.passed', params: { name: 'C', amount: 0 } },
            { code: 'highSociety.luxuryWon', params: { name: 'A', amount: 3, value: 5 } },
        ]);
    });

    it.each(['B', null, 'unknown'])('redacts spent denominations and owners for viewer %s', viewer => {
        const state = fixedStarterState();
        expect(act(state, 'BID', { cards: [12] })).toMatchObject({ success: true });
        expect(act(state, 'PASS')).toMatchObject({ success: true });
        expect(act(state, 'PASS')).toMatchObject({ success: true });
        state.discard.push({ status: 'lux3' });
        const before = structuredClone(state);
        const view = engine.getStateForPlayer(state, viewer);
        expect(view.discard).toEqual([{ status: 'lux3' }]);
        expect(view.players[0].money).toBeUndefined();
        expect(view.deck).toBeUndefined();
        expect(state).toEqual(before);
        expect(state.players[0].money).toEqual(MONEY_DECK.filter(value => value !== 12));
    });
});
