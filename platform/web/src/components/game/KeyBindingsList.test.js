import { createElement } from 'react';
import { renderToStaticMarkup } from 'react-dom/server';
import { expect, it } from 'vitest';
import { getGlyphLabels } from '../../i18n/gameCopy.js';
import { KeyBindingsList } from './KeyBindingsList.jsx';
import CatanKeys from '@games/catan/frontend/components/hud/KeyBindingsContent.jsx';
import { KeyBindingsContent as ForSaleKeys } from '@games/for-sale/frontend/KeyBindingsContent.jsx';
import { KeyBindingsContent as BattleLineKeys } from '@games/battle-line/frontend/KeyBindingsContent.jsx';
import { KeyBindingsContent as NoThanksKeys } from '@games/no-thanks/frontend/KeyBindingsContent.jsx';

it.each([['catan', CatanKeys], ['for-sale', ForSaleKeys], ['battle-line', BattleLineKeys], ['no-thanks', NoThanksKeys]])(
    'the %s guide ends with the shared pause notes', (_, Guide) => {
        const html = renderToStaticMarkup(createElement(Guide));
        expect(html.match(/<h3>快捷键何时暂停<\/h3>/g)).toHaveLength(1);
        expect(html).toContain('面板内的导航和按键操作仍可使用');
        expect(html).toContain('按住按键也不会重复触发');
    },
);

it('renders inline resource glyphs and emphasis in shortcut descriptions', () => {
    const html = renderToStaticMarkup(createElement(KeyBindingsList, {
        rows: [['购买发展卡', [['D']], '**支付** 1 {{sheep}} + 1 {{wheat}} + 1 {{ore}}。']],
    }));
    for (const label of ['羊毛', '小麦', '矿石']) {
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

it('uses localized names for shortcut resource tooltips and accessibility', () => {
    const html = renderToStaticMarkup(createElement(KeyBindingsList, {
        rows: [['購買發展卡', [['D']], '1 {{sheep}} + 1 {{wheat}} + 1 {{ore}}']],
        glyphLabels: getGlyphLabels('zh-TW'),
    }));
    for (const label of ['羊毛', '小麥', '礦石']) {
        expect(html).toContain(`aria-label="${label}"`);
        expect(html).toContain(`<title>${label}</title>`);
    }
});

it('keeps an unknown glyph token visible and treats HTML as text', () => {
    const html = renderToStaticMarkup(createElement(KeyBindingsList, {
        rows: [['动作', [['Enter']], '{{unknown-resource}} <img src=x onerror=alert(1)>']],
    }));
    expect(html).toContain('{{unknown-resource}}');
    expect(html).toContain('&lt;img');
    expect(html).not.toContain('<img');
});
