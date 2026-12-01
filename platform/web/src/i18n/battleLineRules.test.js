import { expect, it } from 'vitest';
import { rules } from '../../../../games/battle-line/shared/rules.js';
import { getLocalizedGame, localizeGameRules } from './gameCopy.js';
import { i18n } from './runtime.js';

const chapters = ['goal', 'setup', 'turn', 'formations', 'comparison', 'claim', 'claim-limit', 'discard',
    'exhaustion', 'tactics', 'morale', 'environment', 'guile'];

it.each([
    ['zh-CN', '九面旗帜，两军对阵', '放回第一张后若手牌已空，就跳过第二张'],
    ['zh-TW', '九面旗幟，雙方對陣', '放回第一張之後若手牌已空，就不用放回第二張'],
    ['en', 'Nine flags and two sides', 'If your hand is empty after the first return, skip the second return'],
])('renders all chapters, the Scout exception and the same PDF in %s', (locale, setupTitle, scoutException) => {
    const withUrl = { ...rules, rulebook: { ...rules.rulebook, href: '/assets/BattleLineRules.pdf' } };
    const original = structuredClone(withUrl);
    const localized = localizeGameRules('battle-line', withUrl, locale);

    expect(Object.keys(i18n.getResource(locale, 'battle-line', 'rules.chapters'))).toEqual(chapters);
    expect(localized.sections.map(section => section.id)).toEqual(chapters);
    expect(localized.sections.find(section => section.id === 'setup').title).toBe(setupTitle);
    expect(localized.sections.find(section => section.id === 'guile').note).toContain(scoutException);
    expect(localized.rulebook).toMatchObject({ file: 'BattleLineRules.pdf', href: '/assets/BattleLineRules.pdf' });
    expect(localized.source).toContain('Reiner Knizia');
    expect(getLocalizedGame({ id: 'battle-line', rules }, locale).rules.brief).toBe(localized.brief);
    expect(withUrl).toEqual(original);
});
