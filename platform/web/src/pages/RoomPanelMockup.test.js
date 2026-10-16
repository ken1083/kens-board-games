import { createElement } from 'react';
import { renderToStaticMarkup } from 'react-dom/server';
import { MemoryRouter } from 'react-router';
import { expect, test } from 'vitest';
import RoomPanelMockup from './RoomPanelMockup.jsx';
import { getEnabledGames } from '@shared/game-registry';

const render = query => renderToStaticMarkup(createElement(MemoryRouter, {
    initialEntries: [`/dev-ui/shared/room-panel?canvas=1&${query}`],
}, createElement(RoomPanelMockup)));

test('all games have settings, actual capacity, Chinese titles and the long W fixture', () => {
    for (const game of getEnabledGames()) {
        const html = render(`game=${game.id}&density=full&observer=1`);
        const count = 2 + Number(['catan', 'for-sale', 'battle-line', 'no-thanks'].includes(game.id));
        expect(html.match(/role="tab"/g)).toHaveLength(count);
        expect(html.match(/class="game-member-row/g)).toHaveLength(20);
        expect(html).toContain(`玩家<span>${game.gamePlay.maxPlayers}</span>`);
        expect(html).toContain(`观众<span>${20 - game.gamePlay.maxPlayers}</span>`);
        expect(html.match(/>你<\/span>/g)).toHaveLength(1);
        expect(html).toContain('复制房间号 K7M4');
        expect(html).toContain(`tabindex="-1">${game.name_ch}</h2>`);
        expect(html).toContain('WWWWWWWWWWWWWWW');
    }
});

test('observer is present in a normal roster and loading remains distinct from empty', () => {
    const normal = render('game=battle-line&density=normal&observer=1');
    expect(normal.match(/class="game-member-row/g)).toHaveLength(3);
    expect(normal).toContain('观众<span>1</span>');
    expect(normal.match(/>你<\/span>/g)).toHaveLength(1);
    expect(normal).toContain('Battle Line · 观众');
    expect(render('game=battle-line')).toContain('Battle Line · 玩家');
    expect(render('density=loading')).toContain('正在获取房间成员');
    expect(render('density=empty')).toContain('暂无玩家');
    expect(render('density=loading')).not.toContain('暂无玩家');
});

test('unknown URL options fall back safely and generic palette preserves game context', () => {
    expect(render('game=missing&palette=missing&density=missing')).toContain('No Thanks!');
    const html = render('game=catan&palette=dark');
    expect(html).toContain('--members-bg:#f6f1e6');
    expect(html).toContain('--members-bg:#202931');
});

test('inactive settings remain mounted but hidden so native disclosure state can survive tabs', () => {
    const html = render('game=catan');
    expect(html).toContain('<div hidden=""><dl class="game-room-settings">');
    expect(html).toContain('data-setting="map"');
});

test('all shortcut guides share pause notes without Catan-only boxed sections', () => {
    for (const game of ['battle-line', 'catan', 'for-sale', 'no-thanks']) {
        const html = render(`game=${game}`);
        expect(html.match(/<h3>快捷键何时暂停<\/h3>/g)).toHaveLength(1);
        expect(html).toContain('面板内的导航与按钮按键仍按面板规则工作');
        expect(html).toContain('长按不会重复触发游戏区域快捷操作');
        expect(html).not.toContain('catan-keybindings-footer');
    }
});

test('every setting description starts closed, including players and game mode', () => {
    for (const game of getEnabledGames()) {
        const html = render(`game=${game.id}`);
        const disclosures = html.match(/<details\b[^>]*>/g) || [];
        expect(disclosures).toHaveLength(1 + (game.variants?.length || 0) + Number(game.id === 'battle-line'));
        expect(disclosures.every(tag => !/\bopen\b/.test(tag))).toBe(true);
        for (const variant of game.variants || []) {
            const row = html.match(new RegExp(`data-setting="${variant.key}">([\\s\\S]*?)</dd></div>`))[1];
            expect(row).toMatch(/<summary><strong>/);
            expect(row).toContain(`${variant.label}</strong>`);
            expect(row).not.toContain('>说明</summary>');
            expect(row).toMatch(/<\/details><\/dt><dd>/);
        }
        const players = html.match(/data-setting="players">([\s\S]*?)<\/dd><\/div>/)[1];
        expect(players).toContain('观众不计入玩家人数');
        expect(players).toContain('<details');
        if (game.id === 'battle-line') {
            const mode = html.match(/data-setting="mode">([\s\S]*?)<\/dd><\/div>/)[1];
            expect(mode).toContain(game.gamePlay.modeDescriptions[game.gamePlay.defaultMode]);
            expect(mode).toContain('<details');
        }
    }
});
