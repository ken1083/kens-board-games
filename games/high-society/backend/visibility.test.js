import { describe, it, expect } from 'vitest';
import { getPublicState } from './visibility.js';

function state(phase = 'AUCTION') {
    return {
        phase,
        players: [
            { id: 'A', name: 'A', seatIndex: 0, money: [1, 2, 25], bid: [10], tableau: [{ id: 'lux5', type: 'LUXURY', value: 5 }], pendingFauxPas: false, castOut: false },
            { id: 'B', name: 'B', seatIndex: 1, money: [3, 4], bid: [], tableau: [], pendingFauxPas: false, castOut: false },
        ],
        deck: [{ id: 'lux9' }, { id: 'prestige1' }],
        discard: [], current: { id: 'lux5' }, mode: 'NORMAL', greenCount: 0,
        starter: 0, active: 0, highBid: 10, highBidder: 0, passed: [],
        winnerIds: null, allCastOut: false, log: [],
    };
}

describe('getPublicState', () => {
    it('hides opponents remaining money during play', () => {
        const view = getPublicState(state(), 'A');
        const self = view.players.find(p => p.id === 'A');
        const opp = view.players.find(p => p.id === 'B');
        expect(self.money).toEqual([1, 2, 25]);
        expect(opp.money).toBeUndefined();
        expect(opp).not.toHaveProperty('moneyCount');
    });
    it.each(['A', null, 'unknown'])('does not reveal hidden hand size to viewer %s', viewer => {
        const first = state();
        const second = state();
        second.players[1].money = [25];
        expect(getPublicState(first, viewer)).toEqual(getPublicState(second, viewer));
        expect(first.players[1].money).toEqual([3, 4]);
    });
    it('removes an existing moneyCount field from an opponent projection', () => {
        const s = state();
        s.players[1].moneyCount = 2;
        expect(getPublicState(s, 'A').players[1]).not.toHaveProperty('moneyCount');
        expect(s.players[1].moneyCount).toBe(2);
    });
    it('keeps bids and tableau public for everyone', () => {
        const view = getPublicState(state(), 'A');
        const self = view.players.find(p => p.id === 'A');
        const opp = view.players.find(p => p.id === 'B');
        expect(self.bid).toEqual([10]);
        expect(self.tableau).toHaveLength(1);
        expect(opp.bid).toEqual([]);
    });
    it('replaces deck contents with a count', () => {
        const view = getPublicState(state(), 'A');
        expect(view.deck).toBeUndefined();
        expect(view.deckRemaining).toBe(2);
    });
    it.each(['A', null, 'unknown'])('reveals ALL money once the game has ENDED to viewer %s', viewer => {
        const view = getPublicState(state('ENDED'), viewer);
        const opp = view.players.find(p => p.id === 'B');
        expect(opp.money).toEqual([3, 4]);
    });
    it('is shape-symmetric: A and B see the same keys for an opponent', () => {
        const va = getPublicState(state(), 'A');
        const vb = getPublicState(state(), 'B');
        const keysA = Object.keys(va.players.find(p => p.id === 'B')).sort();
        const keysB = Object.keys(vb.players.find(p => p.id === 'A')).sort();
        expect(keysA).toEqual(keysB);
    });
    it('handles null / empty state gracefully', () => {
        expect(getPublicState(null, 'A')).toBeNull();
        expect(getPublicState({ players: [] }, 'A')).toMatchObject({ players: [] });
    });
});
