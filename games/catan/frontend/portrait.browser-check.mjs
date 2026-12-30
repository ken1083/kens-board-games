// Run against this worktree's dev server: node games/catan/frontend/portrait.browser-check.mjs
import assert from 'node:assert/strict';
import { chromium } from 'playwright';
import { tmpdir } from 'node:os';
import { join } from 'node:path';

const browser = await chromium.launch({ channel: 'msedge', headless: true });
try {
    const page = await browser.newPage({ viewport: { width: 390, height: 844 }, hasTouch: true });
    await page.goto(`${process.env.CATAN_DEV_URL || 'http://localhost:5173'}/dev/catan/asset-gallery?locale=zh-CN&mode=view&seat=0`);
    await page.locator('.catan-canvas').waitFor();
    for (const [width, height] of [[320, 480], [360, 500], [480, 480], [500, 500], [360, 501]]) {
        await page.setViewportSize({ width, height });
        await page.evaluate(() => new Promise(resolve => requestAnimationFrame(() => requestAnimationFrame(resolve))));
        assert.ok(await page.locator('.catan-intel-slot .catan-player-name').evaluateAll(nodes => nodes.every(el => el.checkVisibility())), 'short portrait keeps P-P player names instead of VP-only chips');
        assert.ok(await page.locator('.catan-intel-slot .catan-player-stats').evaluateAll(nodes => nodes.every(el => el.checkVisibility())), 'short portrait keeps four public statistics');
        assert.equal(await page.locator('.gl-intel-trigger').isVisible(), false, 'no separate intel sheet is needed');
        const geometry = await page.evaluate(() => {
            const box = selector => document.querySelector(selector).getBoundingClientRect().toJSON();
            return { intel: box('.catan-intel-slot'), board: box('.catan-board-slot'), dock: box('.catan-bottom-dock'),
                turn: box('.catan-turn-controls'), bank: box('.catan-bank-disclosure>summary'),
                actions: box('.catan-dock-actions'), hand: box('.catan-dock-resources'),
                height: document.documentElement.scrollHeight, width: document.documentElement.scrollWidth };
        });
        assert.ok(geometry.intel.bottom <= geometry.board.top && geometry.actions.bottom <= geometry.hand.top,
            'short portrait retains players/map/actions/hand vertical order');
        assert.ok(geometry.turn.bottom < geometry.dock.top && Math.abs(geometry.turn.top - geometry.bank.top) < 1,
            'bank and horizontal turn controls stay above the dock');
        assert.ok(geometry.width <= width, 'no horizontal page overflow');
        if (height <= 500) {
            assert.ok(geometry.height > height && geometry.board.height >= width + 51,
                'short portrait scrolls rather than shrinking the full-width island');
        }
        await page.locator('.catan-end-turn').scrollIntoViewIfNeeded();
        assert.ok(await page.locator('.catan-end-turn').evaluate(el => {
            const r = el.getBoundingClientRect(); return r.top >= 0 && r.bottom <= innerHeight;
        }), 'turn button is reachable by page scrolling');
        await page.evaluate(() => window.scrollTo(0, 0));
        await page.getByRole('button', { name: '更多操作', exact: true }).filter({ visible: true }).click();
        await page.getByRole('button', { name: '房间设置', exact: true }).click();
        assert.equal(await page.locator('.game-members-dialog').isVisible(), true);
        await page.keyboard.press('Escape');
        await page.screenshot({ path: join(tmpdir(), `catan-portrait-${width}x${height}.png`), fullPage: true });
    }
    let previousLargeSize;
    for (const [width, height] of [[1024, 1024], [1024, 1366], [1279, 1400], [1280, 1400], [1440, 1920], [1920, 1920]]) {
        await page.setViewportSize({ width, height });
        await page.evaluate(() => new Promise(resolve => requestAnimationFrame(() => requestAnimationFrame(resolve))));
        assert.ok(await page.locator('.catan-player-list').evaluate(el => {
            const slots = [...el.children].map(node => node.getBoundingClientRect());
            return slots.every(slot => Math.abs(slot.top - slots[0].top) < 1);
        }), 'large portrait keeps every player on the top row');
        assert.ok(await page.locator('.catan-board-slot').evaluate(el => Math.abs(el.getBoundingClientRect().width - innerWidth) < 1), 'large portrait map uses the full width, not side rails');
        assert.equal(await page.locator('.catan-board-header').isVisible(), false);
        assert.equal(await page.locator('.catan-hub-slot>.gl-hub').isVisible(), false, 'portrait has no permanent Hub rail');
        assert.ok(await page.locator('.catan-player-status').isVisible(), 'portrait turn instructions belong below the player slot');
        assert.ok(await page.locator('.catan-dock-bank').isVisible(), 'wide portrait bank stays above the dock');
        assert.ok(await page.locator('.catan-turn-controls').evaluate(el => {
            const dice = el.querySelector('.catan-dice-button').getBoundingClientRect();
            const end = el.querySelector('.catan-end-turn').getBoundingClientRect();
            return Math.abs(dice.top - end.top) < 1 && dice.right <= end.left;
        }), 'wide portrait keeps the horizontal turn controls');
        const sizes = await page.evaluate(() => {
            const box = selector => document.querySelector(selector).getBoundingClientRect();
            const font = selector => parseFloat(getComputedStyle(document.querySelector(selector)).fontSize);
            return { intel: box('.catan-intel-stat>div:first-child').width,
                dock: box('.catan-resource-face').height, name: font('.catan-player-name'),
                count: font('.catan-intel-count'), end: font('.catan-end-turn') };
        });
        if (previousLargeSize && width > 1024 && width <= 1440) {
            assert.ok(sizes.intel >= previousLargeSize.intel && sizes.dock >= previousLargeSize.dock,
                'large portrait HUD grows with space rather than stretching empty slots');
        }
        if (width >= 1440) {
            assert.ok(sizes.name >= 14 && sizes.count >= 13 && sizes.end >= 11,
                'large portrait identity, counters and turn text remain readable');
            assert.ok(sizes.intel <= 64 && sizes.dock <= 112, 'HUD growth is capped to protect the map');
        }
        assert.ok(await page.locator('.catan-player-card').evaluateAll(cards => cards.every(card => {
            const stats = card.querySelector('.catan-player-stats').getBoundingClientRect();
            const built = card.querySelector('.catan-player-piece-column').getBoundingClientRect();
            const pieces = [...card.querySelectorAll('.catan-player-piece-column .catan-player-buildings>div')].map(el => el.getBoundingClientRect());
            return built.top >= stats.bottom - 1 && Math.abs(built.width - stats.width) < 1
                && pieces.every(piece => Math.abs(piece.top - pieces[0].top) < 1);
        })), 'large intel has four main cards above three equal-width built pieces');
        if (height >= 1280) assert.ok(await page.locator('.catan-bottom-dock').evaluate(dock => {
            const actions = dock.querySelector('.catan-dock-actions').getBoundingClientRect();
            const res = dock.querySelector('.catan-dock-resources').getBoundingClientRect();
            const dev = dock.querySelector('.catan-dock-owned-dev').getBoundingClientRect();
            return actions.bottom <= res.top && Math.abs(res.top - dev.top) < 1
                && Math.abs(actions.width - res.width - dev.width) <= 10;
        }), 'large dock puts full-width actions above resources and dev');
        assert.ok(await page.locator('.catan-dock-owned-dev>.catan-dev-list .catan-owned-dev-face').evaluateAll(faces =>
            faces.length === 5 && faces.every(face => {
                const f = face.getBoundingClientRect(), cell = face.parentElement.getBoundingClientRect();
                return face.checkVisibility() && f.left >= cell.left - 1 && f.right <= cell.right + 1;
            })), 'all five enlarged dev faces fit their non-overlapping cells');
        assert.ok(await page.locator('.catan-intel-count').evaluateAll(nodes => nodes.every(el => {
            const r = el.getBoundingClientRect(), parent = el.parentElement.getBoundingClientRect();
            return el.scrollWidth <= el.clientWidth && r.left >= parent.left - 1 && r.right <= parent.right + 1;
        })), 'enlarged player counters remain inside their columns');
        console.log(JSON.stringify({ width, height, largePortraitSizes: sizes }));
        previousLargeSize = sizes;
        await page.getByRole('button', { name: '更多操作', exact: true }).filter({ visible: true }).click();
        await page.locator('#game-more-menu').getByRole('button', { name: '房间设置', exact: true }).click();
        assert.equal(await page.locator('.game-members-dialog').isVisible(), true);
        await page.keyboard.press('Escape');
        await page.getByRole('button', { name: '打开聊天和规则', exact: true }).click();
        await page.getByRole('dialog', { name: '聊天和规则', exact: true }).waitFor();
        // Width alone must not close the drawer while the viewport remains portrait.
        await page.setViewportSize({ width: width + 1, height: Math.max(height, width + 1) });
        assert.equal(await page.getByRole('dialog', { name: '聊天和规则', exact: true }).isVisible(), true);
        await page.keyboard.press('Escape');
        await page.setViewportSize({ width, height });
        await page.evaluate(() => new Promise(resolve => requestAnimationFrame(() => requestAnimationFrame(resolve))));
        await page.screenshot({ path: join(tmpdir(), `catan-portrait-${width}x${height}.png`), fullPage: true });
    }
    for (const [width, height] of [[390, 844], [300, 650], [320, 568], [360, 800], [430, 932], [531, 900], [532, 900], [600, 800], [600, 600], [767, 768]]) {
        await page.setViewportSize({ width, height });
        await page.evaluate(() => new Promise(resolve => requestAnimationFrame(() => requestAnimationFrame(resolve))));
        const data = await page.evaluate(() => {
            const rect = selector => {
                const r = document.querySelector(selector).getBoundingClientRect();
                return { x: r.x, y: r.y, right: r.right, bottom: r.bottom, width: r.width, height: r.height };
            };
            return {
                statsVisible: [...document.querySelectorAll('.catan-intel-slot .catan-player-stats')].every(el => el.checkVisibility()),
                namesVisible: [...document.querySelectorAll('.catan-intel-slot .catan-player-name')].every(el => el.checkVisibility()),
                stats: [...document.querySelector('.catan-intel-slot .catan-player-stats').querySelectorAll('.catan-intel-stat')].map(el => {
                    const face = el.firstElementChild.getBoundingClientRect();
                    const count = el.querySelector('.catan-intel-count').getBoundingClientRect();
                    return { y: face.y, bottom: face.bottom, countY: count.y };
                }),
                ringVisible: document.querySelector('.catan-intel-slot .catan-player-avatar').checkVisibility(),
                mapRatio: (() => { const v = document.querySelector('.catan-board-slot svg[preserveAspectRatio="xMidYMid meet"]').viewBox.baseVal; return v.height / v.width; })(),
                pageWidth: document.documentElement.scrollWidth,
                pageHeight: document.documentElement.scrollHeight,
                board: rect('.catan-board-slot'), dock: rect('.catan-bottom-dock'),
                turn: rect('.catan-turn-controls'), end: rect('.catan-end-turn'), dice: rect('.catan-dice-button'),
                bank: rect('.catan-bank-disclosure>summary'),
                actions: rect('.catan-dock-actions'), resources: rect('.catan-dock-resources'),
                slots: [...document.querySelectorAll('.catan-intel-slot .catan-player-slot')].map(el => ({ y: el.getBoundingClientRect().y })),
            };
        });
        const shot = join(tmpdir(), `catan-pp-${width}x${height}.png`);
        await page.screenshot({ path: shot, fullPage: true });
        console.log(JSON.stringify({ width, height, ...data, screenshot: shot }));
        assert.ok(data.statsVisible && data.namesVisible, 'P-P must expose player identity and four public statistics');
        assert.ok(await page.locator('.catan-intel-slot .catan-player-card-head').evaluateAll(heads => heads.every(head => {
            const h = head.getBoundingClientRect();
            const name = head.querySelector('.catan-player-meta>div:first-child').getBoundingClientRect();
            const score = head.querySelector('.catan-player-score').getBoundingClientRect();
            const role = head.querySelector('.catan-player-role')?.getBoundingClientRect();
            // 14px name + 2px gap + 14px VP badge; a hidden-VP count adds 1px.
            return Math.abs(name.width - h.width) < 1 && score.y >= name.bottom && score.bottom <= h.bottom + 0.5 && h.height <= 31
                && (!role || role.y >= name.bottom && role.right <= score.x);
        })), 'full-width names occupy row one; role and VP share row two inside a header of at most 31px');
        assert.equal(data.ringVisible, false, 'P-P omits the player ring');
        assert.ok(data.stats.every(stat => Math.abs(stat.y - data.stats[0].y) < 1 && stat.countY >= stat.bottom - 1), 'four stat faces share a row with numbers beneath');
        assert.ok(data.slots.every(slot => Math.abs(slot.y - data.slots[0].y) < 1), 'players stay in one row');
        assert.ok(data.pageWidth <= width, 'no horizontal page overflow');
        assert.ok(data.turn.bottom <= data.dock.y - 4 && Math.abs(data.turn.y - data.bank.y) < 1,
            'turn controls share the bank row above the dock');
        assert.ok(Math.abs(data.dice.y - data.end.y) < 1 && data.dice.right <= data.end.x
            && Math.abs(data.turn.right - data.dock.right) <= 3, 'dice and end turn are horizontal and right aligned');
        assert.ok(data.actions.width >= data.dock.width - 16 && data.actions.height <= 70,
            'five actions fill the upper dock row without the old vertical turn height');
        assert.ok(data.actions.bottom <= data.resources.y + 1, 'resources follow the actions');
        assert.ok(data.end.height >= 44 && data.end.width >= 44, 'end turn remains touchable');
        assert.ok(await page.locator('.catan-canvas').evaluate(el => Math.abs(el.getBoundingClientRect().height - innerHeight) <= 1), 'slots, island and dock together fit one viewport below navigation');
        await page.evaluate(() => window.scrollTo(0, document.querySelector('.catan-canvas').getBoundingClientRect().top + scrollY));
        assert.ok(await page.locator('.catan-canvas').evaluate(el => { const r = el.getBoundingClientRect(); return Math.abs(r.top) <= 1 && r.bottom <= innerHeight + 1; }), 'scrolling navigation away exposes the entire game stage');
        const pieces = page.locator('.catan-intel-slot .catan-player-piece-column').first();
        assert.equal(await pieces.isVisible(), true, 'built pieces are always visible');
        const cells = await pieces.locator('.catan-player-buildings>div').evaluateAll(nodes => nodes.map(el => ({ y: el.getBoundingClientRect().y, width: el.getBoundingClientRect().width })));
        assert.ok(cells.every(cell => Math.abs(cell.y - cells[0].y) < 1 && Math.abs(cell.width - cells[0].width) < 1), 'built pieces share one equal-width row');
        const bank = page.locator('.catan-bank-disclosure');
        assert.equal(await bank.isVisible(), true, 'all phone portrait widths use the bank disclosure');
        if (await bank.isVisible()) {
            await bank.locator('summary').click();
            assert.equal(await bank.locator('.catan-bank-card').isVisible(), true);
            const trigger = await bank.locator('summary').boundingBox();
            const stocks = await bank.locator('.catan-bank-card').boundingBox();
            assert.ok(stocks.x >= trigger.x + trigger.width && Math.abs(stocks.y + stocks.height / 2 - trigger.y - trigger.height / 2) <= 1, 'bank stocks expand beside the icon on the same row');
            const turn = await page.locator('.catan-turn-controls').boundingBox();
            assert.ok(stocks.x + stocks.width <= turn.x - 8, 'bank inventory never covers turn controls');
            await bank.locator('.catan-bank-card>div:last-child>div:last-child').scrollIntoViewIfNeeded();
            assert.ok(await bank.locator('.catan-bank-card').evaluate(panel => {
                const box = panel.getBoundingClientRect(), last = panel.lastElementChild.lastElementChild.getBoundingClientRect();
                return last.left >= box.left && last.right <= box.right;
            }), 'all six bank stocks are reachable by horizontal scrolling');
            await page.screenshot({ path: join(tmpdir(), `catan-bank-open-${width}.png`), fullPage: true });
            await bank.locator('summary').click();
        }
        // Five kinds of development card fit beside the resources from 532px; below that they fold into one card back.
        const folded = width < 532;
        const hand = page.locator(`.catan-resource-face, ${folded ? '.catan-dev-summary-face' : '.catan-dock-owned-dev>.catan-dev-list .catan-owned-dev-face'}`);
        const faces = await hand.evaluateAll(nodes => nodes.map(el => ({ visible: el.checkVisibility(), x: el.getBoundingClientRect().x, y: el.getBoundingClientRect().y, right: el.getBoundingClientRect().right })));
        assert.equal(faces.length, folded ? 6 : 10);
        assert.ok(faces.every(face => face.visible && Math.abs(face.y - faces[0].y) < 1 && face.x >= 0 && face.right <= width), 'resources and development cards (folded on narrow phones) are visible on one row');
        await page.getByRole('button', { name: '更多操作', exact: true }).filter({ visible: true }).click();
        await page.locator('#game-more-menu').getByRole('button', { name: '房间设置', exact: true }).click();
        assert.equal(await page.locator('.game-members-dialog').isVisible(), true);
        await page.keyboard.press('Escape');
        assert.equal(await page.locator('.game-members-dialog').isVisible(), false);
        await page.getByRole('button', { name: '打开聊天和规则' }).click();
        const dialog = page.getByRole('dialog');
        await dialog.waitFor();
        assert.equal(await dialog.evaluate(el => {
            const r = el.getBoundingClientRect();
            return el.contains(document.elementFromPoint(r.x + r.width / 2, r.y + 30));
        }), true, 'chat is above the player HUD');
        await page.keyboard.press('Escape');
    }
    for (const [width, height] of [[320, 480]]) {
        await page.setViewportSize({ width, height });
        const bank = page.locator('.catan-bank-disclosure');
        assert.equal(await bank.isVisible(), true, 'S-P retains the phone bank toggle; rail layouts have a fixed bank');
        await bank.locator('summary').tap();
        await bank.locator('[role="tooltip"]').waitFor({ state: 'hidden' });
        const trigger = await bank.locator('summary').boundingBox();
        const stocks = await bank.locator('.catan-bank-card').boundingBox();
        assert.ok(stocks && stocks.x >= trigger.x + trigger.width && stocks.x + stocks.width <= width);
        assert.ok(Math.abs(stocks.y + stocks.height / 2 - trigger.y - trigger.height / 2) < 1);
        assert.ok(Math.abs(stocks.height - trigger.height) < 1, 'bank trigger and stock panel have equal heights');
        await page.screenshot({ path: join(tmpdir(), `catan-phone-bank-${width}x${height}.png`), fullPage: true });
        await bank.locator('summary').tap();
    }
    const mousePage = await browser.newPage({ viewport: { width: 390, height: 844 } });
    await mousePage.goto(`${process.env.CATAN_DEV_URL || 'http://localhost:5173'}/dev/catan/asset-gallery?locale=zh-CN&mode=view&seat=0`);
    const summary = mousePage.locator('.catan-bank-disclosure>summary');
    const tooltip = summary.locator('[role="tooltip"]');
    await summary.hover();
    assert.equal(await tooltip.isVisible(), true, 'mouse hover names the bank');
    await mousePage.mouse.move(200, 200);
    assert.equal(await tooltip.isVisible(), false, 'bank tooltip disappears when mouse leaves');
    await summary.focus();
    assert.equal(await tooltip.isVisible(), true, 'keyboard focus names the bank');
    await mousePage.keyboard.press('Tab');
    assert.equal(await tooltip.isVisible(), false, 'bank tooltip disappears when focus leaves');
    await mousePage.goto(`${process.env.CATAN_DEV_URL || 'http://localhost:5173'}/dev/catan/city-upgrade?locale=zh-CN&mode=view&seat=0`);
    await mousePage.locator('.catan-dev-empty').waitFor({ state: 'attached' });
    for (const [width, height] of [[390, 844], [768, 1024], [1024, 768], [1440, 900]]) {
        await mousePage.setViewportSize({ width, height });
        assert.equal(await mousePage.locator('.catan-mobile-dev').count(), 0, 'empty hands have no card-back disclosure at any layout');
        assert.equal((await mousePage.locator('.catan-dev-empty').textContent()).trim(), '');
    }
    await mousePage.setViewportSize({ width: 390, height: 844 });
    await mousePage.mouse.move(200, 200);
    const bankBackground = await summary.evaluate(el => getComputedStyle(el, '::before').backgroundColor);
    await summary.hover();
    assert.equal(await summary.evaluate(el => getComputedStyle(el, '::before').backgroundColor), bankBackground);
    await summary.click();
    assert.equal(await summary.evaluate(el => getComputedStyle(el, '::before').backgroundColor), bankBackground);
    await mousePage.close();
} finally {
    await browser.close();
}
