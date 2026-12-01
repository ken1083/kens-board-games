import { createElement } from 'react';
import { renderToStaticMarkup } from 'react-dom/server';
import { expect, test } from 'vitest';
import { LocaleProvider } from '../../core/contexts/LocaleContext.jsx';
import { RoomPanel } from './RoomPanel.jsx';

test('members show participant and observer groups, presence and independent self/host labels', () => {
    const html = renderToStaticMarkup(createElement(RoomPanel, { viewerId: 'observer', members: [
        { id: 'a', name: 'Alice', role: 'participant', online: true, color: '#ff0000' },
        { id: 'observer', name: '<Ken>', role: 'spectator', online: false, isHost: true },
    ] }));
    expect(html).toContain('1/2 在线');
    expect(html).toContain('玩家');
    expect(html).toContain('观战者');
    expect(html).toContain('&lt;Ken&gt;');
    expect(html).toContain('>你</span>');
    expect(html).toContain('>房主</span>');
    expect(html).toContain('>离线</span>');
    expect(html).toContain('--member-color:#ff0000');
    expect(html.match(/role="tab"/g)).toHaveLength(1);
});

test('empty observers and pending roster are distinct', () => {
    const render = members => renderToStaticMarkup(createElement(RoomPanel, { members }));
    expect(render([{ id: 'a', name: 'A', role: 'participant', online: true }])).toContain('暂无观战者');
    expect(render(null)).toContain('正在加载房间成员');
    expect(render(null)).not.toContain('暂无观战者');
});

test('member panel exposes a drag handle separately from the close button and list', () => {
    const html = renderToStaticMarkup(createElement(RoomPanel, { members: [] }));
    expect(html).toContain('title="拖动以移动面板"');
    expect(html).toContain('touch-action:none');
    expect(html).toContain('transform:translate(0px, 0px)');
});

test('room header shows the game name, room copying and viewer role', () => {
    const html = renderToStaticMarkup(createElement(RoomPanel, {
        gameDef: { name_ch: '卡坦岛', name_en: 'Catan' }, roomId: 'ABCD', viewerId: 'observer',
        members: [{ id: 'observer', name: 'Ken', role: 'spectator', online: true }],
    }));
    expect(html).toContain('tabindex="-1">卡坦岛</h2>');
    expect(html).toContain('观战者 · 1/1 在线');
    expect(html).toContain('aria-label="复制房间号 ABCD"');
});

test('missing room metadata does not invent a code or viewer role', () => {
    const html = renderToStaticMarkup(createElement(RoomPanel, { members: null }));
    expect(html).not.toContain('复制房间号');
    expect(html).not.toContain(' · 玩家');
    expect(html).not.toContain(' · 观战者');
});

test('room panel only offers provided content and opens the requested tab', () => {
    const html = renderToStaticMarkup(createElement(RoomPanel, {
        members: [], initialTab: 'settings', roomSettings: createElement('p', null, '只读设置'),
    }));
    expect(html.match(/role="tab"/g)).toHaveLength(2);
    expect(html).toContain('只读设置');
    expect(html).not.toContain('快捷键');
    expect(html).not.toContain('暂无玩家');
    expect(html).toContain('id="room-tab-settings"');
    expect(html).toContain('aria-labelledby="room-tab-settings"');
});

test('missing requested tab falls back to available content without inventing members', () => {
    const html = renderToStaticMarkup(createElement(RoomPanel, {
        initialTab: 'settings', keyBindings: createElement('p', null, '真实快捷键'),
    }));
    expect(html.match(/role="tab"/g)).toHaveLength(1);
    expect(html).toContain('真实快捷键');
    expect(html).not.toContain('正在加载房间成员');
    expect(html).not.toContain('房间设置');
});

test('English member count reflects presence and preserves nicknames', () => {
    const members = [
        { id: 'a', name: '小林', role: 'participant', online: true },
        { id: 'b', name: 'João', role: 'spectator', online: false },
    ];
    const html = renderToStaticMarkup(createElement(LocaleProvider, { initialLocale: 'en' },
        createElement(RoomPanel, { members })));

    expect(html).toContain('1/2 online');
    expect(html).toContain('小林');
    expect(html).toContain('João');
});
