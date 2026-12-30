import assert from 'node:assert/strict';
import { chromium } from 'playwright';

const base = process.env.GAME_DEV_URL || 'http://127.0.0.1:5191';
const browser = await chromium.launch({ channel: 'msedge', headless: true });
const page = await browser.newPage({ locale: 'zh-CN' });
const errors = [];
page.on('pageerror', error => errors.push(error.message));
try {
    for (const [game, scenario] of [['treasure-hunt', 'opening'], ['marrakech', 'opening'],
        ['battle-line', 'dense-battlefield'], ['catan', 'mid-game'], ['no-thanks', 'fresh'],
        ['high-society', 'opening'], ['for-sale', 'buying-turn']]) {
        for (const [width, height] of [[1440, 900], [1440, 700], [1920, 1080]]) {
            await page.setViewportSize({ width, height });
            await page.goto(`${base}/dev/${game}/${scenario}?mode=view&seat=0`);
            const hub = page.locator('.gl-hub');
            await hub.waitFor();
            // Grow the existing shell to exercise overflow even in short fixtures.
            await hub.evaluate(element => { element.closest('[data-chrome]').style.minHeight = `${innerHeight + 400}px`; });
            await page.waitForFunction(() => document.querySelector('.gl-hub').closest('[data-chrome]').getBoundingClientRect().height >= innerHeight + 399);
            for (const expanded of [false, true]) {
                const toggle = hub.getByRole('button', { name: expanded ? '展开游戏中心' : '收起游戏中心', exact: true });
                if (await toggle.count()) await toggle.click();
                for (const y of [0, 150, 400]) {
                    await page.evaluate(async offset => {
                        scrollTo({ top: offset, behavior: 'instant' });
                        await new Promise(requestAnimationFrame);
                    }, y);
                    if (y) assert.ok(await page.evaluate(offset => scrollY >= offset - 1, y), 'fixture exercises document scrolling');
                    const box = await hub.boundingBox();
                    assert.ok(Math.abs(box.y) <= 1 && Math.abs(box.height - height) <= 1,
                        JSON.stringify({ game, width, height, expanded, y, box }));
                    assert.ok(box.x >= 0 && box.x + box.width <= width + 1, 'Hub stays inside viewport');
                }
                if (expanded) {
                    await hub.getByRole('button', { name: '切换到规则', exact: true }).click();
                    await page.waitForFunction(() => document.querySelector('.gl-hub .rp-root'));
                    assert.ok(await hub.locator('.rp-root').evaluate(element => {
                        const box = element.getBoundingClientRect();
                        return box.top >= 0 && box.bottom <= innerHeight + 1;
                    }), 'rules remain bounded by the rail');
                    if (width === 1440 && height === 900) await page.screenshot({ path: `.browser-check/${game}-hub-scrolled.png` });
                }
            }
            console.log(`PASS ${game} shared Hub viewport: ${width}x${height}`);
        }
        for (const [width, height] of [[390, 844], [568, 320]]) {
            await page.setViewportSize({ width, height });
            await page.goto(`${base}/dev/${game}/${scenario}?mode=view&seat=0`);
            await page.locator('.gl-hub').waitFor({ state: 'attached' });
            assert.equal(await page.locator('.gl-hub').isVisible(), false, 'mobile uses its modal');
        }
    }
    assert.deepEqual(errors, []);
} finally { await browser.close(); }
