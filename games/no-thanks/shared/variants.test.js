import { describe, expect, it } from 'vitest';
import { NO_THANKS_VARIANTS, defaultVariants, validateVariantBag } from './variants.js';
import { CARD_SCORE_VISIBILITY } from './constants.js';

describe('NO_THANKS_VARIANTS', () => {
    it('declares the hidden token and card-score visibility variants', () => {
        expect(NO_THANKS_VARIANTS.map(v => v.key)).toEqual(['hiddenTokens', 'cardScoreVisibility']);
        expect(defaultVariants()).toEqual({
            hiddenTokens: true,
            cardScoreVisibility: CARD_SCORE_VISIBILITY.HIDDEN,
        });
    });

    it('accepts valid partial bags and ignores unknown keys', () => {
        expect(validateVariantBag({ hiddenTokens: false })).toEqual({ hiddenTokens: false });
        expect(validateVariantBag({ cardScoreVisibility: 'public', bogus: true }))
            .toEqual({ cardScoreVisibility: 'public' });
        expect(validateVariantBag({})).toEqual({});
    });

    it('rejects illegal values', () => {
        expect(validateVariantBag({ hiddenTokens: 'yes' })).toBeNull();
        expect(validateVariantBag({ cardScoreVisibility: true })).toBeNull();
        expect(validateVariantBag({ cardScoreVisibility: 'sometimes' })).toBeNull();
    });
});
