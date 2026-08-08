import { describe, expect, it } from 'vitest';
import { createRng } from '../../../shared/rng.js';
import { buildDecks, makePlayer, shuffle } from './setup.js';

const seat = { playerId: 'p0', name: 'Player 1' };

describe('For Sale setup', () => {
    it.each([[3, 28], [4, 21], [5, 16], [6, 14]])(
        'gives %i players the IELLO starting Bills',
        (playerCount, bills) => {
            expect(makePlayer(seat, 0, playerCount)).toMatchObject({
                id: 'p0',
                name: 'Player 1',
                seatIndex: 0,
                bills,
                bid: 0,
                properties: [],
                playedProperty: null,
                checks: [],
            });
        },
    );

    it.each([[3, 30], [4, 28], [5, 30], [6, 30]])(
        'builds the correct classic decks for %i players',
        (playerCount, expectedLength) => {
            const { propertyDeck, checkDeck } = buildDecks(playerCount, createRng(7));
            expect(propertyDeck).toHaveLength(expectedLength);
            expect(checkDeck).toHaveLength(expectedLength);
            expect(new Set(propertyDeck).size).toBe(expectedLength);
        },
    );

    it('builds the complete House and Check decks when no cards are removed', () => {
        const { propertyDeck, checkDeck } = buildDecks(3, createRng(11));
        expect([...propertyDeck].sort((a, b) => a - b)).toEqual(
            Array.from({ length: 30 }, (_, index) => index + 1),
        );
        expect([...checkDeck].sort((a, b) => a - b)).toEqual([
            0, 0, 2, 2, 3, 3, 4, 4, 5, 5, 6, 6, 7, 7, 8, 8,
            9, 9, 10, 10, 11, 11, 12, 12, 13, 13, 14, 14, 15, 15,
        ]);
    });

    it('shuffles deterministically without mutating the input', () => {
        const input = [1, 2, 3, 4, 5];
        const first = shuffle(input, createRng(42));
        const second = shuffle(input, createRng(42));
        expect(first).toEqual(second);
        expect(input).toEqual([1, 2, 3, 4, 5]);
    });
});
