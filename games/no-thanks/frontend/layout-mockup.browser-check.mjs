import assert from 'node:assert/strict';
import { chromium } from 'playwright';
import { GAME_REGISTRY } from '../../../shared/game-registry.js';

const base = process.env.NO_THANKS_DEV_URL || 'http://localhost:5173';
const gameName = GAME_REGISTRY.find(game => game.id === 'no-thanks').name_ch;
const browser = await chromium.launch({ channel: 'msedge', headless: true });
let cases = 0;
try {
    let page = await browser.newPage();
    const errors = [];
    page.on('pageerror', error => errors.push(error.message));
    const open = async (layout, count, width, extra = '') => {
        await page.close();
        page = await browser.newPage({ viewport: { width, height: width === 390 ? 844 : 900 } });
        page.on('pageerror', error => errors.push(error.message));
        await page.goto(`${base}/dev-ui/no-thanks/layouts?canvas=1&layout=${layout}&players=${count}${extra}`);
        await page.locator('.ntm-dock').waitFor().catch(async error => {
            console.error({ url: page.url(), errors, body: await page.locator('body').innerText() });
            throw error;
        });
        assert.equal(await page.evaluate(() => document.documentElement.scrollWidth), width, `${layout}/${count}/${width} overflow`);
        cases++;
    };
    for (const layout of process.argv.includes('--lab-only') ? [] : ['A', 'B']) {
        for (const count of [3, 4, 5, 6, 7]) {
            for (const width of [390, 1440]) {
                for (const role of ['player', 'spectator']) {
                    await open(layout, count, width, `&role=${role}`);
                    assert.equal(await page.locator('[data-mock-seat]').count(), count - (role === 'player' ? 1 : 0));
                    assert.equal(await page.locator('.ntm-actions button').count(), role === 'player' ? 2 : 0);
                    if (role === 'spectator') {
                        assert.equal(await page.getByText('You are spectating', { exact: true }).count(), 1);
                        assert.equal(await page.locator('.ntm-own-hand').count(), 0);
                        assert.equal(await page.locator('.ntm-seat-meta').filter({ hasText: '?' }).count(), count);
                    }
                }
            }
        }
        for (const width of [390, 768, 1024, 1440]) {
            await open(layout, 7, width, '&names=long&state=waiting&info=public');
            assert.equal(await page.locator('.ntm-actions button:disabled').count(), 2);
            const name = await page.locator('.ntm-name').first().getAttribute('title');
            assert.equal(name, 'MiraTheVeryPatientBoardGamePlayer');
            await open(layout, 7, width, '&state=no-chips');
            assert.equal(await page.getByRole('button', { name: /不了，谢谢/ }).isDisabled(), true);
            assert.equal(await page.getByRole('button', { name: /拿走 14/ }).isEnabled(), true);
            for (const role of ['player', 'spectator']) {
                await open(layout, 7, width, `&state=game-over&role=${role}&names=long`);
                await page.getByRole('dialog', { name: '本局排名' }).waitFor();
                assert.equal(await page.locator('.ntm-result-row.is-winner').count(), 2);
                await page.getByRole('button', { name: '关闭排名', exact: true }).click();
                await page.getByRole('button', { name: '查看本局排名', exact: true }).click();
                await page.getByRole('dialog', { name: '本局排名' }).waitFor();
                await page.keyboard.press('Escape');
                assert.equal(await page.getByRole('dialog', { name: '本局排名' }).count(), 0);
            }
        }
        await open(layout, 7, 1440, '&info=public');
        const before = await page.locator('.ntm-own-meta strong').textContent();
        await page.getByRole('button', { name: /拿走 14/ }).click();
        assert.equal(await page.locator('.ntm-own-meta strong').textContent(), String(Number(before) + 4));
        assert.match(await page.locator('.ntm-own-hand').getAttribute('aria-label'), /14/);
        await page.getByRole('button', { name: '更多操作', exact: true }).click();
        await page.getByRole('button', { name: '成员 · 8', exact: true }).click();
        await page.getByRole('dialog', { name: gameName, exact: true }).waitFor();
        assert.equal(await page.locator('.game-member-row').count(), 8);
        await page.getByRole('button', { name: '关闭房间面板' }).click();
        await open(layout, 5, 390);
        await page.getByRole('button', { name: '打开聊天和规则', exact: true }).click();
        await page.getByRole('button', { name: '规则', exact: true }).click();
        await page.getByRole('link', { name: /AMIGO 2024/ }).waitFor({ state: 'visible' });
        await page.keyboard.press('Escape');
        assert.equal(await page.getByRole('dialog', { name: '聊天和规则' }).count(), 0);
    }
    console.log(`${cases} responsive canvas cases passed.`);
    await page.setViewportSize({ width: 1200, height: 1000 });
    await page.goto(`${base}/dev-ui/no-thanks/layouts`);
    await page.locator('iframe').waitFor();
    await page.getByRole('button', { name: 'B · 上方玩家', exact: true }).click();
    await page.getByLabel('人数', { exact: true }).selectOption('7');
    await page.getByLabel('屏幕', { exact: true }).selectOption('phone');
    await page.getByLabel('视角', { exact: true }).selectOption('spectator');
    const frame = page.frameLocator('iframe');
    await frame.getByText('You are spectating', { exact: true }).waitFor();
    assert.equal(await frame.locator('[data-mock-seat]').count(), 7);
    assert.equal(await page.locator('iframe').getAttribute('width'), '390');
    assert.equal(await frame.locator('.ntm-canvas').getAttribute('data-layout'), 'B');
    assert.deepEqual(errors, []);
    console.log(`No Thanks layout mockups: ${cases} canvas cases + interactive lab controls passed.`);
} finally {
    await browser.close();
}
