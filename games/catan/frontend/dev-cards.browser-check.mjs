import assert from 'node:assert/strict';
import { chromium } from 'playwright';
import { fileURLToPath } from 'node:url';

const sizes = [[300, 650], [320, 568], [390, 844], [430, 932], [600, 900], [767, 1024],
    [768, 1024], [568, 320], [667, 375], [740, 600], [800, 360], [1024, 768],
    [1000, 1280], [1280, 720], [1440, 900], [1920, 1080]];
const events = '/@fs/' + fileURLToPath(new URL('../../../shared/events.js', import.meta.url)).replaceAll('\\', '/');
const browser = await chromium.launch({ channel: 'msedge', headless: true });
try {
    const page = await browser.newPage();
    await page.goto(`${process.env.CATAN_DEV_URL || 'http://127.0.0.1:5191'}/dev/catan/asset-gallery?locale=zh-CN&mode=view&seat=0`);
    await page.locator('.catan-canvas').waitFor();
    const results = [];
    for (const [width, height] of sizes) {
        await page.setViewportSize({ width, height });
        let inlineCapacity = 0;
        for (let count = 1; count <= 5; count++) {
            await page.evaluate(async ([count, events]) => {
                const { SERVER_EVENTS } = await import(events);
                const state = structuredClone(window.__dev.getState());
                const types = ['KNIGHT', 'VP', 'ROAD_BUILDING', 'YEAR_OF_PLENTY', 'MONOPOLY'];
                state.players[0].devCards = types.slice(0, count).map(type => ({ type, boughtThisTurn: false }));
                window.__dev.inject(SERVER_EVENTS.GAME_STATE_UPDATED, state);
            }, [count, events]);
            await page.evaluate(async () => {
                await new Promise(resolve => requestAnimationFrame(() => requestAnimationFrame(resolve)));
                await Promise.all(document.getAnimations().filter(a => a instanceof CSSTransition).map(a => a.finished.catch(() => {})));
            });
            const inline = page.locator('.catan-dock-owned-dev > .catan-dev-list');
            const direct = await inline.isVisible();
            const summary = page.locator('.catan-mobile-dev > summary');
            const label = `${width}×${height}, ${count} types`;
            if (direct) inlineCapacity = count;
            else {
                assert.ok(await summary.isVisible(), `${label}: collapsed entry visible`);
                const box = await summary.boundingBox();
                assert.ok(box.width >= 43.5 && box.height >= 43.5, `${label}: entry target ${box.width}×${box.height}`);
                if (width === 300 && count === 5) await summary.press('Enter');
                else await summary.click();
            }
            const list = direct ? inline : page.locator('.catan-mobile-dev[open] > .catan-dev-list');
            const boxes = await list.locator('.catan-owned-dev-card').evaluateAll(nodes => nodes.map(node => {
                const r = node.getBoundingClientRect();
                const face = node.querySelector('.catan-owned-dev-face').getBoundingClientRect();
                const resource = document.querySelector('.catan-resource-face').getBoundingClientRect();
                return { width: r.width, height: r.height, y: r.y,
                    face: { width: face.width, height: face.height },
                    resource: { width: resource.width, height: resource.height } };
            }));
            assert.equal(boxes.length, count, `${label}: all types present`);
            for (const button of boxes) {
                assert.ok(button.width >= 43.5, `${label}: button width ${button.width}`);
                assert.ok(button.height >= 43.5, `${label}: button height ${button.height}`);
                assert.ok(Math.abs(button.face.width - button.resource.width) < 0.5
                    && Math.abs(button.face.height - button.resource.height) < 0.5,
                `${label}: development face ${JSON.stringify(button.face)} matches resource face ${JSON.stringify(button.resource)}`);
                assert.ok(Math.abs(button.y - boxes[0].y) < 1, `${label}: cards share one row`);
            }
            if (!direct) {
                const box = await list.boundingBox();
                assert.ok(box.x >= -0.5 && box.x + box.width <= width + 0.5, `${label}: expanded row stays in viewport`);
                await list.evaluate(node => { node.scrollLeft = node.scrollWidth; });
                const last = await list.locator('.catan-owned-dev-card').last().boundingBox();
                assert.ok(last.x >= box.x - 0.5 && last.x + last.width <= box.x + box.width + 0.5, `${label}: final card reachable`);
                await list.locator('.catan-owned-dev-card').first().click({ trial: true, timeout: 3000 });
                if (count === 5 && [300, 568].includes(width)) {
                    await page.screenshot({ path: `.browser-check/catan-dev-cards-${width}.png` });
                }
                if (width === 300 && count === 5) await summary.press('Space');
                else await summary.click();
                assert.equal(await page.locator('.catan-mobile-dev[open]').count(), 0, `${label}: entry closes the row`);
            }
            assert.ok(await page.evaluate(() => document.documentElement.scrollWidth <= innerWidth), `${label}: no page overflow`);
        }
        results.push({ width, height, inlineCapacity });
    }
    console.log(JSON.stringify(results));
} finally { await browser.close(); }
