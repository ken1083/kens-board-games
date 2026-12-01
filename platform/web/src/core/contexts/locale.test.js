import { describe, expect, it } from 'vitest';
import { normalizeLocale, resolveLocale } from './locale.js';

describe('locale preferences', () => {
    it('normalizes Chinese script/region and English browser tags', () => {
        for (const tag of ['zh', 'zh-Hans', 'zh-CN', 'zh-SG', 'ZH_cn']) expect(normalizeLocale(tag)).toBe('zh-CN');
        for (const tag of ['zh-Hant', 'zh-TW', 'zh-HK', 'zh-MO', 'zh-Hant-HK']) expect(normalizeLocale(tag)).toBe('zh-TW');
        expect(normalizeLocale('en-GB')).toBe('en');
        expect(normalizeLocale('fr')).toBeNull();
        expect(normalizeLocale(null)).toBeNull();
    });

    it('prioritizes a saved preference then the first supported browser language', () => {
        expect(resolveLocale('zh-TW', ['en'])).toBe('zh-TW');
        expect(resolveLocale('invalid', ['fr', 'zh-SG', 'en'])).toBe('zh-CN');
        expect(resolveLocale(null, ['fr', 'en-US', 'zh-TW'])).toBe('en');
        expect(resolveLocale(null, [])).toBe('en');
    });
});
