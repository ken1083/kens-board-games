// Catan variant framework — declarative table is the single source of truth
// for room settings. These cover the default seed + bag validation.

import { describe, it, expect } from 'vitest';
import { CATAN_VARIANTS, defaultVariants, validateVariantBag, describeVariants } from './variants.js';

describe('CATAN_VARIANTS table', () => {
    it('every entry has the required descriptor fields', () => {
        for (const v of CATAN_VARIANTS) {
            expect(typeof v.key).toBe('string');
            expect(['boolean', 'enum', 'number']).toContain(v.type);
            expect(v).toHaveProperty('default');
            expect(typeof v.label).toBe('string');
            expect(typeof v.description === 'string'
                || (v.description !== null && typeof v.description === 'object' && !Array.isArray(v.description))).toBe(true);
            if (v.type === 'enum') {
                expect(Array.isArray(v.options)).toBe(true);
                expect(v.options.length).toBeGreaterThan(0);
                // default must be one of the option values
                expect(v.options.some(o => o.value === v.default)).toBe(true);
            }
            if (v.type === 'number') {
                expect(typeof v.min).toBe('number');
                expect(typeof v.max).toBe('number');
                expect(v.min).toBeLessThanOrEqual(v.max);
                // default is either null (only when nullable) or an in-range integer
                if (v.default === null) {
                    expect(v.nullable).toBeTruthy();
                } else {
                    expect(Number.isInteger(v.default)).toBe(true);
                    expect(v.default).toBeGreaterThanOrEqual(v.min);
                    expect(v.default).toBeLessThanOrEqual(v.max);
                }
                if (v.warn) expect(typeof v.warn).toBe('function');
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
            balancedDice: true,
            hiddenBank: 'off',
            discardLimit: 7,
            goalVp: null,
            turnLimitSec: null,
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

    // ── number type ──────────────────────────────────────────────────────
    it('accepts an in-range integer for a number key', () => {
        expect(validateVariantBag({ discardLimit: 10 })).toEqual({ discardLimit: 10 });
        expect(validateVariantBag({ discardLimit: 5 })).toEqual({ discardLimit: 5 });
        expect(validateVariantBag({ discardLimit: 20 })).toEqual({ discardLimit: 20 });
    });

    it('returns null on an out-of-range number', () => {
        expect(validateVariantBag({ discardLimit: 4 })).toBeNull();
        expect(validateVariantBag({ discardLimit: 21 })).toBeNull();
    });

    it('returns null on a non-integer / non-number for a number key', () => {
        expect(validateVariantBag({ discardLimit: 7.5 })).toBeNull();
        expect(validateVariantBag({ discardLimit: '7' })).toBeNull();
    });

    it('accepts null for a number key only when the entry is auto-capable', () => {
        expect(validateVariantBag({ goalVp: null })).toEqual({ goalVp: null });
        expect(validateVariantBag({ goalVp: 12 })).toEqual({ goalVp: 12 });
        // discardLimit is NOT auto-capable → null is illegal
        expect(validateVariantBag({ discardLimit: null })).toBeNull();
    });

    it('enforces range on an auto-capable number too', () => {
        expect(validateVariantBag({ goalVp: 4 })).toBeNull();
        expect(validateVariantBag({ goalVp: 21 })).toBeNull();
    });

    // ── hiddenBank: enum with legacy migrations ──────────────────────────
    it('accepts each hiddenBank enum value', () => {
        expect(validateVariantBag({ hiddenBank: 'off'          })).toEqual({ hiddenBank: 'off'          });
        expect(validateVariantBag({ hiddenBank: 'half-hidden'  })).toEqual({ hiddenBank: 'half-hidden'  });
        expect(validateVariantBag({ hiddenBank: 'fully-hidden' })).toEqual({ hiddenBank: 'fully-hidden' });
    });

    it('migrates legacy boolean hiddenBank to off / fully-hidden', () => {
        expect(validateVariantBag({ hiddenBank: false })).toEqual({ hiddenBank: 'off'          });
        expect(validateVariantBag({ hiddenBank: true  })).toEqual({ hiddenBank: 'fully-hidden' });
    });

    it('migrates the legacy range/full enum names', () => {
        expect(validateVariantBag({ hiddenBank: 'range' })).toEqual({ hiddenBank: 'half-hidden'  });
        expect(validateVariantBag({ hiddenBank: 'full'  })).toEqual({ hiddenBank: 'fully-hidden' });
    });

    it('rejects an unknown hiddenBank string', () => {
        expect(validateVariantBag({ hiddenBank: 'partial' })).toBeNull();
    });

    // ── turnLimitSec enum (incl. null = unlimited) ───────────────────────
    it('accepts valid turnLimitSec enum values incl. null', () => {
        expect(validateVariantBag({ turnLimitSec: 60 })).toEqual({ turnLimitSec: 60 });
        expect(validateVariantBag({ turnLimitSec: 900 })).toEqual({ turnLimitSec: 900 });
        expect(validateVariantBag({ turnLimitSec: null })).toEqual({ turnLimitSec: null });
    });

    it('rejects a turnLimitSec value that is not an option', () => {
        expect(validateVariantBag({ turnLimitSec: 45 })).toBeNull();
        expect(validateVariantBag({ turnLimitSec: '60' })).toBeNull();
    });
});

describe('turnLimitSec', () => {
    const v = CATAN_VARIANTS.find(x => x.key === 'turnLimitSec');
    it('is an enum rendered as a slider, defaulting to unlimited (null)', () => {
        expect(v.type).toBe('enum');
        expect(v.slider).toBe(true);
        expect(v.default).toBeNull();
    });
    it('describeVariants resolves its label', () => {
        const byKey = Object.fromEntries(describeVariants({ turnLimitSec: 60 }, 4).map(o => [o.key, o]));
        expect(byKey.turnLimitSec.value).toBe('1 分钟');
        const dflt = Object.fromEntries(describeVariants({}, 4).map(o => [o.key, o]));
        expect(dflt.turnLimitSec.value).toBe('无限制');
    });
});

describe('goalVp warn()', () => {
    const goalVp = CATAN_VARIANTS.find(v => v.key === 'goalVp');
    it('warns when the target is below 10', () => {
        expect(goalVp.warn(8)).toBeTruthy();
    });
    it('warns when the target is above 15', () => {
        expect(goalVp.warn(18)).toBeTruthy();
    });
    it('is silent for a moderate target and for default (null)', () => {
        expect(goalVp.warn(10)).toBeNull();
        expect(goalVp.warn(15)).toBeNull();
        expect(goalVp.warn(null)).toBeNull();
    });
});

describe('goalVp resolveDefault()', () => {
    const goalVp = CATAN_VARIANTS.find(v => v.key === 'goalVp');
    it('resolves to the player-count default (2p = 15, 3-4p = 10)', () => {
        expect(goalVp.resolveDefault(2)).toBe(15);
        expect(goalVp.resolveDefault(3)).toBe(10);
        expect(goalVp.resolveDefault(4)).toBe(10);
    });
});

/** Check resolved settings labels and defaults used by the settings summary. */
describe('describeVariants()', () => {
    const byKey = (out) => Object.fromEntries(out.map(o => [o.key, o]));

    /** Display the selected map's current label alongside resolved rule settings. */
    it('formats every variant with resolved display values', () => {
        const out = byKey(describeVariants(
            { map: 'FOG_ISLAND', friendlyRobber: false, goalVp: null, discardLimit: 9 }, 2,
        ));
        expect(out.map.value).toBe('迷雾岛');
        expect(out.friendlyRobber.value).toBe('关');
        expect(out.friendlyRobber.on).toBe(false);
        expect(out.goalVp.value).toBe('15');     // 2p resolved default (null)
        expect(out.discardLimit.value).toBe('9');
    });

    /** Missing settings display the default map label and player-count victory target. */
    it('falls back to defaults when settings are missing', () => {
        const out = byKey(describeVariants({}, 4));
        expect(out.map.value).toBe('经典');
        expect(out.goalVp.value).toBe('10');     // 4p resolved default
        expect(out.discardLimit.value).toBe('7');
        expect(out.friendlyRobber.value).toBe('开');
    });
});
