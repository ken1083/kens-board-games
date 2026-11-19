import { expect, it } from 'vitest';
import { rules } from '../../../../games/for-sale/shared/rules.js';
import { localizeGameRules } from './gameCopy.js';

it('translates the PDF label without replacing its file, href or original metadata', () => {
    const original = { ...rules, rulebook: { ...rules.rulebook, href: '/assets/for-sale-rulebook.pdf' } };
    const snapshot = structuredClone(original);
    const localized = localizeGameRules('for-sale', original, 'en');
    expect(localized).not.toBe(original);
    expect(localized.rulebook.href).toBe('/assets/for-sale-rulebook.pdf');
    expect(localized.rulebook.file).toBe(original.rulebook.file);
    expect(localized.rulebook.label).toContain('(English)');
    expect(original).toEqual(snapshot);
});
