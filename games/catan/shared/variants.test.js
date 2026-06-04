// Catan variant framework — declarative table is the single source of truth
// for room settings. These cover the default seed + bag validation.

import { describe, it, expect } from 'vitest';
import { CATAN_VARIANTS, defaultVariants, validateVariantBag } from './variants.js';

describe('CATAN_VARIANTS table', () => {
    it('every entry has the required descriptor fields', () => {
        for (const v of CATAN_VARIANTS) {
            expect(typeof v.key).toBe('string');
            expect(['boolean', 'enum']).toContain(v.type);
            expect(v).toHaveProperty('default');
            expect(typeof v.label).toBe('string');
            expect(typeof v.description).toBe('string');
            if (v.type === 'enum') {
                expect(Array.isArray(v.options)).toBe(true);
                expect(v.options.length).toBeGreaterThan(0);
                // default must be one of the option values
                expect(v.options.some(o => o.value === v.default)).toBe(true);
            }
        }
    });
});

describe('defaultVariants()', () => {
    it('returns every key at its declared default', () => {
        expect(defaultVariants()).toEqual({
            map: 'CLASSIC',
            redTokensNotAdjacent: true,
            friendlyRobber: true,
            balancedDice: false,
        });
    });

    it('returns a fresh object each call (no shared mutation)', () => {
        const a = defaultVariants();
        a.map = 'FOG_ISLAND';
        expect(defaultVariants().map).toBe('CLASSIC');
    });
});

describe('validateVariantBag()', () => {
    it('accepts a valid partial bag and returns only known keys', () => {
        expect(validateVariantBag({ friendlyRobber: false }))
            .toEqual({ friendlyRobber: false });
        expect(validateVariantBag({ map: 'FOG_ISLAND', redTokensNotAdjacent: false }))
            .toEqual({ map: 'FOG_ISLAND', redTokensNotAdjacent: false });
    });

    it('ignores unknown keys', () => {
        expect(validateVariantBag({ friendlyRobber: true, bogus: 123 }))
            .toEqual({ friendlyRobber: true });
    });

    it('returns null on an illegal enum value', () => {
        expect(validateVariantBag({ map: 'ATLANTIS' })).toBeNull();
    });

    it('returns null on a non-boolean for a boolean key', () => {
        expect(validateVariantBag({ friendlyRobber: 'yes' })).toBeNull();
        expect(validateVariantBag({ redTokensNotAdjacent: 1 })).toBeNull();
    });

    it('returns an empty object for an empty bag', () => {
        expect(validateVariantBag({})).toEqual({});
    });
});
