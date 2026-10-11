import { beforeEach, expect, test, vi } from 'vitest';
import { renderToStaticMarkup } from 'react-dom/server';
import { createElement, useContext } from 'react';
import GameMount from './GameMount.jsx';
import { GameTopNav } from './game/GameTopNav.jsx';
import { GameNavigationContext } from '../core/contexts/GameNavigationContext';

vi.mock('./game/OfflinePlayersBanner', () => ({ default: () => null }));
vi.mock('@core/contexts/DialogContext', () => ({ useDialog: () => ({ confirm: vi.fn() }) }));
const presence = vi.hoisted(() => ({ activeRooms: [] }));
vi.mock('@core/contexts/RoomContext', () => ({ useRoom: () => presence }));
vi.mock('@hooks/useIdentity', () => ({ useIdentity: () => 'viewer' }));
beforeEach(() => { presence.activeRooms = []; });

const gameDef = {
    name_ch: '战线', name_en: 'Battle Line',
    gamePlay: { gameModes: ['CLASSIC', 'TACTICS'], defaultMode: 'CLASSIC' },
};
function GameComponent({ gameDef }) {
    return createElement(GameTopNav, { gameDef });
}
function ModeProbe() {
    const { mode } = useContext(GameNavigationContext);
    return createElement('output', null, mode);
}

test.each([
    [{ initialGameState: { mode: 'TACTICS' }, initialRoomData: { settings: { mode: 'CLASSIC' } } }, 'TACTICS'],
    [{ initialRoomData: { settings: { mode: 'TACTICS' } } }, 'TACTICS'],
    [{}, 'CLASSIC'],
])('platform mount supplies current mode for shared room settings: %j', (props, expected) => {
    const html = renderToStaticMarkup(createElement(GameMount, { GameComponent: ModeProbe, gameDef, ...props }));
    expect(html).toBe(`<output>${expected}</output>`);
});

test('platform mount supplies room copying even without a room URL parameter or game wiring', () => {
    const html = renderToStaticMarkup(createElement(GameMount, {
        GameComponent, gameDef, initialRoomData: { id: 'ABCD' },
    }));
    expect(html).toContain('aria-label="复制房间号 ABCD"');
    expect(html).not.toContain('// Room');
});

test('shared More counts all room members, including offline spectators and an unseated host', () => {
    const html = renderToStaticMarkup(createElement(GameMount, {
        GameComponent, gameDef: { ...gameDef, id: 'battle_line' },
        initialGameState: { players: { a: { id: 'a' }, b: { id: 'b' } } },
        initialRoomData: { id: 'ABCD', hostId: 'viewer', players: [
            { playerId: 'a', name: 'A', seated: true, online: true },
            { playerId: 'b', name: 'B', seated: true, online: false },
            { playerId: 'viewer', name: 'Host', seated: false, online: true },
            { playerId: 'observer', name: 'Observer', seated: false, online: false },
        ] },
    }));
    expect(html).toContain('成员 · 4');
    expect(html).toContain('重开一局');
});

test('member count follows the live composite room rather than another game with the same code', () => {
    const game = { ...gameDef, id: 'battle_line' };
    const initialRoomData = { id: 'abcd', players: [{ playerId: 'viewer' }] };
    presence.activeRooms = [
        { id: 'ABCD', gameType: 'catan', players: [{}, {}, {}, {}, {}] },
        { id: 'ABCD', gameType: 'battle_line', players: [{ playerId: 'viewer' }, { playerId: 'a' }] },
    ];
    const render = (previewMode = false) => renderToStaticMarkup(createElement(GameMount, {
        GameComponent, gameDef: game, initialRoomData, previewMode,
    }));
    expect(render()).toContain('成员 · 2');
    presence.activeRooms[1].players.push({ playerId: 'b', online: false });
    expect(render()).toContain('成员 · 3');
    expect(render(true)).toContain('成员 · 1');
});
