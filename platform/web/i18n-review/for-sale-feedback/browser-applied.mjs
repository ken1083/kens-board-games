import assert from 'node:assert/strict';
import { mkdir, readFile, writeFile } from 'node:fs/promises';
import { createRequire } from 'node:module';
import { chromium } from 'playwright';
import { renderForSaleRecord } from '../../src/i18n/forSaleCopy.js';
import { translate } from '../../src/i18n/runtime.js';
import { feedbackSample } from './samples.js';

const { parseExpression } = createRequire(import.meta.url)('@babel/parser');
const draft = JSON.parse(await readFile('platform/web/i18n-review/for-sale-feedback/copy-draft.json', 'utf8'));
const output = '.browser-check/for-sale-feedback-applied';
const base = process.env.FOR_SALE_DEV_URL || 'http://127.0.0.1:5194';
const locales = ['zh-CN', 'zh-TW', 'en'];
const captures = [], localeChecks = [], widths = [], sources = [], errors = [];
const url = (entry, locale) => `${base}/dev/for-sale/${entry.scenario}?mode=view&seat=${entry.seat}&locale=${locale}&capture=1&feedbackScene=${entry.id}`;
const expected = (entry, locale) => entry.kind === 'error' ? translate('for-sale:' + entry.key, locale)
    : renderForSaleRecord(feedbackSample(entry).message, (key, params) => translate('for-sale:' + key, locale, params), locale);
await mkdir(output, { recursive: true });
const browser = await chromium.launch({ channel: 'chrome', headless: true });
try {
    for (const locale of locales) {
        const context = await browser.newContext({ viewport: { width: 390, height: 844 }, reducedMotion: 'reduce' });
        const page = await context.newPage();
        page.setDefaultTimeout(16000);
        page.on('pageerror', error => errors.push({ locale, url: page.url(), message: error.message }));
        for (const entry of draft.entries) {
            await page.goto(url(entry, locale), { waitUntil: 'domcontentloaded' });
            await page.waitForFunction(id => {
                if (document.documentElement.dataset.forSaleFeedbackAppliedError) throw new Error(document.documentElement.dataset.forSaleFeedbackAppliedError);
                return document.documentElement.dataset.forSaleFeedbackApplied === id;
            }, entry.id);
            await page.addStyleTag({ content: '*,*::before,*::after{transition:none!important;animation:none!important}' });
            const target = entry.kind === 'error' ? page.locator('[data-toast-type="error"]').last()
                : page.locator(`[data-chat-entry="feedback-applied-${entry.id}"]`);
            assert.ok((await target.textContent()).includes(expected(entry, locale)), entry.id);
            assert.ok(await page.evaluate(() => document.documentElement.scrollWidth <= innerWidth + 1));
            const png = `${entry.id}-${locale}.png`;
            await page.screenshot({ path: `${output}/${png}`, animations: 'disabled' });
            captures.push({ id: entry.id, locale, png });
            if (['player-passed', 'sale-results'].includes(entry.id)) {
                await page.setViewportSize({ width: 300, height: 650 });
                await target.scrollIntoViewIfNeeded();
                assert.ok(await page.evaluate(() => document.documentElement.scrollWidth <= innerWidth + 1));
                const png = `${entry.id}-${locale}-300.png`;
                await page.screenshot({ path: `${output}/${png}`, animations: 'disabled' });
                widths.push({ id: entry.id, locale, png });
                await page.setViewportSize({ width: 390, height: 844 });
            }
            if (['not-your-turn', 'tied-winners'].includes(entry.id)) {
                const node = await target.elementHandle();
                const next = locales[(locales.indexOf(locale) + 1) % locales.length];
                await page.evaluate(value => window.dispatchEvent(new StorageEvent('storage', { key: 'boardgames.locale', newValue: value })), next);
                await page.waitForFunction(value => document.documentElement.lang === value, next);
                assert.ok((await target.textContent()).includes(expected(entry, next)));
                assert.ok(await node.evaluate(element => element.isConnected));
                localeChecks.push({ id: entry.id, locale, next, sameNode: true });
            }
        }
        await context.close();
    }
} finally { await browser.close(); }
assert.deepEqual(errors, []);
for (const locale of locales) {
    const file = `platform/web/src/i18n/locales/${locale}/for-sale.json`;
    const tree = parseExpression(await readFile(file, 'utf8'));
    function visit(node, prefix = '') {
        for (const property of node.properties) {
            const key = prefix ? `${prefix}.${property.key.value}` : property.key.value;
            if (property.value.type === 'ObjectExpression') visit(property.value, key);
            else if (/^(errors|records)\./.test(key)) sources.push({ locale, key, value: property.value.value, file, line: property.loc.start.line });
        }
    }
    visit(tree);
}
assert.equal(sources.length, 60);
const escape = value => String(value).replace(/[&<>"']/g, char => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[char]));
await writeFile(`${output}/results.json`, JSON.stringify({ captures, widths, localeChecks, sources, errors }, null, 2));
await writeFile(`${output}/index.html`, `<!doctype html><html lang="zh-CN"><meta charset="utf-8"><meta name="viewport" content="width=device-width"><title>For Sale · Feedback applied</title><style>body{max-width:1500px;margin:auto;padding:24px;font:15px/1.6 system-ui;background:#f3f5f7;color:#172033}a{color:#1753a0}section{border-top:2px solid #b7c4d6;margin-top:28px;padding-top:12px}.locales{display:grid;grid-template-columns:repeat(3,minmax(0,1fr));gap:16px}article{background:white;border:1px solid #ccd4dc;border-radius:10px;padding:12px}.pair{display:grid;grid-template-columns:1fr 1fr;gap:8px}figure{margin:0}img{width:100%}code{overflow-wrap:anywhere}pre{font:inherit;white-space:pre-wrap}@media(max-width:950px){.locales{grid-template-columns:1fr}}</style><h1>For Sale · 错误提示与公共记录已应用</h1><p>右侧来自正式词典与组件，未替换页面文本。左侧保留修改前截图。9类错误和9类公共记录，含并列赢家，共19个展示场景。</p><p>链接使用明确的入站消息模拟：错误由真实引擎产生，记录使用已验证的结构化公共数据。固定样例不代表背景棋盘刚发生的动作。正常游戏走服务端代码和房间历史，真实 Live 流程另行检查。已有消息和错误可随语言设置切换。</p>${draft.entries.map((entry, index) => `<section id="${entry.id}"><h2>${index + 1} · ${entry.title}</h2><p>${escape(entry.trigger)}</p><div class="locales">${locales.map(locale => `<article><h3>${locale}</h3><pre>${escape(expected(entry, locale))}</pre><p>${sources.filter(source => source.locale === locale && [entry.key, ...(entry.id === 'sale-results' ? ['records.saleResult'] : [])].includes(source.key)).map(source => `<code>${source.key}</code><br><a href="D:/OnlineGames/.worktrees/bilingual-i18n/${source.file}:${source.line}">${source.file}:${source.line}</a>`).join('<br>')}</p><p><a target="_blank" href="${escape(url(entry, locale))}">打开当前场景并调整视口</a></p><div class="pair"><figure><figcaption>Before</figcaption><a href="../for-sale-feedback-draft/${entry.id}-${locale}-before.png"><img loading="lazy" src="../for-sale-feedback-draft/${entry.id}-${locale}-before.png"></a></figure><figure><figcaption>After · 正式代码</figcaption><a href="${entry.id}-${locale}.png"><img loading="lazy" src="${entry.id}-${locale}.png"></a></figure></div></article>`).join('')}</div></section>`).join('')}<section><h2>300px补充</h2>${widths.map(item => `<a href="${item.png}">${item.id} · ${item.locale}</a>`).join(' · ')}</section><section><h2>实际网络检查</h2><p><a href="live-results.json">Live错误、出价、历史去重与出售结算结果</a> · <a href="../for-sale-feedback-apply/tests.log">完整测试日志</a></p></section></html>`);
console.log(JSON.stringify({ screenshots: captures.length + widths.length, localeChecks: localeChecks.length, sources: sources.length, errors }));
