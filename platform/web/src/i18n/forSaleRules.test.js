import { expect, it } from 'vitest';
import { rules } from '../../../../games/for-sale/shared/rules.js';
import { getLocalizedGame, localizeGameRules } from './gameCopy.js';

it.each([
    ['zh-CN', '房产、支票与现金'],
    ['zh-TW', '房產、支票與現金'],
    ['en', 'Properties, checks and bills'],
])('localizes all six chapters and preserves nested callouts in %s', (locale, title) => {
    const localized = localizeGameRules('for-sale', rules, locale);
    expect(localized.sections.map(section => section.id)).toEqual(['cards', 'setup', 'buying', 'selling', 'scoring', 'visibility']);
    expect(localized.sections[0].title).toBe(title);
    expect(localized.sections[2].callouts[1].note.list).toHaveLength(2);
    expect(localized.sections[3].examples).toHaveLength(1);
    expect(localized.source).toContain('Stefan Dorra');
});

it('uses the current-language rule brief in game metadata as well as the reader', () => {
    const game = { id: 'for-sale', rules };
    const english = getLocalizedGame(game, 'en');
    expect(english.rules.brief).toBe(localizeGameRules('for-sale', rules, 'en').brief);
    expect(english.rules.brief).not.toMatch(/[\u3400-\u9fff]/);
});
