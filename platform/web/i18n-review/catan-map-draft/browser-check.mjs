import assert from 'node:assert/strict';
import { mkdir, readFile, writeFile } from 'node:fs/promises';
import { createRequire } from 'node:module';
import { resolve } from 'node:path';
import { chromium } from 'playwright';
import { translate } from '../../src/i18n/runtime.js';

const copyFile = 'platform/web/i18n-review/catan-map-draft/copy.json';
const source = await readFile(copyFile, 'utf8');
const copy = JSON.parse(source);
const { parseExpression } = createRequire(import.meta.url)('@babel/parser');
const output = '.browser-check/catan-map-applied';
const base = 'http://127.0.0.1:5190';
const locales = ['zh-CN', 'zh-TW', 'en'];
const plain = value => value.replaceAll('**', '');
const html = value => String(value).replaceAll('&', '&amp;').replaceAll('<', '&lt;').replaceAll('>', '&gt;').replaceAll('"', '&quot;');
const index = [];

function collect(node, file, path) {
    if (node.type === 'ObjectExpression') for (const property of node.properties) collect(property.value, file, [...path, property.key.value]);
    else if (node.type === 'ArrayExpression') node.elements.forEach((item, offset) => collect(item, file, [...path, offset + 1]));
    else if (node.type === 'StringLiteral' && path.at(-1) !== 'emoji') index.push({ file, path: path.join(' / '), value: node.value, line: node.loc.start.line });
}

const propertyValue = (object, key) => object.properties.find(property => property.key.value === key).value;

async function checkChapter(page, reader, draft) {
    await reader.locator('.rr-directory summary').click();
    await reader.getByRole('button', { name: draft.chapter.label, exact: true }).click();
    const chapter = reader.locator('[data-rule-section]').filter({ has: page.getByRole('heading', { name: draft.chapter.title, exact: true }) });
    assert.equal(await chapter.getAttribute('data-selected'), 'true');
    assert.equal(await chapter.locator(':scope > p').textContent(), plain(draft.chapter.body));
    const groups = chapter.locator(':scope > .rr-list > li');
    assert.equal(await groups.count(), draft.chapter.list.length);
    for (const [index, group] of draft.chapter.list.entries()) {
        const renderedGroup = groups.nth(index);
        assert.equal(await renderedGroup.locator(':scope > strong').textContent(), plain(group.text));
        assert.deepEqual(await renderedGroup.locator('li').allTextContents(), group.list.map(plain));
    }
    const settings = reader.locator('[data-rule-section]').filter({ has: page.getByRole('heading', { name: '地图、变体与计时', exact: true }) });
    const mapEntry = settings.locator(':scope > .rr-list > li').first();
    assert.equal(await mapEntry.innerText(), plain(draft.settingsMap));
    return { chapter, mapEntry };
}

await mkdir(output, { recursive: true });
const browser = await chromium.launch({ channel: 'chrome', headless: true });
try {
    for (const locale of locales) {
        const draft = copy[locale];
        const page = await browser.newPage({ viewport: { width: 390, height: 844 } });
        const errors = [];
        page.on('pageerror', error => errors.push(error.message));
        const file = `platform/web/src/i18n/locales/${locale}/games.json`;
        const catalogSource = await readFile(file, 'utf8');
        const { catan } = JSON.parse(catalogSource);
        assert.deepEqual(catan.roomSettings.map.description.list, draft.room);
        assert.deepEqual(catan.rules, { mapComposition: draft.chapter, settingsMap: draft.settingsMap });
        const ast = parseExpression(catalogSource);
        const mapList = ['catan', 'roomSettings', 'map', 'description', 'list'].reduce(propertyValue, ast);
        collect(mapList, resolve(file), [locale, 'room']);
        collect(['catan', 'rules'].reduce(propertyValue, ast), resolve(file), [locale, 'rules']);

        const t = key => translate(key, locale);
        await page.goto(`${base}/catan/DRAF?locale=${locale}&roomScene=host-open&capture=1`);
        await page.getByText(t('games:catan.roomSettings.map.label'), { exact: true }).locator('..')
            .getByRole('button', { name: t('room:configuration.help'), exact: true }).click();
        const help = page.locator('.variant-description:visible');
        assert.deepEqual(await help.locator('li').allTextContents(), draft.room.map(plain));
        await help.locator('..').screenshot({ path: `${output}/room-${locale}.png`, style: 'body > small { visibility: hidden !important; }' });

        await page.goto(`${base}/catan?locale=${locale}&capture=1`);
        await page.getByRole('button', { name: t('menu:tabs.rules'), exact: true }).click();
        const rules = page.locator('.gm-rules:visible');
        const { chapter, mapEntry } = await checkChapter(page, rules, draft);
        await chapter.screenshot({ path: `${output}/rules-${locale}.png`, style: '.rr-navigation, body > small { visibility: hidden !important; }' });
        await mapEntry.screenshot({ path: `${output}/settings-${locale}.png`, style: '.rr-navigation, body > small { visibility: hidden !important; }' });

        await page.goto(`${base}/dev/catan/mid-game?mode=view&seat=0&locale=${locale}&capture=1`);
        await page.locator('[data-game-hub-trigger]:visible').click();
        await page.getByRole('button', { name: t('common:gameHub.rulesTab'), exact: true }).click();
        await checkChapter(page, page.locator('.rp-root:visible'), draft);
        assert.deepEqual(errors, []);
        await page.close();
        console.log(`${locale} production Room, GameMenu, and in-game rule panel passed.`);
    }

    const panels = [['room', '房间选图提示'], ['rules', '规则里的地图构成'], ['settings', '房间设置中的地图索引']];
    await writeFile(`${output}/index.html`, `<!doctype html><meta charset="utf-8"><meta name="viewport" content="width=device-width, initial-scale=1"><title>Catan 地图正式文案</title>
<style>body{background:#f5f7fa;color:#202830;margin:24px;font:15px/1.55 system-ui}main{max-width:1260px;margin:auto}nav a{margin-right:16px}.shots{display:grid;grid-template-columns:repeat(3,minmax(0,1fr));gap:12px}figure{margin:0;background:#e9edf2;padding:8px;border-radius:8px}figcaption{margin-bottom:8px;font-weight:700}img{display:block;max-width:100%;margin:auto}table{border-collapse:collapse;width:100%;background:white}td,th{padding:7px;border:1px solid #ddd;text-align:left;overflow-wrap:anywhere}code{font-size:12px}@media(max-width:760px){.shots{grid-template-columns:1fr}}</style>
<main><h1>Catan 地图正式文案</h1><p>Room、游戏菜单和对局规则面板均使用正式词典。截图来自本地预览。</p><nav>${panels.map(([id, label]) => `<a href="#${id}">${label}</a>`).join('')}<a href="#copy">逐条文案与行号</a></nav>
${panels.map(([id, label]) => `<section id="${id}"><h2>${label}</h2><div class="shots">${locales.map(locale => `<figure><figcaption>${locale}</figcaption><a href="${id}-${locale}.png"><img src="${id}-${locale}.png" alt="${label} ${locale}"></a></figure>`).join('')}</div></section>`).join('')}
<section id="copy"><h2>逐条文案与行号</h2><table><thead><tr><th>位置</th><th>正式文案</th><th>文件和行号</th></tr></thead><tbody>${index.map(row => `<tr><td>${html(row.path)}</td><td>${html(row.value)}</td><td><code>${html(row.file.replaceAll('\\', '/'))}:${row.line}</code></td></tr>`).join('')}</tbody></table></section></main>`);
} finally {
    await browser.close();
}
