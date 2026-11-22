import { createElement } from 'react';
import { renderToStaticMarkup } from 'react-dom/server';
import { describe, expect, it, vi } from 'vitest';
import { ThemeProvider } from '@core/contexts/ThemeContext';
import { DialogProvider } from '@core/contexts/DialogContext';
import { MockupTable } from './PageMockup.jsx';
import { createPageMockupState } from './PageMockupState.js';
import engine from '../backend/engine.js';

vi.mock('@/components/PersistentNotice', () => ({ default: ({ children }) => children }));

const render = props => renderToStaticMarkup(createElement(ThemeProvider, null,
    createElement(DialogProvider, null, createElement(MockupTable, props))));

describe('High Society page preview', () => {
    it('previews automatic Faux Pas resolution without a discard control or variant setting', () => {
        const state = createPageMockupState('lowest');
        expect(state.phase).toBe('AUCTION');
        expect(state.players[0].tableau.map(c => c.id)).toEqual(['lux8']);
        const html = render({ scene: 'lowest' });
        expect(html).toContain('aria-label="自己的筹码"');
        expect(html).not.toContain('选择弃掉');
        expect(html).not.toContain('失礼弃牌方式');
    });
    it.each([
        ['waiting', 'player'], ['auction', 'guest'], ['crowded', 'player'],
    ])('keeps disabled proposal controls visible while waiting in %s as %s', (scene, role) => {
        const html = render({ scene, role, design: 'proposal' });
        expect(html).toMatch(/class="hsm-button hsm-button-primary" disabled=""/);
        expect(html).toMatch(/class="hsm-button hsm-button-pass" disabled=""/);
        expect(html).not.toContain('class="hsm-waiting"');
        expect(html).toContain('请选择筹码');
    });

    it('adds the bidder prefix and keyboard-scrollable names only to the proposal', () => {
        const proposal = render({ scene: 'mixed-normal', design: 'proposal' });
        const current = render({ scene: 'mixed-normal', design: 'current' });
        expect(proposal).toContain('出价者 · 上流社会第五位参与者');
        expect(proposal).toMatch(/<strong[^>]*tabindex="0"[^>]*>上流社会第五位参与者<\/strong>/);
        expect(current).not.toContain('出价者 · ');
    });

    it.each(['mixed-normal', 'mixed-reverse'])('previews %s in both designs without changing the game content', scene => {
        const current = render({ scene, design: 'current' });
        const proposal = render({ scene, design: 'proposal' });
        expect(proposal).toContain('hsm-current-layout');
        expect(current).not.toContain('hsm-current-layout');
        for (const html of [current, proposal]) {
            expect(html).toContain('尚无身份牌');
            expect(html).toContain('尚未出价');
            expect(html).toContain('aria-label="筹码 10"');
            expect(html).toContain('身价翻倍');
        }
        for (const role of ['spectator', 'spectator-host']) {
            const html = render({ scene, design: 'proposal', role });
            expect(html).toContain('观战中');
            expect(html).not.toContain('aria-label="自己的筹码"');
        }
    });

    it.each([3, 5])('builds a populated %i-player table through real actions', count => {
        const state = createPageMockupState('auction', count);
        expect(state.players).toHaveLength(count);
        expect(state.players.every(p => p.tableau.length > 0 && p.bid.length > 0)).toBe(true);
        expect(state.active).toBe(0);
        expect(state.highBid).toBe(count === 5 ? 12 : 8);
        const view = engine.getStateForPlayer(state, 'observer');
        expect(view.players.every(p => p.money === undefined)).toBe(true);
        expect(view.deck).toBeUndefined();
    });

    it('uses separate player, spectator and spectator-host identities', () => {
        expect(render({ role: 'player' })).toContain('aria-label="自己的筹码"');
        for (const role of ['spectator', 'spectator-host']) {
            const html = render({ role });
            expect(html).toContain('观战中');
            expect(html).not.toContain('aria-label="自己的筹码"');
            expect(html).not.toContain('请选择筹码');
        }
    });

    it.each(['player', 'guest', 'spectator', 'spectator-host'])('shows face-up bids but no opponents hand counts for %s', role => {
        const html = render({ role });
        expect(html).toMatch(/aria-label="Augustus 的公开出价筹码">.*?aria-label="筹码 2".*?aria-label="筹码 4"/);
        expect(html).not.toMatch(/\d+ 张钱牌/);
    });

    it('renders waiting, empty wallet and terminal public cash correctly', () => {
        expect(render({ scene: 'waiting' })).toContain('已退场');
        expect(render({ scene: 'waiting' })).not.toContain('class="hsm-waiting"');
        expect(render({ scene: 'empty' })).toContain('0 枚可用筹码');
        const ended = render({ scene: 'ended', role: 'spectator' });
        expect(ended).toContain('剩余现金最少的玩家（$103,000）');
        expect(ended).toContain('观战中');
        expect(ended).toContain('胜者：Vivienne');
    });

    it('retains the last view but disables game actions while disconnected', () => {
        const html = render({ scene: 'disconnected' });
        expect(html).toContain('连接已断开。');
        expect(html).toContain('重新连接');
        expect(html).toMatch(/class="hsm-button hsm-button-pass" disabled=""/);
    });

    it('retains management controls for spectator-host but not ordinary spectators', () => {
        const host = render({ role: 'spectator-host' });
        const spectator = render({ role: 'spectator' });
        for (const action of ['重开一局', '终止游戏']) {
            expect(host).toContain(action);
            expect(spectator).not.toContain(action);
        }
    });
});
