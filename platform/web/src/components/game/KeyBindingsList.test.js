import { createElement } from 'react';
import { renderToStaticMarkup } from 'react-dom/server';
import { expect, it } from 'vitest';
import { KeyBindingsList } from './KeyBindingsList.jsx';

it('renders inline resource glyphs and emphasis in shortcut descriptions', () => {
    const html = renderToStaticMarkup(createElement(KeyBindingsList, {
        rows: [['购买发展卡', [['D']], '**支付** 1 {{sheep}} + 1 {{wheat}} + 1 {{ore}}。']],
    }));
    for (const label of ['羊', '麦', '矿']) {
        expect(html).toContain(`aria-label="${label}"`);
    }
    expect(html).toContain('<strong>支付</strong>');
    expect(html).toContain('<kbd class="game-keycap">D</kbd>');
    expect(html).not.toContain('{{');
});

it('preserves React content supplied by existing callers', () => {
    const html = renderToStaticMarkup(createElement(KeyBindingsList, {
        rows: [['动作', [['Space']], createElement('em', null, '原有说明')]],
    }));
    expect(html).toContain('<em>原有说明</em>');
});

it('keeps an unknown glyph token visible and treats HTML as text', () => {
    const html = renderToStaticMarkup(createElement(KeyBindingsList, {
        rows: [['动作', [['Enter']], '{{unknown-resource}} <img src=x onerror=alert(1)>']],
    }));
    expect(html).toContain('{{unknown-resource}}');
    expect(html).toContain('&lt;img');
    expect(html).not.toContain('<img');
});
