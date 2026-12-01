import { describe, expect, it } from 'vitest';
import { buildFinalScores, finishGame, getWinnerIds } from './scoring.js';

const player = (id, seatIndex, bills, checks) => ({
    id,
    name: id,
    seatIndex,
    bills,
    checks,
});

describe('For Sale scoring', () => {
    it('logs a single winner by display name', () => {
        const state = {
            phase: 'SELLING',
            players: [player('A', 0, 3, [15]), player('B', 1, 8, [10])],
            log: [],
        };

        finishGame(state);

        expect(state.log.at(-1)).toEqual({ text: 'Game over — B wins.', message: { code: 'forSaleWinner', params: { name: 'B' } } });
    });

    it('adds Checks and remaining Bills and sorts richest first', () => {
        const scores = buildFinalScores([
            player('A', 0, 3, [0, 13]),
            player('B', 1, 8, [4, 6]),
            player('C', 2, 1, [15, 2]),
        ]);
        expect(scores.map(row => [row.playerId, row.checkTotal, row.bills, row.total])).toEqual([
            ['B', 10, 8, 18],
            ['C', 17, 1, 18],
            ['A', 13, 3, 16],
        ]);
    });

    it('breaks an equal total by remaining Bills', () => {
        const scores = buildFinalScores([
            player('A', 0, 3, [15]),
            player('B', 1, 8, [10]),
        ]);
        expect(getWinnerIds(scores)).toEqual(['B']);
    });

    it('shares victory when total and remaining Bills are tied', () => {
        const state = {
            phase: 'SELLING',
            players: [player('A', 0, 3, [15]), player('B', 1, 3, [15])],
            log: [],
        };
        finishGame(state);
        expect(state.phase).toBe('GAME_OVER');
        expect(state.winnerIds).toEqual(['A', 'B']);
        expect(state.finalScores).toHaveLength(2);
        expect(state.log.at(-1)).toEqual({ text: 'Game over — A and B tie.', message: { code: 'forSaleTiedWinners', params: { names: ['A', 'B'] } } });
    });
});
