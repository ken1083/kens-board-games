// Run against this worktree's dev server on localhost:5173.
import assert from 'node:assert/strict';
import { chromium } from 'playwright';
import { tmpdir } from 'node:os';
import { join } from 'node:path';

const browser = await chromium.launch({ channel: 'msedge', headless: true });
try {
    const page = await browser.newPage({ viewport: { width: 844, height: 390 }, hasTouch: true });
    await page.goto(`${process.env.CATAN_DEV_URL || 'http://localhost:5173'}/dev/catan/asset-gallery?locale=zh-CN&mode=view&seat=0`);
    await page.locator('.catan-canvas').waitFor();
    for (const [width, height] of [
        [844, 390], [568, 320], [667, 375], [932, 430], [1024, 500],
        [550, 320], [549, 320], [620, 360], [619, 360],
        [739, 390], [740, 390], [480, 320], [464, 320], [463, 320],
        [800, 390], [840, 390], [620, 500], [740, 500], [840, 500],
        [400, 280], [399, 280], [360, 280], [320, 240], [300, 240], [1279, 500],
    ]) {
        await page.setViewportSize({ width, height });
        // Layout transitions and ResizeObserver updates both need to settle.
        await page.waitForTimeout(450);
        await page.evaluate(() => window.scrollTo(0, document.querySelector('.catan-canvas').getBoundingClientRect().top + scrollY));
        const result = await page.evaluate(() => {
            const el = selector => document.querySelector(selector);
            const box = selector => el(selector).getBoundingClientRect().toJSON();
            const grid = selector => ({ client: el(selector).clientWidth, scroll: el(selector).scrollWidth });
            const svg = el('.catan-map-svg'), bounds = svg.getBBox(), matrix = svg.getScreenCTM();
            return {
                canvas: box('.catan-canvas'), rail: box('.catan-intel-slot'), bank: box('.catan-bank-slot'),
                board: box('.catan-board-slot'), map: box('.catan-map-layer'), dock: box('.catan-bottom-dock'),
                turn: box('.catan-dock-turn'), inkHeight: bounds.height * matrix.d,
                overflow: document.documentElement.scrollWidth > innerWidth,
                resourceGrid: grid('.catan-resource-grid'), actionGrid: grid('.catan-action-grid'),
                resources: box('.catan-dock-resources'), dev: box('.catan-dock-owned-dev'), actions: box('.catan-dock-actions'),
                listStyle: getComputedStyle(el('.catan-player-list')).overflowX,
            };
        });
        assert.equal(result.overflow, false, 'the page never scrolls horizontally');
        assert.ok(result.dock.height <= 82, 'the single card row is not stretched by turn controls');
        assert.ok(result.bank.bottom <= result.dock.y && result.turn.bottom <= result.dock.y, 'bank and turn controls stay above the dock');
        assert.ok(result.turn.y >= result.board.y, 'turn controls remain inside the game area');
        assert.equal(result.resourceGrid.scroll > result.resourceGrid.client, false, 'all five resource counts remain in view');
        assert.equal(await page.locator('.catan-sl-current-player').count(), 0);
        assert.equal(await page.locator('.catan-bank-disclosure').isVisible(), width < 400);
        if (width >= 400) {
            assert.ok(Math.abs(result.canvas.height - height) <= 1);
            assert.ok(result.bank.y >= result.rail.bottom - 1, 'the bank sits below the independently scrolling player list');
            assert.ok(result.map.right <= result.turn.x + 3, 'turn controls use a side strip outside the initial map area');
            assert.ok(await page.locator('.catan-turn-controls').evaluate(el => {
                const dice = el.querySelector('.catan-dice-button'), end = el.querySelector('.catan-end-turn');
                const ink = dice.querySelector('svg rect').getBoundingClientRect();
                const endBox = end.getBoundingClientRect();
                const visualGap = endBox.y + parseFloat(getComputedStyle(end, '::before').top) - ink.bottom;
                return endBox.y >= dice.getBoundingClientRect().bottom && visualGap >= 0 && visualGap <= 8;
            }), 'vertical dice/button visuals stay close while their touch targets do not overlap');
        } else {
            assert.ok(result.canvas.height > height, 'extreme screens scroll vertically instead of crushing the map');
            assert.equal(result.listStyle, 'auto', 'extreme player overview is touch-scrollable horizontally');
            assert.ok(result.map.width >= width - 1, 'extreme screens give the map full width');
            assert.ok(result.map.bottom <= result.turn.y, 'the horizontal controls sit below the map');
            assert.ok(await page.locator('.catan-player-list').evaluate(el => {
                const cards = [...el.querySelectorAll('.catan-player-card')];
                return cards.every(card => Math.abs(card.getBoundingClientRect().height - 72) < 1)
                    && [...el.querySelectorAll('.catan-player-status')].every(status => {
                        const body = status.previousElementSibling.getBoundingClientRect();
                        return Math.abs(status.getBoundingClientRect().bottom - body.bottom - 16) < 1;
                    });
            }), 'extreme player card bodies have equal height, with a separate 16px status below');
            assert.ok(await page.locator('.catan-player-stats').evaluateAll(stats => stats.every(el => {
                const main = [...el.querySelectorAll('.catan-intel-stat')].map(stat => stat.getBoundingClientRect());
                const buildings = el.querySelector('.catan-player-buildings').getBoundingClientRect();
                const body = el.closest('.catan-player-card').getBoundingClientRect();
                return main.length === 4 && main.every(stat => Math.abs(stat.y - main[0].y) < 1)
                    && buildings.y >= Math.max(...main.map(stat => stat.bottom)) - 0.5
                    && buildings.bottom <= body.bottom;
            })), 'extreme player intel uses four stats above a separate built-piece row');
        }
        assert.ok(await page.locator('.catan-player-stats').evaluateAll(stats => stats.every(el => {
            const group = el.getBoundingClientRect();
            return [...el.querySelectorAll('.catan-intel-count')].every(count => {
                const range = document.createRange();
                const text = [...count.childNodes].find(node => node.nodeType === Node.TEXT_NODE && node.textContent.trim());
                range.selectNode(text);
                const digits = range.getBoundingClientRect(), box = count.getBoundingClientRect();
                return digits.left >= box.left - 0.5 && digits.right <= box.right + 0.5
                    && box.left >= group.left - 0.5 && box.right <= group.right + 0.5;
            });
        })), 'player stat digits fit without shrinking or overlapping adjacent columns');
        if (width < 400 || (width >= 620 && width <= 844)) {
            assert.ok(await page.locator('.catan-player-stats').evaluateAll(stats => {
                const counts = stats.flatMap(el => [...el.querySelectorAll('.catan-intel-count')]);
                const texts = counts.map(count => [...count.childNodes].find(node => node.nodeType === Node.TEXT_NODE && node.textContent.trim()));
                const originals = texts.map(text => text.textContent);
                texts.forEach(text => { text.textContent = '99'; }); // Layout stress only; no game state is changed.
                try {
                    return counts.every((count, index) => {
                        const range = document.createRange();
                        range.selectNode(texts[index]);
                        const digits = range.getBoundingClientRect(), box = count.getBoundingClientRect();
                        const stat = count.parentElement.getBoundingClientRect();
                        return digits.left >= box.left - 0.5 && digits.right <= box.right + 0.5
                            && box.left >= stat.left - 0.5 && box.right <= stat.right + 0.5;
                    });
                } finally {
                    texts.forEach((text, index) => { text.textContent = originals[index]; });
                }
            }), 'all four stat counts can simultaneously display two digits');
        }
        if (width >= 550) assert.ok(Math.abs(result.resources.width - result.actions.width) < 1, 'normal S-L keeps equal resource/action regions');
        if (width >= 464) assert.ok(result.actionGrid.scroll <= result.actionGrid.client + 1, 'five actions fit at ordinary widths');
        if (width === 844) assert.ok(result.inkHeight > 220, 'the map gains usable size over the previous 169px rendering');
        if (width >= 400) assert.ok(await page.locator('.catan-bank-slot .catan-bank-card').evaluate(card => {
            const panel = card.getBoundingClientRect();
            return [...card.lastElementChild.children].every(item => {
                const r = item.getBoundingClientRect();
                return r.left >= panel.left && r.right <= panel.right && r.bottom <= panel.bottom;
            });
        }), 'all six bank stocks fit their fixed footer');
        const list = page.locator('.catan-intel-slot .catan-player-list');
        const bankBefore = await page.locator('.catan-bank-slot').boundingBox();
        assert.ok(await list.evaluate(el => {
            el.scrollTop = el.scrollHeight;
            el.scrollLeft = el.scrollWidth;
            const last = el.lastElementChild.getBoundingClientRect(), view = el.getBoundingClientRect();
            return last.bottom <= view.bottom + 1 && last.right <= view.right + 1;
        }), 'the last player is reachable');
        assert.deepEqual(await page.locator('.catan-bank-slot').boundingBox(), bankBefore, 'scrolling players does not move the bank');
        await list.evaluate(el => { el.scrollTop = 0; el.scrollLeft = 0; });
        for (const selector of ['.catan-action-card', '.catan-end-turn', '.catan-dice-button']) {
            assert.ok(await page.locator(selector).evaluateAll(nodes => nodes.every(el => {
                const r = el.getBoundingClientRect();
                return r.width >= 44 && r.height >= 44;
            })), 'actions retain non-overlapping 44px targets');
        }
        assert.ok(await page.locator('.catan-end-turn').evaluate(el => el.scrollWidth <= el.clientWidth), 'End Turn text fits the button');
        assert.ok(await page.locator('.catan-dock-actions').evaluate(el => {
            const separator = getComputedStyle(el, '::before');
            return separator.width === '1px' && parseFloat(separator.height) < el.getBoundingClientRect().height;
        }), 'separators are thin and leave space at both ends');
        assert.ok(await page.locator('.catan-action-grid').evaluate(el => {
            el.scrollLeft = el.scrollWidth;
            const last = el.lastElementChild.getBoundingClientRect(), view = el.getBoundingClientRect();
            return last.left >= view.left - 1 && last.right <= view.right + 1;
        }), 'trade remains reachable at narrow widths');
        await page.locator('.catan-action-grid').evaluate(el => { el.scrollLeft = 0; });
        const dev = page.locator('.catan-mobile-dev');
        if (await dev.isVisible()) {
            await dev.locator('summary').tap();
            const panel = await dev.locator('.catan-dev-list').boundingBox();
            assert.ok(panel && panel.x >= 0 && panel.x + panel.width <= width && panel.y >= 0, 'all owned development cards can be opened');
            await dev.locator('summary').tap();
        }
        await page.screenshot({ path: join(tmpdir(), `catan-sl-${width}x${height}.png`), fullPage: width < 400 });
        if (width < 400) {
            const bank = page.locator('.catan-bank-disclosure');
            await bank.locator('summary').tap();
            const bankLayout = await bank.evaluate(el => {
                const icon = el.querySelector('summary').getBoundingClientRect();
                const stocks = el.querySelector('.catan-bank-card').getBoundingClientRect();
                const turn = document.querySelector('.catan-dock-turn').getBoundingClientRect();
                const end = document.querySelector('.catan-end-turn').getBoundingClientRect();
                const dock = document.querySelector('.catan-bottom-dock').getBoundingClientRect();
                return { icon: icon.toJSON(), stocks: stocks.toJSON(), turn: turn.toJSON(), end: end.toJSON(), dock: dock.toJSON() };
            });
            assert.ok(Math.abs(bankLayout.icon.y - bankLayout.turn.y) < 1 && Math.abs(bankLayout.stocks.y - bankLayout.icon.y) < 1
                && bankLayout.stocks.right < bankLayout.turn.left && Math.abs(bankLayout.end.right - bankLayout.dock.right) <= 2,
            `bank opens inline without covering right-aligned turn controls: ${JSON.stringify(bankLayout)}`);
            assert.ok(await bank.locator('.catan-bank-card').evaluate(el => {
                el.scrollLeft = el.scrollWidth;
                const last = el.lastElementChild.lastElementChild.getBoundingClientRect();
                const view = el.getBoundingClientRect();
                return last.left >= view.left && last.right <= view.right;
            }), 'all six stocks remain reachable by horizontal scrolling');
            await bank.locator('.catan-bank-card').evaluate(el => { el.scrollLeft = 0; });
            await page.screenshot({ path: join(tmpdir(), `catan-sl-bank-${width}x${height}.png`), fullPage: true });
            await bank.locator('summary').tap();
            assert.equal(await bank.locator('.catan-bank-card').isVisible(), false);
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
        }), 'chat stays above the game');
        await page.keyboard.press('Escape');
        console.log(`${width}x${height} passed`);
    }
} finally {
    await browser.close();
}
