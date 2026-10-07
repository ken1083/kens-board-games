import { describe, expect, it } from 'vitest';
import { getPublicState } from './visibility.js';
import { RESOLUTION_KINDS } from '../shared/constants.js';

function state(phase = 'SELLING') {
    return {
        phase,
        players: [
            { id: 'A', name: 'A', seatIndex: 0, bills: 8, bid: 0, properties: [8, 28], playedProperty: 28, checks: [13] },
            { id: 'B', name: 'B', seatIndex: 1, bills: 3, bid: 0, properties: [10], playedProperty: 10, checks: [4] },
        ],
        propertyDeck: [1, 2],
        checkDeck: [0, 15],
        propertiesInPlay: [],
        checksInPlay: [2, 12],
        resolutionId: 1,
        lastResolution: {
            id: 1,
            kind: RESOLUTION_KINDS.PROPERTY_AWARDS,
            awards: [{ playerId: 'A', property: 8 }],
        },
        lastSale: [{ playerId: 'A', property: 8, check: 13 }],
        finalScores: null,
        winnerIds: [],
        log: [],
    };
}

describe('For Sale visibility', () => {
    it('removes decks and keeps only remaining counts', () => {
        const view = getPublicState(state(), 'A');
        expect(view.propertyDeck).toBeUndefined();
        expect(view.checkDeck).toBeUndefined();
        expect(view).toMatchObject({ propertyDeckRemaining: 2, checkDeckRemaining: 2 });
    });

    it('shows the viewer their private state and hides the opponent submission and hands', () => {
        const view = getPublicState(state(), 'A');
        const self = view.players[0];
        const opponent = view.players[1];
        expect(self).toMatchObject({
            bills: 8,
            properties: [8, 28],
            playedProperty: 28,
            checks: [13],
        });
        expect(opponent.bills).toBeUndefined();
        expect(opponent.properties).toBeUndefined();
        expect(opponent.checks).toBeUndefined();
        expect(opponent.playedProperty).toBeUndefined();
        expect(opponent).toMatchObject({
            propertyCount: 1,
            checkCount: 1,
            hasPlayedProperty: true,
        });
    });

    it.each([null, 'spectator'])('gives spectator %s no private player information', viewerId => {
        const view = getPublicState(state(), viewerId);
        expect(view.players.every(player => player.bills === undefined)).toBe(true);
        expect(view.players.every(player => player.properties === undefined)).toBe(true);
        expect(view.players.every(player => player.checks === undefined)).toBe(true);
        expect(view.players.every(player => player.playedProperty === undefined)).toBe(true);
    });

    it('keeps the public last sale visible', () => {
        expect(getPublicState(state(), 'B').lastSale).toEqual([
            { playerId: 'A', property: 8, check: 13 },
        ]);
    });

    it('keeps public property-award facts visible without redaction changes', () => {
        expect(getPublicState(state(), 'B').lastResolution).toEqual({
            id: 1,
            kind: RESOLUTION_KINDS.PROPERTY_AWARDS,
            awards: [{ playerId: 'A', property: 8 }],
        });
    });

    it('reveals all player money and cards at game over', () => {
        const view = getPublicState(state('GAME_OVER'), null);
        expect(view.players[0]).toMatchObject({ bills: 8, properties: [8, 28], checks: [13] });
        expect(view.players[1]).toMatchObject({ bills: 3, properties: [10], checks: [4] });
    });

    it('does not mutate authoritative state', () => {
        const game = state();
        const before = structuredClone(game);
        getPublicState(game, 'A');
        expect(game).toEqual(before);
    });
});
