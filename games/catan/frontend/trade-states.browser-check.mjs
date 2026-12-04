// Run against an existing dev server with CATAN_DEV_URL set if not port 5173.
import assert from 'node:assert/strict';
import { fileURLToPath } from 'node:url';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { chromium } from 'playwright';

const baseUrl = process.env.CATAN_DEV_URL || 'http://localhost:5173';
const frontendPath = `/@fs/${fileURLToPath(new URL('./', import.meta.url)).replaceAll('\\', '/')}`;
const browser = await chromium.launch({ channel: 'msedge', headless: true });
try {
    const page = await browser.newPage();
    const errors = [];
    page.on('pageerror', error => errors.push(error.message));
    await page.goto(`${baseUrl}/dev/catan/mid-game?locale=zh-CN&mode=view&seat=0`);
    await page.locator('.catan-canvas').waitFor();
    await page.evaluate(async path => {
        const { default: React } = await import('/node_modules/.vite/deps/react.js');
        const { default: ReactDOM } = await import('/node_modules/.vite/deps/react-dom_client.js');
        const { default: TradeModal } = await import(`${path}components/hud/TradeModal.jsx`);
        const host = document.createElement('div');
        document.body.append(host);
        const root = ReactDOM.createRoot(host);
        const bag = { WOOD: 2, BRICK: 2, SHEEP: 2, WHEAT: 2, ORE: 2 };
        window.renderTradeState = (seat, status, affordable = true) => {
            const players = ['red', 'blue', 'orange', 'green'].map((color, index) => ({
                id: `p${index}`, color, name: index % 2 ? 'W'.repeat(15) : '长名字测试'.repeat(6),
                resources: index === seat && !affordable ? {} : bag,
            }));
            root.render(React.createElement(TradeModal, {
                gameState: { players, pendingTrade: {
                    proposerId: 'p0', give: bag, want: bag,
                    responses: status ? { p1: status, p2: status, p3: status } : {},
                } },
                currentPlayerId: `p${seat}`,
                sendAction: (type, payload) => { window.tradeAction = { type, payload }; },
                onClose: () => {},
            }));
        };
    }, frontendPath);
    for (const [width, height] of [[280, 480], [320, 568], [390, 844], [568, 320], [768, 1024], [1280, 720]]) {
        await page.setViewportSize({ width, height });
        for (const seat of [0, 1]) for (const status of ['', 'accept', 'reject', 'reconsider']) {
            await page.evaluate(args => window.renderTradeState(...args), [seat, status]);
            const modal = page.locator('.catan-trade-modal');
            await modal.waitFor();
            await page.evaluate(() => new Promise(resolve => requestAnimationFrame(resolve)));
            const layout = await modal.evaluate(el => {
                const rect = el.getBoundingClientRect();
                const names = [...el.querySelectorAll('.catan-trade-player-name')];
                return {
                    inside: rect.left >= 7 && rect.right <= innerWidth - 7 && rect.top >= 7 && rect.bottom <= innerHeight - 7,
                    overflow: el.scrollWidth > el.clientWidth + 1,
                    names: names.map(name => {
                        name.scrollLeft = 999;
                        const canScroll = name.scrollLeft > 0;
                        name.scrollLeft = 0;
                        return canScroll && name.clientWidth <= 160 && getComputedStyle(name).whiteSpace === 'nowrap';
                    }),
                    buttons: [...el.querySelectorAll('button')].every(button => button.getBoundingClientRect().height >= 44),
                };
            });
            assert.ok(layout.inside && !layout.overflow, `${width}×${height}, seat ${seat}, ${status}: contained`);
            assert.equal(layout.names.length, seat === 0 ? 3 : 4, 'all player names get overflow handling');
            assert.ok(layout.names.every(Boolean), 'long names scroll inside a bounded single line');
            assert.ok(layout.buttons, 'all trade buttons have 44px height');
            if (width === 320 && status === 'accept') await page.screenshot({ path: join(tmpdir(), `catan-trade-state-${seat}.png`) });
        }
    }
    const modal = page.locator('.catan-trade-modal');
    await page.evaluate(() => window.renderTradeState(1, '', false));
    await modal.getByText('资源不足', { exact: true }).waitFor();
    assert.ok(await modal.getByRole('button', { name: '接受', exact: true }).isDisabled());
    await page.evaluate(() => window.renderTradeState(1, 'accept'));
    await modal.getByRole('button', { name: '我再想想', exact: true }).click();
    assert.deepEqual(await page.evaluate(() => window.tradeAction), { type: 'RESPOND_TRADE', payload: { response: 'reconsider' } });
    await page.evaluate(() => window.renderTradeState(0, 'accept'));
    await modal.getByRole('button', { name: '成交', exact: true }).first().click();
    assert.deepEqual(await page.evaluate(() => window.tradeAction), { type: 'CONFIRM_TRADE', payload: { partnerId: 'p1' } });
    assert.deepEqual(errors, []);
    console.log('Trade waiting/responder states: 48 viewport/state combinations and action checks passed.');
} finally {
    await browser.close();
}
