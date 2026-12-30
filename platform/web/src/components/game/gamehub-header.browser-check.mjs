import assert from 'node:assert/strict';
import { chromium } from 'playwright';

const base = process.env.NO_THANKS_DEV_URL || 'http://localhost:5173';
const browser = await chromium.launch({ channel: 'msedge', headless: true });
const page = await browser.newPage({ locale: 'zh-CN' });
const scenarios = ['for-sale/opening-bid', 'no-thanks/layout-7', 'catan/mid-game', 'battle-line/dense-battlefield', 'marrakech/opening', 'treasure-hunt/opening', 'high-society/opening'];
const errors = [];
page.on('pageerror', error => errors.push(error.message));
try {
    for (const [width, height] of [[1280, 900], [1440, 900]]) {
        await page.setViewportSize({ width, height });
        for (const scenario of scenarios) {
            for (const theme of scenario.startsWith('no-thanks/') ? ['light', 'dark'] : ['default']) {
                await page.goto(`${base}/dev/${scenario}?mode=view&seat=0`);
                if (theme !== 'default') {
                    await page.goto(`${base}/dev/${scenario}?mode=view&seat=0`);
                    // The theme toggle now lives in the settings dialog; set the stored preference and reload.
                    await page.evaluate(theme => localStorage.setItem('onlinegames.theme', theme), theme);
                    await page.reload();
                    await page.waitForFunction(theme => document.documentElement.classList.contains('dark') === (theme === 'dark'), theme);
                }
                const expand = page.getByRole('button', { name: '展开游戏中心', exact: true });
                await page.locator('.gl-hub').filter({ visible: true }).waitFor();
                if (await expand.count()) await expand.click();
                const header = page.locator('.gl-hub .gl-bar').filter({ visible: true });
                for (const label of ['收起游戏中心', '切换到聊天', '切换到规则']) {
                    const button = header.getByRole('button', { name: label, exact: true });
                    await button.waitFor();
                    await header.evaluate(element => Promise.all(element.closest('.gl-hub').getAnimations({ subtree: true }).filter(animation => animation.effect.getTiming().iterations !== Infinity).map(animation => animation.finished.catch(() => {}))));
                    const box = await button.boundingBox();
                    const icon = await button.locator('svg').boundingBox();
                    assert.equal(Math.round(box.width), 44, `${scenario} ${label} shared width`);
                    assert.equal(Math.round(box.height), 44, `${scenario} ${label} shared height`);
                    assert.ok(Math.abs(box.x + box.width / 2 - icon.x - icon.width / 2) < 1, `${scenario} ${label} icon centered horizontally`);
                    assert.ok(Math.abs(box.y + box.height / 2 - icon.y - icon.height / 2) < 1, `${scenario} ${label} icon centered vertically`);
                    await button.click();
                    if (label === '收起游戏中心') await expand.click();
                }
                const headerBox = await header.boundingBox();
                const ruleBox = await header.getByRole('button', { name: '切换到规则', exact: true }).boundingBox();
                assert.ok(ruleBox.x + ruleBox.width <= headerBox.x + headerBox.width, `${scenario} header fits`);
            }
        }
    }
    assert.deepEqual(errors, []);
    console.log('Shared GameHub: seven games, two desktop widths, No Thanks light/dark, centered 44px controls and tab switching passed.');
} finally {
    await browser.close();
}
