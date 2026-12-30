import { readFileSync } from 'node:fs';
import { describe, expect, it } from 'vitest';
import { getResponsiveLayout, getStackHeightBudget } from './responsiveLayout.js';

const players = count => Array.from({ length: count }, () => ({ cards: [3, 4, 10, 11, 18, 19, 20] }));

describe('No Thanks unified space policy', () => {
    it('keeps 1002×750 four-player play stacked when only the public area needs scrolling', () => {
        const layout = getResponsiveLayout(1002, 686, 1002, { players: players(4) });
        expect(layout).toMatchObject({ mode: 'stack', spacing: 'normal', stackFits: false, playersAndDockFits: true });
        expect(layout.playersAndDockHeight).toBeLessThanOrEqual(686);
        expect(layout.stackHeight).toBeGreaterThan(686);
    });
    it('uses only players and controls at the compact stack/split boundary', () => {
        const options = { players: players(4) };
        const minimum = getStackHeightBudget(1002, 686, options.players, { spacingScale: 0 }).playersAndDockHeight;
        expect(getResponsiveLayout(1002, minimum, 1002, options)).toMatchObject({ mode: 'stack', playersAndDockFits: true, stackFits: false });
        expect(getResponsiveLayout(1002, minimum - 1, 1002, options)).toMatchObject({ mode: 'split', playersAndDockFits: false, splitFits: true });
    });
    it.each([1000, 1001, 1024, 1100, 1200, 1279, 1280, 1281, 1440])('prefers a fitting three-player stack at %spx × 900px', viewportWidth => {
        const width = viewportWidth - (viewportWidth >= 1280 ? 340 : 0);
        const height = 900 - (viewportWidth >= 1280 ? 80 : 64);
        expect(getResponsiveLayout(width, height, viewportWidth, { players: players(3) })).toMatchObject({ mode: 'stack', stackFits: true });
    });
    it.each([
        [390, 780, 390, 3, 'stack'], [390, 780, 390, 7, 'stack'],
        [568, 256, 568, 3, 'split'], [844, 326, 844, 7, 'split'],
        [1024, 704, 1024, 3, 'stack'], [1024, 704, 1024, 7, 'split'],
        [1100, 820, 1440, 4, 'stack'], [1100, 820, 1440, 5, 'stack'],
        [1100, 820, 1440, 7, 'split'], [1580, 1000, 1920, 6, 'stack'],
        [1580, 1000, 1920, 7, 'stack'], [2220, 1360, 2560, 7, 'stack'],
        [940, 1520, 1280, 7, 'stack'], [1520, 200, 1600, 3, 'stack'],
    ])('%s×%s usable space with %s viewport and %s players chooses %s', (width, height, viewportWidth, count, mode) => {
        expect(getResponsiveLayout(width, height, viewportWidth, { players: players(count) }).mode).toBe(mode);
    });
    it('tries smaller spacing before split, without smaller names or collected cards', () => {
        const layout = getResponsiveLayout(1100, 650, 1440, { players: players(4) });
        expect(layout).toMatchObject({ mode: 'stack', spacing: 'compact', handWidth: 56 });
        expect(layout.tokens.nameSize).toBe(18);
        expect(layout.playersAndDockHeight).toBeLessThanOrEqual(650);
        expect(layout.stackFits).toBe(false);
        expect(layout.spacingScale).toBeGreaterThan(0);
        expect(layout.spacingScale).toBeLessThan(1);
    });
    it('uses game width rather than viewport width for cards and typography', () => {
        for (const viewportWidth of [940, 1280, 1920]) {
            expect(getResponsiveLayout(940, 1100, viewportWidth, { players: players(3) })).toMatchObject({ handWidth: 48, cardWidth: 104, tokens: { nameSize: 16 } });
        }
        expect(getResponsiveLayout(1200, 1100, 1280, { players: players(3) })).toMatchObject({ handWidth: 56, tokens: { nameSize: 18 } });
    });
    it('allows portrait scrolling rather than forcing two narrow columns', () => {
        expect(getResponsiveLayout(390, 504, 390, { players: players(7) })).toMatchObject({ mode: 'stack', stackFits: false, spacing: 'compact', handWidth: 40, cardWidth: 88 });
    });
    it('checks both width and public/control height before splitting', () => {
        expect(getResponsiveLayout(519, 256, 519, { players: players(7) }).mode).toBe('stack');
        expect(getResponsiveLayout(520, 256, 520, { players: players(7) }).mode).toBe('split');
        expect(getResponsiveLayout(1520, 200, 1600, { players: players(7) })).toMatchObject({ mode: 'stack', splitHasEnoughWidth: true, splitFits: false });
        expect(getResponsiveLayout(568, 256, 568, { players: players(3), spectator: true, gameOver: true }).mode).toBe('stack');
    });
    it('keeps public cards from growing when usable height shrinks', () => {
        let previous = 88;
        for (let height = 610; height <= 1000; height += 5) {
            const layout = getResponsiveLayout(1100, height, 1440, { players: players(4), override: 'stack' });
            expect(layout.cardWidth).toBeGreaterThanOrEqual(previous);
            expect(layout.cardWidth).toBeLessThanOrEqual(128);
            previous = layout.cardWidth;
        }
    });
    it('includes reserve and respects the compact players/controls minimum boundary', () => {
        const options = { players: players(3) };
        const minimum = getStackHeightBudget(1100, 800, options.players, { spacingScale: 0 }).playersAndDockHeight;
        expect(getResponsiveLayout(1100, minimum, 1440, options)).toMatchObject({ mode: 'stack', playersAndDockFits: true, cardWidth: 88 });
        expect(getResponsiveLayout(1100, minimum - 1, 1440, options).mode).toBe('split');
    });
    it('budgets wrapped groups using candidate stack geometry', () => {
        const dense = [{ cards: Array.from({ length: 11 }, (_, i) => 3 + i * 2) }, ...players(2)];
        const narrow = getResponsiveLayout(1020, 1000, 1360, { players: dense });
        const wide = getResponsiveLayout(1200, 1000, 1540, { players: dense });
        expect(narrow.minimumStackHeight).toBeGreaterThan(wide.minimumStackHeight);
        expect(getResponsiveLayout(1020, 1000, 1360, { players: dense, override: 'split' }).minimumStackHeight).toBe(narrow.minimumStackHeight);
    });
    it('keeps a continuous long run on one horizontally scrolling row', () => {
        const short = getResponsiveLayout(940, 944, 1280, { players: [{ cards: [3] }, ...players(2)] });
        const long = getResponsiveLayout(940, 944, 1280, { players: [{ cards: Array.from({ length: 23 }, (_, i) => i + 3) }, ...players(2)] });
        expect(long.minimumStackHeight).toBe(short.minimumStackHeight);
    });
    it('budgets terminal participant and spectator controls separately', () => {
        const base = { players: players(3), gameOver: true };
        expect(getResponsiveLayout(1100, 1100, 1440, { ...base, spectator: true }).minimumStackHeight)
            .toBeGreaterThan(getResponsiveLayout(1100, 1100, 1440, base).minimumStackHeight);
        expect(getResponsiveLayout(1100, 1100, 1440, { players: players(3), spectator: true }).minimumStackHeight)
            .toBe(getResponsiveLayout(1100, 1100, 1440, { players: players(3) }).minimumStackHeight);
    });
    it('accounts for long turn names and winner text wrapping', () => {
        const options = { players: players(3) };
        expect(getResponsiveLayout(390, 780, 390, { ...options, turnText: `${'很长的玩家名字'.repeat(8)} 的回合` }).minimumStackHeight)
            .toBeGreaterThan(getResponsiveLayout(390, 780, 390, options).minimumStackHeight);
        expect(getResponsiveLayout(390, 780, 390, { ...options, gameOver: true, winnerText: '共同获胜的玩家'.repeat(8) }).minimumStackHeight)
            .toBeGreaterThan(getResponsiveLayout(390, 780, 390, { ...options, gameOver: true }).minimumStackHeight);
    });
    it('reserves another line when the translated turn label wraps at 300px', () => {
        const seats = players(3);
        const short = getStackHeightBudget(300, 650, seats, { turnText: 'Your turn' });
        const long = getStackHeightBudget(300, 650, seats, {
            turnText: 'Your turn · No tokens left. Take the card.',
        });
        expect(long.playersAndDockHeight).toBe(short.playersAndDockHeight + short.tokens.hintLine);
    });
    it('does not use winner text in the public area to trigger split', () => {
        const options = { players: players(4), gameOver: true };
        const short = getResponsiveLayout(1002, 686, 1002, options);
        const long = getResponsiveLayout(1002, 686, 1002, { ...options, winnerText: '共同获胜的玩家'.repeat(100) });
        expect(long.mode).toBe('stack');
        expect(long.playersAndDockHeight).toBe(short.playersAndDockHeight);
        expect(long.stackHeight).toBeGreaterThan(short.stackHeight);
    });
    it('allows safe development comparisons at every width', () => {
        expect(getResponsiveLayout(844, 326, 844, { players: players(3), override: 'stack' }).mode).toBe('stack');
        expect(getResponsiveLayout(940, 1520, 1280, { players: players(3), override: 'split' }).mode).toBe('split');
        expect(getResponsiveLayout(390, 780, 390, { players: players(7), override: 'split' }).mode).toBe('stack');
        expect(getResponsiveLayout(1520, 200, 1600, { players: players(3), override: 'split' }).mode).toBe('stack');
    });
});

it('gives the shared Hub icons light colours on the dark bar', () => {
    const css = readFileSync(new URL('./Board.css', import.meta.url), 'utf8');
    expect(css).toMatch(/dark"\] \.gl-hub \.gl-bar > button:hover,\s*[^{,]*\.gl-bar-title \+ div > button:not\(\.bg-white\)\s*\{\s*color: #d4d4d4/);
    expect(css).toMatch(/dark"\] \.gl-hub \.gl-bar > button:hover,\s*[^{,]*\.gl-bar-title \+ div\s*\{\s*background: rgb\(255 255 255 \/ \.1\)/);
});
