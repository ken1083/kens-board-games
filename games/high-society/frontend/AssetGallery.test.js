import { createElement } from 'react';
import { renderToStaticMarkup } from 'react-dom/server';
import { describe, expect, it } from 'vitest';
import { ThemeProvider } from '@core/contexts/ThemeContext';
import { MONEY_DECK } from '../shared/constants.js';
import { buildStatusDeck } from '../backend/deck.js';
import AssetGallery from './AssetGallery.jsx';

const render = () => renderToStaticMarkup(createElement(ThemeProvider, null, createElement(AssetGallery)));

describe('High Society complete asset catalogue', () => {
    it('lists every physical status card, including all three prestige copies', () => {
        const html = render();
        const ids = [...html.matchAll(/data-status-id="([^"]+)"/g)].map(match => match[1]);
        expect(ids).toEqual(buildStatusDeck().map(card => card.id));
        expect(ids).toHaveLength(16);
    });

    it('lists all eleven chip denominations and both approved backs', () => {
        const html = render();
        const values = [...html.matchAll(/data-chip-value="(\d+)"/g)].map(match => Number(match[1]));
        expect(values).toEqual(MONEY_DECK);
        expect(html).toContain('aria-label="身份牌牌背"');
        expect(html).toContain('aria-label="筹码背面"');
    });

    it('shows compact assets and interaction states without comparisons', () => {
        const html = render();
        expect(html).toContain('缩小版');
        expect(html).toContain('已选中');
        expect(html).toContain('不可操作');
        expect(html).not.toMatch(/对照|比较牌型|A \/ B|钱牌牌背|横版钱牌/);
    });
});
