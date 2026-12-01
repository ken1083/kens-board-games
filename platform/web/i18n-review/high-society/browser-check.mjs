import assert from 'node:assert/strict';
import { mkdir, readFile, writeFile } from 'node:fs/promises';
import { fileURLToPath } from 'node:url';
import { chromium } from 'playwright';
import { HIGH_SOCIETY_ERROR_KEYS } from '../../../../games/high-society/shared/feedback.js';
import { renderHighSocietyRecord } from '../../src/i18n/highSocietyCopy.js';
import { translate } from '../../src/i18n/runtime.js';
import { scenes } from './feedback-scenes.mjs';

const base = process.env.HIGH_SOCIETY_DEV_URL || 'http://127.0.0.1:5197';
const directory = '.browser-check/high-society-feedback-applied';
const locales = [['zh-CN', '简体中文'], ['zh-TW', '繁體中文'], ['en', 'English']];
const esc = value => String(value).replaceAll('&', '&amp;').replaceAll('<', '&lt;').replaceAll('>', '&gt;').replaceAll('"', '&quot;');
const links = (scene, locale, legacy = false) => {
    const query = new URLSearchParams({ mode: (scene.timeout || scene.offline) && !legacy ? 'live' : 'view', seat: 0, locale, highSocietyFeedback: scene.id });
    if (legacy) query.set('legacyFeedback', '1');
    return `${base}/dev/high-society/${scene.scenario}?${query}`;
};
await mkdir(directory, { recursive: true });
const browser = await chromium.launch({ channel: 'chrome' });

async function capture(scene, locale, legacy = false) {
    const page = await browser.newPage({ viewport: { width: 390, height: scene.lastRecords ? 1024 : 844 }, reducedMotion: 'reduce' });
    const pageErrors = [];
    page.on('pageerror', error => pageErrors.push(error.message));
    try {
        await page.goto(links(scene, locale, legacy));
        const ready = await page.waitForFunction(() => {
            const { highSocietyFeedbackReady, highSocietyFeedbackError } = document.documentElement.dataset;
            return highSocietyFeedbackReady || highSocietyFeedbackError;
        }, undefined, { timeout: 30000 });
        assert.equal(await ready.jsonValue(), scene.id);
        assert.equal(await page.locator('html').getAttribute('lang'), locale);
        const t = (key, params) => translate(key, locale, params);
        const toast = page.locator('[data-toast-type="error"]');
        if (scene.error || scene.timeout) {
            const expected = scene.error
                ? legacy ? scene.error.error : t(HIGH_SOCIETY_ERROR_KEYS[scene.error.code])
                : legacy ? '未能确认操作，请检查连接后重试。' : t('high-society:feedback.timeout');
            assert.equal(await toast.locator('p').innerText(), expected);
            if (scene.timeout && !legacy) assert.equal(await page.locator('.hsm-play').getAttribute('aria-busy'), 'false');
        } else if (scene.offline) {
            const notice = page.locator('[data-offline-notice]');
            assert.equal(await notice.count(), 1);
            assert.equal(await toast.count(), 0, 'Disconnects have one notice and no spurious restore-timeout toast');
            assert.ok(await page.locator('[data-hs-action="pass"]').isDisabled());
            if (scene.offline === 'manual') {
                assert.equal(await notice.getByRole('status').innerText(), t('room:connection.lost'));
                assert.equal(await notice.getByRole('button').innerText(), t('room:connection.reconnect'));
            } else {
                assert.equal(await notice.getByRole('status').innerText(), t('room:connection.reconnecting'));
                assert.equal(await notice.getByRole('button').count(), 0);
            }
        } else {
            const records = JSON.parse(await page.locator('html').getAttribute('data-high-society-entries'));
            if (scene.lastRecords) {
                assert.equal(records.length, scene.lastRecords);
                assert.ok(await page.locator('[data-chat-entry^="auction-"]').evaluateAll(entries => entries.every(entry => {
                    const clip = entry.closest('[data-chat-scroll]').getBoundingClientRect();
                    const box = entry.getBoundingClientRect();
                    return box.top >= clip.top - 1 && box.bottom <= clip.bottom + 1;
                })), 'The full auction sequence fits in its comparison screenshot');
            }
            for (const [index, record] of records.entries()) {
                const expected = legacy ? record.text : renderHighSocietyRecord(record.message, t);
                assert.ok((await page.locator(`[data-chat-entry="auction-${index}"]`).innerText()).includes(expected), expected);
            }
        }
        assert.ok(await page.evaluate(() => document.documentElement.scrollWidth <= document.documentElement.clientWidth));
        await page.screenshot({ path: `${directory}/${scene.id}-${legacy ? 'before' : locale}.png`, animations: 'disabled' });
        if (scene.id === 'stale-action' && locale === 'en') {
            await toast.getByRole('button').click();
            await toast.waitFor({ state: 'detached' });
        }
        if (scene.offline === 'manual') {
            const notice = page.locator('[data-offline-notice]');
            await notice.getByRole('button').click();
            await notice.waitFor({ state: 'detached' });
            await page.locator('[data-hs-action="pass"]:enabled').waitFor();
        }
        assert.deepEqual(pageErrors, []);
    } finally {
        await page.close();
    }
}

try {
    for (const scene of scenes) {
        if (scene.timeout || scene.offline) {
            for (const [locale] of locales) await capture(scene, locale);
            if (scene.timeout) await capture(scene, 'zh-CN', true);
            console.log(`${scene.id}: ${scene.timeout ? 4 : 3} captures verified`);
            continue;
        }
        const cases = locales.map(([locale]) => capture(scene, locale));
        cases.push(capture(scene, 'zh-CN', true));
        const results = await Promise.allSettled(cases);
        const failed = results.filter(result => result.status === 'rejected');
        if (failed.length) throw new AggregateError(failed.map(result => result.reason), scene.id);
        console.log(`${scene.id}: ${cases.length} captures verified`);
    }
} finally {
    await browser.close();
}

async function readCopy(locale, namespace, include = () => true) {
    const path = fileURLToPath(new URL(`../../src/i18n/locales/${locale}/${namespace}.json`, import.meta.url)).replaceAll('\\', '/');
    const entries = new Map();
    let section;
    (await readFile(path, 'utf8')).split(/\r?\n/).forEach((line, index) => {
        if (/^  "\w+": \{$/.test(line)) section = line.split('"')[1];
        const row = /^    "(\w+)": (".*"),?$/.exec(line);
        if (!row) return;
        const key = `${section}.${row[1]}`;
        if (include(key)) entries.set(`${namespace}:${key}`, { text: JSON.parse(row[2]), line: index + 1, path });
    });
    return entries;
}
const reviewColumns = await Promise.all(locales.map(async ([locale]) => new Map([
    ...await readCopy(locale, 'high-society', key => /^(errors|feedback|records)\./.test(key)),
    ...await readCopy(locale, 'room', key => ['connection.reconnecting', 'connection.lost', 'connection.reconnect'].includes(key)),
])));

const copyRows = [...reviewColumns[0].keys()].map(key => `<tr><th scope="row">${key}</th>${reviewColumns.map(entries => {
    const entry = entries.get(key);
    return `<td>${esc(entry.text)}<br><code>${esc(entry.path)}:${entry.line}</code></td>`;
}).join('')}</tr>`).join('');

const labels = {
    'game-over': '对局结束', 'invalid-action': '无法识别的操作', 'wrong-phase': '阶段限制',
    'not-your-turn': '还未轮到你', 'stale-action': '牌桌状态已更新', 'card-not-in-hand': '钱牌不在手上',
    'bid-not-higher': '出价未超过最高价', timeout: '操作确认超时', offline: '断线 · 手动重连',
    reconnecting: '断线 · 自动重连',
    'normal-auction': '开局、出价、无退款退场、付款与得牌', refund: '退场并退款',
    'reverse-auction': '逆向竞拍退场、付款与失礼弃牌', 'faux-pas-pending': '失礼延迟生效',
    'faux-pas-voided': '失礼作废奢侈品', passe: '获得过气牌', scandal: '获得丑闻牌',
    'final-green': '声望牌与第四张绿牌',
};
const cards = scenes.map(scene => `<section id="${scene.id}"><h2>${labels[scene.id]}</h2><div class="frames">${[
    ...(!scene.offline ? [['before', '旧文案']] : []), ...locales,
].map(([locale, label]) => {
    const file = `${scene.id}-${locale}.png`;
    return `<figure><figcaption>${label}${locale === 'before' ? '' : ` · <a href="${esc(links(scene, locale))}" target="_blank" rel="noopener">打开场景</a>`}</figcaption><a href="${file}"><img alt="${label}" src="${file}" loading="lazy"></a></figure>`;
}).join('')}</div></section>`).join('');

await writeFile(`${directory}/index.html`, `<!doctype html><html lang="zh-CN"><meta charset="utf-8"><meta name="viewport" content="width=device-width, initial-scale=1">
<title>High Society 三语反馈</title><style>
body{font:16px system-ui,sans-serif;margin:24px auto;max-width:1680px;padding:0 16px;background:#f6f5f0;color:#201d19} a{color:#21597b} nav{display:flex;flex-wrap:wrap;gap:12px}
.frames{display:grid;grid-template-columns:repeat(auto-fit,minmax(min(100%,250px),1fr));gap:14px} figure{margin:0} img{display:block;width:100%;max-width:390px;border:1px solid #ccc} figcaption{padding:8px 0}
table{border-collapse:collapse;width:100%;background:white} th,td{text-align:left;border:1px solid #ccc;padding:10px;vertical-align:top} td code{color:#554;overflow-wrap:anywhere} section{margin:30px 0}
</style><h1>High Society 三语错误与公开记录</h1>
<p>实际游戏界面，默认 390 × 844。逆向竞拍用 390 × 1024 展示完整记录。错误的旧文案用当前 toast 容器展示。共享横幅在需要手动重连时显示按钮。</p>
<nav>${scenes.map(({id}) => `<a href="#${id}">${labels[id]}</a>`).join('')}<a href="#copy">文案与行号</a></nav>
${cards}<section id="copy"><h2>文案与行号</h2><table><thead><tr><th>词条</th>${locales.map(([, label]) => `<th>${label}</th>`).join('')}</tr></thead><tbody>${copyRows}</tbody></table></section></html>`);
console.log(`${base}/@fs/${fileURLToPath(new URL('../../../../', import.meta.url)).replaceAll('\\', '/')}${directory}/index.html`);
