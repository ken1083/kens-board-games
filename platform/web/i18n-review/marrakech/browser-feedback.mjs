import assert from 'node:assert/strict';
import { execFileSync } from 'node:child_process';
import { mkdir, readFile, writeFile } from 'node:fs/promises';
import { createRequire } from 'node:module';
import { chromium } from 'playwright';
import { MARRAKECH_ERROR_KEYS, readMarrakechRecord } from '../../../../games/marrakech/shared/feedback.js';
import { renderMarrakechRecord } from '../../src/i18n/marrakechCopy.js';
import { translate } from '../../src/i18n/runtime.js';
import { bankruptcyFixScenes, feedbackSample, feedbackUrl, scenes as feedbackScenes } from './feedback-scenes.mjs';

const base = process.env.MARRAKECH_DEV_URL || 'http://127.0.0.1:5197';
const before = process.argv.includes('--before');
const bankruptcyFix = process.argv.includes('--bankruptcy-fix');
const scenes = bankruptcyFix ? bankruptcyFixScenes : feedbackScenes;
const baselineLocale = bankruptcyFix ? 'en' : 'zh-CN';
const locales = before ? [baselineLocale] : ['zh-CN', 'zh-TW', 'en'];
const folder = bankruptcyFix ? 'marrakech-bankruptcy-fix' : 'marrakech-feedback';
const baseline = `.browser-check/${folder}-before`;
const output = before ? baseline : `.browser-check/${folder}-applied`;
const root = process.cwd().replaceAll('\\', '/');
const viewport = { width: 390, height: 844 };
await mkdir(output, { recursive: true });

async function loadBaselineEngine() {
    const revision = bankruptcyFix ? 'bbe50d9' : '1fda22e';
    const source = execFileSync('git', [
        '-c', `safe.directory=${root}`, 'show', `${revision}:games/marrakech/backend/engine.js`,
    ], { encoding: 'utf8' }).replaceAll(/\.\.\/shared\/(constants|validator|feedback)\.js/g,
        (_, file) => new URL(`../../../../games/marrakech/shared/${file}.js`, import.meta.url).href);
    return (await import(`data:text/javascript;base64,${Buffer.from(source).toString('base64')}`)).default;
}

const engine = before ? await loadBaselineEngine() : undefined;
const samples = Object.fromEntries(scenes.map(scene => [scene.id, feedbackSample(scene, engine)]));
if (before) {
    if (!bankruptcyFix) for (const sample of Object.values(samples)) delete sample.code;
    await writeFile(`${output}/samples.json`, JSON.stringify(samples));
}

if (bankruptcyFix) {
    const { finalTurnBankruptcy, noRugAvailable } = samples;
    assert.equal(finalTurnBankruptcy.state.phase, before ? 'MOVE_ASSAM_TURN' : 'GAME_OVER');
    assert.deepEqual(finalTurnBankruptcy.state.players.map(player => player.rugsRemaining), [0, 0, 1]);
    assert.equal(noRugAvailable.state.players[0].rugsRemaining, before ? -1 : 0);
    const record = finalTurnBankruptcy.message;
    if (before) assert.equal(record.params.next, 'Alice');
    else {
        assert.equal(record.params.lastPlayerStanding, false);
        assert.deepEqual(record.params.lastAction.params, { name: 'Charlie', recipient: 'Alice', amount: 1 });
        assert.equal(record.params.scores.length, 2);
    }
}

function textFor(scene, locale) {
    const sample = samples[scene.id];
    if (before && !bankruptcyFix) return sample.error ?? sample.text;
    if (scene.kind === 'error') {
        if (before && !sample.error) return null;
        assert.equal(MARRAKECH_ERROR_KEYS[sample.code], `marrakech:${scene.key}`);
        return translate(MARRAKECH_ERROR_KEYS[sample.code], locale);
    }
    const record = readMarrakechRecord(sample.message);
    assert.ok(record);
    return renderMarrakechRecord(record, (key, params) => translate(key, locale, params), locale);
}

const browser = await chromium.launch({ channel: 'chrome', headless: true });
const items = [], checks = [], errors = [];
try {
    for (const locale of locales) {
        const page = await browser.newPage({ viewport, reducedMotion: 'reduce' });
        page.setDefaultTimeout(15000);
        page.on('pageerror', error => errors.push(error.message));
        for (const scene of scenes) {
            try {
                await page.goto(feedbackUrl(base, scene, locale, before), { waitUntil: 'domcontentloaded' });
                await page.waitForFunction(id => {
                    const { marrakechFeedbackError, marrakechFeedbackReady } = document.documentElement.dataset;
                    if (marrakechFeedbackError) throw new Error(marrakechFeedbackError);
                    return marrakechFeedbackReady === id;
                }, scene.id);
                const box = scene.kind === 'error' ? page.locator('[data-toast-type="error"]').last()
                    : page.locator(`[data-chat-entry="marrakech-feedback-${scene.id}"] .whitespace-pre-wrap`);
                const expected = textFor(scene, locale);
                if (expected === null) assert.equal(await box.count(), 0);
                else assert.ok(expected && (await box.textContent()).includes(expected), `Visible text: ${await box.textContent()}`);
                const screenshot = async width => {
                    const png = `${scene.id}-${locale}${width ? `-${width}` : ''}.png`;
                    await page.screenshot({ path: `${output}/${png}`, animations: 'disabled' });
                    items.push({ id: scene.id, locale, png, width });
                };
                await screenshot();
                if (!before && ['bankrupt', 'sharedWin', 'finalTurnBankruptcy'].includes(scene.id)) {
                    await page.setViewportSize({ width: 300, height: 720 });
                    await box.scrollIntoViewIfNeeded();
                    assert.ok(await box.evaluate(node => node.scrollWidth <= node.clientWidth + 1));
                    await screenshot(300);
                    await page.setViewportSize(viewport);
                    const node = await box.elementHandle();
                    const next = locales[(locales.indexOf(locale) + 1) % locales.length];
                    await page.evaluate(language => window.dispatchEvent(new StorageEvent('storage', {
                        key: 'boardgames.locale', newValue: language,
                    })), next);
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
await writeFile(`${output}/results.json`, JSON.stringify({ items, checks }, null, 2));
console.log(`${output}: ${items.length} screenshots, ${checks.length} live language checks.`);

if (!before) {
    const original = JSON.parse(await readFile(`${baseline}/results.json`, 'utf8'));
    const { parseExpression } = createRequire(import.meta.url)('@babel/parser');
    const sources = {};
    for (const locale of locales) {
        const file = `platform/web/src/i18n/locales/${locale}/marrakech.json`;
        const tree = parseExpression(await readFile(file, 'utf8'));
        sources[locale] = tree.properties.flatMap(group => group.value.properties.map(entry => ({
            key: `${group.key.value}.${entry.key.value}`, value: entry.value.value, file, line: entry.value.loc.start.line,
        })));
    }
    const esc = value => String(value).replaceAll('&', '&amp;').replaceAll('<', '&lt;').replaceAll('>', '&gt;').replaceAll('"', '&quot;');
    const picture = (png, label) => `<a href="${png}"><img loading="lazy" src="${png}" alt="${esc(label)}"></a>`;
    const sourceRows = (scene, locale) => {
        const keys = new Set();
        const sample = samples[scene.id];
        if (scene.kind === 'error') keys.add(MARRAKECH_ERROR_KEYS[sample.code].split(':')[1]);
        else renderMarrakechRecord(readMarrakechRecord(sample.message), (key, params) => {
            const id = key.split(':')[1];
            keys.add(id);
            for (const source of sources[locale]) if (source.key.startsWith(`${id}_`)) keys.add(source.key);
            return translate(key, locale, params);
        }, locale);
        return sources[locale].filter(source => keys.has(source.key)).map(source =>
            `<p><code>${source.key}</code><br>${esc(source.value)}<br><a href="/@fs/${root}/${source.file}#L${source.line}">${source.file}:${source.line}</a></p>`,
        ).join('');
    };
    const section = scene => {
        const old = original.items.find(row => row.id === scene.id);
        const columns = locales.map(locale => {
            const shot = items.find(row => row.id === scene.id && row.locale === locale && !row.width);
            return `<article><h3>${locale}</h3><p><a href="${esc(feedbackUrl(base, scene, locale))}">打开场景并调整视口</a></p>${picture(shot.png, locale)}<details><summary>文案与文件行号</summary>${sourceRows(scene, locale)}</details></article>`;
        }).join('');
        return `<section id="${scene.id}"><h2>${esc(scene.title)}</h2><div class="four"><article><h3>修改前 · ${baselineLocale}</h3><p><a href="${esc(feedbackUrl(base, scene, baselineLocale, true))}">打开修改前的场景</a></p>${picture(`../${folder}-before/${old.png}`, '修改前')}</article>${columns}</div></section>`;
    };
    const heading = bankruptcyFix ? '马拉喀什 · 破产结算与库存检查' : '马拉喀什 · 错误提示与公开记录';
    const intro = bankruptcyFix
        ? '两组固定局面分别运行修改前后的引擎。旧版在最后一轮破产后仍交接回合，零库存时也能铺毯。三语截图使用实际游戏界面，场景链接可调整视口。'
        : '修改前使用上一版引擎的原文。三语截图来自实际游戏界面，场景链接可调整视口。公开记录由引擎生成，错误场景模拟收到的反馈。';
    await writeFile(`${output}/index.html`, `<!doctype html><html lang="zh-CN"><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1"><title>${heading}</title><style>body{max-width:1700px;margin:auto;padding:24px;background:#f6f3ee;color:#30261e;font:15px/1.55 system-ui}section{margin-top:30px;border-top:1px solid #d9cbbc}.four{display:grid;grid-template-columns:repeat(4,minmax(0,1fr));gap:12px}article{min-width:0;padding:12px;background:white;border:1px solid #dfd5c7;border-radius:10px}img{width:100%;display:block}p{overflow-wrap:anywhere}a{color:#234f89}@media(max-width:900px){.four{grid-template-columns:repeat(2,minmax(0,1fr))}}@media(max-width:550px){.four{grid-template-columns:1fr}}</style><h1>${heading}</h1><p>${intro}</p><nav>${scenes.map(scene => `<a href="#${scene.id}">${esc(scene.title)}</a>`).join(' · ')} · <a href="#narrow">300px</a></nav>${scenes.map(section).join('')}<section id="narrow"><h2>300px 长消息</h2><div class="four">${items.filter(row => row.width).map(row => `<article><h3>${row.id} · ${row.locale}</h3>${picture(row.png, row.locale)}</article>`).join('')}</div></section></html>`);
}
