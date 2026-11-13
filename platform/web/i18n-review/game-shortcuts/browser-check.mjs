import assert from 'node:assert/strict';
import { mkdir, readFile, writeFile } from 'node:fs/promises';
import { createRequire } from 'node:module';
import { resolve } from 'node:path';
import { chromium } from 'playwright';
import { translate } from '../../src/i18n/runtime.js';
import { supportedLanguages as locales } from '../../src/i18n/resources.js';

const { parse, parseExpression } = createRequire(import.meta.url)('@babel/parser');
const base = process.env.GAMEHUB_DEV_URL || 'http://127.0.0.1:5190';
const output = '.browser-check/game-shortcuts-applied';
const scenarios = {
    'treasure-hunt': 'opening', marrakech: 'opening', 'battle-line': 'fresh-tactics',
    catan: 'mid-game', 'no-thanks': 'fresh', 'high-society': 'opening', 'for-sale': 'opening-bid',
};
const commonNotes = ['shortcutPause', 'shortcutOverlays', 'shortcutModifiers'].map(key => 'common:roomPanel.' + key);
const resources = ['sheep', 'wheat', 'ore'].map(key => 'games:glyphs.' + key);
const html = value => String(value).replaceAll('&', '&amp;').replaceAll('<', '&lt;').replaceAll('>', '&gt;');
const location = (file, line) => resolve(file).replaceAll('\\', '/') + ':' + line;

function visit(node, callback) {
    if (!node || typeof node.type !== 'string') return;
    callback(node);
    for (const value of Object.values(node)) {
        if (Array.isArray(value)) value.forEach(child => visit(child, callback));
        else visit(value, callback);
    }
}

function copyKey(node) {
    if (node?.type === 'CallExpression' && node.callee.name === 't' && node.arguments[0]?.type === 'StringLiteral') {
        return 'shortcuts:' + node.arguments[0].value;
    }
}

function readEntries(source) {
    const entries = [];
    const add = (node, kind, key, detail, bindings = []) =>
        entries.push({ line: node.loc.start.line, kind, key, detail, bindings });
    visit(parse(source, { sourceType: 'module', plugins: ['jsx'] }), node => {
        if (node.type === 'ArrayExpression') {
            const [label, bindings, detail] = node.elements;
            const key = copyKey(label);
            if (!key || bindings?.type !== 'ArrayExpression') return;
            if (copyKey(detail)) {
                const chords = bindings.elements.map(binding => binding.elements.map(key => key.value));
                add(label, 'action', key, copyKey(detail), chords);
            } else if (node.elements.length === 2) add(label, 'heading', key);
        } else if (node.type === 'ObjectProperty' && node.key.name === 'title' && copyKey(node.value)) {
            add(node.value, 'heading', copyKey(node.value));
        } else if (node.type === 'JSXElement' && ['h3', 'li'].includes(node.openingElement.name.name)) {
            const key = copyKey(node.children[0]?.expression);
            if (key) add(node, node.openingElement.name.name === 'h3' ? 'heading' : 'note', key);
        }
    });
    return entries;
}

async function indexCatalog(locale, namespace) {
    const file = `platform/web/src/i18n/locales/${locale}/${namespace}.json`;
    const index = new Map();
    function walk(node, path) {
        if (node.type === 'ObjectExpression') {
            for (const { key, value } of node.properties) walk(value, [...path, key.value]);
        } else if (node.type === 'StringLiteral') {
            index.set(namespace + ':' + path.join('.'), { text: node.value, location: location(file, node.loc.start.line) });
        }
    }
    walk(parseExpression(await readFile(file, 'utf8')), []);
    return index;
}

const copy = new Map();
for (const locale of locales) {
    const indexes = await Promise.all(['shortcuts', 'common', 'games'].map(namespace => indexCatalog(locale, namespace)));
    copy.set(locale, new Map(indexes.flatMap(index => [...index])));
}
function field(locale, key) {
    const result = copy.get(locale).get(key);
    assert.ok(result?.text.trim(), `${locale} is missing ${key}`);
    return result;
}

const games = [];
for (const [id, scenario] of Object.entries(scenarios)) {
    const file = `games/${id}/frontend/${id === 'catan' ? 'components/hud/' : ''}KeyBindingsContent.jsx`;
    const entries = readEntries(await readFile(file, 'utf8'));
    assert.ok(entries.some(entry => entry.kind === 'action'), id + ' has shortcuts');
    games.push({ id, scenario, file, entries });
}
const allEntries = games.flatMap(game => game.entries);
const usedKeys = new Set(allEntries.flatMap(entry => entry.detail ? [entry.key, entry.detail] : [entry.key]));
for (const locale of locales) {
    const catalogKeys = [...copy.get(locale).keys()].filter(key => key.startsWith('shortcuts:'));
    assert.deepEqual(new Set(catalogKeys), usedKeys, locale + ' shortcut catalog coverage');
}

async function checkGuide(guide, entries, locale) {
    const actions = entries.filter(entry => entry.kind === 'action');
    const rows = guide.locator('.game-keybindings-row');
    assert.deepEqual(await rows.locator('dt').allTextContents(), actions.map(entry => field(locale, entry.key).text));
    const actualKeys = await rows.evaluateAll(elements => elements.map(row =>
        [...row.querySelectorAll('.game-keycaps-binding')].map(binding => [...binding.querySelectorAll('kbd')].map(key => key.textContent))));
    assert.deepEqual(actualKeys, actions.map(entry => entry.bindings));
    for (const [index, entry] of actions.entries()) {
        const detail = field(locale, entry.detail).text;
        const labels = [...detail.matchAll(/\{\{(\w+)\}\}/g)].map(([, key]) => field(locale, 'games:glyphs.' + key).text);
        const condition = rows.nth(index).locator('.game-keybindings-condition');
        const glyphs = condition.locator('svg[role="img"]');
        assert.deepEqual(await glyphs.evaluateAll(elements => elements.map(element => element.getAttribute('aria-label'))), labels);
        assert.deepEqual(await glyphs.locator('title').allTextContents(), labels);
        let glyphIndex = 0;
        const expected = detail.replace(/\{\{\w+\}\}/g, () => labels[glyphIndex++]).replaceAll('**', '');
        assert.equal(await condition.textContent(), expected, entry.detail);
        const emphasis = [...detail.matchAll(/\*\*([^*]+)\*\*/g)].map(([, text]) => text);
        assert.deepEqual(await condition.locator('strong').allTextContents(), emphasis);
    }
    for (const { kind, key } of entries) {
        if (kind === 'heading') await guide.getByRole('heading', { name: field(locale, key).text, exact: true }).waitFor();
        if (kind === 'note') await guide.getByText(field(locale, key).text, { exact: true }).waitFor();
    }
    const [heading, ...notes] = commonNotes.map(key => field(locale, key).text);
    await guide.getByRole('heading', { name: heading, exact: true }).waitFor();
    for (const note of notes) await guide.getByText(note, { exact: true }).waitFor();
    assert.deepEqual(await rows.first().evaluate(row => {
        const keys = getComputedStyle(row.querySelector('.game-keybindings-keys'));
        const copy = getComputedStyle(row.querySelector('.game-keybindings-condition'));
        return [keys.alignSelf, copy.textAlign, copy.whiteSpace];
    }), ['start', 'start', 'pre-line']);
}

await mkdir(output, { recursive: true });
const browser = await chromium.launch({ channel: 'chrome', headless: true });
try {
    for (const { id, scenario, entries } of games) {
        for (const locale of locales) {
            const page = await browser.newPage({ viewport: { width: 390, height: 844 } });
            page.setDefaultTimeout(10000);
            const errors = [];
            page.on('pageerror', error => errors.push(error.message));
            await page.goto(`${base}/dev/${id}/${scenario}?mode=view&seat=0&locale=${locale}&capture=1`);
            await page.getByRole('button', { name: translate('common:navigation.more', locale), exact: true }).click();
            const menu = page.locator('#game-more-menu:popover-open');
            await menu.getByRole('button', { name: translate('common:help.keyboard', locale), exact: true }).click();
            const panel = page.locator('.game-members-panel');
            const guide = panel.locator('.game-room-keybindings');
            await checkGuide(guide, entries, locale);
            await page.screenshot({ path: `${output}/${id}-phone-${locale}.png`, style: 'body > small { visibility: hidden !important; }' });
            await page.setViewportSize({ width: 320, height: 640 });
            assert.ok(await guide.evaluate(element => element.scrollWidth <= element.clientWidth + 1), id + ' guide fits at 320px');
            await page.setViewportSize({ width: 390, height: 844 });
            const height = await guide.evaluate(element => Math.ceil(element.getBoundingClientRect().height));
            await page.setViewportSize({ width: 390, height: height + 320 });
            await panel.evaluate(element => { element.style.height = 'auto'; });
            await panel.screenshot({ path: `${output}/${id}-full-${locale}.png` });
            await page.keyboard.press('Escape');
            await panel.waitFor({ state: 'hidden' });
            await page.keyboard.press('s');
            await page.locator('dialog.settings-panel[open]').waitFor({ state: 'visible' });
            assert.deepEqual(errors, []);
            await page.close();
        }
        console.log(`${id}: ${entries.length} groups in three languages, key bindings, layout and Settings shortcut verified.`);
    }
} finally {
    await browser.close();
}

const code = text => '<code>' + html(text) + '</code>';
const cell = ({ text, location }) => html(text).replace(/\*\*([^*]+)\*\*/g, '<strong>$1</strong>').replaceAll('\n', '<br>')
    + '<br><small>' + code(location) + '</small>';
const table = (entries, file) => `<table><thead><tr><th>键位 / 组件</th><th>简中</th><th>繁中</th><th>English</th></tr></thead><tbody>${entries.map(({ bindings = [], line, key, detail }) =>
    `<tr><td>${html(bindings.map(chord => chord.join(' + ')).join(' / '))}<br>${code(file ? location(file, line) : key)}</td>${locales.map(locale =>
        `<td>${[key, detail].filter(Boolean).map(fieldKey => cell(field(locale, fieldKey))).join('<br>')}</td>`).join('')}</tr>`).join('')}</tbody></table>`;
const pictures = (id, mode) => `<div class="shots">${locales.map(locale =>
    `<figure><figcaption>${locale}</figcaption><a href="${id}-${mode}-${locale}.png"><img loading="lazy" src="${id}-${mode}-${locale}.png" alt="${id} ${locale}"></a></figure>`).join('')}</div>`;
const title = id => html(translate(`games:${id}.name`, 'zh-CN'));
await writeFile(output + '/index.html', `<!doctype html><html lang="zh-CN"><meta charset="utf-8"><meta name="viewport" content="width=device-width, initial-scale=1"><title>游戏快捷键 · 三语截图</title>
<style>body{font:15px/1.55 system-ui;margin:24px auto;max-width:1200px;padding:0 12px;background:#f4f6f8;color:#202830}nav a{margin-right:14px}.shots{display:grid;grid-template-columns:repeat(3,minmax(0,1fr));gap:12px}figure{margin:0}img{width:100%;display:block}table{border-collapse:collapse;background:white;width:100%;margin:12px 0}td,th{border:1px solid #ccd3db;padding:8px;vertical-align:top;overflow-wrap:anywhere}td code{word-break:break-all}summary{cursor:pointer}section{margin:28px 0}@media(max-width:740px){.shots{grid-template-columns:1fr}}</style>
<h1>七款游戏的快捷键说明</h1><p>简中、繁中和英文实装截图。展开完整面板可查看全部内容。</p>
<nav>${games.map(({ id }) => `<a href="#${id}">${title(id)}</a>`).join('')}<a href="#shared">共用暂停说明</a><a href="#glyphs">Catan 图标名称</a></nav>
${games.map(({ id, file, entries }) => `<section id="${id}"><h2>${title(id)}</h2>${pictures(id, 'phone')}<details><summary>展开三语完整面板截图</summary>${pictures(id, 'full')}</details><details open><summary>逐项文案和编辑行号</summary>${table(entries, file)}</details></section>`).join('')}
<section id="shared"><h2>共用暂停说明</h2>${table(commonNotes.map(key => ({ key })))}</section>
<section id="glyphs"><h2>Catan 图标悬浮和读屏名称</h2>${table(resources.map(key => ({ key })))}</section></html>`);
console.log(`Captured ${games.length * locales.length * 2} screenshots and indexed ${allEntries.length} guide groups.`);
