import { expect, test } from 'vitest';
import engine from '../backend/engine.js';
import { CHIP_COUNTS_BY_PLAYER_COUNT } from '../shared/constants.js';
import { createMockupState } from './LayoutMockupState.js';
import { getScoringRuns } from '../backend/scoring.js';

test.each([3, 4, 5, 6, 7])('%i-player layout includes a seven-card, three-run opponent hand', count => {
    const state = createMockupState(count);
    expect(state.players[1].cards).toHaveLength(7);
    expect(getScoringRuns(state.players[1].cards)).toHaveLength(3);
});

for (const count of [3, 4, 5, 6, 7]) {
    for (const phase of ['turn', 'waiting', 'no-chips', 'game-over']) {
        test(`${count} players, ${phase}: complete cards, chips and safe spectator view`, () => {
            const state = createMockupState(count, { phase });
            const cards = [...state.deck, ...state.removedCards,
                ...state.players.flatMap(player => player.cards),
                ...(state.currentCard === null ? [] : [state.currentCard])];
            expect(cards.sort((a, b) => a - b)).toEqual(Array.from({ length: 33 }, (_, i) => i + 3));
            expect(state.players.reduce((sum, player) => sum + player.chips, state.currentCardChips))
                .toBe(count * CHIP_COUNTS_BY_PLAYER_COUNT[count]);
            const view = engine.getStateForPlayer(state, 'mock-observer');
            expect(view).not.toHaveProperty('deck');
            expect(view).not.toHaveProperty('removedCards');
            if (phase === 'game-over') {
                expect(view.winnerIds).toEqual(['mock-0', 'mock-1']);
                expect(view.players.every(player => typeof player.chips === 'number')).toBe(true);
            } else {
                expect(view.players.every(player => player.chips === '?' && player.score === '-')).toBe(true);
            }
            if (phase === 'no-chips') expect(state.players[0].chips).toBe(0);
            if (phase === 'waiting') expect(state.currentPlayerIndex).toBe(1);
        });
    }
}

test('public information and long names are explicit preview options', () => {
    const view = engine.getStateForPlayer(createMockupState(7, { publicInfo: true, longNames: true }), 'mock-observer');
    expect(view.players.every(player => typeof player.score === 'number')).toBe(true);
    expect(view.players.some(player => player.name.length > 20)).toBe(true);
});
