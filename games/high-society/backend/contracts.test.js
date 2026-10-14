import { describe, it, expect } from 'vitest';
import engine from './engine.js';
import { createRng } from '../../../shared/rng.js';
import { MONEY_DECK } from '../shared/constants.js';

const players = ['A', 'B', 'C'].map(playerId => ({ playerId, name: playerId }));
const cash = player => player.money.reduce((sum, value) => sum + value, 0);
const act = (state, type, extra = {}, id = state.players[state.active].id) =>
    engine.processAction(state, id, { type, payload: { ...extra, actionSeq: state.actionSeq ?? 0 } });

function fauxPasState(fauxPasDiscard) {
    const settings = fauxPasDiscard ? { 'high-society': { fauxPasDiscard } } : {};
    const state = engine.initializeGame(players, { settings }, { rng: createRng(17) });
    for (const id of ['lux3', 'lux8']) {
        const index = state.deck.findIndex(card => card.id === id);
        state.players[0].tableau.push(state.deck.splice(index, 1)[0]);
    }
    return state;
}

describe('High Society authoritative action contract', () => {
    it('rejects a repeated reverse PASS after the same actor becomes the next starter', () => {
        const state = engine.initializeGame(players, {}, { rng: createRng(17) });
        const action = { type: 'PASS', payload: { actionSeq: state.actionSeq ?? 0 } };
        expect(engine.processAction(state, 'A', action)).toEqual({ success: true });
        expect(state.current.id).toBe('lux6');
        const before = structuredClone(state);
        expect(engine.processAction(state, 'A', action)).toHaveProperty('error');
        expect(state).toEqual(before);
        expect(act(state, 'BID', { cards: [1, 2] })).toEqual({ success: true });
    });

    it.each([undefined, null, -1, 0.5, '0', 99])('rejects missing or invalid sequence %s without mutation', actionSeq => {
        const state = engine.initializeGame(players, {}, { rng: createRng(1) });
        const before = structuredClone(state);
        expect(engine.processAction(state, 'A', { type: 'BID', payload: { cards: [1], actionSeq } }))
            .toHaveProperty('error');
        expect(state).toEqual(before);
    });

    it.each([[10, 10], [1, '2'], [1, null], [1, 1000], [], [1, {}], [1, 2.5]])(
        'rejects illegal money cards %j without spending or advancing the sequence', cards => {
            const state = engine.initializeGame(players, {}, { rng: createRng(1) });
            const before = structuredClone(state);
            expect(act(state, 'BID', { cards })).toHaveProperty('error');
            expect(state).toEqual(before);
        },
    );
});

describe('Faux Pas room variant', () => {
    it('defaults to removing the lowest luxury and continues immediately', () => {
        const state = fauxPasState();
        expect(state.settings).toEqual({ fauxPasDiscard: 'LOWEST' });
        expect(act(state, 'PASS')).toEqual({ success: true });
        expect(state.players[0].tableau.map(card => card.id)).toEqual(['lux8']);
        expect(state.current.id).toBe('lux6');
        expect(state.phase).toBe('AUCTION');
        expect(state.discard).toContainEqual({ status: 'fauxpas' });
    });

    it('settles reverse payments once, waits for a choice, then reveals the next card', () => {
        const state = fauxPasState('CHOOSE');
        for (const cards of [[4], [6], [8]]) expect(act(state, 'BID', { cards })).toEqual({ success: true });
        expect(act(state, 'PASS')).toEqual({ success: true });
        expect(state.phase).toBe('DISCARD_LUXURY');
        expect(state.current.id).toBe('fauxpas');
        expect(state.pendingDiscard).toEqual({ playerId: 'A' });
        expect(state.players.map(cash)).toEqual([106, 100, 98]);
        expect(state.players.every(player => player.bid.length === 0)).toBe(true);
        const before = structuredClone(state);
        expect(act(state, 'PASS')).toHaveProperty('error');
        expect(act(state, 'BID', { cards: [1] })).toHaveProperty('error');
        expect(act(state, 'DISCARD_LUXURY', { cardId: 'lux3' }, 'B')).toHaveProperty('error');
        for (const cardId of [undefined, null, 3, 'lux10', 'prestige1']) {
            expect(act(state, 'DISCARD_LUXURY', { cardId })).toHaveProperty('error');
        }
        expect(state).toEqual(before);
        expect(act(state, 'DISCARD_LUXURY', { cardId: 'lux8' })).toEqual({ success: true });
        expect(state.players[0].tableau.map(card => card.id)).toEqual(['lux3']);
        expect(state.phase).toBe('AUCTION');
        expect(state.current.id).toBe('lux6');
        expect(state.pendingDiscard).toBeNull();
        expect(state.players.map(cash)).toEqual([106, 100, 98]);
        expect(state.active).toBe(0);
    });

    it('does not reveal the fourth green card until the required discard finishes', () => {
        const state = fauxPasState('CHOOSE');
        const index = state.deck.findIndex(card => card.id === 'prestige1');
        state.deck.unshift(state.deck.splice(index, 1)[0]);
        state.greenCount = 3;
        expect(act(state, 'PASS')).toEqual({ success: true });
        expect(state.phase).toBe('DISCARD_LUXURY');
        expect(state.greenCount).toBe(3);
        expect(act(state, 'DISCARD_LUXURY', { cardId: 'lux3' })).toEqual({ success: true });
        expect(state.phase).toBe('ENDED');
        expect(state.greenCount).toBe(4);
        expect(state.players[0].tableau.map(card => card.id)).toEqual(['lux8']);
    });

    it.each(['LOWEST', 'CHOOSE'])('%s defers Faux Pas when there are no luxuries, then voids the next luxury', fauxPasDiscard => {
        const state = engine.initializeGame(players, {
            settings: { 'high-society': { fauxPasDiscard } },
        }, { rng: createRng(17) });
        expect(act(state, 'PASS')).toEqual({ success: true });
        expect(state.players[0].pendingFauxPas).toBe(true);
        expect(state.phase).toBe('AUCTION');
        expect(act(state, 'BID', { cards: [1] })).toEqual({ success: true });
        expect(act(state, 'PASS')).toEqual({ success: true });
        expect(act(state, 'PASS')).toEqual({ success: true });
        expect(state.players[0].pendingFauxPas).toBe(false);
        expect(state.players[0].tableau).toEqual([]);
        expect(state.discard).toContainEqual({ status: 'lux6' });
        expect(state.discard).toContainEqual({ status: 'fauxpas' });
    });

    it.each(['anything', false, null])('rejects an invalid configured variant %s', fauxPasDiscard => {
        expect(() => engine.initializeGame(players, {
            settings: { 'high-society': { fauxPasDiscard } },
        })).toThrow();
    });
});

describe('spent money stays hidden', () => {
    it.each(['B', null, 'unknown'])('redacts spent denominations and owners for viewer %s', viewer => {
        const state = engine.initializeGame(players, {}, { rng: createRng(1) });
        expect(act(state, 'BID', { cards: [12] })).toEqual({ success: true });
        expect(act(state, 'PASS')).toEqual({ success: true });
        expect(act(state, 'PASS')).toEqual({ success: true });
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
