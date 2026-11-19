import { describe, expect, it } from 'vitest';
import { handleBid, handlePass, revealProperties } from './buying.js';
import { RESOLUTION_KINDS } from '../shared/constants.js';

function player(id, seatIndex) {
    return {
        id,
        name: id,
        seatIndex,
        bills: 10,
        bid: 0,
        properties: [],
        playedProperty: null,
        checks: [],
    };
}

function state(propertyDeck = [1, 10, 20, 2, 11, 21]) {
    return {
        phase: 'BUYING',
        players: [player('A', 0), player('B', 1), player('C', 2)],
        propertyDeck: [...propertyDeck],
        checkDeck: [0, 12, 13, 2, 3, 4],
        propertiesInPlay: [],
        checksInPlay: [],
        starterIndex: 0,
        currentPlayerIndex: 0,
        highestBid: 0,
        passedSeatIndexes: [],
        resolutionId: 0,
        lastResolution: null,
        lastSale: null,
        finalScores: null,
        winnerIds: [],
        log: [],
    };
}

describe('For Sale buying', () => {
    it('reveals one sorted House per player', () => {
        const game = state();
        revealProperties(game);
        expect(game.propertiesInPlay).toEqual([1, 10, 20]);
        expect(game.propertyDeck).toEqual([2, 11, 21]);
        expect(game.log.at(-1).text).toBe('Houses revealed: 1, 10, 20.');
    });

    it('treats amount as a total bid and deducts only the increase', () => {
        const game = state();
        revealProperties(game);
        expect(handleBid(game, game.players[0], 1)).toEqual({ success: true });
        expect(game.players[0]).toMatchObject({ bills: 9, bid: 1 });
        expect(game.log.at(-1).text).toBe('A bid $1,000.');
        game.currentPlayerIndex = 0;
        game.highestBid = 5;
        expect(handleBid(game, game.players[0], 6)).toEqual({ success: true });
        expect(game.players[0]).toMatchObject({ bills: 4, bid: 6 });
    });

    it.each([0, -1, 1.5, Number.NaN])('rejects malformed bid %s without mutation', amount => {
        const game = state();
        revealProperties(game);
        const before = structuredClone(game);
        expect(handleBid(game, game.players[0], amount)).toHaveProperty('error');
        expect(game).toEqual(before);
    });

    it('rejects a non-raising or unaffordable bid without mutation', () => {
        const game = state();
        revealProperties(game);
        game.highestBid = 5;
        const before = structuredClone(game);
        expect(handleBid(game, game.players[0], 5)).toHaveProperty('error');
        expect(handleBid(game, game.players[0], 11)).toHaveProperty('error');
        expect(game).toEqual(before);
    });

    it('passing takes the lowest House and recovers half the bid rounded down', () => {
        const game = state();
        revealProperties(game);
        game.players[0].bills = 5;
        game.players[0].bid = 5;
        game.highestBid = 5;
        handlePass(game, game.players[0]);
        expect(game.players[0]).toMatchObject({ bills: 7, bid: 0, properties: [1] });
        expect(game.passedSeatIndexes).toContain(0);
        expect(game.currentPlayerIndex).toBe(1);
        expect(game.resolutionId).toBe(1);
        expect(game.lastResolution).toEqual({
            id: 1,
            kind: RESOLUTION_KINDS.PROPERTY_AWARDS,
            awards: [{ playerId: 'A', property: 1 }],
        });
    });

    it('keeps each player\'s Houses sorted as auctions add them', () => {
        const game = state([2, 10, 20]);
        game.players[0].properties = [20];
        revealProperties(game);

        handlePass(game, game.players[0]);

        expect(game.players[0].properties).toEqual([2, 20]);
    });

    it('skips passed seats and gives the last bidder the highest House at full price', () => {
        const game = state();
        revealProperties(game);
        game.players[0].properties = [30];
        handleBid(game, game.players[0], 3);
        handlePass(game, game.players[1]);
        handlePass(game, game.players[2]);
        expect(game.players[0].properties).toEqual([20, 30]);
        expect(game.players[0]).toMatchObject({ bills: 7, bid: 0 });
        expect(game.starterIndex).toBe(0);
        expect(game.currentPlayerIndex).toBe(0);
        expect(game.propertiesInPlay).toEqual([2, 11, 21]);
        expect(game.log.map(entry => entry.text)).toContain(
            'B passed and took House 1. Refunded $0 and paid $0 to the bank.',
        );
        expect(game.log.map(entry => entry.text)).toContain(
            'A won House 20 and paid $3,000 to the bank.',
        );
        expect(game.resolutionId).toBe(2);
        expect(game.lastResolution).toEqual({
            id: 2,
            kind: RESOLUTION_KINDS.PROPERTY_AWARDS,
            awards: [
                { playerId: 'C', property: 10 },
                { playerId: 'A', property: 20 },
            ],
        });
    });

    it('enters selling and reveals Checks after the last House auction', () => {
        const game = state([1, 10, 20]);
        revealProperties(game);
        handlePass(game, game.players[0]);
        handlePass(game, game.players[1]);
        expect(game.phase).toBe('SELLING');
        expect(game.checksInPlay).toEqual([0, 12, 13]);
        expect(game.currentPlayerIndex).toBeNull();
    });
});
