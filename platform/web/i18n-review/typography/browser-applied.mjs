import assert from 'node:assert/strict';
import { mkdir, readFile, writeFile } from 'node:fs/promises';
import { chromium } from 'playwright';
import { translate } from '../../src/i18n/runtime.js';

const base = process.env.TYPOGRAPHY_DEV_URL || 'http://127.0.0.1:5194';
const output = '.browser-check/typography-applied';
const locales = ['zh-CN', 'zh-TW', 'en'];
const scenes = [
    ['lobby', '大厅', '/', 'h1', 'h3', 'platform/web/src/pages/Lobby.jsx'],
    ['menu', '菜单表单', '/for-sale', 'form input', 'form input', 'platform/web/src/pages/GameMenu.jsx'],
    ['room', '等待房间', '/for-sale/DRAF?roomScene=host-open', '.room-nav', '.room-nav-code-text', 'platform/web/src/pages/Room.jsx'],
    ['settings', '个人设置', '/for-sale?typePanel=settings', 'dialog.settings-panel[open]', '.settings-panel__select', 'platform/web/src/components/settings.css'],
    ['rules', '规则阅读', '/for-sale', 'form input', '.rules-content', 'platform/web/src/components/game/rules.css'],
    ['members', '局内房间面板', '/dev/for-sale/members?mode=view&seat=0&typePanel=members', '.game-members-dialog[open]', '.game-members-header h2', 'platform/web/src/components/game/members.css'],
    ['keys', '快捷键', '/dev/for-sale/buying-turn?mode=view&seat=0&typePanel=keys', '.game-keybindings-row dt', '.game-keybindings-row dt', 'platform/web/src/components/game/keyBindings.css'],
    ['chat', '聊天', '/dev/for-sale/buying-turn?mode=view&seat=0&typePanel=chat', '.cp-input', '.cp-input', 'platform/web/src/typography.css'],
    ['buying', 'For Sale · 购买阶段', '/dev/for-sale/buying-turn?mode=view&seat=0', '.fs-player-status', '.fs-player-status', 'games/for-sale/frontend/for-sale.css'],
    ['selling', 'For Sale · 出售阶段', '/dev/for-sale/selling-partial?mode=view&seat=0', '.fs-play-heading', '.fs-player-status', 'games/for-sale/frontend/for-sale.css'],
    ['high-society', 'High Society · 主题', '/dev/high-society/opening?mode=view&seat=0', '.hsm-shell', '.hsm-lot-info h3', 'games/high-society/frontend/high-society.css'],
    ['no-thanks', 'No Thanks · 主题', '/dev/no-thanks/fresh?mode=view&seat=0', '.nt-shell', '.nt-shell', 'games/no-thanks/frontend/Board.css'],
];
const captures = [], extras = [], interactions = [], errors = [];
const escape = value => String(value).replaceAll('&', '&amp;').replaceAll('<', '&lt;').replaceAll('"', '&quot;');
function urlFor(path, locale) {
    const url = new URL(path, base);
    url.searchParams.set('locale', locale);
    url.searchParams.set('capture', '1');
    return url.href;
}
async function measure(page, selector) {
    return page.locator(selector).filter({ visible: true }).first().evaluate((element, selector) => {
        const style = getComputedStyle(element);
        return { selector, size: style.fontSize, weight: style.fontWeight, lineHeight: style.lineHeight, family: style.fontFamily };
    }, selector);
}
async function checkInputs(page) {
    const records = await page.locator('form input:visible').evaluateAll(inputs => inputs.map(input => {
        const style = getComputedStyle(input), placeholder = getComputedStyle(input, '::placeholder');
        const context = document.createElement('canvas').getContext('2d');
        context.font = placeholder.font || style.font;
        const id = input.getAttribute('aria-describedby'), hint = document.getElementById(id);
        return { placeholder: input.placeholder, size: style.fontSize,
            width: input.getBoundingClientRect().width - parseFloat(style.paddingLeft) - parseFloat(style.paddingRight)
                - parseFloat(style.borderLeftWidth) - parseFloat(style.borderRightWidth),
            textWidth: context.measureText(input.placeholder).width, hint: hint?.textContent,
            hintVisible: Boolean(hint?.getClientRects().length), idCount: [...document.querySelectorAll('[id]')].filter(node => node.id === id).length };
    }));
    for (const record of records) {
        assert.equal(record.size, '16px');
        assert.ok(record.textWidth <= record.width, JSON.stringify(record));
        assert.ok(record.hintVisible && record.hint);
        assert.equal(record.idCount, 1);
    }
    return records;
}
await mkdir(output, { recursive: true });
const browser = await chromium.launch({ channel: 'chrome', headless: true });
try {
    await Promise.all(locales.map(async locale => {
        for (const viewport of [{ width: 390, height: 844 }, { width: 1440, height: 900 }]) {
            const context = await browser.newContext({ viewport, reducedMotion: 'reduce' });
            for (const [id, , path, ready, selector] of scenes) {
                const page = await context.newPage();
                page.setDefaultTimeout(15000);
                page.on('pageerror', error => errors.push({ id, locale, width: viewport.width, message: error.message }));
                await page.goto(urlFor(path, locale), { waitUntil: 'domcontentloaded' });
                await page.locator(ready).filter({ visible: true }).first().waitFor();
                await page.waitForLoadState('networkidle');
                if (path.includes('typePanel')) await page.waitForFunction(() => document.documentElement.dataset.typePanelReady);
                if (id === 'rules' && viewport.width < 1024) {
                    await page.getByRole('button', { name: translate('menu:tabs.rules', locale), exact: true }).click();
                }
                await page.locator(selector).filter({ visible: true }).first().waitFor();
                await page.addStyleTag({ content: '*,*::before,*::after { transition:none!important; animation:none!important; }' });
                assert.equal(await page.locator('#type-preview-toolbar').count(), 0);
                assert.equal(await page.locator('link[href*="/typography/preview.css"]').count(), 0);
                assert.ok(await page.evaluate(() => document.documentElement.scrollWidth <= innerWidth + 1), id + ' overflow');
                const metrics = await measure(page, selector);
                if (id === 'menu') await checkInputs(page);
                if (['buying', 'selling'].includes(id)) {
                    assert.equal(metrics.size, '13px');
                    assert.equal(metrics.weight, '600');
                    if (id === 'buying') {
                        const bidder = await measure(page, '.fs-current-bidder');
                        assert.equal(bidder.size, '16px'); assert.equal(bidder.weight, '750');
                    }
                }
                if (id === 'rules') assert.equal(metrics.size, '15px');
                if (id === 'keys') {
                    assert.equal(metrics.size, '14px');
                    const notes = await measure(page, '.game-keybindings-notes li');
                    assert.equal(notes.size, '13px');
                    assert.equal(notes.lineHeight, '19.5px');
                }
                if (id === 'settings') assert.equal(metrics.size, '14px');
                if (id === 'members') { assert.equal(metrics.size, '18px'); assert.equal(metrics.weight, '700'); }
                if (id === 'chat') assert.equal(metrics.size, '16px');
                if (id === 'no-thanks') assert.ok(metrics.family.includes('Archivo'));
                const png = id + '-' + viewport.width + '-' + locale + '.png';
                await page.screenshot({ path: output + '/' + png, animations: 'disabled' });
                captures.push({ id, locale, viewport, png, metrics });
                if (viewport.width === 390 && ['menu', 'keys', 'settings'].includes(id)) {
                    for (const width of [300, 320]) {
                        await page.setViewportSize({ width, height: 700 });
                        const inputs = id === 'menu' ? await checkInputs(page) : undefined;
                        assert.ok(await page.evaluate(() => document.documentElement.scrollWidth <= innerWidth + 1), id + ' narrow overflow');
                        const png = id + '-' + width + '-' + locale + '.png';
                        await page.screenshot({ path: output + '/' + png, animations: 'disabled' });
                        extras.push({ id, locale, width, png, inputs });
                    }
                    if (id === 'settings') {
                        await page.locator('dialog.settings-panel').getByRole('switch').click();
                        assert.ok(await page.evaluate(() => document.documentElement.classList.contains('dark')));
                        const png = 'settings-dark-320-' + locale + '.png';
                        await page.screenshot({ path: output + '/' + png, animations: 'disabled' });
                        extras.push({ id: 'settings-dark', locale, width: 320, png });
                        await page.locator('dialog.settings-panel').getByRole('switch').click();
                    }
                    await page.setViewportSize(viewport);
                }
                if (id === 'menu') {
                    const inputs = page.locator('form input:visible');
                    await inputs.nth(0).fill('Mira'); await inputs.nth(1).fill('AB');
                    await page.locator('button.settings-trigger:visible').click();
                    const nextLocale = locales[(locales.indexOf(locale) + 1) % locales.length];
                    await page.locator('dialog.settings-panel select').selectOption(nextLocale);
                    await page.keyboard.press('Escape');
                    assert.equal(await inputs.nth(0).inputValue(), 'Mira'); assert.equal(await inputs.nth(1).inputValue(), 'AB');
                    const hintId = await inputs.nth(1).getAttribute('aria-describedby');
                    assert.equal(await page.locator('#' + hintId).innerText(), translate('menu:roomCode.hint', nextLocale));
                    if (viewport.width < 1024) {
                        await page.getByRole('button', { name: translate('menu:tabs.rules', nextLocale), exact: true }).click();
                        await page.getByRole('button', { name: translate('menu:tabs.joinCreate', nextLocale), exact: true }).click();
                        assert.equal(await page.locator('form input:visible').first().inputValue(), 'Mira');
                    }
                    interactions.push({ locale, nextLocale, width: viewport.width, inputRetained: true, hintAssociated: true });
                }
                await page.close();
            }
            await context.close();
        }
    }));
    assert.deepEqual(errors, []);
} finally { await browser.close(); }
const sources = [];
for (const locale of locales) {
    const file = 'platform/web/src/i18n/locales/' + locale + '/menu.json';
    const lines = (await readFile(file, 'utf8')).split('\n');
    for (const [index, line] of lines.entries()) {
        if (/"(?:placeholder|hint)":/.test(line)) sources.push({ locale, file, line: index + 1, text: line.trim() });
    }
}
const roomFile = 'platform/web/src/i18n/locales/en/room.json';
for (const [index, line] of (await readFile(roomFile, 'utf8')).split('\n').entries()) {
    if (/"(?:required(?:_one|_other)?|seatsRequired)":/.test(line)) {
        sources.push({ locale: 'en', file: roomFile, line: index + 1, text: line.trim() });
    }
}
await writeFile(output + '/results.json', JSON.stringify({ captures, extras, interactions, sources, errors }, null, 2));
await writeFile(output + '/index.html', '<!doctype html><html lang="zh-CN"><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1">' +
    '<title>字体与菜单提示 · 已应用</title><style>body{max-width:1450px;padding:24px;margin:auto;background:#f1f5f9;color:#172033;font:15px/1.6 system-ui}a{color:#1752a2}' +
    'nav{display:flex;gap:12px;flex-wrap:wrap}section{border-top:2px solid #b7c4d6;margin-top:30px;padding-top:12px}.shots{display:grid;grid-template-columns:repeat(3,minmax(0,1fr));gap:12px}' +
    'article{background:white;padding:12px;border:1px solid #ccd5df;border-radius:10px;margin:12px 0}img{width:100%;height:auto}code{overflow-wrap:anywhere}.note{padding:12px;background:#fff4d9}' +
    '@media(max-width:800px){.shots{grid-template-columns:1fr}body{padding:12px}}</style><h1>字体与菜单提示 · 已应用</h1>' +
    '<p>直接使用正式 React、词典和 CSS。没有候选字体覆盖、表单 DOM 注入或 For Sale 文案替换。等待房间沿用本地 roomScene 数据。</p>' +
    '<p class="note">本轮应用字体和菜单提示。For Sale 和其他游戏尚未迁移的游戏专属文案仍显示原文，按各游戏的语言支持阶段继续处理。</p>' +
    '<p>72 张三语手机 / 桌面截图，另有 ' + extras.length + ' 张 300px / 320px 与深色设置补充。实际场景链接可自行改变窗口宽度。手机规则场景点击「规则」页签。</p><nav>' +
    scenes.map(([id, title]) => '<a href="#' + id + '">' + title + '</a>').join('') + '<a href="#sources">文案行号</a></nav>' +
    scenes.map(([id, title, path, , , source]) => '<section id="' + id + '"><h2>' + title + '</h2><p><code>D:/OnlineGames/.worktrees/bilingual-i18n/' + source + '</code></p>' +
        [390, 1440].map(width => '<details' + (width === 390 ? ' open' : '') + '><summary>' + width + 'px</summary><div class="shots">' + locales.map(locale => {
            const item = captures.find(item => item.id === id && item.locale === locale && item.viewport.width === width);
            return '<article><h3>' + locale + '</h3><a target="_blank" href="' + escape(urlFor(path, locale)) + '">打开实际场景</a><p>取样 <code>' + escape(item.metrics.selector) + '</code><br>' +
                item.metrics.size + ' / ' + item.metrics.weight + ' / 行高 ' + item.metrics.lineHeight + '</p><a href="' + item.png + '"><img loading="lazy" src="' + item.png + '"></a></article>';
        }).join('') + '</div></details>').join('') +
        extras.filter(item => item.id === id || (id === 'settings' && item.id === 'settings-dark')).map(item => '<a href="' + item.png + '">' + item.width + 'px · ' + item.locale + (item.id === 'settings-dark' ? ' · 深色' : '') + '</a> · ').join('') + '</section>').join('') +
    '<section id="sources"><h2>文案文件与行号</h2>' + sources.map(item => '<p><code>D:/OnlineGames/.worktrees/bilingual-i18n/' + item.file + ':' + item.line + '</code><br>' + escape(item.text) + '</p>').join('') +
    '<p>系统字体与公共层级 <code>platform/web/src/typography.css:1</code>。游戏专属强调保留在各自 CSS。</p></section></html>');
console.log(JSON.stringify({ screenshots: captures.length + extras.length, interactions: interactions.length, errors, gallery: base + '/@fs/' + process.cwd().replaceAll('\\', '/') + '/' + output + '/index.html' }));
