import assert from 'node:assert/strict';
import { readFile, writeFile } from 'node:fs/promises';
import { fileURLToPath } from 'node:url';
import { createRequire } from 'node:module';
import { entries, locales, localeFields, productionKey } from './catalog.mjs';

const { parseExpression } = createRequire(import.meta.url)('@babel/parser');
const root = fileURLToPath(new URL('../../../../', import.meta.url)).replaceAll('\\', '/');
const output = root + '.browser-check/room-draft/';
const result = JSON.parse(await readFile(output + 'results.json', 'utf8'));
const positions = new Map();
const escape = value => String(value).replaceAll('&', '&amp;').replaceAll('<', '&lt;').replaceAll('>', '&gt;').replaceAll('"', '&quot;');
const astCache = new Map();
async function sourcePosition(locale, fullKey) {
    const [namespace, key] = fullKey.split(':');
    const file = `platform/web/src/i18n/locales/${locale}/${namespace}.json`;
    if (!astCache.has(file)) astCache.set(file, parseExpression(await readFile(root + file, 'utf8')));
    let node = astCache.get(file);
    for (const part of key.split('.')) node = node?.type === 'ArrayExpression'
        ? node.elements[Number(part)] : node?.properties?.find(property => property.key.value === part)?.value;
    assert.equal(node?.type, 'StringLiteral', `${locale} ${fullKey}`);
    return { file, line: node.loc.start.line, absolute: root + file, value: node.value };
}
for (const entry of entries) {
    const key = productionKey(entry);
    if (!key) continue;
    const fields = {};
    for (const locale of locales) fields[localeFields[locale]] = await sourcePosition(locale, key);
    if (entry.en_one) for (const suffix of ['_one', '_other']) fields['en' + suffix] = await sourcePosition('en', key + suffix);
    positions.set(entry.key, fields);
}
const fileLink = position => `<button class="copy" data-copy="${escape(position.absolute + ':' + position.line)}">复制路径</button> <code>${escape(position.file + ':' + position.line)}</code>`;
const copyRows = entries.map(entry => {
    const fields = positions.get(entry.key);
    return `<tr class="entry"><th>${escape(productionKey(entry) ?? entry.key)}<small>${fields ? escape(entry.key) : '系统聊天候选，后续批次'}</small>${entry.params?.length ? '<small>参数：' + escape(entry.params.join(', ')) + '</small>' : ''}</th>
<td><details><summary>迁移前来源（${entry.sources.length}）</summary>${entry.sources.map(source => `<p><code>${escape(source.file + ':' + source.line)}</code><br>${escape(source.text)}</p>`).join('')}</details></td>
${locales.map(locale => {
    const field = localeFields[locale];
    if (!fields) return `<td>${escape(entry[field])}</td>`;
    const position = fields[field];
    return `<td>${escape(position.value)}<p>${fileLink(position)}</p>${locale === 'en' && fields.en_one ? '<p><b>one:</b> ' + escape(fields.en_one.value) + '<br>' + fileLink(fields.en_one) + '</p><p><b>other:</b> ' + escape(fields.en_other.value) + '<br>' + fileLink(fields.en_other) + '</p>' : ''}</td>`;
}).join('')}</tr>`;
}).join('');
const html = `<!doctype html><html lang="zh-CN"><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1"><title>Room · 三语文案审阅</title>
<style>body{margin:0;padding:24px;background:#eff2f5;color:#25313c;font:15px/1.6 system-ui}header,section{max-width:1320px;margin:0 auto 30px}section{background:white;padding:20px;border-radius:12px}nav{display:flex;flex-wrap:wrap;gap:10px}a{color:#135e80}h2{margin-top:0}.shots{display:grid;grid-template-columns:repeat(3,minmax(0,1fr));gap:16px}figure{margin:0;min-width:0}figcaption{font-weight:700;margin-bottom:8px}img{width:100%;border:1px solid #dce2e8;border-radius:8px}small{display:block;color:#66717f;font-size:12px}.notice{border-left:4px solid #d97706;padding:12px;background:#fffbeb;color:#78350f}.table-wrap{overflow:auto}table{border-collapse:collapse;min-width:1220px;font-size:13px}th,td{border:1px solid #dbe2e8;padding:10px;vertical-align:top;min-width:210px;text-align:left}th{min-width:180px}code{font-size:11px;overflow-wrap:anywhere}.copy{font:12px system-ui}input{width:min(600px,90%);padding:10px;margin-bottom:16px}@media(max-width:760px){.shots{grid-template-columns:1fr}body{padding:12px}}</style>
<header><h1>Room · 简体／台湾繁体／English</h1><p class="notice">截图使用正式Room、通知组件与正式词典。5190预览的数据和请求均为浏览器本地模拟。</p>
<p>${positions.size}项可定位文案，另有两项系统聊天候选。${result.scenes.length}种场景／${result.captures}张实际三语截图。</p>
<p><a href="http://127.0.0.1:5190/for-sale/DRAF?locale=zh-CN&roomScene=host-open">打开可操作Room预览</a> · <a href="#copy-index">全部词条／文件与行号</a> · <a href="results.json">运行结果</a></p>
<p>场景边界：进行中／观战与回到游戏截图单独展示Room的备用分支。正常开始或恢复进行中房间时，服务端会向已有成员（含观战者）发送GAME_STARTED，页面随即进入游戏。“恢复请求被拒绝”仅模拟失败回调，“成员身份失效并返回菜单”仅模拟REJOIN_FAILED事件，真实房间／成员校验失败通常同时发送两者。两张截图使用同一提示文案，分别保留各自页面行为。</p>
<nav>${result.scenes.map(scene => `<a href="#${scene.id}">${escape(scene.title)}</a>`).join(' · ')}</nav></header>
${result.scenes.map(scene => `<section id="${scene.id}"><h2>${escape(scene.title)}</h2><p><a href="http://127.0.0.1:5190/${scene.gameId}/DRAF?locale=zh-CN&roomScene=${scene.scene}">打开初始场景</a>。截图为操作后的状态。确认、结果与帮助需点击对应控件触发。</p><div class="shots">${locales.map(locale => `<figure><figcaption>${locale}</figcaption><a href="${scene.id}-${locale}.png"><img loading="lazy" src="${scene.id}-${locale}.png" alt="${escape(scene.title)} ${locale} 截图"></a></figure>`).join('')}</div></section>`).join('')}
<section id="copy-index"><h2>所有词条与文件行号</h2><p>路径和行号指向正式词典对应字段。修改后运行browser-check.mjs和gallery.mjs更新静态截图及行号。</p><input id="filter" placeholder="搜索语义key、原文、译文或文件"><div class="table-wrap"><table><thead><tr><th>语义key／归属</th><th>原文与使用位置</th><th>简体中文</th><th>繁體中文（台灣）</th><th>English</th></tr></thead><tbody>${copyRows}</tbody></table></div></section>
<script>document.querySelector('#filter').addEventListener('input',event=>{const value=event.target.value.toLowerCase();document.querySelectorAll('tr.entry').forEach(row=>row.hidden=!row.textContent.toLowerCase().includes(value));});document.querySelectorAll('button.copy').forEach(button=>button.onclick=()=>navigator.clipboard.writeText(button.dataset.copy).then(()=>button.textContent='已复制'));</script></html>`;
await writeFile(output + 'index.html', html);
await writeFile(output + 'source-index.json', JSON.stringify(Object.fromEntries(positions), null, 2));
console.log(JSON.stringify({ entries: entries.length, scenes: result.scenes.length, screenshots: result.captures, sourceRows: positions.size }));
