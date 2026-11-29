import React from 'react';
import { renderToStaticMarkup } from 'react-dom/server';
import { expect, test } from 'vitest';
import { LocaleProvider } from '@/core/contexts/LocaleContext.jsx';
import { TACTICS_CARDS } from '../../shared/constants.js';
import { Card } from './Card.jsx';

test('Scout keeps its ID while the button and card face follow the locale', () => {
    const card = TACTICS_CARDS.SCOUT;
    for (const [locale, label] of [['en', 'Scout'], ['zh-TW', '偵察']]) {
        const html = renderToStaticMarkup(React.createElement(LocaleProvider, { initialLocale: locale },
            React.createElement(Card, { card, onClick: () => {} })));
        expect(html).toContain('data-card-id="SCOUT"');
        expect(html).toContain(`aria-label="${label}"`);
        expect(html).toContain(`>${label}</text>`);
    }
    expect(card.id).toBe('SCOUT');
});
