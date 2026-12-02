// Run against this worktree's dev server on localhost:5173.
import assert from 'node:assert/strict';
import { chromium } from 'playwright';
import { tmpdir } from 'node:os';
import { join } from 'node:path';

const browser = await chromium.launch({ channel: 'msedge', headless: true });
try {
    const page = await browser.newPage({ viewport: { width: 667, height: 540 }, hasTouch: true });
    await page.goto(`${process.env.CATAN_DEV_URL || 'http://localhost:5173'}/dev/catan/asset-gallery?locale=zh-CN&mode=view&seat=0`);
    await page.locator('.catan-canvas').waitFor();
    for (const [width, height] of [
        [667, 540], [502, 501], [550, 501], [600, 501], [700, 550],
        [740, 600], [767, 600], [767, 501], [600, 599], [767, 766],
        [619, 540], [620, 540], [739, 600],
        [701, 700], [767, 700],
    ]) {
        await page.setViewportSize({ width, height });
        await page.waitForTimeout(450);
        await page.evaluate(() => window.scrollTo(0, document.querySelector('.catan-canvas').getBoundingClientRect().top + scrollY));
        const layout = await page.evaluate(() => {
            const rect = selector => document.querySelector(selector).getBoundingClientRect().toJSON();
            return {
                canvas: rect('.catan-canvas'), rail: rect('.catan-intel-slot'), map: rect('.catan-map-layer'),
                dock: rect('.catan-bottom-dock'), resources: rect('.catan-dock-resources'),
                dev: rect('.catan-dock-owned-dev'), actions: rect('.catan-dock-actions'),
                bank: rect('.catan-bank-slot'), turn: rect('.catan-turn-controls'),
                dice: rect('.catan-dice-button'), end: rect('.catan-end-turn'),
                overflow: document.documentElement.scrollWidth > innerWidth,
            };
        });
        assert.equal(layout.overflow, false, 'P-L never causes horizontal page overflow');
        assert.ok(await page.locator('.catan-intel-slot .catan-player-name').first().isVisible(), 'P-L exposes names, not the old VP-only chips');
        assert.ok(await page.locator('.catan-intel-slot .catan-player-stats').evaluateAll(stats => stats.length === 4 && stats.every(el => {
            const box = el.getBoundingClientRect();
            return box.height > 0 && [...el.querySelectorAll('.catan-intel-stat')].length === 4
                && [...el.closest('.catan-player-card').querySelectorAll('.catan-player-buildings')]
                    .some(pieces => pieces.getBoundingClientRect().height > 0);
        })), 'every player exposes four public stats and built pieces');
        assert.ok(Math.abs(layout.canvas.height - height) < 1 && Math.abs(layout.canvas.y) < 1, 'navigation scrolls away to reveal one full game viewport');
        assert.ok(layout.map.x >= layout.rail.right - 1 && layout.map.right <= layout.turn.x + 3, 'the island has a clear region beside players and outside the turn strip');
        assert.ok(Math.abs(layout.resources.y - layout.actions.y) < 1 && Math.abs(layout.dev.y - layout.actions.y) < 1 && layout.dock.height <= 82, 'resources, dev and actions share a compact single dock row');
        if (width >= 550) assert.ok(Math.abs(layout.resources.width - layout.actions.width) < 1, 'resource and action regions have equal width');
        assert.ok(layout.turn.bottom <= layout.dock.y - 4
            && layout.dice.bottom <= layout.end.y && Math.abs(layout.dice.x - layout.end.x) < 1
            && Math.abs(layout.end.right - layout.dock.right) <= 9,
        'vertical turn controls sit above the dock at the right edge');
        assert.ok(await page.locator('.catan-resource-grid').evaluate(el => el.scrollWidth <= el.clientWidth), 'all resource counts stay visible');
        for (const selector of ['.catan-action-card', '.catan-end-turn', '.catan-dice-button']) {
            assert.ok(await page.locator(selector).evaluateAll(nodes => nodes.every(el => {
                const r = el.getBoundingClientRect();
                return r.width >= 44 && r.height >= 44;
            })), 'actions retain 44px touch targets');
        }
        assert.ok(await page.locator('.catan-end-turn').evaluate(el => el.scrollWidth <= el.clientWidth), 'End Turn text fits');
        assert.ok(await page.locator('.catan-dock-actions').evaluate(el => {
            const line = getComputedStyle(el, '::before');
            return line.width === '1px' && parseFloat(line.height) < el.getBoundingClientRect().height
                && line.backgroundColor === 'rgb(216, 200, 173)';
        }), 'dock dividers are short, thin and use the TL/Desktop color');
        const players = page.locator('.catan-intel-slot .catan-player-list');
        const playerRegion = await players.boundingBox();
        assert.ok(playerRegion.y + playerRegion.height <= layout.bank.y - 4,
            'the player scrolling region ends above the fixed rail bank');
        assert.ok(await players.evaluate(el => {
            el.scrollTop = el.scrollHeight;
            return el.lastElementChild.getBoundingClientRect().bottom <= el.getBoundingClientRect().bottom + 1;
        }), 'the fourth player is reachable');
        assert.ok(Math.abs((await page.locator('.catan-bank-slot').boundingBox()).y - layout.bank.y) < 1,
            'scrolling players does not move the bank');
        await players.evaluate(el => { el.scrollTop = 0; });
        await page.screenshot({ path: join(tmpdir(), `catan-pl-${width}x${height}.png`) });
        const bank = page.locator('.catan-bank-slot');
        assert.equal(await bank.isVisible(), true, 'P-L always shows the rail bank');
        assert.equal(await page.locator('.catan-bank-disclosure').isVisible(), false, 'P-L has no bank toggle');
        assert.ok(await bank.locator('.catan-bank-card').evaluate(el => {
            const r = el.getBoundingClientRect(), stocks = [...el.lastElementChild.children];
            return stocks.length === 6 && stocks.every(stock => {
                const box = stock.getBoundingClientRect();
                return box.left >= r.left && box.right <= r.right && box.top >= r.top && box.bottom <= r.bottom;
            });
        }), 'all six bank stocks are visible in one row');
        const dev = page.locator('.catan-mobile-dev');
        if (await dev.isVisible()) {
            await dev.locator('summary').tap();
            const panel = await dev.locator('.catan-dev-list').boundingBox();
            assert.ok(panel && panel.x >= 0 && panel.x + panel.width <= width && panel.y >= 0, 'owned dev cards open within the viewport');
            await dev.locator('summary').tap();
        }
        await page.getByRole('button', { name: '更多操作', exact: true }).filter({ visible: true }).click();
        await page.getByRole('button', { name: '房间设置', exact: true }).click();
        assert.equal(await page.locator('.game-members-dialog').isVisible(), true);
        await page.keyboard.press('Escape');
        await page.getByRole('button', { name: '打开聊天和规则' }).click();
        const dialog = page.getByRole('dialog');
        await dialog.waitFor();
        assert.ok(await dialog.evaluate(el => {
            const r = el.getBoundingClientRect();
            return el.contains(document.elementFromPoint(r.x + r.width / 2, r.y + 30));
        }), 'chat stays above gameplay');
        await page.keyboard.press('Escape');
        console.log(`${width}x${height} passed; rail ${layout.rail.width.toFixed(1)}px, dock ${layout.dock.height.toFixed(1)}px`);
    }
} finally {
    await browser.close();
}
