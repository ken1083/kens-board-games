import assert from 'node:assert/strict';
import { mkdir, readFile, writeFile } from 'node:fs/promises';
import { chromium } from 'playwright';
import { translate } from '../../src/i18n/runtime.js';
import { boardUrl, scenes } from './board-scenes.mjs';

const before = process.argv.includes('--before');
const base = process.env.TREASURE_HUNT_DEV_URL || 'http://127.0.0.1:5194';
const output = '.browser-check/treasure-hunt-board-followup';
const cases = [
    { id: 'two', title: '双人状态 · 300px', scene: { scenario: 'playing', seat: 0 }, width: 300, original: 'en' },
    { id: 'three', title: '三人状态 · 420px', scene: { scenario: 'playing', seat: 0, players: 3 }, width: 420, original: 'en' },
    { id: 'move', title: '移动提示 · 390px', scene: scenes.find(scene => scene.id === 'move-confirm'), width: 390, original: 'zh-CN' },
    { id: 'rankings', title: '排行榜 · 300px', scene: scenes.find(scene => scene.id === 'rankings'), width: 300, original: 'en' },
];
const locales = ['zh-CN', 'zh-TW', 'en'];
const results = [];
const errors = [];
await mkdir(output, { recursive: true });
const browser = await chromium.launch({ channel: 'chrome', headless: true });
const page = await browser.newPage({ reducedMotion: 'reduce' });
page.on('pageerror', error => errors.push(error.message));

async function inspect(entry, locale, width) {
    await page.setViewportSize({ width, height: width === 300 ? 710 : 844 });
    await page.goto(boardUrl(base, entry.scene, locale, true));
    await page.locator('.th-board').waitFor();
    if (entry.id === 'move') await page.locator('[data-treasure-confirm]').waitFor();
    if (entry.id === 'rankings') await page.locator('#treasure-hunt-ranking-title').waitFor();
    await page.evaluate(() => document.fonts.ready);
    return page.evaluate(() => {
        const textLines = node => {
            const range = document.createRange();
            range.selectNodeContents(node);
            return new Set([...range.getClientRects()].map(rect => rect.top)).size;
        };
        const header = document.querySelector('#treasure-hunt-ranking-title')?.closest('dialog')?.querySelector('thead th:last-child');
        return {
            viewportFits: document.documentElement.scrollWidth <= innerWidth + 1,
            intel: [...document.querySelectorAll('.th-intel-player')].map(player => {
                const details = player.querySelector('.th-player-details');
                const ring = player.querySelector('.th-player-ring').getBoundingClientRect();
                const block = details.getBoundingClientRect();
                const [start, treasure, position] = [...details.children].map(node => node.getBoundingClientRect());
                return {
                    treasureLines: textLines(details.children[1]),
                    sameRow: Math.abs(start.top - treasure.top) <= 1,
                    stacked: start.bottom <= treasure.top + 1 && treasure.bottom <= position.top + 1,
                    leftAligned: Math.max(start.left, treasure.left, position.left) - Math.min(start.left, treasure.left, position.left) <= 1,
                    centerOffset: Number(Math.abs((block.left + block.right - ring.left - ring.right) / 2).toFixed(2)),
                    contentOffset: Number(Math.abs((Math.min(start.left, treasure.left, position.left) + Math.max(start.right, treasure.right, position.right) - ring.left - ring.right) / 2).toFixed(2)),
                };
            }),
            header: header ? { lines: textLines(header), boxWidth: header.clientWidth, whiteSpace: getComputedStyle(header).whiteSpace } : null,
        };
    });
}

try {
    for (const entry of cases) {
        for (const locale of before ? [entry.original] : locales) {
            const widths = before ? [entry.width, ...(entry.id === 'three' ? [390, 419] : [])] : {
                two: [300, 390], three: [300, 390, 419, 420, 421], move: [390], rankings: [300, 390],
            }[entry.id];
            for (const width of widths) {
                const measurements = await inspect(entry, locale, width);
                if (!before) {
                    assert.ok(measurements.viewportFits);
                    if (entry.id === 'two' || (entry.id === 'three' && width > 420)) {
                        assert.ok(measurements.intel.every(player => player.treasureLines === 1 && player.sameRow), `${entry.id}/${locale}/${width} keeps Start and Treasure on one row`);
                    } else if (entry.id === 'three') {
                        assert.ok(measurements.intel.every(player => player.treasureLines === 1 && player.stacked && player.leftAligned && player.contentOffset <= 1), `${entry.id}/${locale}/${width} centers the left-aligned block below the ring`);
                    }
                    if (entry.id === 'move') {
                        const prompt = translate('treasure-hunt:action.chooseMove', locale, { name: 'You' });
                        await page.getByText(prompt, { exact: false }).waitFor();
                    }
                    if (entry.id === 'rankings' && locale === 'en' && width === 300) {
                        assert.equal(measurements.header.lines, 1, 'Steps left fits on one line at 300px');
                    }
                }
                const png = `${before ? 'before' : 'after'}-${entry.id}-${locale}-${width}.png`;
                if (width === entry.width || (before && entry.id === 'three' && width === 390)) {
                    await page.screenshot({ path: `${output}/${png}`, animations: 'disabled' });
                }
                results.push({ id: entry.id, locale, width, ...measurements });
            }
        }
    }
} finally {
    await browser.close();
}
assert.deepEqual(errors, []);
await writeFile(`${output}/${before ? 'before' : 'after'}.json`, JSON.stringify(results, null, 2));

if (!before) {
    const baseline = JSON.parse(await readFile(`${output}/before.json`, 'utf8'));
    const escape = value => String(value).replaceAll('&', '&amp;').replaceAll('<', '&lt;').replaceAll('"', '&quot;');
    const image = (png, alt) => `<a href="${png}"><img src="${png}" alt="${escape(alt)}"></a>`;
    const sections = cases.map(entry => {
        const beforeWidth = entry.width;
        assert.ok(baseline.some(row => row.id === entry.id && row.width === beforeWidth));
        const original = image(`before-${entry.id}-${entry.original}-${beforeWidth}.png`, `修改前 ${entry.original}`);
        const applied = locales.map(locale => `<article><h3>${locale}</h3><p><a href="${escape(boardUrl(base, entry.scene, locale, true))}">打开场景并调整视口</a></p>${image(`after-${entry.id}-${locale}-${entry.width}.png`, locale)}</article>`).join('');
        return `<section id="${entry.id}"><h2>${entry.title}</h2><div><article><h3>修改前 · ${entry.original}</h3><p>同场景与宽度</p>${original}</article>${applied}</div></section>`;
    }).join('');
    await writeFile(`${output}/index.html`, `<!doctype html><html lang="zh-CN"><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1"><title>寻宝之战 · 手机排版修订</title>
<style>body{max-width:1560px;margin:auto;padding:24px;background:#f4f1ec;color:#2e241b;font:15px/1.55 system-ui}section>div{display:grid;grid-template-columns:repeat(4,minmax(0,1fr));gap:12px}article{padding:12px;background:white;border:1px solid #dfd5c7;border-radius:10px}img{width:100%;display:block}a{color:#234f89}@media(max-width:900px){section>div{grid-template-columns:repeat(2,minmax(0,1fr))}}@media(max-width:550px){section>div{grid-template-columns:1fr}}</style>
<h1>寻宝之战 · 手机排版修订</h1><p><a href="#two">双人状态</a> · <a href="#three">三人状态</a> · <a href="#move">移动提示</a> · <a href="#rankings">排行榜</a> · <a href="../treasure-hunt-board-applied/index.html#sources">全部文案文件与行号</a></p>${sections}</html>`);
}
console.log(`${before ? 'Before' : 'After'} · ${results.length} browser measurements`);
