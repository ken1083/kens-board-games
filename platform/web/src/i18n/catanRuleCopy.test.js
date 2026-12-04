import { expect, test } from 'vitest';
import { rules } from '../../../../games/catan/shared/rules.js';
import { getLocalizedGame, localizeGameRules } from './gameCopy.js';

const locales = ['zh-CN', 'zh-TW', 'en'];
const glyphs = value => (JSON.stringify(value).match(/\{\{\w+(?::\w+)?\}\}/g) || []).sort();

test('every locale has every chapter, and rules.js keeps layout only', () => {
    expect(JSON.stringify(rules)).not.toMatch(/[一-鿿]/);
    for (const locale of locales) {
        const localized = localizeGameRules('catan', rules, locale);
        expect(localized.brief, locale).toEqual(expect.any(String));
        expect(localized.source, locale).toEqual(expect.any(String));
        for (const section of localized.sections) {
            expect(section.title, `${locale} ${section.id}`).toEqual(expect.any(String));
            expect(section.label, `${locale} ${section.id}`).toEqual(expect.any(String));
        }
    }
    expect(localizeGameRules('catan', rules, 'en').sections.find(s => s.id === 'map-composition').title).toBe('Map composition');
    expect(rules.sections[0]).toEqual({ id: 'victory', emoji: '🏆' });   // the layout object is not mutated
});

test('translations keep the same glyphs as the Simplified Chinese chapter', () => {
    const zh = localizeGameRules('catan', rules, 'zh-CN');
    for (const locale of ['zh-TW', 'en']) {
        const other = localizeGameRules('catan', rules, locale);
        expect(glyphs(other.brief), `${locale} brief`).toEqual(glyphs(zh.brief));
        other.sections.forEach((section, i) => expect(glyphs(section), `${locale} ${section.id}`).toEqual(glyphs(zh.sections[i])));
    }
});

test('the game menu brief comes from the same catalog', () => {
    const game = { id: 'catan', rules };
    expect(getLocalizedGame(game, 'en').rules.brief).toBe(localizeGameRules('catan', rules, 'en').brief);
});
