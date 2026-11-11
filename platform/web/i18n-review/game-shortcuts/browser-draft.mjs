import assert from 'node:assert/strict';
import { mkdir, readFile, writeFile } from 'node:fs/promises';
import { createRequire } from 'node:module';
import { resolve } from 'node:path';
import { chromium } from 'playwright';
import { translate } from '../../src/i18n/runtime.js';
import { simplifiedOverrides, translations } from './copy-draft.mjs';

const { parse } = createRequire(import.meta.url)('@babel/parser');
const base = process.env.GAMEHUB_DEV_URL || 'http://127.0.0.1:5190';
const output = '.browser-check/game-shortcuts-draft';
const locales = ['zh-CN', 'zh-TW', 'en'];
const scenarios = {
    'treasure-hunt': 'opening', marrakech: 'opening', 'battle-line': 'fresh-tactics',
    catan: 'mid-game', 'no-thanks': 'fresh', 'high-society': 'opening', 'for-sale': 'opening-bid',
};
const screenshotStyle = 'body > small { visibility: hidden !important; }';
const html = value => String(value).replaceAll('&', '&amp;').replaceAll('<', '&lt;').replaceAll('>', '&gt;');

function visit(node, callback) {
    if (!node || typeof node.type !== 'string') return;
    callback(node);
    for (const value of Object.values(node)) {
        if (Array.isArray(value)) value.forEach(child => visit(child, callback));
        else visit(value, callback);
    }
}

function readEntries(source) {
    const entries = [];
    const add = (node, kind, fields, keys = []) => entries.push({ line: node.loc.start.line, kind, fields, keys });
    visit(parse(source, { sourceType: 'module', plugins: ['jsx'] }), node => {
        if (node.type === 'ArrayExpression') {
            const [label, bindings, detail] = node.elements;
            if (label?.type !== 'StringLiteral') return;
            if (bindings?.type === 'ArrayExpression' && detail?.type === 'StringLiteral') {
                const keys = bindings.elements.map(binding => binding.elements.map(key => key.value));
                add(label, 'action', [label.value, detail.value], keys);
            } else if (bindings?.type === 'ArrayExpression' && node.elements.length === 2) {
                add(label, 'heading', [label.value]);
            }
        } else if (node.type === 'VariableDeclarator' && node.id.name === 'closeRules') {
            for (const { elements: [label, detail] } of node.init.elements) {
                add(label, 'action', [label.value, detail.value], [['Esc']]);
            }
        } else if (node.type === 'ObjectProperty' && node.key.name === 'title' && node.value.type === 'StringLiteral') {
            add(node.value, 'heading', [node.value.value]);
        } else if (node.type === 'JSXElement' && ['h3', 'li'].includes(node.openingElement.name.name)) {
            const [content] = node.children;
            if (node.children.length === 1 && content.type === 'JSXText') {
                add(node, node.openingElement.name.name === 'h3' ? 'heading' : 'note', [content.value.trim()]);
            }
        }
    });
    return entries.sort((a, b) => a.line - b.line);
}

const games = [];
for (const [id, scenario] of Object.entries(scenarios)) {
    const file = `games/${id}/frontend/${id === 'catan' ? 'components/hud/' : ''}KeyBindingsContent.jsx`;
    const entries = readEntries(await readFile(file, 'utf8'));
    const words = translations[id];
    assert.deepEqual(entries.map(entry => entry.line), Object.keys(words).map(Number), id + ' draft covers every source row');
    for (const entry of entries) {
        const translation = words[entry.line];
        assert.equal(translation.length, entry.fields.length * 2);
        entry.copy = [simplifiedOverrides[id]?.[entry.line] ?? entry.fields,
            translation.filter((_, index) => index % 2 === 0),
            translation.filter((_, index) => index % 2 === 1)];
        for (const fields of entry.copy) {
            assert.equal(fields.length, entry.fields.length);
            for (const [index, field] of fields.entries()) {
                assert.ok(field.trim().length);
                assert.deepEqual(field.match(/\{\{\w+\}\}/g), entry.fields[index].match(/\{\{\w+\}\}/g));
            }
        }
    }
    games.push({ id, scenario, file, entries });
}

async function applyInBrowserOnly(page, game, localeIndex) {
    const replacements = new Map();
    for (const { fields, copy } of game.entries) {
        for (const [index, original] of fields.entries()) {
            const draft = copy[localeIndex][index];
            assert.ok(!replacements.has(original) || replacements.get(original) === draft, game.id + ' ambiguous copy for ' + original);
            replacements.set(original, draft);
        }
    }
    // Only the preview browser receives the draft module. The real component renders all key caps and resource icons.
    await page.route(url => decodeURI(url.pathname).endsWith('/' + game.file), async route => {
        const response = await route.fetch();
        const source = await response.text();
        const edits = [];
        const matched = new Set();
        visit(parse(source, { sourceType: 'module', plugins: ['jsx'] }), node => {
            if (node.type !== 'StringLiteral' || !replacements.has(node.value)) return;
            matched.add(node.value);
            edits.push([node.start, node.end, JSON.stringify(replacements.get(node.value))]);
        });
        assert.deepEqual([...replacements.keys()].filter(value => !matched.has(value)), [], game.id + ' browser module text');
        const draft = edits.sort(([a], [b]) => b - a).reduce((body, [start, end, value]) =>
            body.slice(0, start) + value + body.slice(end), source);
        await route.fulfill({ response, body: draft });
    });
}

async function checkGuide(guide, game, localeIndex) {
    const actions = game.entries.filter(entry => entry.kind === 'action');
    const headings = game.entries.filter(entry => entry.kind === 'heading');
    const notes = game.entries.filter(entry => entry.kind === 'note');
    const rows = guide.locator('.game-keybindings-row');
    assert.deepEqual(await rows.locator('dt').allTextContents(), actions.map(entry => entry.copy[localeIndex][0]));
    const actualKeys = await rows.evaluateAll(elements => elements.map(row =>
        [...row.querySelectorAll('.game-keycaps-binding')].map(binding => [...binding.querySelectorAll('kbd')].map(key => key.textContent))));
    assert.deepEqual(actualKeys, actions.map(entry => entry.keys), game.id + ' original key combinations');
    for (const [index, entry] of actions.entries()) {
        const detail = entry.copy[localeIndex][1];
        const labels = [...detail.matchAll(/\{\{(\w+)\}\}/g)]
            .map(([, key]) => translate('games:glyphs.' + key, locales[localeIndex]));
        const condition = rows.nth(index).locator('.game-keybindings-condition');
        if (labels.length) {
            assert.equal(await condition.locator('svg[role="img"]').count(), labels.length);
            await condition.locator('svg[role="img"]').evaluateAll((glyphs, names) => {
                for (const [index, glyph] of glyphs.entries()) {
                    glyph.setAttribute('aria-label', names[index]);
                    glyph.querySelector('title').textContent = names[index];
                }
            }, labels);
        }
        let glyphIndex = 0;
        const expected = detail.replace(/\{\{\w+\}\}/g, () => labels[glyphIndex++]);
        assert.equal(await condition.textContent(), expected);
    }
    for (const { copy } of headings) await guide.getByRole('heading', { name: copy[localeIndex][0], exact: true }).waitFor();
    for (const { copy } of notes) await guide.getByText(copy[localeIndex][0], { exact: true }).waitFor();
}

await mkdir(output, { recursive: true });
const browser = await chromium.launch({ channel: 'chrome', headless: true });
try {
    for (const game of games) {
        for (const [localeIndex, locale] of locales.entries()) {
            const page = await browser.newPage({ viewport: { width: 390, height: 844 } });
            page.setDefaultTimeout(10000);
            const errors = [];
            page.on('pageerror', error => errors.push(error.message));
            await applyInBrowserOnly(page, game, localeIndex);
            await page.goto(`${base}/dev/${game.id}/${game.scenario}?mode=view&seat=0&locale=${locale}&capture=1`);
            await page.getByRole('button', { name: translate('common:navigation.more', locale), exact: true }).click();
            const menu = page.locator('#game-more-menu:popover-open');
            await menu.getByRole('button', { name: translate('common:help.keyboard', locale), exact: true }).click();
            const panel = page.locator('.game-members-panel');
            const guide = panel.locator('.game-room-keybindings');
            await checkGuide(guide, game, localeIndex);
            await page.screenshot({ path: `${output}/${game.id}-phone-${locale}.png`, style: screenshotStyle });
            await page.setViewportSize({ width: 320, height: 640 });
            assert.ok(await guide.evaluate(element => element.scrollWidth <= element.clientWidth + 1), game.id + ' guide fits at 320px');
            await page.setViewportSize({ width: 390, height: 844 });
            const height = await guide.evaluate(element => Math.ceil(element.getBoundingClientRect().height));
            await page.setViewportSize({ width: 390, height: height + 320 });
            await panel.evaluate(element => { element.style.height = 'auto'; });
            await panel.screenshot({ path: `${output}/${game.id}-full-${locale}.png`, style: screenshotStyle });
            assert.deepEqual(errors, []);
            await page.close();
        }
        console.log(`${game.id}: three locales, ${game.entries.length} entries and original key combinations verified.`);
    }

    const groups = games.map(game => ({ ...game, title: translate(`games:${game.id}.name`, 'zh-CN') }));
    const glyphRows = [];
    for (const locale of locales) {
        const file = `platform/web/src/i18n/locales/${locale}/games.json`;
        const source = (await readFile(file, 'utf8')).split(/\r?\n/);
        for (const key of ['sheep', 'wheat', 'ore']) {
            const line = source.findIndex(text => text.trim().startsWith(`"${key}":`)) + 1;
            assert.ok(line > 0);
            glyphRows.push([locale, translate('games:glyphs.' + key, locale), resolve(file).replaceAll('\\', '/') + ':' + line]);
        }
    }
    const pictures = (id, mode) => `<div class="shots">${locales.map(locale => `<figure><figcaption>${locale}</figcaption><a href="${id}-${mode}-${locale}.png"><img loading="lazy" src="${id}-${mode}-${locale}.png" alt="${id} ${locale}"></a></figure>`).join('')}</div>`;
    const lines = groups.reduce((total, game) => total + game.entries.length, 0);
    await writeFile(output + '/index.html', `<!doctype html><html lang="zh-CN"><meta charset="utf-8"><meta name="viewport" content="width=device-width, initial-scale=1"><title>游戏快捷键 · 三语草稿</title>
<style>body{font:15px/1.55 system-ui;margin:24px auto;max-width:1200px;padding:0 12px;background:#f4f6f8;color:#202830}nav a{margin-right:14px}.shots{display:grid;grid-template-columns:repeat(3,minmax(0,1fr));gap:12px}figure{margin:0}img{width:100%;display:block}table{border-collapse:collapse;background:white;width:100%;margin:12px 0}td,th{border:1px solid #ccd3db;padding:8px;vertical-align:top;overflow-wrap:anywhere}td code{word-break:break-all}summary{cursor:pointer}section{margin:28px 0}@media(max-width:740px){.shots{grid-template-columns:1fr}}</style>
<h1>七款游戏的快捷键说明</h1><p>简中、繁中和英文草稿，共 ${lines} 组。截图使用现有快捷键面板。展开长截图可以连续阅读整份指南。</p>
<nav>${groups.map(({ id, title }) => `<a href="#${id}">${html(title)}</a>`).join('')}<a href="#glyphs">Catan 图标名称</a></nav>
${groups.map(({ id, title, entries, file }) => `<section id="${id}"><h2>${html(title)}</h2>${pictures(id, 'phone')}<details><summary>展开三语完整面板截图</summary>${pictures(id, 'full')}</details><details open><summary>逐项文案和源码行号</summary><table><thead><tr><th>按键和源码</th><th>简中</th><th>繁中</th><th>English</th></tr></thead><tbody>${entries.map(entry => `<tr><td>${html(entry.keys.map(keys => keys.join(' + ')).join(' / '))}<br><code>${html(resolve(file).replaceAll('\\', '/') + ':' + entry.line)}</code></td>${entry.copy.map(fields => `<td>${fields.map((field, index) => index === 0 ? '<strong>' + html(field) + '</strong>' : '<br>' + html(field)).join('')}</td>`).join('')}</tr>`).join('')}</tbody></table></details></section>`).join('')}
<section id="glyphs"><h2>Catan 图标悬浮和读屏名称</h2><table><thead><tr><th>语言</th><th>文案</th><th>源码</th></tr></thead><tbody>${glyphRows.map(([locale, text, file]) => `<tr><td>${locale}</td><td>${html(text)}</td><td><code>${html(file)}</code></td></tr>`).join('')}</tbody></table></section></html>`);
    console.log(`Captured 42 screenshots and indexed ${lines} groups in three languages.`);
} finally {
    await browser.close();
}
