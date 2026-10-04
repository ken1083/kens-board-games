import { expect, test, vi } from 'vitest';
import { renderToStaticMarkup } from 'react-dom/server';
import { createElement } from 'react';
import GameMount from './GameMount.jsx';
import { GameTopNav } from './game/GameTopNav.jsx';

vi.mock('./game/OfflinePlayersBanner', () => ({ default: () => null }));
vi.mock('@core/contexts/DialogContext', () => ({ useDialog: () => ({ confirm: vi.fn() }) }));

const gameDef = {
    name_ch: '战线', name_en: 'Battle Line',
    gamePlay: { gameModes: ['CLASSIC', 'TACTICS'], defaultMode: 'CLASSIC' },
};
function GameComponent({ gameDef }) {
    return createElement(GameTopNav, { gameDef });
}

test.each([
    [{ initialGameState: { mode: 'TACTICS' }, initialRoomData: { settings: { mode: 'CLASSIC' } } }, 'TACTICS'],
    [{ initialRoomData: { settings: { mode: 'TACTICS' } } }, 'TACTICS'],
    [{}, 'CLASSIC'],
])('platform mount supplies current mode without game-specific nav wiring: %j', (props, expected) => {
    const html = renderToStaticMarkup(createElement(GameMount, { GameComponent, gameDef, ...props }));
    expect(html).toMatch(new RegExp(`>模式</span><span[^>]*>${expected}</span>`));
});

test('platform mount supplies room copying even without a room URL parameter or game wiring', () => {
    const html = renderToStaticMarkup(createElement(GameMount, {
        GameComponent, gameDef, initialRoomData: { id: 'ABCD' },
    }));
    expect(html).toContain('aria-label="复制房间号 ABCD"');
    expect(html).not.toContain('// Room');
});
