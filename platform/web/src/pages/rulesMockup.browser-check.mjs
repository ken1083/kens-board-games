import assert from 'node:assert/strict';
import { chromium } from 'playwright';
import { mkdir } from 'node:fs/promises';
import { join } from 'node:path';
import { tmpdir } from 'node:os';

const base = process.env.GAMEHUB_DEV_URL || 'http://localhost:5173';
const output = join(tmpdir(), 'rules-mockup');
await mkdir(output, { recursive: true });
const browser = await chromium.launch({ channel: 'msedge', headless: true });
const page = await browser.newPage();
const errors = [];
page.on('pageerror', error => errors.push(error.message));
const reader = page.getByLabel('原型规则正文', { exact: true });
const choose = (label, value) => page.getByLabel(label, { exact: true }).selectOption(value);
try {
    for (const [width, height] of [[300, 650], [390, 844], [568, 320], [1440, 1000]]) {
        await page.setViewportSize({ width, height });
        await page.goto(`${base}/dev-ui/rules`);
        await page.getByRole('heading', { name: '规则阅读，边看边试。' }).waitFor();
        assert.equal(await reader.locator('.rr-section').count(), 14);
        assert.equal(await reader.locator('select').count(), 0, 'continuous top reader uses only the directory');
        await reader.locator('.rr-directory summary').click();
        const directory = reader.locator('.rr-directory nav');
        const firstButton = await directory.getByRole('button').first().boundingBox();
        const secondColumn = await directory.getByRole('button').nth(7).boundingBox();
        assert.ok(secondColumn.x > firstButton.x && Math.abs(secondColumn.y - firstButton.y) <= 1, 'top directory fills columns in order');
        await reader.locator('.rr-directory summary').click();
        await page.getByLabel('搜索 Catan 规则').fill('火星');
        await page.getByRole('heading', { name: '没有找到相关规则' }).waitFor();
        await page.getByRole('button', { name: '查看全部章节' }).click();
        assert.equal(await reader.locator('.rr-section').count(), 14);
        await page.getByRole('button', { name: '建造', exact: true }).click();
        const count = await reader.locator('.rr-section').count();
        assert.ok(count > 0 && count < 14, 'search filters real rule chapters');
        await page.getByRole('button', { name: '清除', exact: true }).click();
        await choose('阅读布局', 'single');
        assert.equal(await reader.locator('.rr-section').count(), 1);
        const first = await reader.locator('h2').innerText();
        await page.getByRole('button', { name: '下一章 →' }).click();
        assert.notEqual(await reader.locator('h2').innerText(), first);
        await page.getByRole('button', { name: '← 上一章' }).click();
        assert.equal(await reader.locator('h2').innerText(), first);
        await choose('目录位置', 'side');
        if (width <= 540) {
            const nav = page.getByRole('navigation', { name: '原型章节目录' });
            const left = await nav.getByRole('button').first().boundingBox();
            const right = await nav.getByRole('button').nth(7).boundingBox();
            assert.ok(right.x > left.x && Math.abs(right.y - left.y) <= 1, 'phone side directory fills columns in order');
        }
        await page.getByRole('navigation', { name: '原型章节目录' }).getByRole('button', { name: /胜利条件/ }).click();
        assert.equal(await reader.locator('h2').innerText(), '达成胜利点目标');
        await page.getByRole('navigation', { name: '原型章节目录' }).getByRole('button', { name: /最长之路/ }).click();
        assert.equal(await reader.locator('h2').innerText(), '最长之路 · +2 VP', 'the two achievement cards can be selected independently');
        await page.getByRole('navigation', { name: '原型章节目录' }).getByRole('button', { name: /最大军团/ }).click();
        assert.equal(await reader.locator('h2').innerText(), '最大军团 · +2 VP');
        await page.getByRole('navigation', { name: '原型章节目录' }).getByRole('button', { name: /胜利条件/ }).click();
        await choose('正文字号', '19');
        assert.equal(await reader.locator('.rules-content').evaluate(node => getComputedStyle(node).fontSize), '19px');
        await choose('信息密度', 'compact');
        assert.equal(await reader.locator('.rr-section').evaluate(node => getComputedStyle(node).paddingTop), '12px');
        await choose('重点展示', 'none');
        const emphasis = reader.locator('.rr-section strong:not(.rr-callout-label)').first();
        assert.equal(await emphasis.evaluate(node => getComputedStyle(node).fontWeight), '400');
        await choose('重点展示', 'highlight');
        assert.equal(await emphasis.evaluate(node => getComputedStyle(node).backgroundColor), 'rgb(255, 240, 184)');
        await choose('规则主题', 'dark');
        assert.equal(await emphasis.evaluate(node => getComputedStyle(node).backgroundColor), 'rgb(77, 62, 28)');
        assert.equal(await reader.evaluate(node => getComputedStyle(node).backgroundColor), 'rgb(10, 10, 10)');
        await page.evaluate(() => document.documentElement.classList.add('dark'));
        await choose('规则主题', 'light');
        assert.equal(await reader.evaluate(node => getComputedStyle(node).backgroundColor), 'rgb(248, 250, 252)', 'preview theme is independent of the app theme');
        await page.evaluate(() => document.documentElement.classList.remove('dark'));
        await choose('展示场景', 'game');
        await choose('预览宽度', 'phone');
        assert.ok((await page.locator('.rml-preview').boundingBox()).width <= 390);
        assert.ok(await page.evaluate(() => document.documentElement.scrollWidth <= innerWidth + 1), 'no page overflow');
        assert.ok(await reader.evaluate(node => node.scrollWidth <= node.clientWidth + 1), 'no reader overflow');
        assert.doesNotMatch(await reader.innerText(), /\{\{|\*\*/);
        await page.getByRole('button', { name: '还原所有设置' }).click();
        assert.equal(await reader.locator('.rr-section').count(), 14);
        await choose('目录位置', 'side');
        const chapter = page.getByRole('navigation', { name: '原型章节目录' }).getByRole('button').nth(4);
        await chapter.focus();
        await chapter.press('Enter');
        assert.ok(await reader.evaluate(node => node.scrollTop > 0 && node.contains(document.activeElement)), 'keyboard directory jump focuses and scrolls the reader');
        await page.getByRole('navigation', { name: '原型章节目录' }).getByRole('button', { name: /胜利条件/ }).click();
        const winningChapter = reader.locator('.rr-section').filter({ has: page.getByRole('heading', { name: '达成胜利点目标', exact: true }) });
        const winningBox = await winningChapter.boundingBox();
        const readerBox = await reader.boundingBox();
        assert.ok(winningBox.y >= readerBox.y && winningBox.y < readerBox.y + readerBox.height, 'continuous side directory scrolls to the chosen chapter');
        if (width === 390 || width === 1440) await page.screenshot({ path: join(output, `rules-lab-${width}.png`), fullPage: true });
        console.log(`PASS: rules mockup ${width}×${height}; search, layouts, directory, typography, themes and reset`);
    }
    for (const width of [300, 1440]) {
        await page.setViewportSize({ width, height: 900 });
        await page.goto(`${base}/dev-ui/rules/formats`);
        await page.getByRole('heading', { name: '规则格式示例', exact: true }).waitFor();
        const previews = page.locator('[aria-label$="渲染效果"]');
        assert.equal(await previews.count(), 14, 'all documented formats have live examples');
        for (const preview of await previews.all()) {
            assert.equal(await preview.locator('.rules-content').evaluate(node => getComputedStyle(node).fontSize), '15px');
            assert.doesNotMatch(await preview.innerText(), /\{\{|\*\*/, 'preview renders authored tokens');
        }
        assert.equal(await previews.locator('.rr-note').count(), 5);
        const notePreview = page.getByLabel('注意事项 · note渲染效果', { exact: true });
        assert.equal(await notePreview.locator('.rr-note > ul').count(), 1, 'note supports unordered lists');
        assert.equal(await notePreview.locator('.rr-note ul ol').count(), 1, 'note supports nested ordered lists');
        const numberedNote = notePreview.locator('.rr-note').last();
        assert.equal(await numberedNote.locator(':scope > ol > li').count(), 2, 'note supports an ordered list without body');
        assert.equal(await numberedNote.locator('p').count(), 0, 'list-only note has no empty paragraph');
        assert.equal(await previews.locator('.rr-example').count(), 3);
        const callouts = page.getByLabel('交错注意与示例 · callouts渲染效果', { exact: true });
        assert.deepEqual(await callouts.locator('aside').evaluateAll(nodes => nodes.map(node => node.className)),
            ['rr-note', 'rr-example', 'rr-note', 'rr-example']);
        assert.ok(await previews.locator('ul ul').count() > 0 && await previews.locator('ul ol').count() > 0, 'nested ordered and unordered examples render');
        assert.ok(await previews.locator('strong svg[aria-label]').count() > 0, 'glyphs can combine with emphasis');
        const pdf = previews.locator('.rr-rulebook');
        const response = await page.request.get(new URL(await pdf.getAttribute('href'), page.url()).href);
        assert.equal(response.status(), 200, 'example PDF actually exists');
        assert.match(response.headers()['content-type'], /pdf/);
        assert.ok(await page.evaluate(() => document.documentElement.scrollWidth <= innerWidth + 1), 'guide has no page overflow');
        await page.evaluate(() => document.documentElement.classList.add('dark'));
        assert.equal(await previews.first().evaluate(node => getComputedStyle(node).backgroundColor), 'rgb(10, 10, 10)', 'guide previews use the shared dark theme');
        await page.evaluate(() => document.documentElement.classList.remove('dark'));
        await page.getByRole('link', { name: '← 返回规则原型', exact: true }).click();
        await page.getByRole('heading', { name: '规则阅读，边看边试。' }).waitFor();
        await page.getByRole('link', { name: '格式示例', exact: false }).click();
        await page.getByRole('heading', { name: '规则格式示例', exact: true }).waitFor();
        console.log(`PASS: rules format guide ${width}px; 14 rendered examples, PDF, themes and navigation`);
    }
    assert.deepEqual(errors, [], 'no page errors');
} finally {
    await browser.close();
}
