import { createElement } from 'react';
import { renderToStaticMarkup } from 'react-dom/server';
import { expect, test } from 'vitest';
import { MembersDialog } from './MembersDialog.jsx';

test('members show participant and observer groups, presence and independent self/host labels', () => {
    const html = renderToStaticMarkup(createElement(MembersDialog, { viewerId: 'observer', members: [
        { id: 'a', name: 'Alice', role: 'participant', online: true, color: '#ff0000' },
        { id: 'observer', name: '<Ken>', role: 'spectator', online: false, isHost: true },
    ] }));
    expect(html).toContain('1 在线 · 1 离线');
    expect(html).toContain('玩家');
    expect(html).toContain('观众');
    expect(html).toContain('&lt;Ken&gt;');
    expect(html).toContain('>你</span>');
    expect(html).toContain('>房主</span>');
    expect(html).toContain('>离线</span>');
    expect(html).toContain('--member-color:#ff0000');
    expect(html.match(/<button/g)).toHaveLength(1);
});

test('empty observers and pending roster are distinct', () => {
    const render = members => renderToStaticMarkup(createElement(MembersDialog, { members }));
    expect(render([{ id: 'a', name: 'A', role: 'participant', online: true }])).toContain('暂无观众');
    expect(render(null)).toContain('正在获取房间成员');
    expect(render(null)).not.toContain('暂无观众');
});
