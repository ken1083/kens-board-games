import { describe, expect, it } from 'vitest';
import { handlePlayProperty, startSelling } from './selling.js';
import { RESOLUTION_KINDS } from '../shared/constants.js';

function state() {
    return {
        phase: 'BUYING',
        players: [
            { id: 'A', name: 'Alice', seatIndex: 0, bills: 3, bid: 0, properties: [8, 28], playedProperty: null, checks: [] },
            { id: 'B', name: 'Bob', seatIndex: 1, bills: 4, bid: 0, properties: [10, 20], playedProperty: null, checks: [] },
            { id: 'C', name: 'Carol', seatIndex: 2, bills: 5, bid: 0, properties: [1, 15], playedProperty: null, checks: [] },
        ],
        checkDeck: [13, 0, 12],
        checksInPlay: [],
        propertiesInPlay: [],
        currentPlayerIndex: 0,
        passedSeatIndexes: [],
        highestBid: 0,
        resolutionId: 0,
        lastResolution: null,
        lastSale: null,
        finalScores: null,
        winnerIds: [],
        log: [],
    };
}

describe('For Sale selling', () => {
    it('starts selling by revealing one sorted Check per player', () => {
        const game = state();
        startSelling(game);
        expect(game.phase).toBe('SELLING');
        expect(game.checksInPlay).toEqual([0, 12, 13]);
        expect(game.checkDeck).toEqual([]);
        expect(game.log.at(-2).text).toBe('Buying phase complete. Selling phase started.');
        expect(game.log.at(-1).text).toBe('Checks revealed: $0, $12,000, $13,000.');
    });

    it('keeps submissions pending until every player has played, then pairs ranks', () => {
        const game = state();
        startSelling(game);
        expect(handlePlayProperty(game, game.players[0], 28)).toEqual({ success: true });
        expect(game.players[0].playedProperty).toBe(28);
        expect(game.lastSale).toBeNull();
        handlePlayProperty(game, game.players[1], 20);
        handlePlayProperty(game, game.players[2], 1);
        expect(game.lastSale).toEqual([
            { playerId: 'C', property: 1, check: 0 },
            { playerId: 'B', property: 20, check: 12 },
            { playerId: 'A', property: 28, check: 13 },
        ]);
        expect(game.resolutionId).toBe(1);
        expect(game.lastResolution).toEqual({
            id: 1,
            kind: RESOLUTION_KINDS.SALE,
            awards: game.lastSale,
        });
        expect(game.log.at(-2).text).toBe(
            'Selling round results\n'
            + 'Carol — House 1 → $0 Check\n'
            + 'Bob — House 20 → $12,000 Check\n'
            + 'Alice — House 28 → $13,000 Check',
        );
        expect(game.players.map(player => player.checks)).toEqual([[13], [12], [0]]);
        expect(game.players.every(player => player.playedProperty === null)).toBe(true);
    });

    it('keeps each player\'s Checks sorted as sales add them', () => {
        const game = state();
        game.players[0].checks = [13];
        startSelling(game);

        handlePlayProperty(game, game.players[0], 8);
        handlePlayProperty(game, game.players[1], 20);
        handlePlayProperty(game, game.players[2], 1);

        expect(game.players[0].checks).toEqual([12, 13]);
    });

    it('rejects duplicate and unowned submissions without mutation', () => {
        const game = state();
        game.checkDeck.push(2, 3, 4);
        startSelling(game);
        handlePlayProperty(game, game.players[0], 28);
        const afterFirst = structuredClone(game);
        expect(handlePlayProperty(game, game.players[0], 8)).toHaveProperty('error');
        expect(game).toEqual(afterFirst);
        expect(handlePlayProperty(game, game.players[1], 99)).toHaveProperty('error');
        expect(game).toEqual(afterFirst);
    });

    it('rejects an out-of-range House even if corrupted state lists it as owned', () => {
        const game = state();
        game.checkDeck.push(2, 3, 4);
        game.players[0].properties.push(31);
        startSelling(game);
        const before = structuredClone(game);

        expect(handlePlayProperty(game, game.players[0], 31)).toHaveProperty('error');
        expect(game).toEqual(before);
    });

    it('finishes and scores after the final Check group', () => {
        const game = state();
        startSelling(game);
        handlePlayProperty(game, game.players[0], 28);
        handlePlayProperty(game, game.players[1], 20);
        handlePlayProperty(game, game.players[2], 1);
        expect(game.phase).toBe('GAME_OVER');
        expect(game.finalScores).toHaveLength(3);
        expect(game.winnerIds).toEqual(['B']);
    });
});
