import React from 'react';
import { renderToStaticMarkup } from 'react-dom/server';
import { beforeEach, expect, test, vi } from 'vitest';
import engine from '../backend/engine.js';
import { scenarios } from './devScenarios.js';
import { replayScenario } from '../../../platform/web/src/lib/dev/engineRunner.js';

const harness = vi.hoisted(() => ({ state: null, viewerId: 'spectator' }));
vi.mock('react-router', () => ({ useParams: () => ({ roomId: 'TEST' }) }));
vi.mock('@hooks/useIdentity', () => ({ useIdentity: () => harness.viewerId }));
vi.mock('@hooks/useGameState', () => ({ useGameState: () => ({ gameState: harness.state, chatLog: [] }) }));
vi.mock('@services/socket', () => ({ socket: { emit: vi.fn() } }));
vi.mock('lucide-react', () => import('../../../platform/web/node_modules/lucide-react/dist/cjs/lucide-react.js'));
vi.mock('@/components/game/GameLayout', () => ({
    GameLayout: ({ boardSlot, actionSlot, keyBindings }) => React.createElement('main', null,
        React.createElement('aside', { 'data-test-keys': true }, keyBindings), boardSlot,
        React.createElement('section', { 'data-test-action': true }, actionSlot)),
}));

import Board from './Board.jsx';

beforeEach(() => { harness.viewerId = 'spectator'; });

function renderScenario(id) {
    const scenario = scenarios.find(item => item.id === id);
    harness.state = replayScenario(engine, scenario, {
        ids: ['A', 'B'], viewerId: harness.viewerId,
    }).finalState;
    return renderToStaticMarkup(React.createElement(Board, { gameDef: { id: 'battle_line' }, initialRoomData: { hostId: 'A' } }));
}

test.each(['dense-battlefield', 'scout-nine-cards', 'scout-eight-cards', 'endgame-winner'])('spectator %s keeps a themed status dock without hand or game controls', id => {
    const html = renderScenario(id);
    expect(html.includes('bl-spectator-dock')).toBe(true);
    expect(html).toContain('确认当前操作');
    const dock = html.slice(html.indexOf('<section data-test-action'));
    expect(dock).toContain('You are spectating');
    expect(dock).not.toContain('<button');
    expect(dock).not.toContain('hand-slot-inner');
    expect(html).toContain('部队牌库：');
    expect(dock).toContain('alt="部队牌库"');
    expect(dock.indexOf('alt="部队牌库"')).toBeLessThan(dock.indexOf('You are spectating'));
    expect(html.includes('赢得了战争')).toBe(id === 'endgame-winner');
});

test('participant keeps the hand tray and main action', () => {
    harness.viewerId = 'A';
    const html = renderScenario('dense-battlefield');
    expect(html).toContain('hand-slot-inner');
    expect(html).toContain('确认当前操作');
    expect(html).not.toContain('You are spectating');
});
