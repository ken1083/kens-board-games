import { describe, expect, it } from 'vitest';
import { createRng } from '../../../shared/rng.js';
import engine from './engine.js';
import { ACTIONS, PHASES, RESOLUTION_KINDS } from '../shared/constants.js';

const players = count => Array.from({ length: count }, (_, index) => ({
    playerId: `p${index}`,
    name: `Player ${index + 1}`,
}));

describe('For Sale engine', () => {
    it('emits typed initial records and preserves restored legacy log text', () => {
        const game = engine.initializeGame(players(3), {}, { rng: createRng(1) });
        expect(game.log[0]).toEqual({ text: 'Game started.', message: { code: 'forSaleGameStarted' } });
        expect(game.log[1].message).toEqual({ code: 'forSalePropertiesRevealed', params: { properties: [...game.propertiesInPlay] } });
        game.log.unshift('Legacy record.');
        const active = game.players[game.currentPlayerIndex];
        const result = engine.processAction(game, active.id, { type: ACTIONS.BID, payload: { amount: 2 } });
        expect(result.chatMessages).toEqual([{ text: `${active.name} bid $2,000.`, message: { code: 'forSaleBidPlaced', params: { name: active.name, amount: 2 } } }]);
        expect(engine.getStateForPlayer(game, 'spectator').log[0]).toBe('Legacy record.');
    });

    it('returns stable codes for all nine rejections without state mutation', () => {
        const cases = [
            ['invalid_action', {}, null],
            ['wrong_phase', {}, { type: ACTIONS.PLAY_PROPERTY }],
            ['not_your_turn', { currentPlayerIndex: 1 }, { type: ACTIONS.PASS }],
            ['invalid_bid', {}, { type: ACTIONS.BID, payload: { amount: 0 } }],
            ['bid_not_higher', { highestBid: 2 }, { type: ACTIONS.BID, payload: { amount: 1 } }],
            ['not_enough_bills', {}, { type: ACTIONS.BID, payload: { amount: 100 } }],
            ['already_played', { phase: PHASES.SELLING }, { type: ACTIONS.PLAY_PROPERTY, payload: { property: 1 } }],
            ['property_not_owned', { phase: PHASES.SELLING }, { type: ACTIONS.PLAY_PROPERTY, payload: { property: 31 } }],
            ['game_over', { phase: PHASES.GAME_OVER }, { type: ACTIONS.PASS }],
        ];
        for (const [suffix, changes, action] of cases) {
            const game = engine.initializeGame(players(3), {}, { rng: createRng(1) });
            Object.assign(game, { currentPlayerIndex: 0 }, changes);
            if (suffix === 'already_played') game.players[0].playedProperty = 1;
            const before = structuredClone(game);
            expect(engine.processAction(game, 'p0', action)).toMatchObject({ code: `for_sale_${suffix}`, error: expect.any(String) });
            expect(game).toEqual(before);
        }
    });

    it('keeps partial secret submissions out of spectator state, logs and chat until resolution', () => {
        const game = engine.initializeGame(players(3), {}, { rng: createRng(42) });
        game.phase = PHASES.SELLING;
        game.propertiesInPlay = [];
        game.checksInPlay = [2, 12, 15];
        game.checkDeck = [4, 5, 6];
        const properties = [8, 10, 28];
        game.players.forEach((player, index) => { player.properties = [properties[index]]; });
        const logBefore = [...game.log];

        for (let index = 0; index < 2; index++) {
            const result = engine.processAction(game, game.players[index].id, {
                type: ACTIONS.PLAY_PROPERTY, payload: { property: properties[index] },
            });
            expect(result).toEqual({ success: true });
            const view = engine.getStateForPlayer(game, 'spectator');
            expect(view.log).toEqual(logBefore);
            expect(view.lastSale).toBeNull();
            expect(view.lastResolution).toBeNull();
            for (const player of view.players) {
                for (const key of ['bills', 'properties', 'checks', 'playedProperty']) expect(player).not.toHaveProperty(key);
            }
        }
        const result = engine.processAction(game, game.players[2].id, {
            type: ACTIONS.PLAY_PROPERTY, payload: { property: properties[2] },
        });
        expect(result.chatMessages[0].text).toContain('Selling round results');
        expect(result.chatMessages[0].message).toEqual({ code: 'forSaleSaleResults', params: { rows: [
            { name: 'Player 1', property: 8, amount: 2 },
            { name: 'Player 2', property: 10, amount: 12 },
            { name: 'Player 3', property: 28, amount: 15 },
        ] } });
        expect(engine.getStateForPlayer(game, 'spectator').lastSale.map(sale => sale.property)).toEqual(properties);
    });

    it('initializes a deterministic classic game and reveals the first Houses', () => {
        const first = engine.initializeGame(players(3), {}, { rng: createRng(42) });
        const second = engine.initializeGame(players(3), {}, { rng: createRng(42) });
        expect(first.phase).toBe(PHASES.BUYING);
        expect(first.players.every(player => player.bills === 28)).toBe(true);
        expect(first.propertiesInPlay).toHaveLength(3);
        expect(first.propertyDeck).toHaveLength(27);
        expect(first.resolutionId).toBe(0);
        expect(first.lastResolution).toBeNull();
        expect(first.propertiesInPlay).toEqual(second.propertiesInPlay);
        expect(first.currentPlayerIndex).toBe(second.currentPlayerIndex);
    });

    it('rejects invalid player counts and malformed player records', () => {
        expect(() => engine.initializeGame(players(2))).toThrow();
        expect(() => engine.initializeGame(players(7))).toThrow();
        expect(() => engine.initializeGame([
            { playerId: '', name: 'A' },
            ...players(2),
        ])).toThrow();
    });

    it('enforces buying turns and routes valid bids', () => {
        const game = engine.initializeGame(players(3), {}, { rng: createRng(1) });
        const active = game.players[game.currentPlayerIndex];
        const other = game.players[(game.currentPlayerIndex + 1) % 3];
        const before = structuredClone(game);
        expect(engine.processAction(game, other.id, {
            type: ACTIONS.BID,
            payload: { amount: 1 },
        })).toHaveProperty('error');
        expect(game).toEqual(before);
        const result = engine.processAction(game, active.id, {
            type: ACTIONS.BID,
            payload: { amount: 1 },
        });
        expect({ ...result, chatMessages: result.chatMessages.map(entry => entry.text) }).toEqual({
            success: true,
            chatMessages: [`${active.name} bid $1,000.`],
        });
    });

    it('publishes every auction-resolution log line in order', () => {
        const game = engine.initializeGame(players(3), {}, { rng: createRng(1) });
        const bidder = game.players[game.currentPlayerIndex];
        engine.processAction(game, bidder.id, {
            type: ACTIONS.BID,
            payload: { amount: 1 },
        });

        const firstPasser = game.players[game.currentPlayerIndex];
        engine.processAction(game, firstPasser.id, { type: ACTIONS.PASS });

        const finalPasser = game.players[game.currentPlayerIndex];
        const finalPassProperty = game.propertiesInPlay[0];
        const winningProperty = game.propertiesInPlay.at(-1);
        const logStart = game.log.length;
        const result = engine.processAction(game, finalPasser.id, { type: ACTIONS.PASS });

        expect(result.chatMessages.map(entry => entry.text)).toEqual([
            `${finalPasser.name} passed and took House ${finalPassProperty}. Refunded $0 and paid $0 to the bank.`,
            `${bidder.name} won House ${winningProperty} and paid $1,000 to the bank.`,
            `Houses revealed: ${game.propertiesInPlay.join(', ')}.`,
        ]);
        expect(game.log.slice(logStart)).toEqual(result.chatMessages);
    });

    it('publishes the current resolution record in player views unchanged', () => {
        const game = engine.initializeGame(players(3), {}, { rng: createRng(1) });
        game.resolutionId = 1;
        game.lastResolution = {
            id: 1,
            kind: RESOLUTION_KINDS.PROPERTY_AWARDS,
            awards: [{ playerId: 'p0', property: 8 }],
        };

        expect(engine.getStateForPlayer(game, game.players[1].id).lastResolution).toEqual({
            id: 1,
            kind: RESOLUTION_KINDS.PROPERTY_AWARDS,
            awards: [{ playerId: 'p0', property: 8 }],
        });
    });

    it('rejects missing, unknown, and wrong-phase actions without mutation', () => {
        const game = engine.initializeGame(players(3), {}, { rng: createRng(1) });
        const active = game.players[game.currentPlayerIndex];
        for (const action of [
            null,
            {},
            { type: 'FLIP_TABLE' },
            { type: ACTIONS.PLAY_PROPERTY, payload: { property: 1 } },
        ]) {
            const before = structuredClone(game);
            expect(engine.processAction(game, active.id, action)).toHaveProperty('error');
            expect(game).toEqual(before);
        }
    });

    it('allows every player to submit during selling regardless of buying turn order', () => {
        const game = engine.initializeGame(players(3), {}, { rng: createRng(1) });
        game.phase = PHASES.SELLING;
        game.checksInPlay = [0, 2, 3];
        game.checkDeck = [4, 5, 6];
        game.players.forEach((player, index) => { player.properties = [index + 1]; });
        expect(engine.processAction(game, 'p2', {
            type: ACTIONS.PLAY_PROPERTY,
            payload: { property: 3 },
        })).toEqual({ success: true });
    });

    it('rejects every action after game over', () => {
        const game = engine.initializeGame(players(3), {}, { rng: createRng(1) });
        game.phase = PHASES.GAME_OVER;
        expect(engine.processAction(game, game.players[0].id, {
            type: ACTIONS.PASS,
        })).toHaveProperty('error');
    });

    it('delegates player views to redaction', () => {
        const game = engine.initializeGame(players(3), {}, { rng: createRng(1) });
        const view = engine.getStateForPlayer(game, game.players[0].id);
        expect(view.propertyDeck).toBeUndefined();
        expect(view.players[1].bills).toBeUndefined();
    });
});
