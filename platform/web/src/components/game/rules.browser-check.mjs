import assert from 'node:assert/strict';
import { chromium } from 'playwright';
import { mkdir, writeFile } from 'node:fs/promises';
import { join } from 'node:path';
import { tmpdir } from 'node:os';

const base = process.env.GAMEHUB_DEV_URL || 'http://localhost:5173';
const output = process.env.RULES_OUTPUT_DIR || join(tmpdir(), 'gamehub-rules');
await mkdir(output, { recursive: true });
const browser = await chromium.launch({ channel: 'msedge', headless: true });
let page;
const errors = [], results = [];
const scenarios = ['for-sale/opening-bid', 'no-thanks/fresh', 'catan/mid-game',
    'battle-line/dense-battlefield', 'marrakech/opening', 'treasure-hunt/opening', 'high-society/opening'];

async function switchHub(tab) {
    const desktop = page.getByRole('button', { name: `切换到${tab}`, exact: true });
    if (await desktop.isVisible()) await desktop.click();
    else await page.getByRole('button', { name: tab === '规则' ? '规则' : /^聊天/, exact: true }).click();
}
async function openRules() {
    await page.locator('.gl-hub').waitFor({ state: 'attached' });
    const expand = page.getByRole('button', { name: '展开游戏中心', exact: true });
    if (await expand.isVisible()) await expand.click();
    else if (!await page.locator('[data-chat-scroll]:visible').count()) await page.locator('[data-game-hub-trigger]:visible').click();
    await switchHub('规则');
    await page.locator('.rp-root:visible').waitFor();
}
async function checkSelectedCard(reader, index) {
    assert.equal(await reader.locator('.rr-section[data-selected="true"]').count(), 1, 'one rule card remains selected');
    const target = reader.locator('.rr-section').nth(index);
    assert.equal(await target.getAttribute('data-selected'), 'true', 'the chosen card remains selected');
    const outline = await target.evaluate(node => ({ width: getComputedStyle(node).outlineWidth, style: getComputedStyle(node).outlineStyle }));
    assert.equal(parseFloat(outline.width), 2, 'selected card retains its 2px outline');
    assert.equal(outline.style, 'solid', 'selected outline stays visible without focus');
}
async function checkCancellation(reader, inGame) {
    const directory = reader.locator('.rr-directory');
    if (await directory.getAttribute('open') !== null) await directory.locator('summary').click();
    const target = reader.locator('.rr-section[data-selected="true"]');
    const heading = target.locator('h2');
    const label = await heading.innerText();
    const cards = reader.locator('.rr-section');
    const index = await cards.evaluateAll(nodes => nodes.findIndex(node => node.dataset.selected === 'true'));
    if (await cards.count() > 1) {
        const next = cards.nth((index + 1) % await cards.count());
        await next.locator('h2').scrollIntoViewIfNeeded();
        const box = await next.locator('h2').boundingBox();
        await page.mouse.move(box.x + 10, box.y + 10);
        await page.mouse.down();
        try {
            assert.equal(await cards.evaluateAll(nodes => nodes.filter(node => getComputedStyle(node).outlineStyle === 'solid').length), 1,
                'pointer focus does not add a second card outline before selection changes');
        } finally {
            await page.mouse.up();
        }
        assert.equal(await next.getAttribute('data-selected'), 'true', 'click switches selection to the new card');
        assert.equal(await cards.evaluateAll(nodes => nodes.filter(node => getComputedStyle(node).outlineStyle === 'solid').length), 1,
            'the new and previous card outlines switch together');
        await cards.nth(index).locator('h2').click();
    }
    await heading.click();
    assert.equal(await reader.locator('[data-selected="true"]').count(), 0, 'clicking the selected card cancels selection');
    const card = reader.locator('.rr-section').filter({ has: page.getByRole('heading', { name: label, exact: true }) }).first();
    assert.equal(await card.evaluate(node => getComputedStyle(node).outlineStyle), 'none', 'cancel also removes the focus outline');
    await card.locator('h2').click();
    assert.equal(await card.getAttribute('data-selected'), 'true', 'clicking an unselected card selects it');
    await directory.locator('summary').click();
    await directory.locator(`button[aria-controls="${await card.getAttribute('id')}"]`).click();
    assert.notEqual(await card.getAttribute('data-selected'), 'true', 'the selected directory entry also toggles selection off');
    assert.ok(await directory.locator('summary').evaluate(node => node === document.activeElement), 'directory cancellation keeps focus on a visible control');
    await card.locator('h2').click();
    await card.evaluate(node => node.dispatchEvent(new KeyboardEvent('keydown', { key: 'Escape', bubbles: true, isComposing: true })));
    assert.equal(await card.getAttribute('data-selected'), 'true', 'IME Escape does not cancel selection');
    const before = await reader.evaluate(node => node.scrollTop);
    const pageBefore = await page.evaluate(() => window.scrollY);
    assert.ok(await card.evaluate(node => node === document.activeElement), 'selected card holds focus before Escape');
    await page.keyboard.press('Escape');
    assert.equal(await reader.locator('[data-selected="true"]').count(), 0, 'Escape cancels selection');
    assert.ok(await reader.isVisible(), 'first Escape keeps the rules panel open');
    assert.ok(await card.evaluate(node => node === document.activeElement), 'Escape keeps focus on the same card');
    assert.equal(await directory.locator('summary').evaluate(node => getComputedStyle(node).outlineStyle), 'none', 'Escape does not highlight the directory');
    assert.equal(await card.evaluate(node => getComputedStyle(node).outlineStyle), 'none', 'Escape removes the focus outline');
    assert.ok(Math.abs(await reader.evaluate(node => node.scrollTop) - before) <= 1, 'cancellation preserves reader scroll');
    assert.equal(await page.evaluate(() => window.scrollY), pageBefore, 'cancellation preserves page scroll');
    if (inGame) {
        await switchHub('聊天');
        await switchHub('规则');
    } else if (await page.getByRole('button', { name: '游戏规则', exact: true }).isVisible()) {
        await page.getByRole('button', { name: '进入 / 创建', exact: true }).click();
        await page.getByRole('button', { name: '游戏规则', exact: true }).click();
    }
    assert.equal(await reader.locator('[data-selected="true"]').count(), 0, 'cancelled selection stays cleared after tab switches');
    if (inGame && await page.getByRole('button', { name: '关闭聊天和规则', exact: true }).isVisible()) {
        await page.keyboard.press('Escape');
        assert.equal(await page.getByRole('button', { name: '关闭聊天和规则', exact: true }).count(), 0, 'Escape without a selection closes the mobile panel');
        await openRules();
    }
}
async function checkReader(reader, inGame) {
    if (/\/battle[_-]line(?:\/|\?|$)/.test(page.url())) {
        assert.equal(await reader.locator('.rr-rulebook').count(), 1, 'Battle Line exposes its local PDF in both readers');
    }
    const rulebook = reader.locator('.rr-rulebook');
    assert.equal(await reader.getByText('若规则书与本站说明不同，以本站说明为准。', { exact: true }).count(),
        await rulebook.count(), 'every rulebook entry carries the website-rules declaration');
    assert.ok(await reader.evaluate(node => node.scrollWidth <= node.clientWidth + 1), 'reader has no horizontal overflow');
    assert.equal(await reader.locator('.rules-content').evaluate(node => getComputedStyle(node).fontSize), '15px');
    assert.doesNotMatch(await reader.innerText(), /\{\{|\*\*/, 'authored tokens render as glyphs and emphasis');
    const chapters = reader.locator('.rr-section');
    const index = Math.min(2, await chapters.count() - 1);
    const directory = reader.locator('.rr-directory');
    assert.equal((await directory.locator('summary').innerText()).replace(/\s/g, ''), `规则目录${await chapters.count()}`, 'directory count is the number of rule cards, with no chapter suffix');
    assert.equal(await directory.locator('summary > span').evaluate(node => getComputedStyle(node).fontWeight), '400', 'count has lower visual weight');
    await directory.locator('summary').click();
    const buttons = directory.getByRole('button');
    const split = Math.ceil(await buttons.count() / 2);
    const first = await buttons.first().boundingBox();
    const right = await buttons.nth(split).boundingBox();
    assert.ok(right.x > first.x && Math.abs(right.y - first.y) <= 1, 'directory starts the second column after filling the first');
    const before = await page.evaluate(() => window.scrollY);
    const target = chapters.nth(index);
    await directory.getByRole('button').nth(index).click();
    await checkSelectedCard(reader, index);
    assert.equal(await directory.getAttribute('open'), null, 'jump collapses directory');
    assert.ok(await target.evaluate(node => node === document.activeElement), 'jump focuses the target chapter');
    const heading = await target.locator('h2').boundingBox();
    const section = await target.boundingBox();
    const sticky = await directory.boundingBox();
    assert.ok(heading.y >= sticky.y + sticky.height - 1, 'chapter heading is below the sticky directory');
    assert.ok(section.y >= sticky.y + sticky.height + 10, 'chapter label and focus border remain clear of the directory');
    assert.equal(await reader.locator('select').count(), 0, 'directory is the only chapter navigation control');
    const scroller = inGame ? reader : page.locator('.gm-rules-scroll:visible');
    if (await scroller.count()) {
        const mask = await scroller.evaluate(node => {
            const style = getComputedStyle(node), before = getComputedStyle(node, '::before');
            return { padding: parseFloat(style.paddingTop), height: parseFloat(before.height), top: parseFloat(before.top), background: before.backgroundColor, reader: style.backgroundColor };
        });
        assert.equal(mask.height, mask.padding, 'mask covers the reserved top padding');
        assert.equal(mask.top, -mask.padding, 'mask stays at the viewport edge');
        assert.equal(mask.background, mask.reader, 'mask uses the opaque reader theme');
    } else {
        assert.equal(await reader.locator('.rr-navigation').evaluate(node => getComputedStyle(node, '::before').height), '4px', 'phone menu covers the gap below its tabs');
    }
    if (inGame) {
        assert.equal(await page.evaluate(() => window.scrollY), before, 'chapter jump does not move the game page');
        await directory.locator('summary').click();
        assert.equal(await directory.getAttribute('open'), '', 'directory is expanded before leaving Rules');
        const offset = await reader.evaluate(node => node.scrollTop);
        assert.ok(offset > 0, 'reader scrolled to the chapter');
        await switchHub('聊天');
        await switchHub('规则');
        await checkSelectedCard(page.locator('.rp-root:visible'), index);
        assert.ok(await page.locator('.rp-root:visible .rr-section').nth(index).evaluate(node => node !== document.activeElement),
            'restoring selection does not move keyboard focus into the card');
        assert.equal(await page.locator('.rp-root:visible .rr-directory').getAttribute('open'), '',
            'Rules → Chat → Rules preserves the expanded directory');
        assert.ok(Math.abs(await page.locator('.rp-root:visible').evaluate(node => node.scrollTop) - offset) <= 1,
            'Rules → Chat → Rules preserves reading position');
        const close = page.getByRole('button', { name: '关闭聊天和规则', exact: true });
        if (await close.isVisible()) {
            await close.click();
            await page.locator('[data-game-hub-trigger]:visible').click();
        } else {
            await page.getByRole('button', { name: '收起游戏中心', exact: true }).click();
            await page.getByRole('button', { name: '展开游戏中心', exact: true }).click();
            await page.locator('.gl-hub:visible').evaluate(node => Promise.all(node.getAnimations().map(animation => animation.finished.catch(() => {}))));
        }
        assert.ok(Math.abs(await page.locator('.rp-root:visible').evaluate(node => node.scrollTop) - offset) <= 1,
            'closing/collapsing and reopening Rules preserves reading position');
        assert.equal(await page.locator('.rp-root:visible .rr-directory').getAttribute('open'), '',
            'closing/collapsing and reopening Rules preserves the expanded directory');
        await checkSelectedCard(page.locator('.rp-root:visible'), index);
    }
}
function contrast(foreground, background) {
    const luminance = color => {
        const rgb = color.match(/[\d.]+/g).slice(0, 3).map(value => {
            const v = Number(value) / 255;
            return v <= .04045 ? v / 12.92 : ((v + .055) / 1.055) ** 2.4;
        });
        return rgb[0] * .2126 + rgb[1] * .7152 + rgb[2] * .0722;
    };
    const a = luminance(foreground), b = luminance(background);
    return (Math.max(a, b) + .05) / (Math.min(a, b) + .05);
}
try {
    for (const scenario of scenarios) {
        // Release each game's module graph before loading the next game.
        if (page) await page.close();
        page = await browser.newPage();
        page.on('pageerror', error => errors.push(error.message));
        for (const [width, height] of [[300, 650], [390, 844], [568, 320], [1440, 900]]) {
            await page.setViewportSize({ width, height });
            await page.goto(`${base}/dev/${scenario}?mode=view&seat=0&locale=zh-CN`);
            await openRules();
            await checkReader(page.locator('.rp-root:visible'), true);
            await checkCancellation(page.locator('.rp-root:visible'), true);
            if (scenario === 'for-sale/opening-bid' && width === 390) {
                await page.screenshot({ path: join(output, 'for-sale-phone.png') });
            }
            results.push({ surface: 'game', scenario, width, height });
            await page.goto(`${base}/${scenario.split('/')[0]}?locale=zh-CN`);
            await page.locator('.gm-rules').first().waitFor({ state: 'attached' });
            const mobileTab = page.getByRole('button', { name: '游戏规则', exact: true });
            if (await mobileTab.isVisible()) await mobileTab.click();
            await checkReader(page.locator('.gm-rules:visible'), false);
            if (await mobileTab.isVisible()) {
                await page.locator('.gm-rules:visible .rr-directory summary').click();
                const offset = await page.evaluate(() => window.scrollY);
                await page.getByRole('button', { name: '进入 / 创建', exact: true }).click();
                await mobileTab.click();
                await checkSelectedCard(page.locator('.gm-rules:visible'), Math.min(2, await page.locator('.gm-rules:visible .rr-section').count() - 1));
                assert.equal(await page.locator('.gm-rules:visible .rr-directory').getAttribute('open'), '',
                    'Rules → Join/create → Rules preserves the expanded directory');
                assert.ok(Math.abs(await page.evaluate(() => window.scrollY) - offset) <= 1,
                    'Rules → Join/create → Rules preserves menu reading position');
            }
            assert.ok(await page.evaluate(() => document.documentElement.scrollWidth <= window.innerWidth + 1), 'menu has no horizontal overflow');
            await checkCancellation(page.locator('.gm-rules:visible'), false);
            if (scenario === 'catan/mid-game') {
                assert.doesNotMatch(await page.locator('body').innerText(), /\{\{/, 'menu brief renders resource glyphs');
                const reader = page.locator('.gm-rules:visible');
                for (const mark of ['wood-logs', 'brick-1-2-3', 'sheep-terrain', 'wheat-field-stalks', 'ore-faceted-rock']) {
                    assert.ok(await reader.locator(`[data-res-glyph="${mark}"]`).count(), 'rules reuse each Catan resource glyph');
                }
                assert.ok(await reader.locator('[data-knight-symbol="card-center"]').count(), 'rules reuse the development-card knight');
                assert.ok(await reader.locator('.rr-section svg').evaluateAll(nodes => nodes.every(node => {
                    const box = node.getBBox(), view = node.viewBox.baseVal;
                    return box.x >= view.x - .05 && box.y >= view.y - .05
                        && box.x + box.width <= view.x + view.width + .05
                        && box.y + box.height <= view.y + view.height + .05
                        && Math.abs(node.getBoundingClientRect().height - 16.5) <= .1;
                })), 'Catan glyphs fit their SVG boxes at 15px body size');
                if (width === 390 || width === 1440) await page.screenshot({ path: join(output, `catan-menu-${width}.png`) });
            }
            results.push({ surface: 'menu', scenario, width, height });
        }
        console.log(`PASS: ${scenario} menu/game at four viewports`);
    }
    await page.evaluate(() => localStorage.setItem('onlinegames.theme', 'dark'));
    for (const [width, height] of [[390, 844], [1440, 900]]) {
        await page.setViewportSize({ width, height });
        await page.goto(`${base}/dev/no-thanks/fresh?mode=view&seat=0&locale=zh-CN`);
        await openRules();
        const reader = page.locator('.rp-root:visible');
        await checkReader(reader, true);
        const colors = await reader.locator('.rr-section').first().evaluate(node => ({
            background: getComputedStyle(node).backgroundColor,
            text: getComputedStyle(node).color,
            heading: getComputedStyle(node.querySelector('h2')).color,
        }));
        assert.ok(contrast(colors.text, colors.background) >= 4.5, 'dark body text has readable contrast');
        assert.ok(contrast(colors.heading, colors.background) >= 4.5, 'dark headings have readable contrast');
        await page.screenshot({ path: join(output, `no-thanks-dark-${width}.png`) });
        results.push({ surface: 'game', scenario: 'no-thanks/fresh', theme: 'dark', width, height, colors });
    }
    assert.deepEqual(errors, [], 'no browser page errors');
    await writeFile(join(output, 'results.json'), JSON.stringify(results, null, 2));
    console.log(`PASS: ${results.length} rules cases; no page errors. Screenshots: ${output}`);
} catch (error) {
    console.error(`Failed at ${page?.url()} after ${results.length} cases:`, errors, await page?.locator('body').innerText());
    throw error;
} finally {
    await browser.close();
}
