import { describe, expect, it } from 'vitest';
import engine from './engine.js';
import { ACTIONS, PHASES } from '../shared/constants.js';

function auction(bills = [10, 0, 10]) {
    const game = engine.initializeGame([
        { playerId: 'A', name: 'Alice' },
        { playerId: 'B', name: 'Bob' },
        { playerId: 'C', name: 'Carol' },
    ], {}, { rng: () => 0 });
    Object.assign(game, {
        currentPlayerIndex: 0, starterIndex: 0,
        propertiesInPlay: [1, 2, 3], propertyDeck: [4, 5, 6],
    });
    game.players.forEach((player, index) => { player.bills = bills[index]; });
    return game;
}

const bid = (game, id, amount) => engine.processAction(game, id, {
    type: ACTIONS.BID, payload: { amount },
});
const pass = (game, id) => engine.processAction(game, id, { type: ACTIONS.PASS });

describe('For Sale manual passing', () => {
    it('waits for a penniless player to pass and rejects their unaffordable bid without changes', () => {
        const game = auction();
        expect(bid(game, 'A', 1).chatMessages.map(entry => entry.text)).toEqual(['Alice bid $1,000.']);
        expect(game.currentPlayerIndex).toBe(1);
        expect(game.players[1].properties).toEqual([]);
        expect(game.passedSeatIndexes).toEqual([]);
        const before = structuredClone(game);
        expect(bid(game, 'B', 2)).toHaveProperty('error');
        expect(game).toEqual(before);
        expect(pass(game, 'B').success).toBe(true);
        expect(game.players[1]).toMatchObject({ bills: 0, properties: [1] });
        expect(game.currentPlayerIndex).toBe(2);
        expect(game.lastResolution.awards).toEqual([{ playerId: 'B', property: 1 }]);
    });

    it('requires an explicit pass when cash plus the existing bid cannot raise, then refunds normally', () => {
        const game = auction([10, 3, 10]);
        game.players[1].bid = 3;
        bid(game, 'A', 6);
        expect(game.currentPlayerIndex).toBe(1);
        expect(game.players[1].properties).toEqual([]);
        expect(pass(game, 'B').chatMessages.map(entry => entry.text)).toEqual([
            'Bob passed and took House 1. Refunded $1,000 and paid $2,000 to the bank.',
        ]);
        expect(game.players[1]).toMatchObject({ bills: 4, bid: 0, properties: [1] });
    });

    it('waits for the exhausted winner to act at the start of the next auction', () => {
        const game = auction([3, 0, 0]);
        bid(game, 'A', 3);
        pass(game, 'B');
        pass(game, 'C');
        expect(game.phase).toBe(PHASES.BUYING);
        expect(game.currentPlayerIndex).toBe(0);
        expect(game.players[0]).toMatchObject({ bills: 0, properties: [3] });
        expect(game.propertiesInPlay).toEqual([4, 5, 6]);
        expect(game.passedSeatIndexes).toEqual([]);
        expect(game.resolutionId).toBe(2);
        expect(pass(game, 'A').success).toBe(true);
        expect(game.players[0].properties).toEqual([3, 4]);
        expect(game.currentPlayerIndex).toBe(1);
    });

    it('publishes identical pass results regardless of whether the player could afford to raise', () => {
        const broke = auction();
        const solvent = auction([10, 10, 10]);
        bid(broke, 'A', 1);
        bid(solvent, 'A', 1);
        expect(pass(broke, 'B').chatMessages).toEqual(pass(solvent, 'B').chatMessages);
        const brokeView = engine.getStateForPlayer(broke, 'A');
        const solventView = engine.getStateForPlayer(solvent, 'A');
        expect(brokeView.players[1]).toEqual(solventView.players[1]);
        expect(brokeView.lastResolution).toEqual(solventView.lastResolution);
    });
});
