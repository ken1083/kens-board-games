import assert from 'node:assert/strict';
import { chromium } from 'playwright';
import { join } from 'node:path';
import { tmpdir } from 'node:os';

const base = process.env.TREASURE_HUNT_DEV_URL || 'http://localhost:5174';
const browser = await chromium.launch({ channel: 'msedge', headless: true });
const page = await browser.newPage();
const errors = [];
page.on('pageerror', error => errors.push(error.message));
try {
    for (const scenario of ['opening', 'playing']) {
        for (const [width, height] of [[320, 568], [568, 320], [1440, 900]]) {
            for (const seat of ['0', '1', 'spectator']) {
                await page.setViewportSize({ width, height });
                await page.goto(`${base}/dev/treasure-hunt/${scenario}?mode=view&seat=${seat}&locale=zh-CN`);
                const more = page.locator('button[aria-label="更多操作"]:visible');
                await more.waitFor();
                assert.equal(await page.getByText('HOST', { exact: true }).count(), 0, 'host badges leave the game page');
                const hasYou = seat !== 'spectator' && (scenario === 'playing' || width < 1280);
                const badges = page.locator('[data-treasure-you]:visible');
                assert.equal(await badges.count(), Number(hasYou), 'localized self identity remains');
                if (hasYou) assert.equal(await badges.innerText(), '你');
                if (scenario === 'playing' && seat === '0' && width !== 568) {
                    await page.screenshot({ path: join(tmpdir(), `treasure-hunt-host-${width}.png`) });
                }
                await more.click();
                const menu = page.locator('#game-more-menu');
                for (const name of ['重开一局', '终止游戏']) {
                    assert.equal(await menu.getByRole('button', { name, exact: true }).count(), Number(seat === '0'), 'host management entry retains its permission');
                }
                await menu.getByRole('button', { name: /^成员/ }).click();
                const panel = page.locator('.game-members-panel');
                await panel.waitFor();
                assert.equal(await panel.locator('.game-member-tag.is-host').count(), 1, 'panel still identifies the host');
                assert.equal(await panel.locator('.game-member-tag.is-host').evaluate(el => el.closest('.game-member-row').querySelector('.game-member-name').textContent), 'You');
                assert.equal(await panel.locator('.game-member-name').count(), seat === 'spectator' ? 3 : 2);
                await page.keyboard.press('Escape');
                await panel.waitFor({ state: 'hidden' });
                console.log(`PASS ${scenario} ${width}x${height} seat=${seat}`);
            }
        }
    }
    assert.deepEqual(errors, []);
} finally { await browser.close(); }
