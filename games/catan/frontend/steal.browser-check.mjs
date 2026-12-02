// Run against the Catan dev server: node games/catan/frontend/steal.browser-check.mjs
import assert from 'node:assert/strict';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { fileURLToPath } from 'node:url';
import { chromium } from 'playwright';

const baseUrl = process.env.CATAN_DEV_URL || 'http://localhost:5173';
const frontendPath = `/@fs/${fileURLToPath(new URL('./', import.meta.url)).replaceAll('\\', '/')}`;
const browser = await chromium.launch({ channel: 'msedge', headless: true });

try {
    const page = await browser.newPage({ viewport: { width: 320, height: 480 } });
    const errors = [];
    page.on('pageerror', error => errors.push(error.message));
    await page.goto(`${baseUrl}/dev/catan/panel-workbench?locale=zh-CN&mode=view&seat=0`);
    await page.locator('.catan-canvas').waitFor();
    await page.evaluate(async path => {
        const { default: React } = await import('/node_modules/.vite/deps/react.js');
        const { default: ReactDOM } = await import('/node_modules/.vite/deps/react-dom_client.js');
        const { default: StealPicker } = await import(`${path}components/hud/StealPicker.jsx`);
        const host = document.createElement('div');
        document.body.append(host);
        const root = ReactDOM.createRoot(host);
        const ids = ['seat-0', 'seat-1', 'seat-2', 'seat-3'];
        const players = ids.map((id, index) => ({
            id, name: `玩家${index + 1}`, color: ['red', 'blue', 'orange', 'green'][index],
            resources: { WOOD: index + 1 }, cardCount: index + 1,
        }));
        window.renderStealFixture = (count, longNames) => {
            if (longNames) players.slice(1).forEach((player, index) => { player.name = `${'W'.repeat(18)}${index + 2}`; });
            else players.slice(1).forEach((player, index) => { player.name = `玩家${index + 2}`; });
            root.render(React.createElement(StealPicker, {
                gameState: { players, currentPlayerIndex: 0, pendingSteal: { candidates: ids.slice(1, count + 1) } },
                currentPlayerId: ids[0],
                sendAction: (type, payload) => { window.__stealAction = { type, payload }; },
                onClose: () => { window.__stealClosed = true; },
            }));
        };
    }, frontendPath);

    for (const [width, height] of [[280, 480], [320, 480], [320, 568], [390, 667], [568, 320], [600, 800], [767, 768], [1280, 720]]) {
        await page.setViewportSize({ width, height });
        for (const count of [1, 2, 3]) for (const longNames of [false, true]) {
            await page.evaluate(([n, long]) => window.renderStealFixture(n, long), [count, longNames]);
            const modal = page.locator('.catan-steal-modal');
            await modal.waitFor({ state: 'visible' });
            const layout = await modal.evaluate(el => {
                const box = el.getBoundingClientRect();
                const close = el.querySelector('.catan-steal-close').getBoundingClientRect();
                const rows = [...el.querySelectorAll('.catan-steal-target')].map(row => {
                    const rect = row.getBoundingClientRect();
                    const avatar = row.querySelector('.catan-steal-avatar').getBoundingClientRect();
                    const nameEl = row.querySelector('.catan-steal-name');
                    const name = nameEl.getBoundingClientRect();
                    const count = row.querySelector('.catan-steal-count').getBoundingClientRect();
                    return { rect, avatar, name, count, nameScrollWidth: nameEl.scrollWidth,
                        nameClientWidth: nameEl.clientWidth, nameOverflow: getComputedStyle(nameEl).overflowX,
                        nameWhiteSpace: getComputedStyle(nameEl).whiteSpace };
                });
                return { box, close, rows, overflowX: getComputedStyle(el).overflowX };
            });
            assert.ok(layout.box.left >= 7 && layout.box.right <= width - 7, `modal width at ${width}x${height}`);
            assert.ok(layout.close.width >= 44 && layout.close.height >= 44, 'close target must be 44px');
            assert.equal(layout.rows.length, count);
            assert.ok(layout.rows.every(row => row.rect.width >= 44 && row.rect.height >= 44), 'candidate rows must be touchable');
            assert.ok(layout.rows.every(row => row.avatar.right <= row.name.left + 1 && row.name.right <= row.count.left + 1), 'row content must not overlap');
            if (longNames) assert.ok(layout.rows.every(row => row.nameOverflow === 'auto' && row.nameWhiteSpace === 'nowrap'), 'long names must scroll on one line');
            if (width === 320 && longNames) assert.ok(layout.rows.every(row => row.nameScrollWidth > row.nameClientWidth), 'long names must overflow the scroll area');
            assert.equal(layout.overflowX, 'hidden', 'the modal itself must not scroll horizontally');
            assert.ok(layout.rows.every(row => row.rect.left >= layout.box.left && row.rect.right <= layout.box.right),
                `candidate rows must stay inside the modal at ${width}x${height}, count=${count}, longNames=${longNames} (${layout.box.left}-${layout.box.right}; ${layout.rows.map(row => `${row.rect.left}-${row.rect.right}`).join(',')})`);
            if (width === 320 && longNames) {
                const canScroll = await modal.locator('.catan-steal-name').first().evaluate(el => {
                    el.scrollLeft = el.scrollWidth;
                    const scrolled = el.scrollLeft > 0;
                    el.scrollLeft = 0;
                    return scrolled;
                });
                assert.ok(canScroll, 'long names must be horizontally scrollable');
            }
            assert.ok(layout.box.top >= 7 && layout.box.bottom <= height - 7, `modal height at ${width}x${height}`);
            if (width === 320 && height === 480 && count === 3 && longNames) {
                const screenshot = join(tmpdir(), 'catan-steal-320x480.png');
                await page.screenshot({ path: screenshot });
                console.log(screenshot);
            }
        }
    }

    await page.evaluate(() => window.renderStealFixture(3, true));
    await page.locator('.catan-steal-target').nth(2).click();
    await page.waitForFunction(() => window.__stealAction?.payload?.targetId === 'seat-3');
    assert.deepEqual(await page.evaluate(() => window.__stealAction), {
        type: 'STEAL_FROM', payload: { targetId: 'seat-3' },
    });
    assert.deepEqual(errors, [], 'isolated picker browser errors');
    await page.close();

    // Exercise the real server-authoritative chain in the existing workbench scenario.
    const live = await browser.newPage({ viewport: { width: 320, height: 568 } });
    const liveErrors = [];
    live.on('pageerror', error => liveErrors.push(error.message));
    await live.goto(`${baseUrl}/dev/catan/panel-workbench?locale=zh-CN&mode=live&seat=0`);
    const discard = live.locator('dialog.catan-modal-overlay > div').first();
    await discard.waitFor({ state: 'visible' });
    for (let i = 0; i < 5; i++) {
        const enabled = await discard.getByRole('button', { name: /^添加.+到选择弃牌$/ }).evaluateAll(buttons => buttons.findIndex(button => !button.disabled));
        assert.ok(enabled >= 0, 'an available resource remains to discard');
        await discard.getByRole('button', { name: /^添加.+到选择弃牌$/ }).nth(enabled).click();
    }
    await discard.getByRole('button', { name: '弃牌', exact: true }).click();
    await live.locator('[data-catan-robber-reminder]:visible').first().waitFor();
    const handle = await live.locator('div[style*="cursor: grab"]').first().boundingBox();
    const target = await live.evaluate(async path => {
        const { hexToPx } = await import(`${path}components/theme.js`);
        const svg = document.querySelector('.catan-map-svg');
        const { x, y } = hexToPx(-1, 1);
        const point = svg.createSVGPoint();
        point.x = x; point.y = y;
        const screen = point.matrixTransform(svg.getScreenCTM());
        return { x: screen.x, y: screen.y };
    }, frontendPath);
    await live.mouse.move(handle.x + handle.width / 2, handle.y + handle.height / 2);
    await live.mouse.down();
    await live.mouse.move(target.x, target.y, { steps: 8 });
    await live.mouse.up();
    await live.getByRole('button', { name: '确认放置' }).click();
    const picker = live.locator('.catan-steal-modal');
    await picker.waitFor({ state: 'visible' });
    await picker.getByRole('button', { name: '暂时关闭偷牌面板', exact: true }).click();
    const reopen = live.locator('.catan-end-turn');
    assert.equal(await reopen.textContent(), '偷牌');
    await reopen.click();
    await picker.waitFor({ state: 'visible' });
    assert.equal(await picker.locator('.catan-steal-target').count(), 2, 'the workbench offers two legal targets');
    assert.equal(await picker.locator('.catan-steal-name').first().textContent(), 'WWWWWWWWWWWWWWW', 'player 2 uses the 15-W name in the live scenario');
    await picker.locator('.catan-steal-target').first().click();
    await picker.waitFor({ state: 'hidden' });
    assert.deepEqual(liveErrors, [], 'live workbench browser errors');
    await live.close();
} finally {
    await browser.close();
}
