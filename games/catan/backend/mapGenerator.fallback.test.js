import { describe, it, expect } from 'vitest';
import * as generator from './mapGenerator.js';

const variants = ['CLASSIC', 'FOG_ISLAND', 'MALAYSIA', 'POND'];
const number = hex => hex.number ?? hex.hiddenNumber;
const red = hex => [6, 8].includes(number(hex));
const adjacent = (a, b) => [[1, 0], [1, -1], [0, -1], [-1, 0], [-1, 1], [0, 1]]
    .some(([dq, dr]) => a.q + dq === b.q && a.r + dr === b.r);
const valid = map => !map.some(a => red(a) && map.some(b => red(b) && adjacent(a, b)));
const tokens = map => map.map(number).filter(n => n != null).sort((a, b) => a - b);
const withoutNumbers = map => map.map(({ number: _number, hiddenNumber: _hiddenNumber, ...hex }) => hex);
const seeded = seed => () => {
    seed = (1664525 * seed + 1013904223) >>> 0;
    return seed / 2 ** 32;
};

describe('Catan red-token retry exhaustion', () => {
    it('repairs the known Malaysia failure after 200 attempts', () => {
        const result = generator.generateBoard({ variant: 'MALAYSIA', rng: seeded(482449806) });
        expect(valid(result.map)).toBe(true);
    });

    it.each(variants.flatMap(variant => [0, 0.999999].map(value => [variant, value])))(
        '%s remains valid with constant RNG %s after one attempt', (variant, value) => {
            const raw = generator.generateBoard({ variant, maxAttempts: 1, redTokensNotAdjacent: false, rng: () => value });
            const fixed = generator.generateBoard({ variant, maxAttempts: 1, rng: () => value });
            expect(valid(fixed.map)).toBe(true);
            expect(tokens(fixed.map)).toEqual(tokens(raw.map));
            expect(withoutNumbers(fixed.map)).toEqual(withoutNumbers(raw.map));
            expect(fixed.ports).toEqual(raw.ports);
            expect(fixed.robberHex).toEqual(raw.robberHex);
            for (const hex of fixed.map.filter(h => (h.hiddenTerrain ?? h.terrain) === 'GOLD')) {
                const original = raw.map.find(h => h.q === hex.q && h.r === hex.r);
                expect(number(hex)).toBe(number(original));
                expect(red(hex)).toBe(true);
                if (hex.terrain === 'FOG') expect(hex.number).toBeNull();
            }
        },
    );

    it.each(variants)('%s fallback stays deterministic and satisfies invariants over seeded boards', variant => {
        for (let seed = 0; seed < 80; seed++) {
            const opts = { variant, maxAttempts: 1 };
            const result = generator.generateBoard({ ...opts, rng: seeded(seed) });
            expect(valid(result.map)).toBe(true);
            expect(generator.generateBoard({ ...opts, rng: seeded(seed) })).toEqual(result);
        }
    });

    it('rejects an impossible arrangement without changing the map', () => {
        const map = [{ q: 0, r: 0, terrain: 'FOREST', number: 6 }, { q: 1, r: 0, terrain: 'HILLS', number: 8 }];
        const before = structuredClone(map);
        expect(() => generator.separateRedTokens(map, () => 0)).toThrow(/non-adjacent red tokens/);
        expect(map).toEqual(before);
    });

    it('backtracks when choosing the middle of a three-tile path blocks both required red slots', () => {
        const map = [6, 8, 2].map((number, q) => ({ q, r: 0, terrain: 'FOREST', number }));
        generator.separateRedTokens(map, () => 0);
        expect(valid(map)).toBe(true);
        expect(map[1].number).toBe(2);
        expect(tokens(map)).toEqual([2, 6, 8]);
    });

    it.each([0, -1, 0.5, NaN, Infinity])('rejects invalid attempt bound %s before using RNG', maxAttempts => {
        let calls = 0;
        expect(() => generator.generateBoard({ maxAttempts, rng: () => { calls++; return 0; } }))
            .toThrow(/maxAttempts/);
        expect(calls).toBe(0);
    });

    it('leaves red-token adjacency unrestricted when the variant is disabled', () => {
        const result = generator.generateBoard({ variant: 'MALAYSIA', maxAttempts: 1,
            redTokensNotAdjacent: false, rng: () => 0 });
        expect(valid(result.map)).toBe(false);
    });
});
