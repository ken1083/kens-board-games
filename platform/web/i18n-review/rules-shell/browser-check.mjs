import assert from 'node:assert/strict';
import { mkdir, readFile, writeFile } from 'node:fs/promises';
import { resolve } from 'node:path';
import { chromium } from 'playwright';
import { LOCALE_STORAGE_KEY } from '../../src/core/contexts/locale.js';
import { translate } from '../../src/i18n/runtime.js';

const base = process.env.GAMEHUB_DEV_URL || 'http://127.0.0.1:5190';
const output = '.browser-check/rules-shell-applied';
const locales = ['zh-CN', 'zh-TW', 'en'];
const scenarios = [
    'battle-line/dense-battlefield', 'catan/mid-game', 'for-sale/opening-bid',
    'high-society/opening', 'marrakech/opening', 'no-thanks/fresh', 'treasure-hunt/opening',
];
const pdfGames = new Set(['battle-line', 'for-sale', 'high-society', 'marrakech', 'no-thanks']);
const html = value => String(value).replaceAll('&', '&amp;').replaceAll('<', '&lt;')
    .replaceAll('>', '&gt;').replaceAll('"', '&quot;');
const errors = [];

async function checkReader(reader, t, hasPdf) {
    const contents = reader.locator('.rr-directory');
    await contents.waitFor();
    const count = await reader.locator('[data-rule-section]').count();
    assert.equal((await contents.locator('summary').textContent()).trim(), t('rules.contents') + count);
    assert.equal(await contents.locator('nav').getAttribute('aria-label'), t('rules.contents'));
    const pdf = reader.locator('.rr-rulebook');
    assert.equal(await pdf.count(), Number(hasPdf));
    if (hasPdf) {
        assert.ok((await pdf.innerText()).includes(t('rules.pdf')));
        assert.ok((await pdf.innerText()).includes(t('rules.pdfNote')));
        assert.equal(await pdf.getAttribute('target'), '_blank');
    }
    for (const [selector, key] of [
        ['.rr-note > strong', 'note'], ['.rr-example > strong', 'example'], ['.rr-source > span', 'credits'],
    ]) {
        for (const label of await reader.locator(selector).allTextContents()) assert.equal(label, t('rules.' + key));
    }
}

async function expectFocused(button) {
    await button.evaluate(element => {
        if (document.activeElement !== element) throw new Error('Expected focus on ' + element.getAttribute('aria-label'));
    });
}

const screenshotStyle = 'body > small { visibility: hidden !important; }';
await mkdir(output, { recursive: true });
const browser = await chromium.launch({ channel: 'chrome', headless: true });
try {
    const page = await browser.newPage({ viewport: { width: 390, height: 844 } });
    page.setDefaultTimeout(8000);
    page.on('pageerror', error => errors.push(error.message));
    for (const locale of locales) {
        const t = key => translate(key, locale);
        const route = '?locale=' + locale + '&capture=1';
        for (const scenario of scenarios) {
            const game = scenario.split('/')[0];
            await page.goto(base + '/' + game + route);
            await page.getByRole('button', { name: t('menu:tabs.rules'), exact: true }).click();
            const menu = page.locator('.gm-rules:visible');
            await checkReader(menu, t, pdfGames.has(game));
            await page.screenshot({ path: `${output}/${game}-menu-${locale}.png`, style: screenshotStyle });

            await page.goto(base + '/dev/' + scenario + route + '&mode=view&seat=0');
            const opener = page.getByRole('button', { name: t('gameHub.open'), exact: true }).first();
            await opener.click();
            const dialog = page.getByRole('dialog', { name: t('gameHub.dialog'), exact: true });
            const close = dialog.getByRole('button', { name: t('gameHub.close'), exact: true });
            await expectFocused(close);
            await dialog.getByRole('button', { name: t('gameHub.rulesTab'), exact: true }).click();
            const panel = dialog.locator('.rp-root');
            assert.equal(await panel.getAttribute('aria-label'), t('rules.reader'));
            await checkReader(panel, t, pdfGames.has(game));
            await panel.locator('.rr-directory summary').click();
            await page.screenshot({ path: `${output}/${game}-game-${locale}.png`, style: screenshotStyle });
            if (game === 'catan' && locale === 'zh-CN') {
                const directory = panel.locator('.rr-directory');
                await directory.getByRole('button').nth(1).click();
                await page.evaluate(key => window.dispatchEvent(new StorageEvent('storage', { key, newValue: 'en' })), LOCALE_STORAGE_KEY);
                const switched = page.getByRole('dialog', { name: 'Chat and rules', exact: true });
                assert.equal(await switched.locator('[data-rule-section]').nth(1).getAttribute('data-selected'), 'true');
                assert.equal(await switched.locator('.rr-directory nav').getAttribute('aria-label'), 'Contents');
                await page.getByRole('button', { name: 'Close chat and rules', exact: true }).click();
                await expectFocused(page.getByRole('button', { name: 'Open chat and rules', exact: true }).first());
            } else {
                await close.click();
                await expectFocused(opener);
            }
        }
        console.log(`${locale}: seven game menus and seven in-game rule panels passed.`);
    }

    await page.setViewportSize({ width: 1440, height: 900 });
    for (const locale of locales) {
        const t = key => translate(key, locale);
        await page.goto(base + '/dev/catan/mid-game?mode=view&seat=0&capture=1&locale=' + locale);
        await page.getByRole('button', { name: t('gameHub.collapse'), exact: true }).click();
        await page.getByRole('button', { name: t('gameHub.expand'), exact: true }).click();
        await page.getByRole('button', { name: t('gameHub.switchRules'), exact: true }).click();
        await checkReader(page.locator('.rp-root:visible'), t, false);
        await page.screenshot({ path: `${output}/desktop-${locale}.png`, style: screenshotStyle });
        await page.getByRole('button', { name: t('gameHub.collapse'), exact: true }).click();
        await page.getByRole('button', { name: t('gameHub.openRules'), exact: true }).click();
        await page.locator('.rp-root:visible').waitFor();
    }

    const empty = await browser.newPage({ viewport: { width: 390, height: 844 } });
    empty.on('pageerror', error => errors.push(error.message));
    // A local browser fixture omits rulebook data while rendering the real reader.
    await empty.route(/\/i18n\/gameCopy\.js(?:\?|$)/, async route => {
        const response = await route.fetch();
        const source = await response.text();
        const fixture = source.replace(/(export function localizeGameRules\([^)]*\)\s*{)/, '$1\n return undefined;');
        assert.notEqual(source, fixture);
        await route.fulfill({ response, body: fixture });
    });
    for (const locale of locales) {
        await empty.goto(base + '/catan?capture=1&locale=' + locale);
        await empty.getByRole('button', { name: translate('menu:tabs.rules', locale), exact: true }).click();
        const reader = empty.locator('.gm-rules:visible');
        assert.equal(await reader.locator('.rr-empty').innerText(), translate('rules.empty', locale));
        assert.equal(await reader.locator('.rr-directory').count(), 0);
        await empty.screenshot({ path: `${output}/empty-${locale}.png`, style: screenshotStyle });
    }
    assert.deepEqual(errors, []);

    const rows = [];
    for (const locale of locales) {
        const file = `platform/web/src/i18n/locales/${locale}/common.json`;
        const source = await readFile(file, 'utf8');
        const catalog = JSON.parse(source);
        const lines = source.split(/\r?\n/);
        for (const namespace of ['rules', 'gameHub']) {
            const start = lines.findIndex(line => line.trim() === `"${namespace}": {`);
            for (const [key, value] of Object.entries(catalog[namespace])) {
                const line = lines.findIndex((text, index) => index > start && text.trim().startsWith(`"${key}":`)) + 1;
                assert.ok(line > start + 1);
                rows.push([locale, namespace + '.' + key, value, resolve(file).replaceAll('\\', '/') + ':' + line]);
            }
        }
        const menuFile = file.replace('common.json', 'menu.json');
        const menuLines = (await readFile(menuFile, 'utf8')).split(/\r?\n/);
        const ruleTitle = menuLines.findIndex(line => line.trim().startsWith('"rules": "')) + 1;
        assert.ok(ruleTitle > 0);
        rows.push([locale, 'menu:tabs.rules', translate('menu:tabs.rules', locale), resolve(menuFile).replaceAll('\\', '/') + ':' + ruleTitle]);
    }
    const groups = scenarios.flatMap(scenario => {
        const game = scenario.split('/')[0];
        const name = translate(`games:${game}.name`, 'zh-CN');
        return [[game + '-menu', name + ' · 游戏菜单'], [game + '-game', name + ' · 对局规则面板']];
    }).concat([['desktop', 'Catan · 桌面侧栏'], ['empty', '无规则说明 · 模拟缺少规则数据']]);
    await writeFile(output + '/index.html', `<!doctype html><html lang="zh-CN"><meta charset="utf-8"><meta name="viewport" content="width=device-width, initial-scale=1"><title>规则阅读器 · 三语实页</title>
<style>body{margin:24px auto;max-width:1220px;padding:0 12px;background:#f6f7f9;color:#1f2937;font:15px/1.55 system-ui}nav a{margin-right:12px}.shots{display:grid;grid-template-columns:repeat(3,minmax(0,1fr));gap:12px}figure{margin:0}img{width:100%;display:block}table{border-collapse:collapse;width:100%;background:white}td,th{padding:8px;border:1px solid #ccd3db;overflow-wrap:anywhere}@media(max-width:740px){.shots{grid-template-columns:1fr}}</style>
<h1>规则阅读器 · 正式三语文案</h1><p>七款游戏的菜单和对局入口。无规则场景使用浏览器夹具，规则阅读器使用正式组件。</p>
<nav><a href="#copy">逐项文案和行号</a>${groups.map(([id, label]) => `<a href="#${id}">${html(label)}</a>`).join('')}</nav>
${groups.map(([id, label]) => `<section id="${id}"><h2>${html(label)}</h2><div class="shots">${locales.map(locale => `<figure><figcaption>${locale}</figcaption><a href="${id}-${locale}.png"><img loading="lazy" src="${id}-${locale}.png" alt="${html(label)} ${locale}"></a></figure>`).join('')}</div></section>`).join('')}
<section id="copy"><h2>逐项文案和文件行号</h2><table><thead><tr><th>语言</th><th>词条</th><th>文案</th><th>源码</th></tr></thead><tbody>${rows.map(row => `<tr>${row.map(value => `<td>${html(value)}</td>`).join('')}</tr>`).join('')}</tbody></table></section></html>`);
    console.log(`Passed 42 mobile entries, three desktop entries, three simulated empty states, and indexed ${rows.length} strings.`);
} catch (error) {
    console.error('Browser page errors:', errors);
    throw error;
} finally {
    await browser.close();
}
