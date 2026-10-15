import { createElement } from 'react';
import { renderToStaticMarkup } from 'react-dom/server';
import { expect, test } from 'vitest';
import { RoomSettingsList } from './RoomSettingsList.jsx';

test('every setting description uses an independent closed disclosure regardless of key or length', () => {
    const html = renderToStaticMarkup(createElement(RoomSettingsList, { rows: [
        { key: 'arbitrary', label: '人数', value: '3 人', description: '长'.repeat(150) },
        { key: 'players', label: '变体', value: '开', description: '短' },
    ] }));
    expect(html.match(/<details>/g)).toHaveLength(2);
    expect(html).toContain('<summary><strong>人数</strong>');
    expect(html).toContain('<summary><strong>变体</strong>');
    expect(html).not.toContain('<details open');
    expect(html).toContain('</details></dt><dd><span>开</span>');
});

test('readonly setting text is escaped and contains no editing controls', () => {
    const html = renderToStaticMarkup(createElement(RoomSettingsList, { rows: [
        { key: 'value', label: '<name>', value: '<value>', description: '<help>' },
    ] }));
    expect(html).toContain('&lt;name&gt;');
    expect(html).toContain('&lt;value&gt;');
    expect(html).toContain('&lt;help&gt;');
    expect(html).not.toMatch(/<(input|select|textarea)\b/);
});

test('legacy string descriptions support emphasis while preserving newlines and escaping HTML', () => {
    const html = renderToStaticMarkup(createElement(RoomSettingsList, { rows: [
        { key: 'tokens', label: '筹码', value: '开', description: '**仅自己可见**\n<img src=x onerror=alert(1)>' },
    ] }));
    expect(html).toContain('<strong>仅自己可见</strong>');
    expect(html).toContain('\n');
    expect(html).toContain('&lt;img');
    expect(html).not.toContain('<img');
});

test('structured descriptions render a paragraph and a semantic one-level list', () => {
    const html = renderToStaticMarkup(createElement(RoomSettingsList, { rows: [
        { key: 'scores', label: '牌分', value: '隐藏', description: {
            body: '牌面**始终公开**。',
            list: ['**公开**：所有人可见。', '**隐藏**：显示「?」。', '<button>不是控件</button>'],
        } },
    ] }));
    expect(html).toContain('<strong>始终公开</strong>');
    expect(html).toMatch(/<ul\b[^>]*><li>/);
    expect(html).toContain('<strong>公开</strong>');
    expect(html.match(/<li>/g)).toHaveLength(3);
    expect(html).toContain('&lt;button&gt;不是控件&lt;/button&gt;');
    expect(html).not.toMatch(/<(button|input|select|textarea)\b/);
});

test('after text follows the list regardless of object property order', () => {
    const html = renderToStaticMarkup(createElement(RoomSettingsList, { rows: [
        { key: 'tokens', label: '筹码', value: '开', description: {
            after: '**终局**全部公开。\n<button>文字</button>',
            list: ['**开启**：仅本人可见。'],
            body: '开局说明。',
        } },
    ] }));
    expect(html.indexOf('开局说明。')).toBeLessThan(html.indexOf('<ul'));
    expect(html).toContain('<strong>终局</strong>');
    expect(html.indexOf('</ul>')).toBeLessThan(html.indexOf('<strong>终局</strong>'));
    expect(html).toContain('\n&lt;button&gt;文字&lt;/button&gt;');
    expect(html).not.toContain('<button>');
});
