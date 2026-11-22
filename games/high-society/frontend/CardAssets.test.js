import { createElement } from 'react';
import { renderToStaticMarkup } from 'react-dom/server';
import { describe, expect, it } from 'vitest';
import { MONEY_DECK } from '../shared/constants.js';
import { buildStatusDeck } from '../backend/deck.js';
import { StatusFace, MoneyFace, MoneyChip, CardBack } from './CardAssets.jsx';

describe('High Society proposed card assets', () => {
    it('renders every actual status card in full and compact sizes without changing it', () => {
        for (const card of buildStatusDeck()) {
            const before = structuredClone(card);
            for (const compact of [false, true]) {
                const html = renderToStaticMarkup(createElement(StatusFace, { card, compact }));
                expect(html).toContain('role="img"');
                expect(html).not.toContain('hsa-card-effect');
                expect(html).not.toContain('身份分');
                expect(html.includes('hsa-green-seal')).toBe(card.green);
                expect(/\bhsa-compact(?: |")/.test(html)).toBe(compact);
                if (card.type === 'LUXURY') expect(html).toContain(`奢侈品 ${card.value}`);
                if (card.disgrace === 'FAUX_PAS') {
                    expect(html).toContain('自动弃掉自己面值最低的奢侈品。如果没有奢侈品，下一张拿到的奢侈品会被弃掉。');
                    expect(html).not.toContain('−1');
                }
                if (card.disgrace === 'SCANDALE') {
                    expect(html).toContain('hsa-disgrace');
                    expect(html).toContain('hsa-green-seal');
                    expect(html).toContain('×½');
                }
            }
            expect(card).toEqual(before);
        }
    });

    it('keeps all eleven denomination labels readable in both money sizes', () => {
        for (const value of MONEY_DECK) for (const compact of [false, true]) {
            const html = renderToStaticMarkup(createElement(MoneyFace, { value, compact }));
            expect(html).toContain(`aria-label="钱牌 ${value} 金"`);
            expect(html).toContain(`<strong>${value}</strong>`);
        }
    });

    it('uses the approved refined version by default and preserves A for comparison', () => {
        for (const card of buildStatusDeck()) for (const compact of [false, true]) {
            const selected = renderToStaticMarkup(createElement(StatusFace, { card, compact }));
            const explicitA = renderToStaticMarkup(createElement(StatusFace, { card, compact, refined: false }));
            const refined = renderToStaticMarkup(createElement(StatusFace, { card, compact, refined: true }));
            expect(selected).toBe(refined);
            expect(explicitA).not.toContain('hsa-refined');
            expect(refined).toContain('hsa-refined');
            expect(refined.match(/aria-label="([^"]+)"/)[1]).toBe(explicitA.match(/aria-label="([^"]+)"/)[1]);
            expect(refined.includes('hsa-green-seal')).toBe(card.green);
            expect(refined).not.toMatch(/NaN|undefined|Infinity/);
            if (card.disgrace === 'FAUX_PAS') expect(refined).not.toContain('−1');
        }
    });

    it('uses a shared back without leaking a denomination or status value', () => {
        for (const money of [false, true]) {
            const html = renderToStaticMarkup(createElement(CardBack, { money }));
            expect(html).toContain(money ? '钱牌牌背' : '身份牌牌背');
            expect(html).not.toContain('hsa-index');
            expect(html).not.toContain('hsa-money-corner');
        }
    });

    it('uses the approved frame for 9 with the original portrait path', () => {
        const html = renderToStaticMarkup(createElement(StatusFace, { card: { type: 'LUXURY', value: 9, green: false }, refined: true }));
        expect(html).toContain('M40 12H120V88H40Z');
        expect(html).toContain('M80 46c-17 0-17-21 0-21 12 0 16 14 6 20l12 24H62l12-24');
        expect(html).not.toContain('cx="80" cy="37" r="11"');
    });

    it('shows the same eleven fixed denominations as chips and hides them on the back', () => {
        for (const value of MONEY_DECK) for (const compact of [false, true]) {
            const html = renderToStaticMarkup(createElement(MoneyChip, { value, compact }));
            expect(html).toContain(`aria-label="筹码 ${value}"`);
            expect(html).toContain(`<strong>${value}</strong>`);
            expect(html).not.toContain('金');
        }
        const back = renderToStaticMarkup(createElement(MoneyChip, { value: 25, hidden: true }));
        expect(back).toContain('aria-label="筹码背面"');
        expect(back).not.toContain('25');
    });
});
