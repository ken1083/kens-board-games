import { describe, expect, it } from 'vitest';
import engine from './engine.js';
import { ACTIONS, GAME_PHASES, SETUP } from '../shared/constants.js';

const players = (count) => Array.from({ length: count }, (_, index) => ({
    playerId: `p${index}`,
    name: `Player ${index + 1}`,
}));

describe('No Thanks engine', () => {
    it('initializes the deck, hidden removed cards, players, and starting card', () => {
        const state = engine.initializeGame(players(3), {}, { rng: () => 0 });

        expect(state.phase).toBe(GAME_PHASES.PLAYING);
        expect(state.players).toHaveLength(3);
        expect(state.players.every(player => player.chips === 11)).toBe(true);
        expect(state.removedCards).toHaveLength(SETUP.REMOVED_CARDS);
        expect(state.deck).toHaveLength(SETUP.ACTIVE_DECK_SIZE - 1);
        expect(state.currentCard).toEqual(expect.any(Number));
        expect(state.currentCardChips).toBe(0);
    });

    it('uses player-count chip setup for 6 and 7 player games', () => {
        const six = engine.initializeGame(players(6), {}, { rng: () => 0 });
        const seven = engine.initializeGame(players(7), {}, { rng: () => 0 });

        expect(six.players.every(player => player.chips === 9)).toBe(true);
        expect(seven.players.every(player => player.chips === 7)).toBe(true);
    });

    it('passes by paying one chip onto the current card and advancing turn', () => {
        const state = engine.initializeGame(players(3), {}, { rng: () => 0 });
        const current = state.players[state.currentPlayerIndex];
        const nextIndex = (state.currentPlayerIndex + 1) % state.players.length;

        const result = engine.processAction(state, current.id, { type: ACTIONS.PASS_CARD });

        expect(result).toEqual({ success: true });
        expect(current.chips).toBe(10);
        expect(state.currentCardChips).toBe(1);
        expect(state.currentPlayerIndex).toBe(nextIndex);
    });

    it('does not allow a player with no chips to pass', () => {
        const state = engine.initializeGame(players(3), {}, { rng: () => 0 });
        const current = state.players[state.currentPlayerIndex];
        current.chips = 0;

        const result = engine.processAction(state, current.id, { type: ACTIONS.PASS_CARD });

        expect(result.error).toContain('没有筹码');
        expect(state.currentCardChips).toBe(0);
    });

    it('takes the current card and chips without advancing the player', () => {
        const state = engine.initializeGame(players(3), {}, { rng: () => 0 });
        const current = state.players[state.currentPlayerIndex];
        const originalIndex = state.currentPlayerIndex;
        state.currentCard = 10;
        state.currentCardChips = 3;
        state.deck = [20];

        const result = engine.processAction(state, current.id, { type: ACTIONS.TAKE_CARD });

        expect(result).toEqual({ success: true });
        expect(current.cards).toEqual([10]);
        expect(current.chips).toBe(14);
        expect(state.currentCard).toBe(20);
        expect(state.currentCardChips).toBe(0);
        expect(state.currentPlayerIndex).toBe(originalIndex);
    });

    it('ends the game and scores consecutive card runs by their lowest card', () => {
        const state = engine.initializeGame(players(3), {}, { rng: () => 0 });
        const current = state.players[state.currentPlayerIndex];
        current.cards = [21, 22];
        current.chips = 5;
        state.players[(state.currentPlayerIndex + 1) % 3].cards = [30];
        state.players[(state.currentPlayerIndex + 1) % 3].chips = 11;
        state.players[(state.currentPlayerIndex + 2) % 3].cards = [3, 4];
        state.players[(state.currentPlayerIndex + 2) % 3].chips = 0;
        state.currentCard = 20;
        state.currentCardChips = 2;
        state.deck = [];

        const result = engine.processAction(state, current.id, { type: ACTIONS.TAKE_CARD });

        expect(result).toEqual({ success: true });
        expect(state.phase).toBe(GAME_PHASES.GAME_OVER);
        expect(state.finalScores).toHaveLength(3);
        expect(state.finalScores.find(row => row.playerId === current.id)).toMatchObject({
            cards: [20, 21, 22],
            cardScore: 20,
            chips: 7,
            score: 13,
        });
        expect(state.winnerId).toBe(state.players[(state.currentPlayerIndex + 2) % 3].id);
    });

    it('redacts deck and removed cards from player-facing state', () => {
        const state = engine.initializeGame(players(3), {}, { rng: () => 0 });
        const publicState = engine.getStateForPlayer(state, state.players[0].id);

        expect(publicState.deck).toBeUndefined();
        expect(publicState.removedCards).toBeUndefined();
        expect(publicState.deckRemaining).toBe(state.deck.length);
        expect(publicState.removedCardCount).toBe(SETUP.REMOVED_CARDS);
    });

    it('defaults to hidden player tokens and no live scores', () => {
        const state = engine.initializeGame(players(3), {}, { rng: () => 0 });
        state.players[0].cards = [10, 11];
        state.players[1].cards = [20];

        const publicState = engine.getStateForPlayer(state, state.players[0].id);

        expect(state.settings).toEqual({ hiddenTokens: true, liveScoring: false });
        expect(publicState.players[0].chips).toBe(11);
        expect(publicState.players[1].chips).toBe('?');
        expect(publicState.players[0].score).toBeUndefined();
        expect(publicState.players[1].score).toBeUndefined();
    });

    it('shows all player tokens when hiddenTokens is disabled', () => {
        const state = engine.initializeGame(
            players(3),
            { settings: { 'no-thanks': { hiddenTokens: false } } },
            { rng: () => 0 }
        );

        const publicState = engine.getStateForPlayer(state, state.players[0].id);

        expect(publicState.players.map(player => player.chips)).toEqual([11, 11, 11]);
    });

    it('shows hand-only live scores when hiddenTokens and liveScoring are enabled', () => {
        const state = engine.initializeGame(
            players(3),
            { settings: { 'no-thanks': { hiddenTokens: true, liveScoring: true } } },
            { rng: () => 0 }
        );
        state.players[0].cards = [10, 11];
        state.players[0].chips = 4;
        state.players[1].cards = [20];
        state.players[1].chips = 2;

        const publicState = engine.getStateForPlayer(state, state.players[0].id);

        expect(publicState.players[0]).toMatchObject({ chips: 4, score: 10 });
        expect(publicState.players[1]).toMatchObject({ chips: '?', score: 20 });
    });

    it('shows full live scores when hiddenTokens is disabled', () => {
        const state = engine.initializeGame(
            players(3),
            { settings: { 'no-thanks': { hiddenTokens: false, liveScoring: true } } },
            { rng: () => 0 }
        );
        state.players[0].cards = [10, 11];
        state.players[0].chips = 4;
        state.players[1].cards = [20];
        state.players[1].chips = 2;

        const publicState = engine.getStateForPlayer(state, state.players[0].id);

        expect(publicState.players[0]).toMatchObject({ chips: 4, score: 6 });
        expect(publicState.players[1]).toMatchObject({ chips: 2, score: 18 });
    });

    it('always exposes final scores and player token counts at game over', () => {
        const state = engine.initializeGame(players(3), {}, { rng: () => 0 });
        const current = state.players[state.currentPlayerIndex];
        state.currentCard = 8;
        state.deck = [];

        engine.processAction(state, current.id, { type: ACTIONS.TAKE_CARD });
        const publicState = engine.getStateForPlayer(state, state.players[1].id);

        expect(publicState.phase).toBe(GAME_PHASES.GAME_OVER);
        expect(publicState.finalScores).toHaveLength(3);
        expect(publicState.players.every(player => typeof player.chips === 'number')).toBe(true);
        expect(publicState.players.every(player => typeof player.score === 'number')).toBe(true);
    });
});
