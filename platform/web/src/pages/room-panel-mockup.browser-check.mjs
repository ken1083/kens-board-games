import assert from 'node:assert/strict';
import { chromium } from 'playwright';
import { tmpdir } from 'node:os';
import { join } from 'node:path';

const base = process.env.ROOM_PANEL_DEV_URL || 'http://localhost:5174';
const browser = await chromium.launch({ channel: 'msedge', headless: true });
const context = await browser.newContext({ permissions: ['clipboard-read', 'clipboard-write'] });
const page = await context.newPage();
const errors = [];
page.on('pageerror', error => errors.push(error.message));
const panel = page.locator('.game-members-panel');
const body = page.getByRole('tabpanel');
async function open(game, palette = 'game', extra = '') {
    await page.goto(`${base}/dev-ui/shared/room-panel?canvas=1&game=${game}&palette=${palette}&density=full${extra}`);
    await panel.waitFor();
}
async function geometry() {
    return panel.evaluate(el => {
        const r = el.getBoundingClientRect();
        return { x: r.x, y: r.y, width: r.width, height: r.height, horizontalOverflow: el.scrollWidth > el.clientWidth + 1 };
    });
}
try {
    for (const game of ['no-thanks', 'catan', 'for-sale', 'battle-line', 'marrakech', 'treasure-hunt', 'high-society']) {
        const labels = ['成员', '设置', ...(['catan', 'for-sale', 'battle-line'].includes(game) ? ['快捷键'] : [])];
        for (const [width, height] of [[300, 650], [320, 568], [390, 844], [568, 320], [768, 1024], [1440, 900]]) {
            await page.setViewportSize({ width, height }); await open(game);
            assert.deepEqual(await panel.getByRole('tab').allTextContents(), labels);
            assert.equal(await panel.locator('.game-member-row').count(), 20);
            assert.equal(await panel.locator('.game-member-name').filter({ hasText: /^WWWWWWWWWWWWWWW$/ }).count(), 1);
            assert.ok(await panel.locator('.game-members-drag-handle').evaluate(el => el.scrollWidth <= el.clientWidth + 1), 'Chinese title fits');
            const initial = await geometry();
            assert.equal(initial.width, Math.min(560, width - 32));
            assert.equal(initial.height, Math.min(640, height - 32));
            assert.ok(initial.x >= 16 && initial.y >= 16 && !initial.horizontalOverflow);
            for (const label of labels) {
                await panel.getByRole('tab', { name: label, exact: true }).click();
                assert.deepEqual(await geometry(), initial, `${game} ${width}: tabs do not move or resize shell`);
                assert.ok(await body.evaluate(el => el.scrollWidth <= el.clientWidth + 1), 'body fits horizontally');
                assert.ok(await body.evaluate(el => el.clientHeight >= 120), 'short viewport retains usable body');
                if (label === '设置') {
                    assert.equal(await panel.locator('.game-room-settings details[open]').count(), 0, 'details start closed');
                    const row = panel.locator('[data-setting="players"]');
                    assert.equal(await row.locator('dt strong').textContent(), '玩家人数');
                    assert.ok((await row.locator('dt p').textContent()).includes('观众不计入'));
                    assert.deepEqual(await row.locator('dt p').evaluate(el => {
                        const style = getComputedStyle(el);
                        return [style.textAlign, style.textAlignLast];
                    }), ['justify', 'start'], 'description aligns both edges except the last line');
                    const title = await row.locator('dt strong').boundingBox(), value = await row.locator('dd').boundingBox();
                    assert.ok(value.x >= title.x + title.width, 'setting value stays to the right of title/description');
                    assert.equal(await panel.locator('.game-room-settings input, .game-room-settings select').count(), 0, 'in-game settings stay read-only');
                    if (!['catan', 'no-thanks'].includes(game)) assert.equal(await panel.locator('.game-room-settings > div').count(), game === 'battle-line' ? 2 : 1, 'no unrelated game variants');
                }
            }
            const tab = panel.getByRole('tab', { name: labels[0], exact: true });
            await tab.focus(); await page.keyboard.press('End');
            assert.equal(await panel.locator('[aria-selected="true"]').textContent(), labels.at(-1));
            await page.keyboard.press('ArrowRight');
            assert.equal(await panel.locator('[aria-selected="true"]').textContent(), labels[0]);
            await body.evaluate(el => { el.scrollTop = 220; });
            const position = await body.evaluate(el => el.scrollTop);
            if (labels.length > 1) {
                await panel.getByRole('tab', { name: labels[1], exact: true }).click();
                await tab.click(); assert.equal(await body.evaluate(el => el.scrollTop), position, 'member reading position survives tab switch');
            }
            console.log(`PASS ${game} ${width}x${height}`);
        }
    }
    for (const game of ['catan', 'no-thanks']) {
        for (const [width, height] of [[320, 568], [390, 844], [568, 320], [1440, 900]]) {
            await page.setViewportSize({ width, height }); await open(game);
            await panel.getByRole('tab', { name: '房间设置', exact: true }).click();
            const initial = await geometry();
            const firstRow = panel.locator(`[data-setting="${game === 'catan' ? 'map' : 'hiddenTokens'}"]`);
            const secondRow = panel.locator(`[data-setting="${game === 'catan' ? 'balancedDice' : 'cardScoreVisibility'}"]`);
            const first = firstRow.locator('details'), second = secondRow.locator('details');
            const firstSummary = first.locator('summary'), secondSummary = second.locator('summary');
            const valueBefore = await firstRow.locator('dd').boundingBox();
            assert.ok((await firstSummary.boundingBox()).height >= 44, 'summary has a 44px target');
            assert.equal(await firstSummary.textContent(), game === 'catan' ? '地图' : '隐藏筹码');
            assert.equal(await firstRow.locator('dt > strong').count(), 0, 'title is the disclosure entry');
            assert.ok(await firstRow.locator('dd').evaluate(el => !el.closest('details')), 'value is independent of disclosure');
            assert.equal(await first.locator('p').isVisible(), false);
            await firstSummary.click(); await secondSummary.click();
            assert.equal(await first.evaluate(el => el.open), true);
            assert.equal(await second.evaluate(el => el.open), true, 'rows open independently');
            assert.equal(await first.locator('p').isVisible(), true);
            assert.equal(await first.locator('p').evaluate(el => getComputedStyle(el).textAlign), 'justify');
            assert.deepEqual(await geometry(), initial, 'expansion keeps shell fixed');
            const valueAfter = await firstRow.locator('dd').boundingBox();
            assert.equal(valueAfter.x, valueBefore.x); assert.equal(valueAfter.width, valueBefore.width);
            const help = await first.locator('p').boundingBox(), rowBox = await firstRow.boundingBox();
            assert.ok(Math.abs(help.width - rowBox.width) <= 1, 'expanded help uses the full row');
            assert.ok(help.y >= valueAfter.y + valueAfter.height, 'help is below the entire title/value row');
            await firstRow.locator('dd span').click();
            assert.equal(await first.evaluate(el => el.open), true, 'value chip does not toggle help');
            assert.ok(await body.evaluate(el => el.scrollWidth <= el.clientWidth + 1), 'expanded descriptions fit width');
            await panel.getByRole('tab', { name: '成员', exact: true }).click();
            assert.equal(await firstSummary.isVisible(), false);
            await body.focus(); await page.keyboard.press('Tab');
            assert.equal(await panel.getByRole('button', { name: '复制房间号 K7M4' }).evaluate(el => el === document.activeElement), true, 'hidden summaries do not trap focus');
            await panel.getByRole('tab', { name: '房间设置', exact: true }).click();
            assert.equal(await first.evaluate(el => el.open), true);
            assert.equal(await second.evaluate(el => el.open), true, 'tab switch retains open state');
            await secondSummary.focus(); await page.keyboard.press('Enter');
            assert.equal(await second.evaluate(el => el.open), false);
            await page.keyboard.press('Space');
            assert.equal(await second.evaluate(el => el.open), true, 'native keyboard toggles summary');
            if (width === 390) {
                await body.evaluate(el => { el.scrollTop = 0; });
                const screenshot = join(tmpdir(), `room-panel-mockup-${game}-justified-description.png`);
                await page.screenshot({ path: screenshot }); console.log(`SCREENSHOT ${screenshot}`);
            }
            console.log(`PASS disclosures ${game} ${width}x${height}`);
        }
    }
    await page.setViewportSize({ width: 390, height: 844 });
    for (const [game, palette, tab] of [['no-thanks', 'game', '成员'], ['no-thanks', 'game', '设置'], ['catan', 'game', '设置'], ['catan', 'game', '快捷键'], ['for-sale', 'dark', '快捷键'], ['battle-line', 'game', '成员'], ['no-thanks', 'petrol', '设置']]) {
        await open(game, palette); await panel.getByRole('tab', { name: tab, exact: true }).click();
        const screenshot = join(tmpdir(), `room-panel-mockup-${game}-${palette}-${tab === '设置' ? 'settings' : tab === '快捷键' ? 'keys' : 'members'}.png`);
        await page.screenshot({ path: screenshot }); console.log(`SCREENSHOT ${screenshot}`);
        assert.ok(await panel.evaluate(el => getComputedStyle(el).backgroundColor !== 'rgba(0, 0, 0, 0)'), 'opaque themed surface');
    }
    await open('catan', 'light');
    const centered = await geometry();
    const handle = await panel.locator('.game-members-drag-handle').boundingBox();
    await page.mouse.move(handle.x + 20, handle.y + 20); await page.mouse.down();
    await page.mouse.move(handle.x + 20, handle.y + 70, { steps: 5 }); await page.mouse.up();
    const dragged = await geometry();
    assert.ok(dragged.y > centered.y, 'header is draggable');
    await panel.getByRole('tab', { name: '快捷键', exact: true }).click();
    assert.deepEqual(await geometry(), dragged, 'dragged shell stays in place across tabs');
    await panel.getByRole('button', { name: '复制房间号 K7M4' }).click();
    await page.getByRole('status').filter({ hasText: '已复制' }).waitFor();
    assert.deepEqual(await geometry(), dragged, 'copy feedback does not resize shell');
    assert.equal(await page.evaluate(() => navigator.clipboard.readText()), 'K7M4');
    await page.evaluate(() => {
        Object.defineProperty(navigator, 'clipboard', { configurable: true, value: { writeText: async () => { throw new Error('denied'); } } });
        document.execCommand = () => false;
    });
    await panel.getByRole('button', { name: '复制房间号 K7M4' }).click();
    await page.getByRole('status').filter({ hasText: '复制失败，请手动复制 K7M4' }).waitFor();
    assert.deepEqual(await geometry(), dragged, 'copy failure does not resize shell');
    await body.focus(); await page.keyboard.press('Tab');
    assert.equal(await page.getByRole('button', { name: '复制房间号 K7M4' }).evaluate(el => el === document.activeElement), true);
    await page.keyboard.press('Shift+Tab');
    assert.equal(await body.evaluate(el => el === document.activeElement), true);
    await page.keyboard.press('Escape'); await panel.waitFor({ state: 'hidden' });
    await page.getByRole('button', { name: '更多 · 房间' }).click(); await panel.waitFor();
    await page.keyboard.press('Escape'); await panel.waitFor({ state: 'hidden' });
    assert.equal(await page.getByRole('button', { name: '更多 · 房间' }).evaluate(el => el === document.activeElement), true);
    await page.getByRole('button', { name: '更多 · 房间' }).click();
    await page.mouse.click(2, 2); await panel.waitFor({ state: 'hidden' });
    for (const density of ['empty', 'loading']) {
        await page.goto(`${base}/dev-ui/shared/room-panel?canvas=1&density=${density}`); await panel.waitFor();
        assert.ok((await body.textContent()).includes(density === 'empty' ? '暂无玩家' : '正在加载房间成员'));
    }
    await page.goto(`${base}/dev-ui/shared/room-panel`);
    const iframe = page.frameLocator('iframe'); await iframe.locator('.game-members-panel').waitFor();
    await page.getByRole('combobox', { name: '游戏', exact: true }).selectOption('catan');
    await iframe.getByRole('tab', { name: '快捷键', exact: true }).waitFor();
    await page.getByRole('combobox', { name: '视口', exact: true }).selectOption('landscape');
    assert.equal(await page.locator('iframe').getAttribute('style').then(style => style.includes('width: 568px')), true);
    assert.deepEqual(errors, []);
    console.log('PASS copy success/failure, focus, dismissal, content states and interactive workbench');
} finally { await browser.close(); }
