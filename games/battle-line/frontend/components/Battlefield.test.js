import React from 'react';
import { renderToStaticMarkup } from 'react-dom/server';
import { expect, test, vi } from 'vitest';
import { Battlefield } from './Battlefield';
import { scenarios } from '../devScenarios';

vi.mock('lucide-react', () => import('lucide-react/dist/cjs/lucide-react.js'));

test('quick review exposes Fog and Mud without replacing claim colors or numbering', () => {
    const gameState = scenarios.find(s => s.id === 'dense-battlefield').seed.state({ ids: ['A', 'B'] });
    const html = renderToStaticMarkup(React.createElement(Battlefield, {
        gameState, playerId: 'A', opponentId: 'B', selectedFlags: [],
    }));
    const start = html.indexOf('id="bl-flag-overview"');
    const overview = html.slice(start, html.indexOf('md:grid-cols-10', start));
    expect(overview).toContain('data-environment="FOG"');
    expect(overview).toContain('data-environment="MUD"');
    expect(overview.match(/data-environment=/g)).toHaveLength(2);
    expect(overview).toContain('迷雾');
    expect(overview).toContain('泥泞');
    expect(overview).toContain('background-color:#b13a3a');
    expect(overview).toContain('background-color:#3a5ab1');
});

test('player names and tactics counts use a dark shade of the player colour, not white', () => {
    const gameState = scenarios.find(s => s.id === 'dense-battlefield').seed.state({ ids: ['A', 'B'] });
    const html = renderToStaticMarkup(React.createElement(Battlefield, {
        gameState, playerId: 'A', opponentId: 'B', selectedFlags: [], isTacticsMode: true,
    }));
    const names = html.match(/<span[^>]+bl-player-name[^>]+>/g);
    expect(names).toHaveLength(2);
    expect(names.join()).not.toContain('text-white');
    for (const { color } of Object.values(gameState.players)) {
        expect(html.split(`style="color:color-mix(in srgb, ${color} 35%, black)"`)).toHaveLength(3);
    }
});

test('battlefield flags announce their owner and environment with the overview hidden', () => {
    const gameState = scenarios.find(s => s.id === 'dense-battlefield').seed.state({ ids: ['A', 'B'] });
    const html = renderToStaticMarkup(React.createElement(Battlefield, {
        gameState, playerId: 'A', opponentId: 'B', showOverview: false,
    }));
    const flags = html.match(/<button[^>]+data-bl-group="flags"[^>]+>/g);
    expect(flags[1]).toContain('aria-label="旗帜 2 · 红方 You 已夺取 · 迷雾"');
    expect(flags[6]).toContain('aria-label="旗帜 7 · 尚未夺取 · 泥泞"');
});
