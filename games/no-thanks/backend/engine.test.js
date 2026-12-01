import { describe, expect, it } from 'vitest';
import engine from './engine.js';
import { ACTIONS, CARD_SCORE_VISIBILITY, GAME_PHASES, SETUP } from '../shared/constants.js';
import { NO_THANKS_ERROR_CODES as E, NO_THANKS_RECORD_CODES as R, readNoThanksRecord } from '../shared/feedback.js';
import { createRng } from '../../../shared/rng.js';

const actionFor = (state, type) => ({ type, payload: { roundId: state.roundId, actionSeq: state.actionSeq } });

const players = (count) => Array.from({ length: count }, (_, index) => ({
    playerId: `p${index}`,
    name: `Player ${index + 1}`,
}));

describe('No Thanks engine', () => {
    it('rejects a duplicate take without taking the next card, then accepts a fresh decision', () => {
        const state = engine.initializeGame(players(3), {}, { rng: () => 0 });
        const actor = state.players[state.currentPlayerIndex];
        const request = actionFor(state, ACTIONS.TAKE_CARD);
        expect(engine.processAction(state, actor.id, request).success).toBe(true);
        const afterFirstTake = structuredClone(state);
        expect(engine.processAction(state, actor.id, request).code).toBe(E.STALE_ACTION);
        expect(state).toEqual(afterFirstTake);
        expect(engine.processAction(state, actor.id, actionFor(state, ACTIONS.TAKE_CARD)).success).toBe(true);
        expect(actor.cards).toHaveLength(2);
    });

    it('rejects an old pass after the same card returns to its sender', () => {
        const state = engine.initializeGame(players(3), {}, { rng: () => 0 });
        const actor = state.players[state.currentPlayerIndex];
        const request = actionFor(state, ACTIONS.PASS_CARD);
        for (let i = 0; i < 3; i++) {
            expect(engine.processAction(state, state.players[state.currentPlayerIndex].id,
                actionFor(state, ACTIONS.PASS_CARD)).success).toBe(true);
        }
        const before = structuredClone(state);
        expect(engine.processAction(state, actor.id, request).error).toBeTruthy();
        expect(state).toEqual(before);
    });

    it('rejects an old request after restart even with the same player, card and sequence', () => {
        const previous = engine.initializeGame(players(3), {}, { rng: () => 0 });
        const restarted = engine.initializeGame(players(3), {}, { rng: () => 0 });
        expect(restarted.roundId).not.toBe(previous.roundId);
        const before = structuredClone(restarted);
        expect(engine.processAction(restarted, restarted.players[0].id,
            actionFor(previous, ACTIONS.TAKE_CARD)).error).toBeTruthy();
        expect(restarted).toEqual(before);
    });

    it('continues a legacy snapshot without roundId or actionSeq and still rejects a duplicate', () => {
        const state = engine.initializeGame(players(3), {}, { rng: () => 0 });
        delete state.roundId;
        delete state.actionSeq;
        const request = { type: ACTIONS.TAKE_CARD, payload: { roundId: null, actionSeq: 0 } };
        expect(engine.processAction(state, 'p0', request).success).toBe(true);
        const before = structuredClone(state);
        expect(engine.processAction(state, 'p0', request).error).toBeTruthy();
        expect(state).toEqual(before);
    });

    it.each([undefined, null, [], {}, { roundId: 'wrong', actionSeq: 1 },
        { roundId: 1, actionSeq: 1 }, { actionSeq: '1' }, { actionSeq: 1.5 }])(
        'rejects missing or malformed decision payload %j without mutating state', payload => {
            const state = engine.initializeGame(players(3), {}, { rng: () => 0 });
            const before = structuredClone(state);
            expect(engine.processAction(state, state.players[0].id, { type: ACTIONS.TAKE_CARD, payload }).error).toBeTruthy();
            expect(state).toEqual(before);
        });

    it('bridges two number chains and reduces their score', () => {
        const state = engine.initializeGame(players(3), {}, { rng: () => 0 });
        const actor = state.players[0];
        actor.cards = [13, 15, 16];
        actor.chips = 5;
        state.currentCard = 14;
        state.currentCardChips = 2;
        expect(engine.processAction(state, actor.id, actionFor(state, ACTIONS.TAKE_CARD)).success).toBe(true);
        const view = engine.getStateForPlayer({ ...state, settings: { hiddenTokens: false, cardScoreVisibility: 'public' } }, actor.id);
        expect(view.players[0]).toMatchObject({ cardScore: 13, chips: 7, score: 6 });
    });

    it('awards all tied lowest scores without a card-score or chip tiebreak', () => {
        const state = engine.initializeGame(players(3), {}, { rng: () => 0 });
        state.players[0].cards = [];
        state.players[0].chips = 3;
        state.players[1].cards = [10];
        state.players[1].chips = 5;
        state.players[2].cards = [9];
        state.players[2].chips = 0;
        state.currentCard = 8;
        state.deck = [];
        expect(engine.processAction(state, 'p0', actionFor(state, ACTIONS.TAKE_CARD)).success).toBe(true);
        expect(state.winnerIds).toEqual(['p0', 'p1']);
        expect(state.finalScores.map(row => row.score)).toEqual([5, 5, 9]);
        const spectator = engine.getStateForPlayer(state, 'spectator');
        expect(spectator.players.map(player => player.chips)).toEqual([3, 5, 0]);
        expect(spectator.finalScores).toEqual(state.finalScores);
        const before = structuredClone(state);
        expect(engine.processAction(state, 'p0', actionFor(state, ACTIONS.TAKE_CARD)).error).toBeTruthy();
        expect(state).toEqual(before);
    });

    it.each([3, 4, 5, 6, 7])('conserves cards and chips through complete %i-player games', count => {
        for (let seed = 1; seed <= 5; seed++) {
            const rng = createRng(seed);
            const state = engine.initializeGame(players(count), {}, { rng });
            const chips = state.players.reduce((sum, player) => sum + player.chips, 0);
            let steps = 0;
            while (state.phase !== GAME_PHASES.GAME_OVER && steps++ < 1000) {
                const actor = state.players[state.currentPlayerIndex];
                const type = actor.chips > 0 && rng() < 0.65 ? ACTIONS.PASS_CARD : ACTIONS.TAKE_CARD;
                expect(engine.processAction(state, actor.id, actionFor(state, type)).success).toBe(true);
                expect(state.players.reduce((sum, player) => sum + player.chips, state.currentCardChips)).toBe(chips);
                const cards = [...state.deck, ...state.removedCards, ...state.players.flatMap(player => player.cards),
                    ...(state.currentCard == null ? [] : [state.currentCard])];
                expect(cards.sort((a, b) => a - b)).toEqual(Array.from({ length: 33 }, (_, i) => i + 3));
                const before = structuredClone(state);
                const view = engine.getStateForPlayer(state, 'spectator');
                expect(view.deck).toBeUndefined();
                expect(view.removedCards).toBeUndefined();
                if (state.phase !== GAME_PHASES.GAME_OVER) expect(view.players.every(p => p.chips === '?' && p.score === '-')).toBe(true);
                expect(state).toEqual(before);
            }
            expect(state.phase).toBe(GAME_PHASES.GAME_OVER);
            expect(state.players.flatMap(player => player.cards)).toHaveLength(24);
        }
    });

    it('rejects the wrong player and unknown actions without mutating state', () => {
        const state = engine.initializeGame(players(3), {}, { rng: () => 0 });
        const before = structuredClone(state);
        expect(engine.processAction(state, 'p1', actionFor(state, ACTIONS.TAKE_CARD)).error).toBeTruthy();
        expect(engine.processAction(state, 'p0', actionFor(state, 'UNKNOWN')).error).toBeTruthy();
        expect(state).toEqual(before);
    });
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

        const result = engine.processAction(state, current.id, actionFor(state, ACTIONS.PASS_CARD));

        expect(result.success).toBe(true);
        expect(result.chatMessages).toHaveLength(1);
        expect(readNoThanksRecord(result.chatMessages[0].message)).toEqual({
            code: R.passed, params: { name: current.name, card: state.currentCard, count: 1 },
        });
        expect(current.chips).toBe(10);
        expect(state.currentCardChips).toBe(1);
        expect(state.currentPlayerIndex).toBe(nextIndex);
    });

    it('does not allow a player with no chips to pass', () => {
        const state = engine.initializeGame(players(3), {}, { rng: () => 0 });
        const current = state.players[state.currentPlayerIndex];
        current.chips = 0;

        const result = engine.processAction(state, current.id, actionFor(state, ACTIONS.PASS_CARD));

        expect(result.error).toContain('没有筹码');
        expect(result.code).toBe(E.OUT_OF_CHIPS);
        expect(state.currentCardChips).toBe(0);
    });

    it('takes the current card and chips without advancing the player', () => {
        const state = engine.initializeGame(players(3), {}, { rng: () => 0 });
        const current = state.players[state.currentPlayerIndex];
        const originalIndex = state.currentPlayerIndex;
        state.currentCard = 10;
        state.currentCardChips = 3;
        state.deck = [20];

        const result = engine.processAction(state, current.id, actionFor(state, ACTIONS.TAKE_CARD));

        expect(result.success).toBe(true);
        expect(result.chatMessages).toHaveLength(2);
        expect(result.chatMessages.map(entry => readNoThanksRecord(entry.message))).toEqual([
            { code: R.took, params: { name: current.name, card: 10, count: 3 } },
            { code: R.revealed, params: { card: 20 } },
        ]);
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

        const result = engine.processAction(state, current.id, actionFor(state, ACTIONS.TAKE_CARD));

        expect(result.success).toBe(true);
        expect(result.chatMessages).toHaveLength(2);
        expect(result.chatMessages[1].message.code).toBe(R.ended);
        expect(result.chatMessages[1].message.params.score).toBe(state.finalScores[0].score);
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

    it('defaults to hidden tokens and hidden card scores', () => {
        const state = engine.initializeGame(players(3), {}, { rng: () => 0 });

        expect(state.settings).toEqual({
            hiddenTokens: true,
            cardScoreVisibility: CARD_SCORE_VISIBILITY.HIDDEN,
        });
    });

    describe('card-score visibility matrix', () => {
        const { PUBLIC, SELF, HIDDEN } = CARD_SCORE_VISIBILITY;
        const MASKED = '?';
        const NA = '-';

        // Viewer is player[0] (self); player[1] is "another player".
        // player[0]: cards [10, 20] → cardScore 30, chips 4 → score 26
        // player[1]: cards [5, 8]   → cardScore 13, chips 2 → score 11
        function viewAsSelf(cardScoreVisibility, hiddenTokens) {
            const state = engine.initializeGame(
                players(3),
                { settings: { 'no-thanks': { cardScoreVisibility, hiddenTokens } } },
                { rng: () => 0 }
            );
            state.players[0].cards = [10, 20];
            state.players[0].chips = 4;
            state.players[1].cards = [5, 8];
            state.players[1].chips = 2;
            return engine.getStateForPlayer(state, state.players[0].id);
        }

        it.each([
            // setting, hiddenTokens, self {cardScore,chips,score}, other {cardScore,chips,score}
            [PUBLIC, true, { cardScore: 30, chips: 4, score: 26 }, { cardScore: 13, chips: MASKED, score: NA }],
            [PUBLIC, false, { cardScore: 30, chips: 4, score: 26 }, { cardScore: 13, chips: 2, score: 11 }],
            [SELF, true, { cardScore: 30, chips: 4, score: 26 }, { cardScore: MASKED, chips: MASKED, score: NA }],
            [SELF, false, { cardScore: 30, chips: 4, score: 26 }, { cardScore: MASKED, chips: 2, score: NA }],
            [HIDDEN, true, { cardScore: MASKED, chips: 4, score: NA }, { cardScore: MASKED, chips: MASKED, score: NA }],
            [HIDDEN, false, { cardScore: MASKED, chips: 4, score: NA }, { cardScore: MASKED, chips: 2, score: NA }],
        ])('cardScoreVisibility=%s hiddenTokens=%s', (cardScoreVisibility, hiddenTokens, self, other) => {
            const view = viewAsSelf(cardScoreVisibility, hiddenTokens);
            expect(view.players[0]).toMatchObject(self);
            expect(view.players[1]).toMatchObject(other);
        });
    });

    it('always exposes final scores and player token counts at game over', () => {
        const state = engine.initializeGame(players(3), {}, { rng: () => 0 });
        const current = state.players[state.currentPlayerIndex];
        state.currentCard = 8;
        state.deck = [];

        engine.processAction(state, current.id, actionFor(state, ACTIONS.TAKE_CARD));
        const publicState = engine.getStateForPlayer(state, state.players[1].id);

        expect(publicState.phase).toBe(GAME_PHASES.GAME_OVER);
        expect(publicState.finalScores).toHaveLength(3);
        expect(publicState.players.every(player => typeof player.chips === 'number')).toBe(true);
        expect(publicState.players.every(player => typeof player.score === 'number')).toBe(true);
    });
});

describe('No Thanks lastAction (animation record)', () => {
    it('emits a deal record with the opening card', () => {
        const state = engine.initializeGame(players(3), {}, { rng: () => 0 });
        expect(state.lastAction).toMatchObject({ seq: 1, kind: 'deal', actor: null, card: state.currentCard });
    });

    it('emits a pass record naming the actor, refused card, and a higher seq', () => {
        const state = engine.initializeGame(players(3), {}, { rng: () => 0 });
        const actor = state.players[state.currentPlayerIndex];
        const card = state.currentCard;
        engine.processAction(state, actor.id, actionFor(state, ACTIONS.PASS_CARD));
        expect(state.lastAction).toMatchObject({ seq: 2, kind: 'pass', actor: actor.id, card });
    });

    it('emits a take record with the taken card and the freshly dealt next card', () => {
        const state = engine.initializeGame(players(3), {}, { rng: () => 0 });
        const actor = state.players[state.currentPlayerIndex];
        const taken = state.currentCard;
        engine.processAction(state, actor.id, actionFor(state, ACTIONS.TAKE_CARD));
        expect(state.lastAction).toMatchObject({
            seq: 2, kind: 'take', actor: actor.id, card: taken, nextCard: state.currentCard,
        });
    });

    it('keeps lastAction visible through per-player redaction (no hidden info)', () => {
        const state = engine.initializeGame(players(3), {}, { rng: () => 0 });
        const view = engine.getStateForPlayer(state, state.players[1].id);
        expect(view.lastAction).toMatchObject({ kind: 'deal' });
    });
});
