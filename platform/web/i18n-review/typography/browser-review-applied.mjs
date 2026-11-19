import assert from 'node:assert/strict';
import { mkdir, readFile, writeFile } from 'node:fs/promises';
import { createRequire } from 'node:module';
import { chromium } from 'playwright';
import { translate } from '../../src/i18n/runtime.js';

const { parseExpression } = createRequire(import.meta.url)('@babel/parser');
const output = '.browser-check/typography-review-applied';
const base = 'http://127.0.0.1:5194';
const locales = ['zh-CN', 'zh-TW', 'en'];
const cases = [
    ['refund', '退出竞标退款说明', 'shortcuts:for-sale.pass.detail', '/dev/for-sale/buying-turn?mode=view&seat=0&typePanel=keys'],
    ['spectator', '观战者称呼', 'room:spectator', '/dev/for-sale/members?mode=view&seat=spectator&typePanel=members'],
    ['seat-count', '人数摘要 · 分隔', 'room:configuration.seatSummary', '/for-sale/DRAF?roomScene=host-open'],
    ['raise-bid', '加价说明', 'shortcuts:for-sale.raiseBid.detail', '/dev/for-sale/buying-turn?mode=view&seat=0&typePanel=keys'],
    ['next-control', 'Tab 焦点说明', 'shortcuts:for-sale.nextControl.detail', '/dev/for-sale/buying-turn?mode=view&seat=0&typePanel=keys'],
];
const captures = [], narrow = [], errors = [];
const escape = text => String(text).replaceAll('&', '&amp;').replaceAll('<', '&lt;').replaceAll('"', '&quot;');
async function sourceFor(locale, fullKey) {
    const [namespace, key] = fullKey.split(':');
    const file = 'platform/web/src/i18n/locales/' + locale + '/' + namespace + '.json';
    let node = parseExpression(await readFile(file, 'utf8'));
    for (const part of key.split('.')) node = node.properties.find(property => property.key.value === part).value;
    return { file, line: node.loc.start.line, text: node.value };
}
await mkdir(output, { recursive: true });
const browser = await chromium.launch({ channel: 'chrome', headless: true });
try {
    await Promise.all(locales.map(async locale => {
        for (const [id, , key, path] of cases) {
            const page = await browser.newPage({ viewport: { width: 390, height: 844 }, reducedMotion: 'reduce' });
            page.setDefaultTimeout(15000);
            page.on('pageerror', error => errors.push({ id, locale, message: error.message }));
            const url = new URL(path, base); url.searchParams.set('locale', locale); url.searchParams.set('capture', '1');
            await page.goto(url.href); await page.waitForLoadState('networkidle');
            if (path.includes('typePanel')) await page.waitForFunction(() => document.documentElement.dataset.typePanelReady);
            await page.addStyleTag({ content: '*,*::before,*::after{transition:none!important;animation:none!important}' });
            const source = await sourceFor(locale, key);
            const expected = translate(key, locale, { seated: 2, capacity: 3, online: 2 });
            let target;
            if (id === 'spectator') target = page.locator('.game-room-context');
            else if (id === 'seat-count') target = page.getByText(expected, { exact: true });
            else target = page.locator('.game-keybindings-row').filter({ has: page.locator('dt').getByText(translate(key.replace(/\.detail$/, '.title'), locale), { exact: true }) });
            await target.filter({ visible: true }).first().scrollIntoViewIfNeeded();
            const text = (await target.filter({ visible: true }).first().innerText()).replace(/\s+/g, ' ');
            assert.ok(text.includes(expected.replace(/\*\*/g, '').replace(/\s+/g, ' ')), id + ' actual copy');
            assert.ok(await page.evaluate(() => document.documentElement.scrollWidth <= innerWidth + 1), id + ' overflow');
            const png = id + '-' + locale + '.png';
            await page.screenshot({ path: output + '/' + png, animations: 'disabled' });
            captures.push({ id, locale, png, url: url.href, source });
            if (id === 'seat-count') {
                assert.ok(expected.includes(' · ') && !/[()（）]/.test(expected));
                await page.setViewportSize({ width: 300, height: 700 });
                assert.ok(await page.evaluate(() => document.documentElement.scrollWidth <= innerWidth + 1));
                const png = 'seat-count-300-' + locale + '.png';
                await page.screenshot({ path: output + '/' + png, animations: 'disabled' });
                narrow.push({ locale, png });
            }
            if (id === 'next-control') {
                await page.locator('.game-members-dialog').evaluate(dialog => {
                    const controls = [...dialog.querySelectorAll('button,a[href],input,select,textarea,summary,[tabindex]')]
                        .filter(node => node.tabIndex >= 0 && !node.disabled && node.getClientRects().length);
                    controls.at(-1).focus();
                });
                await page.keyboard.press('Tab');
                assert.ok(await page.locator('.game-members-dialog').evaluate(dialog => {
                    const controls = [...dialog.querySelectorAll('button,a[href],input,select,textarea,summary,[tabindex]')]
                        .filter(node => node.tabIndex >= 0 && !node.disabled && node.getClientRects().length);
                    return document.activeElement === controls[0];
                }));
                await page.keyboard.press('Shift+Tab');
                assert.ok(await page.locator('.game-members-dialog').evaluate(dialog => {
                    const controls = [...dialog.querySelectorAll('button,a[href],input,select,textarea,summary,[tabindex]')]
                        .filter(node => node.tabIndex >= 0 && !node.disabled && node.getClientRects().length);
                    return document.activeElement === controls.at(-1);
                }));
            }
            await page.close();
        }
    }));
    assert.deepEqual(errors, []);
} finally { await browser.close(); }
await writeFile(output + '/results.json', JSON.stringify({ captures, narrow, tabBothDirections: true, errors }, null, 2));
await writeFile(output + '/index.html', '<!doctype html><html lang="zh-CN"><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1">' +
    '<title>文案审查建议 · 已应用</title><style>body{max-width:1400px;margin:auto;padding:24px;background:#f1f5f9;color:#172033;font:15px/1.6 system-ui}a{color:#1752a2}' +
    'section{border-top:2px solid #b7c4d6;padding-top:12px;margin-top:30px}.shots{display:grid;grid-template-columns:repeat(3,minmax(0,1fr));gap:12px}article{background:white;padding:12px;border:1px solid #ccd5df;border-radius:10px}' +
    'img{width:100%;height:auto}code{overflow-wrap:anywhere}nav{display:flex;gap:12px;flex-wrap:wrap}@media(max-width:750px){.shots{grid-template-columns:1fr}}</style>' +
    '<h1>五项文案建议 · 已应用</h1><p>2026-11-19 用户确认。以下直接读取正式词典并展示真实页面，没有候选文案注入。人数摘要保留 · 分隔，英文原有措辞保留。</p><nav>' +
    cases.map(([id, title]) => '<a href="#' + id + '">' + title + '</a>').join('') + '</nav>' + cases.map(([id, title]) => '<section id="' + id + '"><h2>' + title + '</h2><div class="shots">' +
        locales.map(locale => {
            const item = captures.find(item => item.id === id && item.locale === locale);
            return '<article><h3>' + locale + '</h3><p><code>D:/OnlineGames/.worktrees/bilingual-i18n/' + item.source.file + ':' + item.source.line + '</code></p><p>' + escape(item.source.text) + '</p>' +
                '<p><a href="' + escape(item.url) + '" target="_blank">打开实际场景</a></p><a href="' + item.png + '"><img loading="lazy" src="' + item.png + '"></a></article>';
        }).join('') + '</div>' + (id === 'seat-count' ? '<p>300px 补充：' + narrow.map(item => '<a href="' + item.png + '">' + item.locale + '</a>').join(' · ') + '</p>' : '') + '</section>').join('') + '</html>');
console.log(JSON.stringify({ screenshots: captures.length + narrow.length, tabBothDirections: true, errors }));
