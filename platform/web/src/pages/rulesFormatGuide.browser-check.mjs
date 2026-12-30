import assert from 'node:assert/strict';
import { chromium } from 'playwright';

const base = process.env.GAMEHUB_DEV_URL || 'http://localhost:5173';
const browser = await chromium.launch({ channel: 'msedge', headless: true });
const page = await browser.newPage();
const errors = [];
page.on('pageerror', error => errors.push(error.message));
try {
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
        console.log(`PASS: rules format guide ${width}px; 14 rendered examples, PDF and themes`);
    }
    assert.deepEqual(errors, [], 'no page errors');
} finally {
    await browser.close();
}
