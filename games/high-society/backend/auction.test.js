import { describe, it, expect } from 'vitest';
import { revealNext, handleBid, handlePass, bidTotal } from './auction.js';
import { makePlayer } from './deck.js';
import { PHASES, MODES } from '../shared/constants.js';

const lux = (v) => ({ id: `lux${v}`, type: 'LUXURY', value: v, green: false });

function baseState(deck) {
    return {
        phase: PHASES.AUCTION,
        players: [makePlayer('A', 'A', 0), makePlayer('B', 'B', 1), makePlayer('C', 'C', 2)],
        deck: deck.slice(),
        discard: [],
        current: null, mode: null, greenCount: 0,
        starter: 0, active: 0, highBid: 0, highBidder: null, passed: [],
        winnerIds: null, allCastOut: false, log: [],
    };
}

describe('revealNext', () => {
    it('reveals a luxury into AUCTION/NORMAL and resets the round', () => {
        const s = baseState([lux(5), lux(7)]);
        revealNext(s);
        expect(s.current).toMatchObject({ value: 5 });
        expect(s.mode).toBe(MODES.NORMAL);
        expect(s.phase).toBe(PHASES.AUCTION);
        expect(s.highBid).toBe(0);
        expect(s.active).toBe(s.starter);
        expect(s.deck).toHaveLength(1);
    });
    it('empty deck ends the game', () => {
        const s = baseState([]);
        revealNext(s);
        expect(s.phase).toBe(PHASES.ENDED);
    });
});

describe('handleBid (NORMAL)', () => {
    it('accepts a higher bid, moves money from hand to bid, advances turn', () => {
        const s = baseState([lux(5)]); revealNext(s);
        const res = handleBid(s, s.players[0], [10]);
        expect(res).toEqual({ success: true });
        expect(bidTotal(s.players[0])).toBe(10);
        expect(s.players[0].money).not.toContain(10);
        expect(s.highBid).toBe(10);
        expect(s.highBidder).toBe(0);
        expect(s.active).toBe(1);
    });
    it('rejects a bid not strictly higher than highBid', () => {
        const s = baseState([lux(5)]); revealNext(s);
        handleBid(s, s.players[0], [10]);
        const res = handleBid(s, s.players[1], [8]);
        expect(res).toEqual({ error: expect.any(String) });
        expect(s.highBid).toBe(10);
    });
    it('rejects bidding money not in hand', () => {
        const s = baseState([lux(5)]); revealNext(s);
        const res = handleBid(s, s.players[0], [5, 5]); // money has no duplicate 5
        expect(res).toEqual({ error: expect.any(String) });
    });
});

describe('handlePass (NORMAL)', () => {
    it('passing returns committed money and removes the player from the round', () => {
        const s = baseState([lux(5)]); revealNext(s);
        handleBid(s, s.players[0], [10]);
        const before = s.players[1].money.slice();
        handlePass(s, s.players[1]);
        expect(s.passed).toContain(1);
        expect(s.players[1].money).toEqual(before);
    });
    it('last player standing wins the card, pays their bid, auto-reveals next', () => {
        const s = baseState([lux(5), lux(9)]); revealNext(s);
        handleBid(s, s.players[0], [12]);
        handlePass(s, s.players[1]);
        handlePass(s, s.players[2]);
        const A = s.players[0];
        expect(A.tableau.map(c => c.value)).toEqual([5]);
        expect(A.bid).toEqual([]);
        expect(s.discard.length).toBeGreaterThan(0);
        expect(s.starter).toBe(0);
        expect(s.current).toMatchObject({ value: 9 });
        expect(s.phase).toBe(PHASES.AUCTION);
    });
});
