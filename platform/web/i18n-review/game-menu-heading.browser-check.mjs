import assert from 'node:assert/strict';
import { mkdir, readFile, writeFile } from 'node:fs/promises';
import { chromium } from 'playwright';
import { translate } from '../src/i18n/runtime.js';

const base = 'http://127.0.0.1:5194';
const dir = '.browser-check/game-menu-heading';
const games = ['treasure-hunt', 'for-sale'];
const locales = ['zh-CN', 'zh-TW', 'en'];
const url = (game, locale) => `${base}/${game}?locale=${locale}&rulesChapter=intro`;
const results = [];

await mkdir(`${dir}/applied`, { recursive: true });
const browser = await chromium.launch({ channel: 'chrome', headless: true });
try {
    for (const width of [320, 390, 1440]) {
        for (const locale of locales) {
            const page = await browser.newPage({ viewport: { width, height: 900 }, reducedMotion: 'reduce' });
            for (const game of games) {
                await page.goto(url(game, locale), { waitUntil: 'domcontentloaded' });
                await page.waitForFunction(() => document.documentElement.dataset.rulesChapterReady === 'intro');
                await page.evaluate(() => document.fonts.ready);
                const heading = page.locator('h1:visible');
                assert.equal(await heading.count(), 1);
                assert.equal(await heading.textContent(), translate(`games:${game}.name`, locale));
                assert.ok(!(await page.locator('p:visible').allTextContents()).includes(translate(`games:${game}.name`, 'en')));
                const offset = await heading.evaluate((title, narrow) => {
                    const icon = title.previousElementSibling.getBoundingClientRect();
                    const name = title.getBoundingClientRect();
                    return narrow ? (icon.top + icon.height / 2) - (name.top + name.height / 2)
                        : (icon.left + icon.width / 2) - (name.left + name.width / 2);
                }, width < 1024);
                assert.ok(Math.abs(offset) <= 1, `${game} ${locale} at ${width}px · ${offset}px`);
                assert.ok(await page.evaluate(() => document.documentElement.scrollWidth <= innerWidth + 1));
                const png = `${game}-${width}-${locale}.png`;
                if (width !== 320) await page.screenshot({ path: `${dir}/applied/${png}`, animations: 'disabled' });
                results.push({ game, locale, width, offset });
            }
            await page.close();
        }
    }
} finally { await browser.close(); }

const file = 'platform/web/src/pages/GameMenu.jsx';
const titleLines = (await readFile(file, 'utf8')).split(/\r?\n/)
    .flatMap((line, index) => line.includes('>{gameDef.name_ch}</h1>') ? [index + 1] : []);
assert.equal(titleLines.length, 2);
const source = (path, line) => `<a href="/@fs/D:/OnlineGames/.worktrees/bilingual-i18n/${path}#L${line}">${path}:${line}</a>`;
const nameSources = {};
for (const locale of locales) {
    const path = `platform/web/src/i18n/locales/${locale}/games.json`;
    const lines = (await readFile(path, 'utf8')).split(/\r?\n/);
    for (const game of games) {
        const start = lines.findIndex(line => line.trim() === `"${game}": {`);
        const name = lines.findIndex((line, index) => index > start && line.trimStart().startsWith('"name":'));
        assert.ok(start >= 0 && name > start);
        nameSources[`${game}:${locale}`] = source(path, name + 1);
    }
}
const image = path => `<a href="${path}"><img src="${path}" alt="菜单截图" loading="lazy"></a>`;
const sections = games.flatMap(game => [390, 1440].map(width => `<section id="${game}-${width}"><h2>${translate(`games:${game}.name`, 'zh-CN')} · ${width} px</h2><div class="grid"><article><h3>修改前 · zh-CN</h3>${image(`before/${game}-${width}.png`)}</article>${locales.map(locale => `<article><h3>${locale}</h3><a href="${url(game, locale).replaceAll('&', '&amp;')}">打开菜单并调整视口</a>${image(`applied/${game}-${width}-${locale}.png`)}<p>${nameSources[`${game}:${locale}`]}</p></article>`).join('')}</div></section>`)).join('');
await writeFile(`${dir}/results.json`, JSON.stringify(results, null, 2));
await writeFile(`${dir}/index.html`, `<!doctype html><html lang="zh-CN"><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1"><title>游戏菜单 · 标题对照</title><style>body{max-width:1760px;margin:auto;padding:24px;background:#f4f1ec;color:#2e241b;font:15px/1.55 system-ui}section{margin-top:30px;border-top:1px solid #d9cbbc}.grid{display:grid;grid-template-columns:repeat(4,minmax(0,1fr));gap:12px}article{min-width:0;padding:12px;background:white;border:1px solid #dfd5c7;border-radius:10px;overflow-wrap:anywhere}img{width:100%;display:block;margin-top:8px}a{color:#234f89}@media(max-width:900px){.grid{grid-template-columns:repeat(2,minmax(0,1fr))}}@media(max-width:550px){.grid{grid-template-columns:1fr}}</style><h1>游戏菜单 · 标题对照</h1><p>桌面标题 ${source(file, titleLines[0])} · 窄屏标题 ${source(file, titleLines[1])}</p>${sections}</html>`);
console.log(`${results.length} menu heading checks, 12 applied screenshots.`);
