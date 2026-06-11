import { describe, expect, it } from 'vitest';
import { NO_THANKS_VARIANTS, defaultVariants, validateVariantBag } from './variants.js';

describe('NO_THANKS_VARIANTS', () => {
    it('declares the hidden token and live scoring variants', () => {
        expect(NO_THANKS_VARIANTS.map(v => v.key)).toEqual(['hiddenTokens', 'liveScoring']);
        expect(defaultVariants()).toEqual({
            hiddenTokens: true,
            liveScoring: false,
        });
    });

    it('accepts valid partial bags and ignores unknown keys', () => {
        expect(validateVariantBag({ hiddenTokens: false })).toEqual({ hiddenTokens: false });
        expect(validateVariantBag({ liveScoring: true, bogus: true })).toEqual({ liveScoring: true });
        expect(validateVariantBag({})).toEqual({});
    });

    it('rejects non-boolean values', () => {
        expect(validateVariantBag({ hiddenTokens: 'yes' })).toBeNull();
        expect(validateVariantBag({ liveScoring: 1 })).toBeNull();
    });
});
