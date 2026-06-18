import { describe, it, expect } from 'vitest';
import { createRng } from '../../../shared/rng.js';
import { buildStatusDeck, shuffle, makePlayer } from './deck.js';
import { MONEY_DECK } from '../shared/constants.js';

describe('buildStatusDeck', () => {
    it('builds 16 cards: 10 luxury + 3 prestige + 3 disgrace', () => {
        const d = buildStatusDeck();
        expect(d).toHaveLength(16);
        expect(d.filter(c => c.type === 'LUXURY')).toHaveLength(10);
        expect(d.filter(c => c.type === 'PRESTIGE')).toHaveLength(3);
        expect(d.filter(c => c.type === 'DISGRACE')).toHaveLength(3);
    });
    it('luxury values are 1..10', () => {
        const vals = buildStatusDeck().filter(c => c.type === 'LUXURY').map(c => c.value).sort((a, b) => a - b);
        expect(vals).toEqual([1, 2, 3, 4, 5, 6, 7, 8, 9, 10]);
    });
    it('has exactly 4 green cards (3 prestige + scandale)', () => {
        expect(buildStatusDeck().filter(c => c.green)).toHaveLength(4);
    });
    it('disgrace ids are fauxpas/passe/scandale', () => {
        const ids = buildStatusDeck().filter(c => c.type === 'DISGRACE').map(c => c.disgrace).sort();
        expect(ids).toEqual(['FAUX_PAS', 'PASSE', 'SCANDALE']);
    });
});

describe('shuffle', () => {
    it('is deterministic for a given seed and preserves multiset', () => {
        const a = shuffle([1, 2, 3, 4, 5], createRng(7));
        const b = shuffle([1, 2, 3, 4, 5], createRng(7));
        expect(a).toEqual(b);
        expect([...a].sort((x, y) => x - y)).toEqual([1, 2, 3, 4, 5]);
    });
    it('does not mutate the input array', () => {
        const input = [1, 2, 3];
        shuffle(input, createRng(1));
        expect(input).toEqual([1, 2, 3]);
    });
});

describe('makePlayer', () => {
    it('gives a full money deck and empty zones', () => {
        const p = makePlayer('uuid-1', 'Vivienne', 0);
        expect(p.money).toEqual(MONEY_DECK);
        expect(p.money).not.toBe(MONEY_DECK); // copy, not reference
        expect(p).toMatchObject({ id: 'uuid-1', name: 'Vivienne', seatIndex: 0, bid: [], tableau: [], pendingFauxPas: false, castOut: false });
    });
});
