import { readFileSync } from 'node:fs';
import { expect, test } from 'vitest';

const css = readFileSync(new URL('./battle-line.css', import.meta.url), 'utf8');
const board = readFileSync(new URL('./Board.jsx', import.meta.url), 'utf8');

function mediaBlock(query) {
    const start = css.indexOf(`@media ${query}`);
    expect(start, `missing media query: ${query}`).toBeGreaterThanOrEqual(0);
    const end = css.indexOf('\n@media ', start + 1);
    return css.slice(start, end < 0 ? undefined : end);
}

test('keeps compact width ranges continuous and narrow portrait lanes scrollable', () => {
    expect(css).toContain('@media (max-width: 1279.98px)');
    expect(css).toContain('@media (max-width: 767.98px) and (orientation: portrait)');
    expect(css).not.toMatch(/max-width: (767|899|1279)px/);

    const narrowPortrait = mediaBlock('(min-width: 768px) and (max-width: 819.98px) and (orientation: portrait)');
    expect(narrowPortrait).toContain('display: flex !important;');
    expect(narrowPortrait).toContain('overflow-x: auto !important;');
    expect(narrowPortrait).toContain('min-width: 78px !important;');
});

test('keeps the landscape action grid structural while card density changes by height', () => {
    const landscape = mediaBlock('(orientation: landscape) and (max-width: 1279.98px)');
    expect(landscape).toContain('grid-template-areas: "decks hand action";');

    const narrowLandscape = mediaBlock('(orientation: landscape) and (max-width: 899.98px)');
    expect(narrowLandscape).toContain('--card-w: 46px;');
    expect(narrowLandscape).toContain('--card-h: 64px;');

    const shortLandscape = mediaBlock('(orientation: landscape) and (max-width: 899.98px) and (max-height: 500px)');
    expect(shortLandscape).toContain('--card-w: 40px;');
    expect(shortLandscape).toContain('--card-h: 56px;');
});

test('adapts the desktop table to short and wide viewports without changing its structure', () => {
    const desktop = mediaBlock('(min-width: 1280px)');
    expect(desktop).toContain('justify-content: safe center;');
    expect(desktop).toContain('grid-template-columns: minmax(176px, 1fr) minmax(0, 3.5fr) minmax(176px, 1fr);');
    expect(desktop).toContain('max-width: 90rem !important;');
    expect(desktop).toContain('padding-inline: 24px !important;');
    expect(desktop).not.toContain('calc((100% - 90rem) / 2)');
    expect(desktop).toContain('grid-template-columns: repeat(var(--hand-slot-count), var(--card-w));');
    expect(desktop).toContain('width: max-content !important;');
    expect(desktop).toContain('max-width: 100%;');
    expect(board).toContain("'--hand-slot-count': Math.max(7, sortedHand.length)");

    const shortDesktop = mediaBlock('(min-width: 1280px) and (max-height: 800px)');
    expect(shortDesktop).toContain('--card-w: 68px;');
    expect(shortDesktop).toContain('--card-h: 95px;');
    expect(shortDesktop).toContain('height: 68px !important;');

    const wideDesktop = mediaBlock('(min-width: 1600px) and (min-height: 900px)');
    expect(wideDesktop).toContain('--card-w: 84px;');
    expect(wideDesktop).toContain('--card-h: 117px;');
});
