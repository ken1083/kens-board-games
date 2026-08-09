import { describe, expect, it } from 'vitest';
import { formatCheckValue, getBidLimits, getPropertyTier, withRanks } from './model.js';

describe('For Sale frontend model', () => {
    it('derives the legal bid range from authoritative state', () => {
        expect(getBidLimits({ highestBid: 5 }, { bills: 8, bid: 3 }))
            .toEqual({ min: 6, max: 11 });
    });

    it('maps property values to the three approved pilot tiers', () => {
        expect([1, 10, 11, 20, 21, 30].map(getPropertyTier))
            .toEqual(['low', 'low', 'mid', 'mid', 'high', 'high']);
    });

    it('formats zero and thousand-denominated checks', () => {
        expect(formatCheckValue(0)).toBe('$0');
        expect(formatCheckValue(15)).toBe('$15,000');
        expect(formatCheckValue(52)).toBe('$52,000');
    });

    it('uses competition ranking for equal total and Bills', () => {
        const rows = withRanks([
            { playerId: 'a', total: 58, bills: 6 },
            { playerId: 'b', total: 58, bills: 6 },
            { playerId: 'c', total: 49, bills: 2 },
        ]);
        expect(rows.map(row => row.rank)).toEqual([1, 1, 3]);
    });
});
