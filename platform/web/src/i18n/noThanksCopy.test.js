import { expect, it } from 'vitest';
import { NO_THANKS_RECORD_CODES as R, readNoThanksRecord } from '../../../../games/no-thanks/shared/feedback.js';
import { readLegacyNoThanksReveal, renderNoThanksRecord } from './noThanksCopy.js';
import { translate } from './runtime.js';

const render = (message, locale) => renderNoThanksRecord(message, (key, args) => translate(key, locale, args), locale);

it('preserves a nickname boundary and the negative score in the Taiwanese tied result', () => {
    const entry = { code: R.ended, params: { names: ['Lee、Jr', 'June'], score: -6 } };
    expect(render(entry, 'zh-TW')).toBe('🏁 牌堆已抽完，遊戲結束。Lee、Jr 和 June 以 -6 分並列獲勝。');
});

it('renders zero, one and several tokens while keeping nickname text literal', () => {
    const record = count => ({ code: R.took, params: { name: 'Lee {{wood}}', card: 13, count } });
    expect(render(record(0), 'en')).toBe('🫳 Lee {{wood}} took card 13.');
    expect(render(record(1), 'en')).toBe('🫳 Lee {{wood}} took card 13 and its 1 token.');
    expect(render(record(2), 'en')).toBe('🫳 Lee {{wood}} took card 13 and its 2 tokens.');
    expect(readNoThanksRecord(record(56))).toBeNull();
});

it('preserves the legacy reveal icon without interpreting a nickname as a glyph', () => {
    expect(readLegacyNoThanksReveal('{{card}} 翻开新牌 14。')).toBe('翻开新牌 14。');
    expect(readLegacyNoThanksReveal('🫳 Lee {{card}} 拿走了 13。')).toBeNull();
});
