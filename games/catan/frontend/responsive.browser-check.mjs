// Run from the repository root: node games/catan/frontend/responsive.browser-check.mjs
import assert from 'node:assert/strict';
import { chromium } from 'playwright';
import { tmpdir } from 'node:os';
import { join } from 'node:path';

const browser = await chromium.launch({ channel: 'msedge', headless: true });
try {
    const page = await browser.newPage({ viewport: { width: 1400, height: 1500 } });
    await page.setContent(`<iframe style="border:0;width:1279px;height:800px" src="${process.env.CATAN_DEV_URL || 'http://localhost:5173'}/dev/catan/asset-gallery?locale=zh-CN&mode=view&seat=0"></iframe>`);
    const element = await page.$('iframe');
    const frame = await element.contentFrame();
    await frame.locator('.catan-canvas').waitFor();
    const failures = [];
    for (const zoom of [1, 1.1, 1.25]) {
        for (const [width, height] of [
            [1279, 800], [1279, 1400], [1279, 500],
            [1280, 800], [1280, 1400],
            [767, 1024], [768, 1024], [1024, 500], [1024, 501],
            [768, 501], [768, 600], [1024, 768], [1280, 640], [1701, 800],
            [502, 501], [600, 501], [767, 600], [767, 766], [767, 767],
            [1180, 1000], [1280, 1024], [1440, 1080], [1800, 1280], [1920, 1440], [1920, 1080],
            [999, 1100], [1100, 999], [1000, 1000],
            [1920, 1279], [1920, 1280],
            [1440, 1000], [1440, 1035], [1440, 1070], [1920, 1000],
            [1440, 699], [1440, 700], [1440, 768], [1440, 900], [1440, 999],
            [1100, 700], [767, 700], [1920, 900],
            [701, 700], [768, 700],
            [899, 1100], [900, 1100], [901, 1100], [1100, 899], [1100, 900], [1100, 901],
        ]) {
            await element.evaluate((node, size) => {
                node.style.width = `${size.width}px`;
                node.style.height = `${size.height}px`;
                node.style.zoom = size.zoom;
            }, { width, height, zoom });
            await frame.evaluate(() => new Promise(resolve => requestAnimationFrame(() => requestAnimationFrame(resolve))));
            const result = await frame.evaluate(() => {
                const style = selector => getComputedStyle(document.querySelector(selector));
                return {
                    below1280: matchMedia('(width < 1280px)').matches,
                    below768: matchMedia('(width < 768px)').matches,
                    short: matchMedia('(height <= 500px)').matches,
                    portrait: matchMedia('(orientation: portrait)').matches,
                    bankDisplay: style('.catan-bank-slot').display,
                    dockRow: style('.catan-dock-slot').gridRowStart,
                    dockColumn: style('.catan-dock-slot').gridColumnStart,
                    spacious: matchMedia('(min-width: 900px) and (min-height: 900px)').matches,
                    twoRowDock: matchMedia('(min-width: 1000px) and (min-height: 1280px)').matches,
                    twoRowIntel: matchMedia('(orientation: landscape) and (min-height: 700px)').matches,
                };
            });
            // D-P now uses the same structural family as T-P, regardless of nav width.
            const expected = !result.below1280 ? (result.portrait ? 'TP' : 'D') : result.short ? 'S' : result.below768 ? 'P' : result.portrait ? 'TP' : 'TL';
            const actual = result.short && !result.portrait && result.below1280
                && result.bankDisplay !== 'none' && result.dockRow === '3' ? 'S' : result.bankDisplay === 'none'
                ? (result.short ? 'S' : result.below768 ? 'P' : 'TP')
                : (result.dockRow === '3' && result.dockColumn === '1' ? (result.below768 ? 'P' : result.below1280 ? 'TL' : 'D') : 'legacy');
            console.log(JSON.stringify({ width, height, zoom, expected, actual, ...result }));
            if (actual !== expected) failures.push(`${width}×${height} zoom ${zoom}: expected ${expected}, got ${actual}`);
            if (expected === 'D' || expected === 'TL') {
                const geometry = await frame.evaluate(() => {
                    const rect = selector => document.querySelector(selector).getBoundingClientRect();
                    const dock = rect('.catan-bottom-dock'), turn = rect('.catan-dock-turn');
                    const dice = rect('.catan-dice-button'), end = rect('.catan-end-turn');
                    const overlaps = box => box.width > 0 && box.height > 0
                        && box.left < turn.right && box.right > turn.left && box.top < turn.bottom && box.bottom > turn.top;
                    return {
                        dock: dock.toJSON(), turn: turn.toJSON(), dice: dice.toJSON(), end: end.toJSON(),
                        columns: getComputedStyle(document.querySelector('.catan-bottom-dock')).gridTemplateColumns.split(' ').length,
                        mapClear: [...document.querySelectorAll('.catan-map-svg polygon, .catan-map-svg circle[r="18"]')]
                            .every(node => !overlaps(node.getBoundingClientRect())),
                    };
                });
                const { dock, turn, dice, end, columns, mapClear } = geometry;
                assert.ok(turn.bottom <= dock.top - 4 && Math.abs(turn.right - dock.right) <= 3
                    && (result.portrait ? Math.abs(dice.y - end.y) < 1 && dice.right <= end.left
                        : dice.bottom <= end.top && Math.abs(dice.x - end.x) < 1)
                    // Zoom rounds CSS pixels to fractional layout units (44px can measure 43.991px).
                    && dice.width >= 43.9 && dice.height >= 43.9 && end.width >= 43.9 && end.height >= 43.9
                    && columns === (result.twoRowDock ? 10 : 3) && mapClear,
                `${width}×${height} zoom ${zoom}: turn controls above dock, tiles/ports clear: ${JSON.stringify(geometry)}`);
            }
            if (!result.portrait) {
                if (result.twoRowIntel) {
                    const rail = await frame.locator('.catan-player-list').evaluate(list => ({
                        available: list.clientHeight,
                        needed: list.scrollHeight,
                        bottom: list.getBoundingClientRect().bottom,
                        lastBottom: list.lastElementChild.getBoundingClientRect().bottom,
                    }));
                    assert.ok(rail.needed <= rail.available + 1 && rail.lastBottom <= rail.bottom + 1,
                        `${width}×${height} zoom ${zoom}: all four two-row player slots fit without scrolling: ${JSON.stringify(rail)}`);
                    assert.ok(await frame.locator('.catan-player-list').evaluate(list => [...list.querySelectorAll('.catan-player-card')].every(card => {
                        const head = card.querySelector('.catan-player-card-head').getBoundingClientRect();
                        const stats = [...card.querySelectorAll('.catan-intel-stat')];
                        const built = card.querySelector('.catan-player-piece-column').getBoundingClientRect();
                        return built.width > 0 && built.bottom <= card.getBoundingClientRect().bottom + 1
                            && stats.every(stat => {
                                const face = stat.firstElementChild.getBoundingClientRect();
                                const count = stat.querySelector('.catan-intel-count').getBoundingClientRect();
                                return face.top >= head.bottom - 1 && count.top >= face.bottom - 1 && count.bottom <= built.top + 1;
                            });
                    })), `${width}×${height}: four faces/counts above three built pieces without clipping`);
                }
                assert.ok(await frame.getByRole('button', { name: '更多操作', exact: true }).filter({ visible: true }).isVisible(), 'every landscape exposes settings entry via More');
                assert.equal(await frame.locator('.catan-board-header').isVisible(), false, 'no duplicate banner/settings over the island');
                assert.ok(await frame.locator('.catan-player-status').isVisible(), 'turn status belongs below its player card');
                assert.ok(await frame.locator('.catan-player-list').evaluate((list, twoRowIntel) => {
                    const cards = [...list.querySelectorAll('.catan-player-card')];
                    const sizes = cards.map(card => card.getBoundingClientRect().height);
                    return Math.max(...sizes) - Math.min(...sizes) < 1 && cards.every(card => {
                        const stats = [...card.querySelectorAll('.catan-intel-stat')].map(el => el.getBoundingClientRect());
                        const built = [...card.querySelectorAll(twoRowIntel ? '.catan-player-piece-column .catan-player-buildings>div' : '.catan-player-stats>.catan-player-buildings>div')].map(el => el.getBoundingClientRect());
                        const slot = card.parentElement;
                        const status = slot.querySelector('.catan-player-status');
                        const extra = status ? status.getBoundingClientRect().height + parseFloat(getComputedStyle(status).marginTop) : 0;
                        return stats.every(rect => Math.abs(rect.y - stats[0].y) < 1)
                            && built.every(rect => Math.abs(rect.y - built[0].y) < 1)
                            && (Math.abs(built[0].y - stats[0].y) < 1 || built[0].y >= stats[0].bottom - 1)
                            && Math.abs(slot.getBoundingClientRect().height - card.getBoundingClientRect().height - extra) < 1;
                    });
                }, result.twoRowIntel), 'equal card bodies retain four main stats together and three built pieces together');
                assert.ok(await frame.locator('.catan-player-list').evaluate(list => {
                    const counts = [...list.querySelectorAll('.catan-intel-count')];
                    const texts = counts.map(count => [...count.childNodes].find(node => node.nodeType === Node.TEXT_NODE && node.textContent.trim()));
                    const originals = texts.map(text => text.textContent);
                    texts.forEach(text => { text.textContent = '99'; });
                    try {
                        return counts.every((count, index) => {
                            const range = document.createRange();
                            range.selectNode(texts[index]);
                            const digits = range.getBoundingClientRect(), box = count.getBoundingClientRect();
                            const stat = count.parentElement.getBoundingClientRect();
                            const card = count.closest('.catan-player-card').getBoundingClientRect();
                            return digits.left >= box.left - 0.5 && digits.right <= box.right + 0.5
                                && box.left >= stat.left - 0.5 && box.right <= stat.right + 0.5
                                && stat.bottom <= card.bottom + 0.5;
                        });
                    } finally {
                        texts.forEach((text, index) => { text.textContent = originals[index]; });
                    }
                }), 'two-digit stat counts fit their columns and card bodies');
                if (zoom === 1) {
                    await frame.getByRole('button', { name: '更多操作', exact: true }).filter({ visible: true }).click();
                    await frame.getByRole('button', { name: '房间设置', exact: true }).click();
                    assert.ok(await frame.locator('.game-members-dialog').isVisible());
                    await page.keyboard.press('Escape');
                    await frame.evaluate(() => window.scrollTo(0, document.querySelector('.catan-canvas').getBoundingClientRect().top + scrollY));
                    await frame.locator(result.below1280 ? '.catan-canvas' : '[data-chrome="catan"]')
                        .screenshot({ path: join(tmpdir(), `catan-landscape-${width}x${height}.png`) });
                }
            }
            if (result.twoRowDock) {
                assert.ok(await frame.locator('.catan-bottom-dock').evaluate(dock => {
                    const actions = dock.querySelector('.catan-dock-actions').getBoundingClientRect();
                    const res = dock.querySelector('.catan-dock-resources').getBoundingClientRect();
                    const dev = dock.querySelector('.catan-dock-owned-dev').getBoundingClientRect();
                    return actions.bottom <= res.top && Math.abs(res.top - dev.top) < 1;
                }), 'spacious screens share the two-row dock');
                assert.ok(await frame.locator('.catan-player-card').evaluateAll(cards => cards.every(card => {
                    const stat = card.querySelector('.catan-intel-stat').getBoundingClientRect();
                    const built = card.querySelector('.catan-player-piece-column').getBoundingClientRect();
                    return built.top >= stat.bottom - 1 && built.bottom <= card.getBoundingClientRect().bottom;
                })), 'spacious intel uses four cards above three pieces in both orientations');
            }
        }
    }
    assert.deepEqual(failures, []);
} finally {
    await browser.close();
}
