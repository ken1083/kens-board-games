import React from 'react';
import { renderToStaticMarkup } from 'react-dom/server';
import { expect, test, vi } from 'vitest';
import { Battlefield } from './Battlefield';
import { scenarios } from '../devScenarios';

vi.mock('lucide-react', () => import('../../../../platform/web/node_modules/lucide-react/dist/cjs/lucide-react.js'));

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
    expect(overview).toContain('Fog');
    expect(overview).toContain('Mud');
    expect(overview).toContain('background-color:#b13a3a');
    expect(overview).toContain('background-color:#3a5ab1');
});
