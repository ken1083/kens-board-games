import { describe, expect, it } from 'vitest';
import { getGameCompletionReason } from './gameCompletion.js';

describe('shared completion classification', () => {
    it.each([undefined, null, {}, { phase: 'PLAYING', winner: null }, { phase: 'AUCTION' }])(
        'does not mark an ongoing or absent state complete: %j', state => {
            expect(getGameCompletionReason(state)).toBeNull();
        },
    );

    it.each([
        { winner: 'player-a' },
        { winner: { id: 'legacy-player' } },
        { phase: 'END_GAME', winnerId: 'player-a' },
        { phase: 'GAME_OVER', winnerIds: ['player-a', 'player-b'] },
        { phase: 'ENDED', winnerIds: ['player-a'] },
    ])('recognizes the existing winner contracts without returning their data: %j', state => {
        expect(getGameCompletionReason(state)).toBe('winner_declared');
    });

    it.each(['GAME_OVER', 'END_GAME', 'ENDED'])(
        'recognizes terminal phase %s even without a winner', phase => {
            expect(getGameCompletionReason({ phase })).toBe('game_finished');
        },
    );

    it('recognizes a finished draw without a winner', () => {
        const state = { phase: 'FINISHED', winner: null, isDraw: true };
        expect(getGameCompletionReason(state)).toBe('game_finished');
        expect(Boolean(getGameCompletionReason(state))).toBe(true);
    });
});
