// Boundary sizing regression against the existing frozen four-player scenario.
import assert from 'node:assert/strict';
import { chromium } from 'playwright';
import { writeFile } from 'node:fs/promises';
import { tmpdir } from 'node:os';
import { join } from 'node:path';

const browser = await chromium.launch({ channel: 'msedge', headless: true });
const results = [], failures = [];
try {
    const page = await browser.newPage({ viewport: { width: 999, height: 1400 } });
    await page.goto(`${process.env.CATAN_DEV_URL || 'http://localhost:5173'}/dev/catan/asset-gallery?locale=zh-CN&mode=view&seat=0`);
    await page.locator('.catan-canvas').waitFor();
    for (const sizes of [
        [[999, 1400], [1000, 1400], [1001, 1400]],
        [[1440, 999], [1440, 1000], [1440, 1001]],
        [[1920, 1279], [1920, 1280], [1920, 1281]],
        [[1440, 1000], [1440, 1035], [1440, 1070], [1920, 1080]],
    ]) {
        let previous;
        for (const [width, height] of sizes) {
            await page.setViewportSize({ width, height });
            await page.evaluate(() => new Promise(resolve => requestAnimationFrame(() => requestAnimationFrame(resolve))));
            // Measure settled chrome, not an in-flight Hub width transition.
            await page.evaluate(() => Promise.all(document.getAnimations()
                .filter(animation => animation.effect.getTiming().iterations !== Infinity)
                .map(animation => animation.finished.catch(() => {}))));
            await page.evaluate(() => new Promise(resolve => requestAnimationFrame(() => requestAnimationFrame(resolve))));
            const metrics = await page.evaluate(() => {
                const el = selector => document.querySelector(selector);
                const font = selector => parseFloat(getComputedStyle(el(selector)).fontSize);
                const rect = selector => el(selector).getBoundingClientRect();
                const list = el('.catan-intel-slot .catan-player-list');
                return {
                    face: rect('.catan-intel-stat>div:first-child').width,
                    dockFace: rect('.catan-resource-face').height,
                    name: font('.catan-player-name'), count: font('.catan-intel-count'),
                    dockCount: font('.catan-resource-count'), endFont: font('.catan-end-turn'),
                    endWidth: rect('.catan-end-turn').width, endHeight: rect('.catan-end-turn').height,
                    bankFace: [...document.querySelectorAll('.catan-bank-card>div:last-child>div')]
                        .find(node => node.checkVisibility()).getBoundingClientRect().width,
                    scroll: list.scrollHeight - list.clientHeight,
                    fits: [...list.querySelectorAll('.catan-player-card')].every(card => {
                        const bottom = card.getBoundingClientRect().bottom;
                        return [...card.querySelectorAll('.catan-intel-stat, .catan-player-piece-column .catan-player-buildings>div')]
                            .filter(node => node.checkVisibility()).every(node => node.getBoundingClientRect().bottom <= bottom + 1);
                    }),
                };
            });
            results.push({ width, height, ...metrics });
            try {
                if (width > height) {
                    assert.ok(metrics.scroll <= 1, `${width}x${height}: four players must fit without scrolling`);
                    assert.ok(metrics.fits, `${width}x${height}: intel contents must stay inside the cards`);
                }
                if (previous && Math.abs(width - previous.width) + Math.abs(height - previous.height) === 1) {
                    for (const key of ['face', 'dockFace', 'name', 'count', 'dockCount', 'endFont', 'endWidth', 'endHeight', 'bankFace']) {
                        // A second dock row redistributes rail height; only its height-limited intel face may lose up to 3px.
                        const tolerance = key === 'face' && previous.height < 1280 && height >= 1280 ? 3 : 2;
                        assert.ok(Math.abs(metrics[key] - previous[key]) <= tolerance,
                            `${key} jumps ${previous[key]} → ${metrics[key]} at ${width}x${height}`);
                    }
                }
            } catch (error) { failures.push(error.message); }
            previous = { width, height, ...metrics };
        }
    }
    console.log(JSON.stringify({ results, failures }, null, 2));
    await writeFile(join(tmpdir(), 'catan-spacious-results.json'), JSON.stringify({ results, failures }, null, 2));
    assert.equal(failures.length, 0);
} finally { await browser.close(); }
