import { createElement } from 'react';
import { renderToStaticMarkup } from 'react-dom/server';
import { expect, test } from 'vitest';
import { CATAN_RECORD_KEYS } from '../../../../games/catan/shared/feedback.js';
import { ERRORS } from '../../../../games/catan/shared/constants.js';
import { renderCatanRecord } from './catanCopy.jsx';
import { i18n, translate } from './runtime.js';

const render = (code, params, locale = 'en') => renderToStaticMarkup(createElement('div', null,
    renderCatanRecord({ code: `catan.${code}`, params }, (key, options) => translate(key, locale, options))));
const text = html => html.replace(/<title>[^<]*<\/title>/g, '').replace(/<[^>]+>/g, '');

test('every engine error code and record has an entry in each locale', () => {
    for (const locale of ['zh-CN', 'zh-TW', 'en']) {
        for (const code of Object.keys(ERRORS)) expect(i18n.getResource(locale, 'catan', `errors.${code}`), code).toEqual(expect.any(String));
        for (const key of CATAN_RECORD_KEYS) {
            const entry = i18n.getResource(locale, 'catan', `records.${key}`) ?? i18n.getResource(locale, 'catan', `records.${key}_other`);
            expect(entry, `${locale} records.${key}`).toEqual(expect.any(String));
        }
    }
});

test('every error a retry prompt can wrap ends with sentence punctuation', () => {
    for (const locale of ['zh-CN', 'zh-TW', 'en']) {
        const errors = { ...i18n.getResource(locale, 'catan', 'errors'), ...i18n.getResource(locale, 'common', 'gameFeedback.errors') };
        const unpunctuated = Object.entries(errors).filter(([, value]) => !/[。！？.!?]$/.test(value)).map(([key]) => key);
        expect(unpunctuated, locale).toEqual([]);
    }
});

test('retry prompts keep the error sentence without doubling its punctuation', () => {
    const error = locale => translate(`catan:errors.${ERRORS.BANK_OUT_OF_RESOURCE}`, locale);
    const prompt = (key, locale) => translate(`catan:${key}`, locale, { error: error(locale) });
    expect(prompt('picker.retry', 'zh-CN')).toBe('银行没有这种资源了。请重新选择。');
    expect(prompt('picker.retry', 'zh-TW')).toBe('銀行沒有這種資源了。請重新選擇。');
    expect(prompt('picker.retry', 'en')).toBe('The bank has none of that resource left. Please choose again.');
    expect(prompt('trade.bankRetry', 'zh-CN')).toBe('银行没有这种资源了。请以当前手牌为准，重新选择剩余交换。');
    expect(prompt('trade.bankRetry', 'zh-TW')).toBe('銀行沒有這種資源了。請以目前的手牌為準，重新選擇剩下的交換。');
    expect(prompt('trade.bankRetry', 'en')).toBe('The bank has none of that resource left. Please choose the remaining trades again based on your current hand.');
});

test('glyph parameters render as icons and player names stay plain text', () => {
    const html = render('tradeDone', { name: '{{robber}} Lee', partner: 'June', give: { WOOD: 2 }, want: { ORE: 1 } });
    expect(text(html)).toBe(' {{robber}} Lee and June traded: ×2 ↔ ×1.');
    expect(html).toContain('aria-label="Wood"');
    expect(html).toContain('aria-label="Ore"');
    expect(html.match(/aria-label="Robber"/g)).toBeNull();   // the name is never parsed into a glyph
});

test.each([
    ['zh-CN', ' Alice 出了垄断卡，独占 ×4（Bob 3、Carol 1）。', '木材'],
    ['en', ' Alice played Monopoly and took ×4 (Bob 3, Carol 1).', 'Wood'],
])('%s monopoly lists each victim', (locale, expected, wood) => {
    const html = render('monopolyPlayed', { name: 'Alice', resource: 'WOOD', count: 4, victims: [{ name: 'Bob', count: 3 }, { name: 'Carol', count: 1 }] }, locale);
    expect(text(html)).toBe(expected);
    expect(html).toContain(`aria-label="${wood}"`);
});

test('variants pick the right sentence', () => {
    expect(text(render('won', { names: ['Alice', 'Bob'], target: 10 }))).toBe(' Alice, Bob reached 10 points and won together!');
    expect(text(render('roadBuilt', { name: 'Alice', color: 'red', free: true }))).toBe(' Alice placed a free road.');
    expect(text(render('longestRoadLost', { name: null, color: null }))).toBe(' The previous holder lost Longest Road.');
    expect(text(render('timeout', { name: 'Bob', action: 'roll' }))).toBe('⏱ Time’s up · Bob rolled automatically');
    expect(text(render('discarded', { name: 'Bob', count: 1, cards: { SHEEP: 1 } }))).toBe(' Bob discarded 1 card: ×1.');
    expect(text(render('blocked', { name: 'Bob', lost: { WHEAT: 2 }, gold: 1 }, 'zh-CN'))).toBe(' Bob 的 ×2 ×1 被强盗挡住。');
    expect(text(render('tradeProposed', { name: 'Ann', targets: null, give: { WOOD: 1 }, want: { BRICK: 1 } }, 'zh-TW'))).toBe(' Ann 向所有玩家提議交易：給出 ×1，換取 ×1。');
    expect(text(render('tradeProposed', { name: 'Ann', targets: ['Bo', 'Cy'], give: { WOOD: 1 }, want: { BRICK: 1 } }, 'zh-TW'))).toBe(' Ann 向 Bo、Cy 提議交易：給出 ×1，換取 ×1。');
    expect(text(render('monopolyPlayed', { name: 'Ann', resource: 'ORE', count: 0, victims: [] }, 'zh-CN'))).toBe(' Ann 出了垄断卡，但没有人有 。');
    expect(text(render('freeRoadsForfeited', { name: 'Bob' }))).toBe(' Bob has no legal road spot, so the remaining free roads are lost.');
});

test.each([
    ['devBought', { name: 'Ann' }, 'aria-label="Development card"'],
    ['roadBuildingPlayed', { name: 'Ann', color: 'red', count: 2 }, 'aria-label="Road Building"'],
    ['plentyPlayed', { name: 'Ann', gained: { ORE: 2 } }, 'aria-label="Year of Plenty"'],
    ['monopolyPlayed', { name: 'Ann', resource: 'ORE', count: 0, victims: [] }, 'aria-label="Monopoly"'],
    ['bankTrade', { name: 'Ann', give: 'WOOD', rate: 4, want: 'ORE' }, 'aria-label="Bank"'],
    ['fogRevealed', { name: 'Ann', color: 'red', terrain: 'DESERT' }, 'aria-label="Road"'],
    ['tradeDone', { name: 'Ann', partner: 'Bo', give: { ORE: 1 }, want: { WOOD: 1 } }, 'aria-label="Trade"'],
    ['goldTaken', { name: 'Ann', resource: 'ORE' }, 'aria-label="Gold"'],
    ['blocked', { name: 'Ann', lost: {}, gold: 2 }, 'aria-label="Gold"'],
])('%s leads with its own icon', (key, params, icon) => {
    expect(render(key, params)).toContain(icon);
});

test('invalid descriptors are not rendered', () => {
    expect(renderCatanRecord({ code: 'catan.rolled', params: { name: 'A', d1: 9, d2: 1 } }, translate)).toBeNull();
});
