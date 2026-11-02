import { createElement } from 'react';
import { renderToStaticMarkup } from 'react-dom/server';
import { describe, expect, it } from 'vitest';
import engine from '../../../backend/engine.js';
import { PHASES, DEV_CARDS } from '../../../shared/constants.js';
import BottomDock from './BottomDock.jsx';
import TurnBanner from './TurnBanner.jsx';
import TradeModal from './TradeModal.jsx';
import DiscardModal from './DiscardModal.jsx';
import StealPicker from './StealPicker.jsx';
import { HUD_PALETTE } from '../theme.js';

function state() {
    const gameState = engine.initializeGame([
        { playerId: 'p0', name: 'Alice' }, { playerId: 'p1', name: 'Bob' },
        { playerId: 'p2', name: 'Carol' },
    ], {}, { rng: () => 0 });
    gameState.phase = PHASES.MAIN_PHASE;
    gameState.players[0].devCards = [{ type: DEV_CARDS.MONOPOLY, boughtThisTurn: false }];
    return gameState;
}
const render = (gameState, props = {}) => renderToStaticMarkup(createElement(BottomDock, {
    gameState, currentPlayerId: 'p0', sendAction: () => {}, ...props,
}));

describe('BottomDock contextual turn action', () => {
    it('shows public bank stock without another player private inventory or action buttons for spectators', () => {
        const gameState = engine.getStateForPlayer(state(), 'spectator');
        const markup = render(gameState, { currentPlayerId: 'spectator' });
        expect(markup).toContain('银行库存');
        expect(markup).toContain('You are spectating');
        expect(markup).not.toContain('data-dock-region="resources"');
        expect(markup).not.toContain('data-dock-region="owned-dev"');
        expect(markup).not.toContain('data-action="road"');
        expect(markup).not.toContain('catan-end-turn');
        expect(markup).not.toContain('aria-label="骰子：');
        gameState.diceRoll = { d1: 3, d2: 5, total: 8, seq: 1 };
        const rolled = render(gameState, { currentPlayerId: 'spectator' });
        expect(rolled).toContain('aria-label="骰子：3 和 5"');
        const dice = rolled.slice(rolled.indexOf('aria-label="骰子：3 和 5"'));
        expect(dice).toContain(`fill="${HUD_PALETTE.cream}"`);
        expect(dice).toContain(`fill="${HUD_PALETTE.accent}"`);
    });
    it.each(['road', 'settlement', 'city', 'dev'])('keeps unavailable %s focusable with an associated explanation', action => {
        const markup = render(state());
        const button = markup.match(new RegExp(`<button[^>]*data-action="${action}"[^>]*>`))[0];
        expect(button).toContain('aria-disabled="true"');
        expect(button).not.toMatch(/\sdisabled="/);
        expect(button).toMatch(/aria-describedby="[^"]+"/);
        expect(markup).toContain('role="tooltip"');
    });
    it('blocks end turn and development cards while another player still owes gold', () => {
        const gameState = state();
        gameState.pendingGoldChoices = { p1: 2 };
        const markup = render(gameState);
        expect(markup.match(/<button class="catan-end-turn"[^>]*>/)[0]).toContain('disabled');
        expect(markup.match(/<button class="catan-owned-dev-card"[^>]*>/)[0]).toContain('aria-disabled="true"');
    });
    it('explains that victory point cards are not playable even when unlocked', () => {
        const gameState = state();
        gameState.players[0].devCards = [{ type: DEV_CARDS.VP, boughtThisTurn: false }];
        const markup = render(gameState);
        expect(markup.match(/<button class="catan-owned-dev-card"[^>]*>/)[0]).toContain('aria-disabled="true"');
        expect(markup).toContain('胜利点卡 — 自动计入胜利点，无需打出');
    });
    it('can reopen a required action outside your turn', () => {
        const gameState = state();
        gameState.currentPlayerIndex = 1;
        const markup = render(gameState, { turnAction: { label: '弃牌', title: '重新打开弃牌面板', onClick: () => {} } });
        expect(markup.match(/<button(?=[^>]*class="catan-end-turn")[^>]*>/)[0]).not.toContain('disabled');
        expect(markup).toContain('>弃牌</button>');
    });
    it('marks an ongoing deal for both proposer and responder', () => {
        const gameState = state();
        gameState.pendingTrade = { proposerId: 'p0', targetIds: ['p1'], give: { WOOD: 1 }, want: { ORE: 1 } };
        for (const currentPlayerId of ['p0', 'p1']) {
            expect(render(gameState, { currentPlayerId })).toContain('aria-description="进行中的交易"');
        }
        expect(render(gameState, { currentPlayerId: 'p2' })).not.toContain('aria-description="进行中的交易"');
    });
    it('does not advertise the end-turn shortcut during gold', () => {
        const gameState = state();
        gameState.pendingGoldChoices = { p1: 1 };
        const markup = renderToStaticMarkup(createElement(TurnBanner, { gameState, currentPlayerId: 'p0' }));
        expect(markup.includes('按 E')).toBe(false);
        expect(markup.includes('金矿')).toBe(true);
    });
    it('keeps spectators out of player trade notifications and permits viewing final stats', () => {
        const gameState = state();
        gameState.pendingTrade = { proposerId: 'p1', targetIds: ['p0'] };
        expect(render(gameState, { currentPlayerId: 'spectator' }).includes('aria-description="进行中的交易"')).toBe(false);
        gameState.phase = PHASES.END_GAME;
        const turnAction = { label: '战绩', title: '查看战绩', onClick: () => {} };
        const markup = render(gameState, { currentPlayerId: 'spectator', turnAction });
        const button = html => html.match(/<button(?=[^>]*class="catan-end-turn")[^>]*>/)[0];
        expect(button(markup)).not.toContain('disabled');
        expect(button(markup)).toBe(button(render(gameState, { turnAction })));
    });
});

describe('Catan panel error feedback', () => {
    it.each([TradeModal, DiscardModal, StealPicker])('renders a rejected action inside the active panel', Component => {
        const gameState = state();
        gameState.pendingDiscards = { p0: 1 };
        gameState.pendingSteal = { candidates: ['p1'] };
        const markup = renderToStaticMarkup(createElement(Component, {
            gameState, currentPlayerId: 'p0', sendAction: () => {}, error: '库存已变化，请重新选择。',
        }));
        expect(markup).toContain('role="alert"');
        expect(markup).toContain('库存已变化，请重新选择。');
        expect(markup.indexOf('role="alert"')).toBeLessThan(markup.indexOf('</dialog>'));
    });
});
