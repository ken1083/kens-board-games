import assert from 'node:assert/strict';
import { chromium } from 'playwright';

const base = process.env.BATTLE_LINE_DEV_URL || 'http://127.0.0.1:5191';
const viewports = [
    [300, 650], [320, 568], [390, 844], [449, 750], [450, 750], [539, 860], [540, 860],
    [599, 900], [600, 900], [631, 900], [699, 900], [700, 900], [767, 960], [768, 960], [1279, 1500], [1280, 1500],
    [533, 300], [568, 320], [631, 360], [899, 500], [900, 500], [900, 600], [900, 601], [1280, 700], [1440, 900], [1920, 1080],
];
const browser = await chromium.launch({ channel: 'msedge', headless: true });
try {
    const page = await browser.newPage({ viewport: { width: 631, height: 900 }, reducedMotion: 'reduce' });
    await page.goto(new URL('/dev/battle-line/keyboard-classic?mode=view&seat=0&locale=en', base).href);
    const deck = page.locator('[data-bl-group="decks"]');
    await deck.waitFor();
    assert.equal(await deck.count(), 1);

    for (const [width, height] of [[631, 900], ...viewports.filter(([width, height]) => width !== 631 || height !== 900)]) {
        await page.setViewportSize({ width, height });
        const offset = await deck.evaluate(button => {
            const midpoint = element => {
                const { left, width } = element.getBoundingClientRect();
                return left + width / 2;
            };
            const section = button.closest('.action-slot-container').firstElementChild;
            return midpoint(button) - midpoint(section);
        });
        assert.ok(Math.abs(offset) <= 1, 'Classic deck at ' + width + '×' + height + ': ' + offset + 'px off center');
    }
    console.log('PASS Classic troop deck centered across ' + viewports.length + ' viewports');
} finally {
    await browser.close();
}
