import { describe, it, expect } from 'vitest';
import { revealNext, handleBid, handlePass, bidTotal, awardCard } from './auction.js';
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
        expect(res).toEqual({ error: expect.any(String), code: 'high_society_bid_not_higher' });
        expect(s.highBid).toBe(10);
    });
    it('rejects bidding money not in hand', () => {
        const s = baseState([lux(5)]); revealNext(s);
        const res = handleBid(s, s.players[0], [5, 5]); // money has no duplicate 5
        expect(res).toEqual({ error: expect.any(String), code: 'high_society_card_not_in_hand' });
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

describe('public auction history', () => {
    it('records total bids, refunds and the actual normal payment across rounds', () => {
        const s = baseState([lux(5), lux(9)]); revealNext(s);
        handleBid(s, s.players[0], [2, 8]);
        handleBid(s, s.players[1], [12]);
        handlePass(s, s.players[2]);
        handleBid(s, s.players[0], [4]);
        const beforeRejectedBid = s.log.slice();
        expect(handleBid(s, s.players[1], [1])).toHaveProperty('error');
        expect(s.log).toEqual(beforeRejectedBid);
        handlePass(s, s.players[1]);
        expect(s.log.map(entry => entry.text)).toEqual([
            'A 出价至 $10,000。', 'B 出价至 $12,000。', 'C 退场，拿回 $0。',
            'A 出价至 $14,000。', 'B 退场，拿回 $12,000。', 'A 支付 $14,000，赢得面值为 5 的奢侈品。',
        ]);
        expect(s.current.id).toBe('lux9');
    });

    it('records a reverse refund and each other bidder payment without denominations', () => {
        const s = baseState([{ id: 'passe', type: 'DISGRACE', disgrace: 'PASSE', green: false }, lux(9)]);
        revealNext(s);
        handleBid(s, s.players[0], [2, 8]);
        handleBid(s, s.players[1], [12]);
        handleBid(s, s.players[2], [15]);
        handlePass(s, s.players[0]);
        expect(s.log.map(entry => entry.text)).toEqual([
            'A 出价至 $10,000。', 'B 出价至 $12,000。', 'C 出价至 $15,000。',
            'A 退场，拿回 $10,000 并拿到过气牌。', 'B 支付 $12,000。', 'C 支付 $15,000。',
        ]);
        expect(s.log.slice(-3).map(entry => entry.message)).toEqual([
            { code: 'highSociety.passeTaken', params: { name: 'A', amount: 10 } },
            { code: 'highSociety.paid', params: { name: 'B', amount: 12 } },
            { code: 'highSociety.paid', params: { name: 'C', amount: 15 } },
        ]);
        expect(s.players[0].money.reduce((a, b) => a + b, 0)).toBe(106);
    });
});

describe('REVERSE mode (disgrace cards)', () => {
    const passe = () => ({ id: 'passe', type: 'DISGRACE', disgrace: 'PASSE', green: false });
    const lux = (v) => ({ id: `lux${v}`, type: 'LUXURY', value: v, green: false });

    function baseState(deck) {
        return {
            phase: 'AUCTION',
            players: [makePlayer('A', 'A', 0), makePlayer('B', 'B', 1), makePlayer('C', 'C', 2)],
            deck: deck.slice(), discard: [], current: null, mode: null, greenCount: 0,
            starter: 0, active: 0, highBid: 0, highBidder: null, passed: [],
            winnerIds: null, allCastOut: false, log: [],
        };
    }

    it('reveals a disgrace into REVERSE mode', () => {
        const s = baseState([passe(), lux(3)]); revealNext(s);
        expect(s.mode).toBe('REVERSE');
    });
    it('first to pass takes the card, gets bid money back; others lose their bids', () => {
        const s = baseState([passe(), lux(3)]); revealNext(s);
        handleBid(s, s.players[0], [4]);   // A bids 4 to avoid, active -> B
        const bMoneyBefore = s.players[1].money.slice();
        handlePass(s, s.players[1]);        // B passes first -> B takes passe
        const B = s.players[1];
        expect(B.tableau.some(c => c.disgrace === 'PASSE')).toBe(true);
        expect(B.money).toEqual(bMoneyBefore);   // B had no bid -> unchanged
        expect(s.players[0].bid).toEqual([]);    // A lost its bid
        expect(s.discard.length).toBeGreaterThan(0);
        expect(s.starter).toBe(1);               // taker becomes next starter
        expect(s.current).toMatchObject({ value: 3 }); // auto-revealed next
    });
    it('taker who DID bid gets their own bid refunded', () => {
        const s = baseState([passe(), lux(3)]); revealNext(s);
        handleBid(s, s.players[0], [4]);   // A=4, active -> B
        handleBid(s, s.players[1], [6]);   // B=6, active -> C
        const cBefore = s.players[2].money.slice();
        handlePass(s, s.players[2]);        // C passes (no bid) -> C takes passe
        expect(s.players[2].money).toEqual(cBefore);
        expect(s.players[0].bid).toEqual([]);
        expect(s.players[1].bid).toEqual([]);
    });
});

describe('Faux Pas award', () => {
    const fauxpas = () => ({ id: 'fauxpas', type: 'DISGRACE', disgrace: 'FAUX_PAS', green: false });
    const lux = (v) => ({ id: `lux${v}`, type: 'LUXURY', value: v, green: false });

    it('discards the lowest luxury when the taker has luxuries', () => {
        const s = { discard: [], log: [] };
        const p = { name: 'A', tableau: [lux(3), lux(8)], pendingFauxPas: false };
        awardCard(s, p, fauxpas());
        expect(p.tableau.map(c => c.value)).toEqual([8]);
    });
    it('sets pendingFauxPas when taker has no luxuries', () => {
        const s = { discard: [], log: [] };
        const p = { name: 'A', tableau: [], pendingFauxPas: false };
        awardCard(s, p, fauxpas());
        expect(p.pendingFauxPas).toBe(true);
    });
    it('a pending faux pas voids the next luxury gained', () => {
        const s = { discard: [], log: [] };
        const p = { name: 'A', tableau: [], pendingFauxPas: true };
        awardCard(s, p, lux(9));
        expect(p.tableau).toEqual([]);
        expect(p.pendingFauxPas).toBe(false);
    });
});

describe('4th green card ends the game', () => {
    const scandale = () => ({ id: 'scandale', type: 'DISGRACE', disgrace: 'SCANDALE', green: true });
    const lux = (v) => ({ id: `lux${v}`, type: 'LUXURY', value: v, green: false });

    it('revealing the 4th green immediately ends', () => {
        const s = {
            phase: 'AUCTION',
            players: [makePlayer('A', 'A', 0), makePlayer('B', 'B', 1), makePlayer('C', 'C', 2)],
            deck: [scandale(), lux(5)], discard: [], current: null, mode: null,
            greenCount: 3,
            starter: 0, active: 0, highBid: 0, highBidder: null, passed: [],
            winnerIds: null, allCastOut: false, log: [],
        };
        revealNext(s);
        expect(s.phase).toBe('ENDED');
        expect(s.greenCount).toBe(4);
    });
});

describe('NORMAL turn advancement skips passed seats (4 players)', () => {
    const lux = (v) => ({ id: `lux${v}`, type: 'LUXURY', value: v, green: false });
    function base4(deck) {
        return {
            phase: 'AUCTION',
            players: [makePlayer('A', 'A', 0), makePlayer('B', 'B', 1), makePlayer('C', 'C', 2), makePlayer('D', 'D', 3)],
            deck: deck.slice(), discard: [], current: null, mode: null, greenCount: 0,
            starter: 0, active: 0, highBid: 0, highBidder: null, passed: [],
            winnerIds: null, allCastOut: false, log: [],
        };
    }
    it('after a seat passes, advancement lands on the next still-active seat', () => {
        const s = base4([lux(6), lux(7)]); revealNext(s); // active=0
        handleBid(s, s.players[0], [2]);   // A=2, active->1
        handlePass(s, s.players[1]);        // B passes, active->2
        expect(s.passed).toContain(1);
        expect(s.active).toBe(2);
        handleBid(s, s.players[2], [4]);   // C=4, active should skip B(1) -> 3
        expect(s.active).toBe(3);
        handleBid(s, s.players[3], [6]);   // D=6, active should skip B(1) -> 0
        expect(s.active).toBe(0);
    });
});

describe('awardCard pushes non-fauxpas cards to tableau', () => {
    const prestige = () => ({ id: 'prestige1', type: 'PRESTIGE', green: true });
    const passe = () => ({ id: 'passe', type: 'DISGRACE', disgrace: 'PASSE', green: false });
    const scandale = () => ({ id: 'scandale', type: 'DISGRACE', disgrace: 'SCANDALE', green: true });
    it('prestige, passe, and scandale all go to the tableau', () => {
        for (const card of [prestige(), passe(), scandale()]) {
            const s = { discard: [], log: [] };
            const p = { name: 'A', tableau: [], pendingFauxPas: false };
            awardCard(s, p, card);
            expect(p.tableau).toHaveLength(1);
            expect(p.tableau[0]).toBe(card);
        }
    });
});
