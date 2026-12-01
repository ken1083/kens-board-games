import { readFileSync } from 'node:fs';
import { expect, test } from 'vitest';
import { scenarios } from './devScenarios.js';

const css = readFileSync(new URL('./battle-line.css', import.meta.url), 'utf8').replace(/,\s*\n\s*/g, ', ');
const board = readFileSync(new URL('./Board.jsx', import.meta.url), 'utf8');

test('long-status scenario uses the real redeploy destination state', () => {
    const state = scenarios.find(scenario => scenario.id === 'redeploy-long-status').seed.state({ ids: ['A', 'B'] });
    expect(state.subPhase).toBe('RESOLVING_GUILE');
    expect(state.guileAction).toMatchObject({ type: 'REDEPLOY', step: 'SELECT_DESTINATION' });
    expect(state.guileAction.source.card).toEqual(state.flags[3].cards.A[0]);
    expect(state.guileAction.source.card).toMatchObject({ suit: 'Orange', value: 9 });
    expect(css).toContain('[data-action-side="left"] .gl-game-stage');
    expect(board).toContain("useState('right')");
});

test('short landscape sidebar keeps the hand independently scrollable in two columns', () => {
    const sidebar = css.slice(css.indexOf('/* Short landscape trial:'));
    expect(sidebar).toContain('grid-template-areas: "board action";');
    expect(sidebar).toContain('grid-template-rows: auto minmax(0, 1fr) auto;');
    expect(sidebar).toContain('grid-template-columns: repeat(2, var(--card-w));');
    expect(sidebar).toContain('overflow-y: auto !important;');
    expect(sidebar).toContain('margin-top: 0 !important;');
    expect(sidebar).toContain('overflow: hidden !important;');
    expect(sidebar).toContain('padding: 12px 8px !important;');
    expect(sidebar).toMatch(/\.gl-action-slot \{[^}]*min-height: 0;/);
    expect(sidebar).toContain('inset: 0;');
    expect(sidebar).not.toMatch(/(?<!min-)height: max\(216px/);
    expect(sidebar).not.toContain('height: calc(100% + 24px);');
    expect(sidebar).toContain('@media (orientation: landscape) and (max-height: 600px) {');
    expect(sidebar).toMatch(/\.action-slot-container \{[^}]*grid-template-rows: auto minmax\(0, 1fr\) auto;/);
});

function mediaBlock(query) {
    const start = css.indexOf(`@media ${query} {`);
    expect(start, `missing media query: ${query}`).toBeGreaterThanOrEqual(0);
    const end = css.indexOf('\n@media ', start + 1);
    return css.slice(start, end < 0 ? undefined : end);
}

test('keeps compact ranges continuous and all tablet portrait lanes visible', () => {
    expect(css).toContain('@media (max-width: 1279.98px)');
    expect(css).toContain('@media (max-width: 767.98px) and (orientation: portrait)');
    expect(css).not.toMatch(/max-width: (767|899|1279)px/);

    const portrait = mediaBlock('(min-width: 768px) and (max-width: 1279.98px) and (orientation: portrait)');
    expect(portrait).toContain('grid-template-columns: repeat(10, minmax(0, 1fr)) !important;');
    expect(portrait).toContain('overflow: visible !important;');
    expect(css).toMatch(/\.gl-game-stage \{[^}]*grid-template-rows: minmax\(0, 1fr\) auto;/);
    expect(portrait).not.toContain('min-width: 78px');
});

test('keeps the landscape action grid structural while card density changes by height', () => {
    const landscape = mediaBlock('(orientation: landscape) and (max-width: 1279.98px)');
    expect(landscape).toContain('grid-template-areas: "decks hand action";');

    const narrowLandscape = mediaBlock('(orientation: landscape) and (max-width: 899.98px)');
    expect(narrowLandscape).toContain('--card-w: 46px;');
    expect(narrowLandscape).toContain('--card-h: 64px;');

    const shortLandscape = mediaBlock('(orientation: landscape) and (max-height: 600px)');
    expect(shortLandscape).toContain('--card-w: clamp(40px, calc(2.5vh + 31.5px), 44px);');
    expect(shortLandscape).toContain('--card-zone-h: clamp(72px, calc(5vh + 55px), 80px);');
    expect(shortLandscape).toContain('position: static;');
    expect(board).not.toContain('bl-guidance-disclosure');
    expect(shortLandscape).not.toContain('[class*="group/battlefield"]> :first-child');
});

test('adapts the desktop table to short and wide viewports without changing its structure', () => {
    const desktop = mediaBlock('(min-width: 1280px), (orientation: landscape)');
    expect(css).toMatch(/\.bl-board-scroll \{[^}]*justify-content: safe center;[^}]*overflow: hidden auto;/);
    expect(desktop).toContain('grid-template-columns: minmax(176px, 1fr) minmax(0, 3.5fr) minmax(176px, 1fr);');
    expect(desktop).toContain('max-width: 90rem !important;');
    expect(mediaBlock('(min-width: 1280px)')).toContain('padding-inline: 24px !important;');
    expect(desktop).not.toContain('calc((100% - 90rem) / 2)');
    expect(desktop).toContain('grid-template-columns: repeat(var(--hand-slot-count), var(--card-w));');
    expect(desktop).toContain('width: max-content !important;');
    expect(desktop).toContain('max-width: 100%;');
    expect(board).toContain("'--hand-slot-count': Math.max(7, sortedHand.length)");

    const shortDesktop = mediaBlock('(min-width: 1280px) and (min-height: 600.01px) and (max-height: 800px)');
    expect(shortDesktop).toContain('--card-w: 68px;');
    expect(shortDesktop).toContain('--card-h: 95px;');
    expect(shortDesktop).toContain('height: 68px !important;');

    const wideDesktop = mediaBlock('(min-width: 1600px) and (min-height: 900px)');
    expect(wideDesktop).toContain('--card-w: 84px;');
    expect(wideDesktop).toContain('--card-h: 117px;');
});

test('sidebar density is independent of activation and protects the shortest hand viewport', () => {
    const roomy = mediaBlock('(orientation: landscape) and (height > 500px) and (max-height: 600px)');
    expect(roomy).toContain('--dock-hand-w: 48px;');
    expect(roomy).toContain('--sidebar-w: 164px;');
    const shortest = mediaBlock('(orientation: landscape) and (max-height: 350px)');
    expect(shortest).toContain('--card-h: 44px;');
    expect(shortest).toContain('padding-block: 4px !important;');
    expect(shortest).not.toContain('font-size:');
});
