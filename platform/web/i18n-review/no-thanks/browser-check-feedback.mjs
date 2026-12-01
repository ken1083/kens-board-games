import assert from 'node:assert/strict';
import { mkdir, readFile, writeFile } from 'node:fs/promises';
import { fileURLToPath } from 'node:url';
import { chromium } from 'playwright';
import { NO_THANKS_ERROR_KEYS } from '../../../../games/no-thanks/shared/feedback.js';
import { renderNoThanksRecord } from '../../src/i18n/noThanksCopy.js';
import { translate } from '../../src/i18n/runtime.js';
import { feedbackSample, feedbackScenes } from './feedback-scenes.mjs';

const base = process.env.NO_THANKS_DEV_URL || 'http://127.0.0.1:5197';
const directory = '.browser-check/no-thanks-feedback-applied';
const locales = [['zh-CN', '简体中文'], ['zh-TW', '繁體中文'], ['en', 'English']];
const esc = value => String(value).replaceAll('&', '&amp;').replaceAll('<', '&lt;').replaceAll('>', '&gt;').replaceAll('"', '&quot;');

function sceneUrl(scene, locale, legacy = false) {
    const query = new URLSearchParams({ mode: 'view', seat: scene.seat ?? 0, locale, capture: '1', noThanksFeedback: scene.id });
    if (legacy) query.set('legacyFeedback', '1');
    return `${base}/dev/no-thanks/${scene.scenario}?${query}`;
}

await mkdir(directory, { recursive: true });
const browser = await chromium.launch({ channel: 'chrome' });
const runtimeErrors = [];

async function capture(scene, locale, legacy = false) {
    const page = await browser.newPage({ viewport: { width: 390, height: 844 }, reducedMotion: 'reduce' });
    page.on('pageerror', error => runtimeErrors.push(error.message));
    try {
        await page.goto(sceneUrl(scene, locale, legacy));
        await page.waitForFunction(id => document.documentElement.dataset.noThanksFeedbackReady === id, scene.id);
        await page.evaluate(() => document.fonts.ready);
        const t = (key, params) => translate(key, locale, params);
        const sample = feedbackSample(scene, ['a', 'b', 'c']);
        if (scene.error) {
            const expected = legacy ? sample.failure.error : t(NO_THANKS_ERROR_KEYS[sample.failure.code]);
            assert.equal(await page.locator('[data-toast-type="error"] p').innerText(), expected);
        } else {
            const entry = page.locator(`[data-chat-entry="${scene.id}-1"]`);
            const expected = legacy ? sample.legacy[0].replace('{{card}} ', '')
                : renderNoThanksRecord(sample.entries[0].message, t, locale);
            assert.ok((await entry.textContent()).includes(expected), expected);
            if (scene.id === 'take-many') {
                assert.equal(await entry.locator('svg').count(), 0, 'a token inside a nickname stays literal');
            }
            if (scene.id === 'reveal') {
                assert.equal(await entry.getByRole('img', { name: t('no-thanks:records.cardGlyph') }).count(), 1);
            }
        }
        assert.equal(await page.evaluate(() => document.documentElement.scrollWidth), 390);
        await page.screenshot({ path: `${directory}/${scene.id}-${legacy ? 'before' : locale}.png`, animations: 'disabled' });
        if (!legacy && scene.id === 'stale' && locale === 'en') {
            const toast = page.locator('[data-toast-type="error"]');
            const message = t(NO_THANKS_ERROR_KEYS[sample.failure.code]);
            await toast.getByRole('button', { name: t('common:notifications.dismiss', { message }) }).click();
            await toast.waitFor({ state: 'detached' });
        }
    } finally {
        await page.close();
    }
}

try {
    for (const scene of feedbackScenes) {
        const results = await Promise.allSettled([capture(scene, 'zh-CN', true), ...locales.map(([locale]) => capture(scene, locale))]);
        const failures = results.filter(result => result.status === 'rejected');
        if (failures.length) throw new AggregateError(failures.map(result => result.reason), scene.id);
        console.log(`${scene.id}: previous copy and three current languages verified`);
    }
    assert.deepEqual(runtimeErrors, []);
} finally {
    await browser.close();
}

const paths = new URL('../../src/i18n/locales/', import.meta.url);
const catalogs = await Promise.all(locales.map(async ([locale, label]) => {
    const path = fileURLToPath(new URL(`${locale}/no-thanks.json`, paths)).replaceAll('\\', '/');
    const entries = new Map();
    let group;
    (await readFile(path, 'utf8')).split(/\r?\n/).forEach((line, index) => {
        const section = /^  "(\w+)": \{$/.exec(line);
        if (section) group = section[1];
        const entry = /^    "(\w+)": (".*"),?$/.exec(line);
        if (entry && (group === 'errors' || group === 'records' || (group === 'results' && entry[1].startsWith('points')))) {
            entries.set(`${group}.${entry[1]}`, { text: JSON.parse(entry[2]), line: index + 1 });
        }
    });
    return { label, path, entries };
}));

const keys = [...new Set(catalogs.flatMap(({ entries }) => [...entries.keys()].map(key => key.replace(/_(one|other)$/, ''))))];
const rows = keys.map(key => `<tr><th scope="row"><code>${key}</code></th>${catalogs.map(({ entries, path }) => {
    const values = [key, `${key}_one`, `${key}_other`].map(candidate => entries.get(candidate)).filter(Boolean);
    return `<td>${values.map(entry => `<div>${esc(entry.text)}<br><code class="source">${esc(path)}:${entry.line}</code></div>`).join('')}</td>`;
}).join('')}</tr>`).join('');

function frame(scene, locale, label, legacy = false) {
    const file = `${scene.id}-${legacy ? 'before' : locale}.png`;
    return `<figure><figcaption>${label}${legacy ? '' : `<a href="${esc(sceneUrl(scene, locale))}" target="_blank" rel="noopener">打开场景 ↗</a>`}</figcaption><a href="${file}" target="_blank"><img src="${file}" alt="${label}" loading="lazy"></a></figure>`;
}

const sections = feedbackScenes.map(scene => `<section id="${scene.id}"><h2>${esc(scene.title)}</h2><div class="frames">${frame(scene, 'zh-CN', '旧文案', true)}${locales.map(([locale, label]) => frame(scene, locale, label)).join('')}</div></section>`).join('');
await writeFile(`${directory}/index.html`, `<!doctype html><html lang="zh-CN"><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1"><title>No Thanks · 错误与公开记录</title><style>
body{margin:0;background:#131916;color:#edf1e9;color-scheme:dark;font-family:system-ui,sans-serif}main{max-width:1500px;padding:24px;margin:auto}h2{font-size:1.15rem}p{color:#b9c8bc;line-height:1.55}a{color:#e6ce91;text-underline-offset:3px}nav{display:flex;flex-wrap:wrap;gap:10px 18px}section{border-top:1px solid #3d4f44;margin-top:18px;padding:8px 0}.frames{display:grid;grid-template-columns:repeat(4,minmax(190px,1fr));gap:12px;overflow:auto}figure{margin:0}figcaption{display:flex;justify-content:space-between;gap:8px;padding-bottom:6px;font-size:.85rem}img{width:100%;display:block;border-radius:4px}.table{overflow:auto}table{width:100%;border-collapse:collapse}th,td{padding:7px;vertical-align:top;text-align:left;border-bottom:1px solid #3d4f44}td div+div{margin-top:7px}.source{font-size:.72rem;color:#b1bdb3;overflow-wrap:anywhere}@media(max-width:640px){main{padding:12px}}
</style><main><h1>No Thanks · 错误与公开记录</h1><p>左侧在同一局面复现旧文案。右侧依次是简中、繁中和英文。点击截图可看原尺寸，打开场景可调整视口。错误 toast 会在约 5 秒后消失，刷新可重看。</p><nav>${feedbackScenes.map(scene => `<a href="#${scene.id}">${esc(scene.title)}</a>`).join('')}<a href="#sources">文案文件与行号</a></nav>${sections}<section id="sources"><h2>文案文件与行号</h2><div class="table"><table><thead><tr><th>文案 key</th>${catalogs.map(catalog => `<th>${catalog.label}</th>`).join('')}</tr></thead><tbody>${rows}</tbody></table></div></section></main></html>`);
console.log(`${feedbackScenes.length * 4} screenshots saved to ${directory}`);
