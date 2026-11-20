import assert from 'node:assert/strict';
import { readFile, writeFile } from 'node:fs/promises';
import { createRequire } from 'node:module';
import { boardUrl, scenes } from './board-scenes.mjs';

const base = process.env.TREASURE_HUNT_DEV_URL || 'http://127.0.0.1:5194';
const current = '.browser-check/treasure-hunt-board-applied';
const previous = '.browser-check/treasure-hunt-board-before';
const [before, after] = await Promise.all([previous, current].map(async folder => (
    JSON.parse(await readFile(`${folder}/results.json`, 'utf8'))
)));
const locales = ['zh-CN', 'zh-TW', 'en'];
const { parseExpression } = createRequire(import.meta.url)('@babel/parser');
const sources = [];
for (const locale of locales) for (const namespace of ['treasure-hunt', 'common']) {
    const file = `platform/web/src/i18n/locales/${locale}/${namespace}.json`;
    const tree = parseExpression(await readFile(file, 'utf8'));
    for (const group of tree.properties.filter(item => item.value.type === 'ObjectExpression')) {
        for (const entry of group.value.properties) {
            const key = `${group.key.value}.${entry.key.value}`;
            if (namespace === 'common' && !['gameFeedback.loading', 'navigation.backToLobby'].includes(key)) continue;
            sources.push({ locale, key: `${namespace}:${key}`, file, line: entry.value.loc.start.line, value: entry.value.value });
        }
    }
}
assert.equal(before.length, scenes.length);
assert.equal(after.filter(row => !row.width).length, scenes.length * locales.length);
const escape = value => String(value).replaceAll('&', '&amp;').replaceAll('<', '&lt;').replaceAll('>', '&gt;').replaceAll('"', '&quot;');
const screenshot = (png, alt) => `<a href="${png}"><img loading="lazy" src="${png}" alt="${escape(alt)}"></a>`;
const sections = scenes.map(scene => {
    const original = before.find(row => row.id === scene.id);
    const translations = locales.map(locale => {
        const row = after.find(item => item.id === scene.id && item.locale === locale && !item.width);
        return `<article><h3>${locale}</h3><p><a href="${escape(boardUrl(base, scene, locale, true))}" target="_blank">打开并调整视口</a></p>${screenshot(row.png, `${scene.title} ${locale}`)}</article>`;
    }).join('');
    return `<section id="${scene.id}"><h2>${escape(scene.title)}</h2><div class="four"><article><h3>修改前</h3><p>旧页面</p>${screenshot(`../treasure-hunt-board-before/${original.png}`, `${scene.title} 修改前`)}</article>${translations}</div></section>`;
}).join('\n');
const sourceTable = ['board', 'action', 'intel', 'cell', 'rankings', 'common'].map(group => {
    const rows = sources.filter(row => group === 'common' ? row.key.startsWith('common:') : row.key.startsWith(`treasure-hunt:${group}.`));
    return `<details id="source-${group}"><summary>${group} · ${rows.length} 条</summary><div class="three">${locales.map(locale => `<article><h3>${locale}</h3>${rows.filter(row => row.locale === locale).map(row => `<p><code>${row.key}</code><br>${escape(row.value)}<br><a href="/@fs/D:/OnlineGames/.worktrees/bilingual-i18n/${row.file}#L${row.line}">${row.file}:${row.line}</a></p>`).join('')}</article>`).join('')}</div></details>`;
}).join('');
await writeFile(`${current}/index.html`, `<!doctype html><html lang="zh-CN"><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1"><title>Treasure Hunt 三语棋盘验收</title>
<style>body{max-width:1700px;margin:auto;padding:24px;font:15px/1.55 system-ui;background:#f4f1ec;color:#2e241b}a{color:#234f89}nav a{display:inline-block;margin:4px 12px 4px 0}section{margin-top:30px;border-top:1px solid #d9cbbc}.four,.three{display:grid;gap:12px}.four{grid-template-columns:repeat(4,minmax(0,1fr))}.three{grid-template-columns:repeat(3,minmax(0,1fr))}article{min-width:0;background:#fff;border:1px solid #dfd5c7;border-radius:10px;padding:12px}article img{width:100%;max-height:880px;object-fit:contain}details{padding:7px;margin-bottom:8px}summary{cursor:pointer}p{overflow-wrap:anywhere}@media(max-width:900px){.four{grid-template-columns:repeat(2,minmax(0,1fr))}}@media(max-width:580px){.four,.three{grid-template-columns:1fr}}</style>
<h1>寻宝之战 · 棋盘文案三语验收</h1><p>每组按修改前、简中、繁中、英文排列。链接打开实际游戏场景，可以调整视口。选格、关闭排名和无效数据的链接使用本地预览辅助。</p>
<nav>${scenes.map(scene => `<a href="#${scene.id}">${escape(scene.title)}</a>`).join('')}<a href="#widths">窄屏 / 桌面</a><a href="#sources">文案文件与行号</a></nav>
${sections}
<section id="widths"><h2>300px / 1440px</h2><div class="three">${after.filter(item => item.width).map(item => `<article><h3>${item.id} · ${item.locale} · ${item.width}px</h3>${screenshot(item.png, `${item.id} ${item.locale} ${item.width}px`)}</article>`).join('')}</div></section>
<section id="sources"><h2>文案文件与行号</h2>${sourceTable}</section></html>`);
console.log(`${current}/index.html · ${sources.length} source lines`);
