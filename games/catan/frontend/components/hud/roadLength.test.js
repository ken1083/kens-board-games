import { describe, expect, it } from 'vitest';
import { getPlayerRoadLength } from './roadLength.js';

describe('getPlayerRoadLength', () => {
    it('returns a non-zero road length for a non-longest-road holder', () => {
        const state = {
            roads: [
                { q: 0, r: 0, edge: 0, color: 'red' },
                { q: 0, r: 0, edge: 1, color: 'red' },
                { q: 0, r: 0, edge: 2, color: 'red' },
                { q: 0, r: 0, edge: 3, color: 'red' },
                { q: 0, r: 1, edge: 0, color: 'blue' },
            ],
            settlements: [],
            cities: [],
            longestRoad: { holderId: 'blue', length: 1 },
            players: [
                { id: 'red', color: 'red' },
                { id: 'blue', color: 'blue' },
            ],
        };

        expect(getPlayerRoadLength(state, 'red')).toBe(4);
    });
});
