// Existing scenarios: contextual turn-slot reopens and blocked gold actions.
import assert from 'node:assert/strict';
import { chromium } from 'playwright';
import { join } from 'node:path';
import { tmpdir } from 'node:os';
const baseUrl = process.env.CATAN_DEV_URL || 'http://localhost:5173';
const browser = await chromium.launch({ channel: 'msedge', headless: true });
const page = await browser.newPage();
const errors = [];
page.on('pageerror', error => errors.push(error.message));
const turn = page.locator('.catan-end-turn');
async function fits(label) {
    await turn.getByText(label, { exact: true }).waitFor();
    assert.ok(await turn.evaluate(el => {
        const rect = el.getBoundingClientRect();
        const range = document.createRange(); range.selectNodeContents(el);
        const text = range.getBoundingClientRect();
        const plate = getComputedStyle(el, '::before');
        const redHeight = rect.height - parseFloat(plate.top) - parseFloat(plate.bottom);
        return redHeight >= 31.9 && redHeight <= 38.1 && rect.width >= 44 && rect.height >= 44 && text.left >= rect.left + 2
            && text.right <= rect.right - 2 && el.scrollWidth <= el.clientWidth + 1
            && rect.left >= 0 && rect.right <= innerWidth + 1;
    }), `${label} is readable, touchable and 32-38px tall at ${JSON.stringify(page.viewportSize())}`);
}
try {
    for (const [width, height] of [[280, 480], [320, 568], [568, 320], [844, 390], [800, 600], [1280, 900], [1280, 1600]]) {
        await page.setViewportSize({ width, height });
        for (const seat of [0, 3]) {
            await page.goto(`${baseUrl}/dev/catan/discard?locale=zh-CN&mode=view&seat=${seat}`);
            const modal = page.locator('.catan-discard-modal');
            await modal.getByRole('button', { name: '暂时关闭弃牌面板' }).click();
            await fits('弃牌');
            await turn.click();
            await modal.waitFor({ state: 'visible' });
        }
        await page.goto(`${baseUrl}/dev/catan/resource-shortage?locale=zh-CN&mode=view&seat=0`);
        const gold = page.locator('.catan-resource-picker');
        await gold.getByRole('button', { name: '暂时关闭', exact: true }).click();
        await fits('金矿');
        await page.locator('.catan-owned-dev-card').first().evaluate(button => button.click());
        assert.equal(await gold.count(), 0, 'gold close does not permit a development-card prompt');
        assert.ok(await page.locator('.catan-owned-dev-card').evaluateAll(buttons => buttons.every(el => el.getAttribute('aria-disabled') === 'true')));
        await turn.click();
        await gold.waitFor({ state: 'visible' });
        await page.goto(`${baseUrl}/dev/catan/resource-shortage?locale=zh-CN&mode=view&seat=1`);
        await fits('等待中');
        assert.ok(await turn.isDisabled(), 'waiting for another player blocks end turn');
        await page.goto(`${baseUrl}/dev/catan/end-game?locale=zh-CN&mode=view&seat=0`);
        const stats = page.locator('.catan-endgame-modal');
        await stats.getByRole('button', { name: '关闭战绩', exact: true }).click();
        await fits('战绩');
        if (width === 320 || width === 844) await page.screenshot({ path: join(tmpdir(), `catan-turn-panel-${width}x${height}.png`) });
        await turn.click();
        await stats.waitFor({ state: 'visible' });
        assert.equal(await page.locator('.catan-map-column button[title^="重新打开"]').count(), 0, 'no island reopen buttons');
    }
    for (const [width, height] of [[280, 480], [320, 568], [568, 320], [1280, 900]]) {
        await page.setViewportSize({ width, height });
        await page.goto(`${baseUrl}/dev/catan/waiting-discard?locale=zh-CN&mode=view&seat=0`);
        await fits('等待中');
        assert.ok(await turn.isDisabled());
        assert.equal(await page.locator('.catan-discard-modal').count(), 0, 'waiting viewer has no discard modal');
    }
    await page.setViewportSize({ width: 320, height: 568 });
    await page.goto(`${baseUrl}/dev/catan/mid-game?locale=zh-CN&mode=live&seat=0`);
    const tradeButton = page.locator('[data-action="trade"]');
    await tradeButton.click();
    const trade = page.locator('.catan-trade-modal');
    await trade.getByRole('button', { name: '添加木材到你出' }).click();
    await trade.getByRole('button', { name: '添加矿石到你要' }).click();
    await trade.getByRole('button', { name: '发送方案' }).click();
    await trade.getByRole('button', { name: '关闭交易面板' }).click();
    const dot = tradeButton.locator('.catan-trade-notification');
    await dot.waitFor();
    for (const [width, height] of [[280, 480], [320, 568], [568, 320], [1280, 900]]) {
        await page.setViewportSize({ width, height });
        await page.waitForTimeout(350); // Let the dock's responsive measurements settle after resizing.
        assert.ok(await dot.evaluate(el => {
            const rect = el.getBoundingClientRect();
            const face = el.closest('button').querySelector('.catan-action-face').getBoundingClientRect();
            const style = getComputedStyle(el);
            return Math.abs(rect.top - face.top) <= 2 && Math.abs(rect.right - face.right) <= 2
                && rect.width === 10 && rect.height === 10 && style.borderTopWidth === '0px'
                && style.boxShadow === 'none' && style.backgroundColor === 'rgb(220, 38, 38)';
        }), 'trade notification follows the visible card corner, independently of its grid cell width');
        if (width === 1280) await page.screenshot({ path: join(tmpdir(), 'catan-trade-red-dot-1280x900.png') });
    }
    await page.setViewportSize({ width: 320, height: 568 });
    await page.waitForTimeout(350);
    await page.screenshot({ path: join(tmpdir(), 'catan-trade-red-dot-320x568.png') });
    await page.goto(`${baseUrl}/dev/catan/waiting-discard?locale=zh-CN&mode=live&seat=0`);
    await fits('等待中');
    assert.ok(await turn.isDisabled());
    await page.screenshot({ path: join(tmpdir(), 'catan-waiting-discard-320x568.png') });
    await page.locator('[data-catan-robber-reminder]:visible').first().waitFor({ timeout: 35000 });
    assert.equal(await page.locator('.catan-discard-modal').count(), 0, 'server completes opponents discards before your robber move');
    await page.goto(`${baseUrl}/dev/catan/resource-shortage?locale=zh-CN&mode=live&seat=0`);
    const gold = page.locator('.catan-resource-picker');
    await gold.getByRole('button', { name: '暂时关闭', exact: true }).click();
    await fits('金矿');
    await page.keyboard.press('e');
    await fits('金矿');
    await turn.click();
    await gold.getByRole('button', { name: '羊毛', exact: true }).click();
    await gold.getByText('已领取 1 张 · 待领取 1 张 · 每次点击领取 1 张', { exact: true }).waitFor();
    await gold.getByRole('button', { name: '羊毛', exact: true }).click();
    await gold.waitFor({ state: 'hidden' });
    await fits('结束回合');
    assert.ok(await turn.isEnabled(), 'gold completion restores end turn');
    assert.ok(await page.locator('.catan-owned-dev-card').first().getAttribute('aria-disabled') !== 'true', 'gold completion restores development cards');
    assert.deepEqual(errors, []);
    console.log('Turn-slot reopens, narrow text, plain trade dot, dedicated waiting scenario timeout, and live gold recovery passed.');
} finally {
    await browser.close();
}
