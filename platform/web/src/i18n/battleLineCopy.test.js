import { expect, test } from 'vitest';
import { BATTLE_LINE_ERROR_KEYS, readPublicBattleLineRecord } from '../../../../games/battle-line/shared/feedback.js';
import { renderBattleLineRecord } from './battleLineCopy.js';
import { i18n, translate } from './runtime.js';

test('Battle Line server errors have direct entries in each locale', () => {
    for (const locale of ['zh-CN', 'zh-TW', 'en']) {
        for (const key of Object.values(BATTLE_LINE_ERROR_KEYS)) {
            expect(i18n.getResource(locale, 'battle-line', key.split(':')[1]), key).toEqual(expect.any(String));
        }
    }
});

test.each([
    [1, 'One more failed claim will prevent them from claiming flags manually.'],
    [0, 'They can no longer claim flags manually.'],
])('claim proof labels a hypothetical assignment with %i failures remaining', (attempts, explanation) => {
    const name = 'Lee、Jr {{wood}}';
    const own = { rank: 'BATTALION', sum: 23, cards: [{ suit: 'Pink', value: 9 }, { suit: 'Pink', value: 8 }, { suit: 'Pink', value: 6 }] };
    const other = { rank: 'WEDGE', sum: 12, cards: [{ suit: 'Black', value: 3 }, { suit: 'Black', value: 4 }, { id: 'ALEXANDER', suit: 'Black', value: 5 }] };
    const message = { code: 'battleLine.claimFailed', params: { name, lane: 1, opponent: 'June', own, other, proof: true, attempts } };
    const text = renderBattleLineRecord(message, (key, options) => translate(key, 'en', options), 'en');
    expect(text.split('\n')[0]).toBe(`${name} failed to claim flag 1. ${explanation}`);
    expect(text).toContain('June’s best possible formation: Straight flush (Total 12)');
    expect(text).toContain('Black 5 (Alexander)');
});

test('the private hand-depletion notice cannot be read as a public record', () => {
    expect(readPublicBattleLineRecord({ code: 'battleLine.emptyHand', params: {} })).toBeNull();
});

test('an automatically claimed flag shows the winner and both actual formations', () => {
    const own = { rank: 'WEDGE', sum: 12, cards: [3, 4, 5].map(value => ({ suit: 'Black', value })) };
    const other = { rank: 'BATTALION', sum: 23, cards: [6, 8, 9].map(value => ({ suit: 'Green', value })) };
    const message = { code: 'battleLine.autoClaimed', params: { name: 'Alice', opponent: 'Bob', lane: 1, own, other, proof: false } };
    const text = renderBattleLineRecord(message, (key, options) => translate(key, 'en', options), 'en');
    const [summary, winner, opponent] = text.split('\n');
    expect(summary).toBe('Both formations were complete, and Alice automatically claimed flag 1.');
    expect(winner).toMatch(/^Alice’s formation: Straight flush \(Total 12\)/);
    expect(opponent).toMatch(/^Bob’s formation: Flush \(Total 23\)/);
});

test.each([
    ['en', 1, 'Flag 9: Alice completed a 4-card formation. Bob had only 1 card. Alice automatically claimed the flag.'],
    ['en', 3, 'Flag 9: Alice completed a 4-card formation. Bob had only 3 cards. Alice automatically claimed the flag.'],
    ['zh-CN', 3, '旗帜 9：Alice 已凑齐 4 张牌，Bob 只有 3 张。Alice 自动夺取了这面旗帜。'],
])('exhaustion settlement counts the incomplete side in %s (%i cards)', (locale, partial, expected) => {
    const message = { code: 'battleLine.exhaustedPartial', params: { name: 'Alice', opponent: 'Bob', lane: 9, full: 4, partial } };
    expect(renderBattleLineRecord(message, (key, options) => translate(key, locale, options), locale)).toBe(expected);
});
