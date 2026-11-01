import { createElement } from 'react';
import { renderToStaticMarkup } from 'react-dom/server';
import { expect, it } from 'vitest';
import engine from '../../backend/engine.js';
import InteractiveBoard from './InteractiveBoard.jsx';

it.each(['CLASSIC', 'FOG_ISLAND', 'MALAYSIA', 'POND'])('exposes one setup map entry on %s', map => {
    const state = engine.initializeGame([
        { playerId: 'a', name: 'Alice' }, { playerId: 'b', name: 'Bob' },
        { playerId: 'c', name: 'Carol' }, { playerId: 'd', name: 'Dan' },
    ], { settings: { catan: { map } } }, { rng: () => 0 });
    expect(state.settings.map).toBe(map);
    const html = renderToStaticMarkup(createElement(InteractiveBoard, {
        gameState: engine.getStateForPlayer(state, 'a'), currentPlayerId: 'a',
        currentPlayerColor: state.players[0].color, buildMode: 'settlement-setup',
    }));
    expect(html).toContain('role="listbox" aria-label="地图落点"');
    expect(html.match(/data-catan-map-target=/g).length).toBeGreaterThan(1);
    expect(html.match(/tabindex="0"/g)).toHaveLength(1);
    expect(html).not.toContain('aria-selected="true"');
});
