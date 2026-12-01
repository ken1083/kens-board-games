import React from 'react';
import { renderToStaticMarkup } from 'react-dom/server';
import { beforeEach, expect, test, vi } from 'vitest';
import engine from '../backend/engine.js';
import { scenarios } from './devScenarios.js';
import { winningGuileState } from './winning-guile.test-fixture.js';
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
    return renderToStaticMarkup(React.createElement(Board, { gameDef: { id: 'battle-line' }, initialRoomData: { hostId: 'A' } }));
}

test.each(['dense-battlefield', 'scout-nine-cards', 'scout-eight-cards', 'endgame-winner'])('spectator %s keeps a themed status dock without hand or game controls', id => {
    const html = renderScenario(id);
    expect(html.includes('bl-spectator-dock')).toBe(true);
    expect(html).toContain('确认当前操作');
    const dock = html.slice(html.indexOf('<section data-test-action'));
    expect(dock).toContain('正在观战');
    expect(dock.includes('bl-result-trigger')).toBe(id === 'endgame-winner');
    expect(dock).not.toContain('data-bl-confirm');
    expect(dock).not.toContain('hand-slot-inner');
    expect(dock).toMatch(/role="img" aria-label="部队牌库：剩余 \d+ 张"/);
    expect(dock.indexOf('部队牌库：')).toBeLessThan(dock.indexOf('正在观战'));
    expect(html.includes(' 获胜')).toBe(id === 'endgame-winner');
});

test('participant keeps the hand tray and main action', () => {
    harness.viewerId = 'A';
    const html = renderScenario('dense-battlefield');
    expect(html).toContain('hand-slot-inner');
    expect(html).toContain('确认当前操作');
    expect(html).not.toContain('正在观战');
});

test.each(['dense-battlefield', 'scout-nine-cards', 'scout-eight-cards'])('participant %s has named hand choices and a distinct confirmation control', id => {
    harness.viewerId = 'A';
    const html = renderScenario(id);
    expect(html).toContain('data-bl-group="hand"');
    expect(html).toContain('data-bl-confirm="true"');
    expect(html).toContain('data-bl-scroll="true"');
});

test.each(['waiting', 'finished'])('%s leaves gameplay selection and confirmation disabled', condition => {
    harness.viewerId = 'A';
    renderScenario('dense-battlefield');
    if (condition === 'waiting') harness.state.turn = 'B';
    else harness.state.phase = 'FINISHED';
    const html = renderToStaticMarkup(React.createElement(Board, { gameDef: { id: 'battle-line' } }));
    expect(html).toMatch(/<button[^>]*disabled=""[^>]*aria-label="紫色 1"/);
    if (condition === 'finished') {
        expect(html).toContain('bl-result-trigger');
        expect(html).not.toContain('data-bl-confirm');
    } else {
        expect(html).toMatch(/<button[^>]*data-bl-confirm="true"[^>]*disabled=""/);
    }
});

test.each(['A', 'B', 'spectator'])('%s sees a draw dialog without a winner announcement', viewerId => {
    harness.viewerId = viewerId;
    renderScenario('endgame-winner');
    harness.state.winner = null;
    harness.state.isDraw = true;
    const html = renderToStaticMarkup(React.createElement(Board, { gameDef: { id: 'battle-line' } }));
    expect(html).toMatch(/id="bl-result-title"[^>]*>平局<\/h2>/);
    expect(html).toContain('双方手牌和牌库都已耗尽，且无人达成胜利条件。');
    expect(html).not.toContain('data-winner="true"');
});

test.each(['REDEPLOY', 'TRAITOR'])('winning %s renders the result for both players and spectators without active game controls', guile => {
    const state = winningGuileState(['A', 'B'], guile);
    const cards = [...state.troopDeck, ...state.tacticsDeck, ...Object.values(state.players).flatMap(player => player.hand), ...state.flags.flatMap(flag => Object.values(flag.cards).flat())];
    expect(cards).toHaveLength(70);
    expect(new Set(cards.map(card => card.id)).size).toBe(70);
    const decksBefore = structuredClone([state.troopDeck, state.tacticsDeck]);
    for (const action of [
        { type: 'PLAY_GUILE', payload: { cardIndex: 0 } },
        { type: 'RESOLVE_GUILE', payload: { flagIndex: 1, cardIndex: 0 } },
        { type: 'RESOLVE_GUILE', payload: { destinationFlagIndex: 8 } },
    ]) expect(engine.processAction(state, 'A', action).success).toBe(true);
    expect(state.phase).toBe('FINISHED');
    expect(state.winner).toBe('A');
    expect(state.guileAction).toBeUndefined();
    expect([state.troopDeck, state.tacticsDeck]).toEqual(decksBefore);
    for (const viewerId of ['A', 'B', 'spectator']) {
        harness.viewerId = viewerId;
        harness.state = engine.getStateForPlayer(state, viewerId);
        const html = renderToStaticMarkup(React.createElement(Board, { gameDef: { id: 'battle-line' } }));
        expect(html).toContain('A 获胜');
        expect(html).toContain('夺取第 9 面旗帜后锁定胜局。');
        for (const button of html.match(/<button[^>]*data-bl-(?:group|confirm)[^>]*>/g) || []) expect(button).toContain('disabled=""');
    }
});
