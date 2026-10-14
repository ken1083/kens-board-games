import assert from 'node:assert/strict';
import { chromium } from 'playwright';
import { SERVER_EVENTS } from '../../../shared/events.js';

const base = process.env.BATTLE_LINE_DEV_URL || 'http://127.0.0.1:5191';
const browser = await chromium.launch({ channel: 'msedge', headless: true });
const page = await browser.newPage();
const errors = [];
page.on('pageerror', error => errors.push(error.message));
try {
    for (const [width, height] of [[300, 650], [390, 844], [450, 750], [600, 750], [699, 750], [700, 750], [749, 750], [750, 750],
        [768, 1024], [1024, 1366], [1280, 1700], [1600, 2000], [533, 300], [568, 320],
        [900, 600], [900, 601], [1024, 768], [1440, 700], [1440, 900], [1920, 1080]]) {
        await page.setViewportSize({ width, height });
        await page.goto(`${base}/dev/battle-line/endgame-draw?mode=view&seat=0`);
        const tray = page.locator('.hand-slot-inner');
        await tray.waitFor({ timeout: 15000 });
        const original = await page.evaluate(() => structuredClone(window.__dev.getState()));
        const { height: emptyHeight, width: emptyWidth } = await tray.boundingBox();
        if (width < 768 && height >= width) {
            const { actual, available } = await tray.evaluate(element => {
                const dock = element.parentElement;
                const style = getComputedStyle(dock);
                const gaps = Number.parseFloat(style.columnGap);
                const columns = style.gridTemplateColumns.split(' ').map(Number.parseFloat);
                return {
                    actual: element.getBoundingClientRect().width,
                    available: innerWidth < 700 ? columns.reduce((a, b) => a + b, 0) + gaps * (columns.length - 1) : columns[1],
                };
            });
            assert.ok(Math.abs(actual - available) <= 1, JSON.stringify({ width, actual, available }));
        }
        await page.evaluate(({ state, event }) => {
            const actor = Object.keys(state.players)[0];
            const index = state.discardPile.findIndex(card => !card.type);
            state.players[actor].hand.push(state.discardPile.splice(index, 1)[0]);
            window.__dev.inject(event, state);
        }, { state: structuredClone(original), event: SERVER_EVENTS.GAME_STATE_UPDATED });
        await page.locator('[data-bl-group="hand"]').waitFor();
        const filledHeight = (await tray.boundingBox()).height;
        assert.ok(Math.abs(emptyHeight - filledHeight) <= 1,
            JSON.stringify({ width, height, emptyHeight, filledHeight }));
        if (width < 768 && height >= width) {
            const oneCardWidth = (await tray.boundingBox()).width;
            assert.ok(Math.abs(oneCardWidth - emptyWidth) <= 1,
                JSON.stringify({ width, oneCardWidth, message: 'populated phone tray fills the same hand column' }));
            await page.evaluate(({ state, event }) => {
                const actor = Object.keys(state.players)[0];
                for (let index = 0; index < 7; index++) {
                    const next = state.discardPile.findIndex(card => !card.type);
                    state.players[actor].hand.push(state.discardPile.splice(next, 1)[0]);
                }
                window.__dev.inject(event, state);
            }, { state: structuredClone(original), event: SERVER_EVENTS.GAME_STATE_UPDATED });
            await page.waitForFunction(() => document.querySelectorAll('[data-bl-group="hand"]').length === 7);
            assert.ok(Math.abs((await tray.boundingBox()).width - emptyWidth) <= 1, 'seven cards do not shrink the phone tray');
        }
        assert.ok(await page.evaluate(() => document.documentElement.scrollWidth <= innerWidth + 1), 'tray never widens the page');
        await page.evaluate(({ state, event }) => window.__dev.inject(event, state), { state: original, event: SERVER_EVENTS.GAME_STATE_UPDATED });
        await page.waitForFunction(() => !document.querySelector('[data-bl-group="hand"]'));
        assert.equal(await page.locator('[data-bl-group="hand"]').count(), 0);
        if (width === 300 || width === 600 || width === 1440) await page.screenshot({ path: `.browser-check/battle-line-empty-tray-${width}.png`, fullPage: true });
        if (width < 768 && height >= width) {
            await page.goto(`${base}/dev/battle-line/scout-nine-cards?mode=view&seat=0`);
            const cards = page.locator('[data-bl-group="hand"]');
            await page.waitForFunction(() => document.querySelectorAll('[data-bl-group="hand"]').length === 9);
            assert.ok(Math.abs((await tray.boundingBox()).width - emptyWidth) <= 1, 'nine cards stay within the same phone hand column');
            await cards.first().focus();
            for (let index = 0; index < 8; index++) await page.keyboard.press('ArrowRight');
            assert.equal(await cards.last().evaluate(element => element === document.activeElement), true);
            const card = await cards.last().boundingBox(), row = await page.locator('.hand-slot-scroll').boundingBox();
            assert.ok(card.x >= row.x - 1 && card.x + card.width <= row.x + row.width + 1, 'local scrolling reveals the ninth card');
            assert.ok(await page.evaluate(() => document.documentElement.scrollWidth <= innerWidth + 1), 'nine cards never widen the page');
            if (width === 600) await page.screenshot({ path: '.browser-check/battle-line-nine-cards-600.png', fullPage: true });
        }
        console.log(`PASS empty tray retains one-card height: ${width}x${height}`);
    }
    assert.deepEqual(errors, []);
} finally { await browser.close(); }
