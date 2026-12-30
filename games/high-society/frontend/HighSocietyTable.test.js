import { readFileSync } from 'node:fs';
import { createElement } from 'react';
import { renderToStaticMarkup } from 'react-dom/server';
import { describe, expect, it } from 'vitest';
import { getGameRegistry } from '@shared/game-registry';
import { ThemeProvider } from '@core/contexts/ThemeContext';
import { DialogProvider } from '@core/contexts/DialogContext';
import engine from '../backend/engine.js';
import { createPageMockupState } from './PageMockupState.js';
import { HighSocietyTable } from './HighSocietyTable.jsx';
import { scenarios } from './devScenarios.js';
import { replayScenario } from '../../../platform/web/src/lib/dev/engineRunner.js';

const render = (overrides = {}) => renderToStaticMarkup(createElement(ThemeProvider, null,
    createElement(DialogProvider, null, createElement(HighSocietyTable, {
        gameDef: getGameRegistry('high-society'),
        view: engine.getStateForPlayer(createPageMockupState('auction', 5), 'A'),
        viewerId: 'A', roomId: 'TEST', selected: [20],
        chatLog: [], chatContainerRef: { current: null }, ...overrides,
    }))));

describe('High Society shared game table', () => {
    it('announces a turn change even when the highest bid stays unchanged', () => {
        const state = replayScenario(engine, scenarios.find(s => s.id === 'mixed-normal'), {
            ids: ['A', 'B', 'C', 'D', 'E'], viewerId: 'B', redact: false,
        }).finalState;
        const table = () => render({ view: engine.getStateForPlayer(state, 'B'), viewerId: 'B', selected: [] });
        expect(table()).toMatch(/class="hsm-table-turn" role="status">.*?等待 Vivienne<\/div>/);
        const highBid = state.highBid;
        expect(engine.processAction(state, 'A', { type: 'PASS', payload: { actionSeq: state.actionSeq } }))
            .toMatchObject({ success: true });
        expect(state.highBid).toBe(highBid);
        expect(table()).toMatch(/class="hsm-table-turn" role="status">.*?轮到你了<\/div>/);
    });

    it.each(['A', 'observer'])('explains highest-card tiebreaks only when needed for %s', viewerId => {
        for (const id of ['ended-tie-highest-luxury', 'ended-tie-cash', 'ended-tied-winners']) {
            const state = replayScenario(engine, scenarios.find(s => s.id === id), {
                ids: ['A', 'B', 'C'], viewerId, redact: false,
            }).finalState;
            const html = render({ view: engine.getStateForPlayer(state, viewerId), viewerId, selected: [] });
            if (id === 'ended-tie-highest-luxury') {
                expect(html.match(/class="hsm-ranking-tiebreak"/g)).toHaveLength(2);
                expect(html).toContain('最高单张 · 3');
                expect(html).toContain('最高单张 · 2');
            } else expect(html).not.toContain('hsm-ranking-tiebreak');
        }
    });

    it('keeps a truthful empty wallet row and refund action when no chips are available', () => {
        const view = engine.getStateForPlayer(createPageMockupState('committed-empty'), 'A');
        const html = render({ view, selected: [] });
        expect(html).toContain('aria-label="自己的筹码"');
        expect(html).toContain('暂无可用筹码');
        expect(html).toContain('退场 · 拿回 $3,000');
        expect(html).toMatch(/class="hsm-button hsm-button-primary" disabled=""/);
        const passButton = html.match(/<button[^>]*data-hs-action="pass"[^>]*>/)?.[0];
        expect(passButton).toBeDefined();
        expect(passButton).not.toContain('disabled');
    });
    it.each(['A', 'observer'])('opens the shared ranking dialog at game over for %s', viewerId => {
        const view = engine.getStateForPlayer(createPageMockupState('ended'), viewerId);
        const html = render({ view, viewerId, selected: [] });
        expect(html).toContain('<dialog');
        expect(html).toContain('aria-labelledby="hsm-ranking-title"');
        expect(html).toContain('查看本局排名');
        expect(html).toContain('关闭排名');
        expect(html).toContain('已逐出');
        if (viewerId === 'observer') expect(html).not.toContain('aria-label="自己的筹码"');
    });

    it('uses the approved public layout and accessible names by default', () => {
        const html = render();
        expect(html).toContain('hsm-current-layout');
        expect(html).toContain('牌库剩余');
        expect(html).toContain('你还有 <strong>$');
        expect(html).not.toMatch(/\$\s+\d/);
        expect(html).toContain('出价者 · 上流社会第五位参与者');
        expect(html).toContain('<span title="上流社会第五位参与者">出价者 · 上流社会第五位参与者</span>');
        expect(html).toMatch(/<strong[^>]*tabindex="0"[^>]*>上流社会第五位参与者<\/strong>/);
    });

    it.each([['auction', 'B'], ['waiting', 'A'], ['crowded', 'A']])(
        'keeps disabled production controls visible in %s for %s', (scene, viewerId) => {
            const view = engine.getStateForPlayer(createPageMockupState(scene), viewerId);
            const html = render({ view, viewerId, selected: [] });
            expect(html).toMatch(/class="hsm-button hsm-button-primary" disabled=""/);
            expect(html).toMatch(/class="hsm-button hsm-button-pass" disabled=""/);
        },
    );

    it('adds the draft to the committed bid and previews cash only for its owner', () => {
        const html = render();
        expect(html).toContain('$4,000 + $20,000 = $24,000');
        expect(html).toContain('若支付，余 $79,000');
        expect(html).toContain('出价 · $24,000');
        expect(html).toContain('退场 · 拿回 $4,000');
        expect(html).toContain('aria-label="Augustus 的公开出价筹码"');
        expect(html.match(/枚可用筹码/g)).toHaveLength(1); // your own count, never an opponent's
        expect(html).toContain('hsa-refined');
        expect(html).toContain('aria-label="筹码 20"');
    });

    it('locks all action buttons while awaiting the authoritative result', () => {
        const html = render({ pending: true });
        expect(html).toContain('aria-busy="true"');
        expect(html).toContain('等待服务器确认');
        expect(html).toMatch(/class="hsm-button hsm-button-pass" disabled=""/);
        expect(html).toMatch(/aria-label="选择筹码 20"[^>]*aria-pressed="true"/);
    });

    it('keeps the draft available for a retry once the action is no longer pending', () => {
        const html = render();
        expect(html).toContain('$4,000 + $20,000 = $24,000');
        expect(html).toContain('出价 · $24,000');
        expect(html).not.toContain('aria-busy="true"');
    });

    it('asks for chips only when none are selected, even if a draft cannot beat the bid', () => {
        expect(render({ selected: [] })).toContain('请选择筹码');
        const lowBid = render({ selected: [3] });
        expect(lowBid).toContain('出价 · $7,000');
        expect(lowBid).toMatch(/class="hsm-button hsm-button-primary" disabled=""/);
    });

    it('shows a zero refund before bidding and the same pass label in reverse auctions', () => {
        for (const scene of ['reverse', 'empty']) {
            const view = engine.getStateForPlayer(createPageMockupState(scene), 'A');
            expect(render({ view, selected: [] })).toContain(`退场 · 拿回 $${scene === 'reverse' ? '4,000' : '0'}`);
        }
    });

    it('reserves an aria-hidden hint row in the reverse-auction wallet only', () => {
        for (const scene of ['reverse', 'auction']) {
            const view = engine.getStateForPlayer(createPageMockupState(scene), 'A');
            const html = render({ view, selected: [] });
            if (scene === 'reverse') {
                expect(html).toContain('class="hsm-action-help hsm-wallet-help-space" aria-hidden="true"');
                expect(html).toContain('先退场拿坏牌，其他人付款。');
                expect(html).not.toContain('先退场拿坏牌；');
            } else expect(html).not.toContain('hsm-wallet-help-space');
        }
    });

    it('settles a cast-out Faux Pas without asking the player to choose a card', () => {
        const state = createPageMockupState('lowest');
        expect(state.phase).toBe('AUCTION');
        expect(state.players[0].tableau.map(c => c.id)).toEqual(['lux8']);
        const html = render({ view: engine.getStateForPlayer(state, 'A'), selected: [] });
        expect(html).toContain('aria-label="自己的筹码"');
    });

    it.each(['mixed-normal', 'mixed-reverse', 'auction'])('shows spectators the public table without a wallet in %s', scene => {
        const view = engine.getStateForPlayer(createPageMockupState(scene), 'observer');
        expect(view.players.every(p => p.money === undefined)).toBe(true);
        expect(view.deck).toBeUndefined();
        const html = render({ view, viewerId: 'observer', selected: [] });
        expect(html).toContain('观战中');
        expect(html).toContain('的公开出价筹码');
        expect(html).not.toContain('aria-label="自己的筹码"');
        expect(html).not.toContain('请选择筹码');
        expect(html).not.toContain('枚可用筹码');
    });

    it('keeps the table but disables casting out while disconnected', () => {
        const passDisabled = /class="hsm-button hsm-button-pass" disabled=""/;
        expect(render()).not.toMatch(passDisabled);
        expect(render({ connected: false })).toMatch(passDisabled);
    });

    it('offers restart and end to a spectating host only', () => {
        const callbacks = { onRestartGame: () => {}, onEndGame: () => {} };
        const view = engine.getStateForPlayer(createPageMockupState('auction', 5), 'observer');
        const table = isHost => render({ view, viewerId: 'observer', selected: [], isHost, ...callbacks });
        for (const action of ['重开一局', '终止游戏']) {
            expect(table(true)).toContain(action);
            expect(table(false)).not.toContain(action);
        }
    });
});

it('marks the selected Hub tab on the dark bar', () => {
    const css = readFileSync(new URL('./high-society.css', import.meta.url), 'utf8');
    expect(css).toMatch(/dark"\] \.gl-hub \.gl-bar-title \+ div > button\.bg-white \{ background: var\(--hsm-accent\); color: var\(--hsm-accent-text\); \}/);
});
