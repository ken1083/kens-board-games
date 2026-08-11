import { createElement } from 'react';
import { renderToStaticMarkup } from 'react-dom/server';
import { expect, it } from 'vitest';
import { RulesPanel } from './RulesPanel.jsx';

it('renders a safe new-tab rulebook link when a URL is provided', () => {
    const html = renderToStaticMarkup(createElement(RulesPanel, {
        rules: {
            brief: 'Rules summary',
            rulebook: {
                label: 'IELLO 2020 English Rulebook (PDF)',
                href: '/assets/for-sale-rulebook.pdf',
            },
        },
    }));

    expect(html).toContain('href="/assets/for-sale-rulebook.pdf"');
    expect(html).toContain('target="_blank"');
    expect(html).toContain('rel="noopener noreferrer"');
    expect(html).toContain('Click here to read the IELLO 2020 English Rulebook (PDF)');
});

it('does not render a rulebook link without a URL', () => {
    const html = renderToStaticMarkup(createElement(RulesPanel, {
        rules: { brief: 'Rules summary' },
    }));

    expect(html).not.toContain('target="_blank"');
});
