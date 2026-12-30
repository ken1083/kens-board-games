import assert from 'node:assert/strict';
import { chromium } from 'playwright';

const base = process.env.NO_THANKS_DEV_URL || 'http://localhost:5173';
const sizes = [
    [300,650],[320,568],[360,640],[390,844],[430,932],
    [480,320],[568,320],[667,375],[844,390],[932,430],
    [600,900],[700,1000],[768,1024],[820,1180],[1024,1366],
    [700,500],[800,600],[896,600],[900,600],[1024,768],[1180,820],
    [900,900],[1000,900],[1001,900],[1024,900],[1100,900],[1200,900],
    [1279,900],[1280,900],[1281,900],[1280,1024],[1366,900],
    [1440,900],[1440,960],[1920,1080],[2560,1440],
    [1280,1600],[1920,2160],[1024,1024],[1000,1001],[1001,1000],
    [1440,500],[1600,400],[320,320],[389,900],[391,900],
    [599,900],[601,900],[960,540],[1600,280],
    [1000,750],[1001,750],[1002,750],[1002,618],
];
for (const [width, height] of [...sizes]) if (!sizes.some(([w, h]) => w === height && h === width)) sizes.push([height, width]);
const jobs = sizes.flatMap(([width, height]) => [3,4,5,6,7].map(count => ({ width, height, scenario: `layout-${count}`, seat: 0 })));
jobs.push(...sizes.filter(([width]) => width >= 1280).flatMap(([width, height]) => [3,7].map(count => ({ width, height, scenario: `layout-${count}`, seat: 0, collapsed: true }))));
jobs.push(...[[320,568],[390,844],[568,320],[844,390],[768,1024],[1024,768],[1100,900],[1280,900],[1440,900],[1920,1080]].flatMap(([width, height]) => ['fresh','layout-many-runs','layout-7-long','layout-long-hand','no-chips','tied-game-over'].map(scenario => ({ width, height, scenario, seat: 'spectator' }))));
const browser = await chromium.launch({ channel: 'msedge', headless: true });
const errors = [], results = [];
let index = 0;
try {
    await Promise.all(Array.from({ length: 3 }, async () => {
        const page = await browser.newPage();
        page.on('pageerror', error => errors.push(error.message));
        while (index < jobs.length) {
            const job = jobs[index++];
            const label = `${job.scenario}/${job.seat} ${job.width}×${job.height}${job.collapsed ? ' collapsed' : ''}`;
            await page.setViewportSize({ width: job.width, height: job.height });
            await page.goto(`${base}/dev/no-thanks/${job.scenario}?mode=view&seat=${job.seat}&locale=zh-CN`);
            // A blank dev-page load occasionally stalls during a long browser batch.
            if (!await page.locator('.nt-shell').waitFor({ timeout: 10000 }).then(() => true, () => false)) {
                await page.reload();
                await page.locator('.nt-shell').waitFor();
            }
            if (job.scenario === 'tied-game-over') await page.getByRole('button', { name: '关闭排名', exact: true }).click();
            if (job.collapsed) await page.getByRole('button', { name: '收起游戏中心', exact: true }).click();
            await page.waitForTimeout(job.collapsed ? 350 : 80);
            const geometry = await page.evaluate(() => {
                const box = selector => {
                    const rect = document.querySelector(selector)?.getBoundingClientRect();
                    return rect ? { x: rect.x, y: rect.y, width: rect.width, height: rect.height } : null;
                };
                const shell = document.querySelector('.nt-shell');
                return {
                    mode: shell.dataset.ntLayout, fits: shell.dataset.ntStackFits === 'true',
                    playersAndDockFits: shell.dataset.ntPlayersAndDockFits === 'true',
                    navHeight: document.querySelector('.nt-main > .gl-bar')?.offsetHeight || (innerWidth >= 1280 ? 80 : 64),
                    spacing: shell.dataset.ntSpacing, width: document.querySelector('.nt-main').clientWidth,
                    pageWidth: document.documentElement.scrollWidth, pageHeight: document.documentElement.scrollHeight,
                    footer: box('.nt-controls') || box('.nt-dock'), rail: box('.nt-rail'), last: box('.nt-seat:last-child'),
                    stage: box('.nt-stage'), grid: box('.nt-grid'), public: box('.nt-public'),
                    card: box('#nt-center-card'), deck: box('#nt-deck'),
                    nameSize: parseFloat(getComputedStyle(document.querySelector('.nt-who')).fontSize),
                    handWidth: document.querySelector('.nt-handrow svg')?.getBoundingClientRect().width,
                    ids: [...document.querySelectorAll('[id^="nt-hand-"]')].map(element => element.id),
                    count: window.__dev.getState().players.length,
                };
            });
            assert.ok(geometry.pageWidth <= job.width + 1, `${label}: no whole-page horizontal overflow`);
            assert.deepEqual(geometry.ids, Array.from({ length: geometry.count }, (_, i) => `nt-hand-${i}`), `${label}: unique hand targets in fixed seat order`);
            assert.ok(geometry.footer.y >= 0 && geometry.footer.y + geometry.footer.height <= job.height + 1, `${label}: actions/status initially reachable`);
            assert.ok(Math.abs(geometry.card.width - geometry.deck.width) < 1, `${label}: equal public cards`);
            for (const button of await page.locator('.nt-btn, .nt-results-trigger').all()) assert.ok((await button.boundingBox()).height >= 44, `${label}: action touch height`);
            if (geometry.mode === 'stack') {
                assert.equal(geometry.nameSize, geometry.width > 1000 ? 18 : geometry.width >= 600 ? 16 : 14, `${label}: name tier follows game width`);
                if (geometry.handWidth) assert.equal(Math.round(geometry.handWidth), geometry.width > 1000 ? 56 : geometry.width >= 600 ? 48 : 40, `${label}: collected cards do not shrink with spacing`);
                if (geometry.fits) {
                    assert.ok(geometry.pageHeight <= job.height + 1, `${label}: fitting stack must fit the actual page (${geometry.pageHeight})`);
                    assert.ok(geometry.last.y + geometry.last.height <= geometry.footer.y + 1, `${label}: last seat clear of controls`);
                }
                await page.evaluate(() => window.scrollTo(0, document.documentElement.scrollHeight));
                const last = await page.locator('.nt-seat').last().boundingBox();
                const footer = await page.locator('.nt-controls, .nt-dock').boundingBox();
                assert.ok(last.y >= 0 && last.y + last.height <= footer.y + 1, `${label}: last seat reachable above footer`);
                if (geometry.playersAndDockFits) {
                    const first = await page.locator('.nt-seat').first().boundingBox();
                    assert.ok(first.y >= geometry.navHeight - 1, `${label}: all players fit above controls after public-area scrolling`);
                }
            } else {
                assert.ok(geometry.rail.x + geometry.rail.width <= geometry.public.x + 1, `${label}: split columns do not overlap`);
                assert.ok(geometry.grid.y >= geometry.stage.y - 1 && geometry.grid.y + geometry.grid.height <= geometry.stage.y + geometry.stage.height + 1, `${label}: entire public grid visible`);
                assert.ok(geometry.footer.y - geometry.stage.y - geometry.stage.height <= 24, `${label}: actions directly below public cards`);
                await page.locator('.nt-rail').evaluate(element => { element.scrollTop = element.scrollHeight; });
                const last = await page.locator('.nt-seat').last().boundingBox();
                assert.ok(last.y >= geometry.rail.y - 1 && last.y + last.height <= geometry.rail.y + geometry.rail.height + 1, `${label}: last side seat reachable`);
            }
            if (job.seat === 'spectator') {
                assert.equal(await page.locator('.nt-btn').count(), 0, `${label}: no spectator actions`);
                assert.equal((await page.locator('.nt-spectator').innerText()).trim(), '你正在观战');
            }
            results.push({ ...job, mode: geometry.mode, spacing: geometry.spacing, fits: geometry.fits });
        }
        await page.close();
    }));
    for (const width of [1000,1001,1024,1100,1200,1279,1280,1281,1440]) assert.equal(results.find(row => row.width === width && row.height === 900 && row.scenario === 'layout-3' && !row.collapsed).mode, 'stack', `900px-height three-player width sweep: ${width}`);
    assert.equal(results.find(row => row.width === 1440 && row.height === 900 && row.scenario === 'layout-4').spacing, 'normal');
    for (const width of [1000,1001,1002]) assert.equal(results.find(row => row.width === width && row.height === 750 && row.scenario === 'layout-4').mode, 'stack', `four-player 750px-height width boundary: ${width}`);
    assert.equal(results.find(row => row.width === 1600 && row.height === 280 && row.scenario === 'layout-3').mode, 'stack');
    for (const width of [1100, 1440]) {
        const keyboardPage = await browser.newPage({ viewport: { width, height: 900 } });
        keyboardPage.on('pageerror', error => errors.push(error.message));
        await keyboardPage.goto(`${base}/dev/no-thanks/layout-3?mode=view&seat=0&locale=zh-CN`);
        await keyboardPage.locator('.nt-shell[data-nt-layout="stack"]').waitFor();
        if (width < 1280) await keyboardPage.getByRole('button', { name: '打开聊天和规则', exact: true }).click();
        const input = keyboardPage.getByPlaceholder('输入消息…').filter({ visible: true });
        await input.fill('保留输入中的布局');
        for (const height of [850, 800, 750, 700, 650, 500, 400]) {
            await keyboardPage.setViewportSize({ width, height });
            await keyboardPage.waitForTimeout(100);
            assert.equal(await keyboardPage.locator('.nt-shell').getAttribute('data-nt-layout'), 'stack', 'gradual same-width height changes preserve the pre-edit layout at every chrome tier');
        }
        assert.equal(await input.inputValue(), '保留输入中的布局', 'height change preserves the chat draft');
        await input.evaluate(element => element.blur());
        await keyboardPage.locator('.nt-shell[data-nt-layout="split"]').waitFor();
        await keyboardPage.close();
    }
    assert.deepEqual(errors, []);
    console.log(`No Thanks unified viewport policy: ${sizes.length} dimensions / ${results.length} scenario combinations passed.`);
} finally {
    await browser.close();
}
