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
