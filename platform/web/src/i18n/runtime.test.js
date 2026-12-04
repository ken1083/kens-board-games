import { createElement } from 'react';
import { renderToStaticMarkup } from 'react-dom/server';
import { expect, test } from 'vitest';
import { createTranslationInstance, i18n, translate } from './runtime.js';
import { getLocalizedGame, getGlyphLabels } from './gameCopy.js';
import { GAME_REGISTRY } from '../../../../shared/game-registry.js';

test('bundled resources are ready synchronously and fixed-language lookups remain independent', () => {
    expect(i18n.isInitialized).toBe(true);
    expect(translate('menu:nickname.hint', 'en')).toBe('Random nickname if blank');
    expect(translate('menu:nickname.hint', 'zh-TW')).toBe('不填則隨機生成');
    expect(translate('menu:nickname.hint', 'en')).toBe('Random nickname if blank');
    expect(translate('menu:nickname.placeholder', 'en')).toBe('e.g. Mira');
    expect(translate('common:missing.testKey', 'en')).toBe('missing.testKey');
});

test('standard count rules select English singular/plural and Chinese summaries', () => {
    expect(translate('menu:savedRooms.summary', 'en', { count: 1 })).toBe('You have joined 1 room for this game');
    expect(translate('menu:savedRooms.summary', 'en', { count: 2 })).toBe('You have joined 2 rooms for this game');
    expect(translate('menu:savedRooms.summary', 'zh-CN', { count: 2 })).toBe('你已加入本游戏的 2 个房间');
    expect(translate('menu:savedRooms.summary', 'zh-TW', { count: 2 })).toBe('你已加入這個遊戲的 2 個房間');
});

test('parameters stay literal and React escapes them once', () => {
    const value = translate('room:copyCodeNamed', 'en', { roomCode: '<A$&>' });
    expect(value).toBe('Copy room code <A$&>');
    expect(renderToStaticMarkup(createElement('span', null, value))).toBe('<span>Copy room code &lt;A$&amp;&gt;</span>');
});

test('missing translations use the configured English fallback', () => {
    const instance = createTranslationInstance();
    instance.addResource('en', 'common', 'onlyEnglishTest', 'English fallback');
    expect(instance.getFixedT('zh-TW')('common:onlyEnglishTest')).toBe('English fallback');
});

test('game presentation preserves original rules and literal icon tokens', () => {
    const game = GAME_REGISTRY.find(entry => entry.id === 'catan');
    const originalBrief = game.rules.brief;
    const localized = getLocalizedGame(game, 'en');
    expect(localized.rules.brief).toContain('{{wood}}');
    expect(localized.rules.brief).toContain('{{ore}}');
    expect(localized.rules.sections).toBe(game.rules.sections);
    expect(game.rules.brief).toBe(originalBrief);
    // Every locale, zh-CN included, reads the brief from the catan:rules catalog.
    expect(getLocalizedGame(game, 'zh-CN').rules.brief).toContain('2–4 人用木材 {{wood}}');
    expect(getGlyphLabels('en')).toMatchObject({ wood: 'Wood', brick: 'Brick', sheep: 'Wool', wheat: 'Grain', ore: 'Ore', robber: 'Robber', settlement: 'Settlement' });
});
