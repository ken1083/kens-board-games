import assert from 'node:assert/strict';
import { mkdir, readFile, writeFile } from 'node:fs/promises';
import { createRequire } from 'node:module';
import { chromium } from 'playwright';
import { translate } from '../../src/i18n/runtime.js';
import { feedbackSample, feedbackUrl, scenes as allScenes } from './feedback-scenes.mjs';

const before = process.argv.includes('--before');
const wording = !before && process.argv.includes('--wording');
const base = process.env.TREASURE_HUNT_DEV_URL || 'http://127.0.0.1:5194';
const wordingScenes = ['treasureLetter', 'startLetter', 'noSelection', 'placeOutOfBounds', 'placeEmpty', 'moveOutOfBounds', 'setupStarted'];
const scenes = wording ? allScenes.filter(scene => wordingScenes.includes(scene.id)) : allScenes;
const folder = `treasure-hunt-feedback${wording ? '-wording' : ''}`;
const output = `.browser-check/${folder}-${before ? 'before' : 'applied'}`;
const baselineLocale = wording ? 'en' : 'zh-CN';
const locales = before ? ['zh-CN'] : ['zh-CN', 'zh-TW', 'en'];
const appliedCopy = before ? null : (await import('../../src/i18n/treasureHuntCopy.js')).renderTreasureHuntRecord;
const textFor = (scene, locale) => {
    const sample = feedbackSample(scene);
    if (before) return sample.error ?? sample.text;
    if (scene.kind === 'error') return translate(`treasure-hunt:${scene.key}`, locale);
    return appliedCopy(sample.message, (key, params) => translate(key, locale, params));
};

await mkdir(output, { recursive: true });
const browser = await chromium.launch({ channel: 'chrome', headless: true });
const items = [], checks = [], errors = [];
try {
    for (const locale of locales) {
        const page = await browser.newPage({ viewport: { width: 390, height: 844 }, reducedMotion: 'reduce' });
        page.setDefaultTimeout(13000);
        page.on('pageerror', error => errors.push(error.message));
        for (const scene of scenes) {
            const url = feedbackUrl(base, scene, locale);
            try {
                await page.goto(url, { waitUntil: 'domcontentloaded' });
                await page.waitForFunction(id => {
                    if (document.documentElement.dataset.treasureFeedbackError) throw new Error(document.documentElement.dataset.treasureFeedbackError);
                    return document.documentElement.dataset.treasureFeedbackReady === id;
                }, scene.id);
                const box = scene.kind === 'error' ? page.locator('[data-toast-type="error"]').last()
                    : page.locator(`[data-chat-entry="treasure-review-${scene.id}"] .whitespace-pre-wrap`);
                const expected = textFor(scene, locale);
                assert.ok(expected && (await box.textContent()).includes(expected), `${scene.id}: ${await box.textContent()}`);
                const png = `${scene.id}-${locale}.png`;
                await page.screenshot({ path: `${output}/${png}`, animations: 'disabled' });
                items.push({ id: scene.id, locale, png });
                if (!before && (wording ? scene.id === 'setupStarted' : ['notYourTurn', 'deadlock', 'deadGate'].includes(scene.id))) {
                    if (scene.kind === 'record') {
                        await page.setViewportSize({ width: 300, height: 720 });
                        await box.scrollIntoViewIfNeeded();
                        assert.ok(await box.evaluate(node => node.scrollWidth <= node.clientWidth + 1));
                        const png = `${scene.id}-${locale}-300.png`;
                        await page.screenshot({ path: `${output}/${png}`, animations: 'disabled' });
                        items.push({ id: scene.id, locale, png, width: 300 });
                        await page.setViewportSize({ width: 390, height: 844 });
                    }
                    const node = await box.elementHandle();
                    const next = locales[(locales.indexOf(locale) + 1) % locales.length];
                    await page.evaluate(language => window.dispatchEvent(new StorageEvent('storage', { key: 'boardgames.locale', newValue: language })), next);
                    await page.waitForFunction(language => document.documentElement.lang === language, next);
                    assert.ok((await box.textContent()).includes(textFor(scene, next)));
                    assert.ok(await node.evaluate(element => element.isConnected));
                    checks.push({ id: scene.id, locale, next, sameNode: true });
                }
            } catch (error) {
                throw new Error(`${scene.id} · ${locale}`, { cause: error });
            }
        }
        await page.close();
    }
} finally { await browser.close(); }
assert.deepEqual(errors, []);
await writeFile(`${output}/results.json`, JSON.stringify({ items, checks, errors }, null, 2));
console.log(`${output}: ${items.length} screenshots, ${checks.length} locale checks.`);

if (!before) {
    const original = JSON.parse(await readFile(`.browser-check/${folder}-before/results.json`, 'utf8'));
    const { parseExpression } = createRequire(import.meta.url)('@babel/parser');
    const sources = [];
    for (const locale of locales) {
        const file = `platform/web/src/i18n/locales/${locale}/treasure-hunt.json`;
        const tree = parseExpression(await readFile(file, 'utf8'));
        for (const group of tree.properties.filter(entry => ['errors', 'records'].includes(entry.key.value))) {
            for (const entry of group.value.properties) sources.push({ locale, key: `${group.key.value}.${entry.key.value}`, value: entry.value.value, file, line: entry.value.loc.start.line });
        }
    }
    const esc = value => String(value).replaceAll('&', '&amp;').replaceAll('<', '&lt;').replaceAll('>', '&gt;').replaceAll('"', '&quot;');
    const picture = (png, label) => `<a href="${png}"><img loading="lazy" src="${png}" alt="${esc(label)}"></a>`;
    const section = scene => `<section id="${scene.id}"><h2>${esc(scene.title)}</h2><div class="four"><article><h3>修改前 · ${baselineLocale}</h3>${picture(`../${folder}-before/${original.items.find(row => row.id === scene.id && row.locale === baselineLocale).png}`, '修改前')}</article>${locales.map(locale => {
        const screenshot = items.find(row => row.id === scene.id && row.locale === locale && !row.width);
        return `<article><h3>${locale}</h3><p><a href="${esc(feedbackUrl(base, scene, locale))}">打开场景并调整视口</a></p>${picture(screenshot.png, locale)}<details><summary>文案与行号</summary>${sources.filter(source => source.locale === locale && (source.key === scene.key || scene.id === 'deadlock' && source.key.startsWith('records.distance'))).map(source => `<p><code>${source.key}</code><br>${esc(source.value)}<br><a href="/@fs/D:/OnlineGames/.worktrees/bilingual-i18n/${source.file}#L${source.line}">${source.file}:${source.line}</a></p>`).join('')}</details></article>`;
    }).join('')}</div></section>`;
    await writeFile(`${output}/index.html`, `<!doctype html><html lang="zh-CN"><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1"><title>寻宝之战 · 对局提示三语验收</title><style>body{max-width:1700px;margin:auto;padding:24px;background:#f4f1ec;color:#2e241b;font:15px/1.55 system-ui}section{margin-top:30px;border-top:1px solid #d9cbbc}.four{display:grid;grid-template-columns:repeat(4,minmax(0,1fr));gap:12px}article{min-width:0;padding:12px;background:white;border:1px solid #dfd5c7;border-radius:10px}img{width:100%;display:block}p{overflow-wrap:anywhere}a{color:#234f89;margin-right:4px}@media(max-width:900px){.four{grid-template-columns:repeat(2,minmax(0,1fr))}}@media(max-width:550px){.four{grid-template-columns:1fr}}</style><h1>寻宝之战 · 错误提示与对局记录</h1><p>修改前、简中、繁中、英文。链接使用本地 View 场景和引擎生成的示例消息。背景棋局用来检查实际布局。</p><nav>${scenes.map(scene => `<a href="#${scene.id}">${esc(scene.title)}</a>`).join(' · ')} · <a href="#narrow">300px</a></nav>${scenes.map(section).join('')}<section id="narrow"><h2>300px 长消息</h2><div class="four">${items.filter(row => row.width).map(row => `<article><h3>${row.id} · ${row.locale}</h3>${picture(row.png, row.locale)}</article>`).join('')}</div></section></html>`);
    console.log(`${sources.length} editable source lines.`);
}
