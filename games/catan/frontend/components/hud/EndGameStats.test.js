import { createElement } from 'react';
import { renderToStaticMarkup } from 'react-dom/server';
import { describe, expect, it } from 'vitest';
import { PHASES } from '../../../shared/constants.js';
import { InlineGlyph } from '../../../../../platform/web/src/components/game/InlineGlyph.jsx';
import EndGameStats from './EndGameStats.jsx';

describe('EndGameStats resource header glyphs', () => {
    it('gives the wider wood glyph enough horizontal viewBox space', () => {
        const markup = renderToStaticMarkup(createElement(EndGameStats, {
            gameState: {
                phase: PHASES.END_GAME,
                winnerId: 'p1',
                players: [{ id: 'p1', name: 'P1', color: 'red' }],
                endGameStats: {
                    diceCounts: {},
                    production: { p1: { WOOD: 1, BRICK: 1, SHEEP: 1, WHEAT: 1, ORE: 1 } },
                    vpBreakdown: { p1: {} },
                    income: {},
                    expense: {},
                    trade: {},
                    robber: {},
                    dev: {},
                },
            },
        }));

        expect(markup).toContain('viewBox="-8 -7 16 14"');
        expect(markup).toContain('viewBox="-7 -7 14 14"');
        expect(markup).not.toContain('fill="#a26a3f"');
        expect(markup).toContain('data-knight-symbol="card-center"');
        expect(markup).toContain('aria-label="最长路"');
    });

    it('supports contextual labels on shared glyphs', () => {
        const road = renderToStaticMarkup(createElement(InlineGlyph, {
            token: 'road', color: 'red', title: '最长路', size: 16,
        }));

        expect(road).toContain('aria-label="最长路"');
        expect(road).toContain('<title>最长路</title>');
        expect(road).toContain('fill="oklch(0.55 0.20 25)"');
    });

    it('uses aligned carved-wood player-piece glyphs', () => {
        const renderGlyph = token => renderToStaticMarkup(createElement(InlineGlyph, {
            token, color: 'red', size: 16,
        }));
        const settlement = renderGlyph('settlement');
        const city = renderGlyph('city');
        const road = renderGlyph('road');

        expect(settlement).toContain('fill="#fff" opacity="0.18"');
        expect(city).toContain('fill="#fff" opacity="0.18"');
        expect(road).toContain('viewBox="-10 -8 20 16"');
        expect(road).toContain('fill="#fff" opacity="0.20"');
    });
});
