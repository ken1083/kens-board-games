import assert from 'node:assert/strict';
import { mkdir, readFile, writeFile } from 'node:fs/promises';
import { createRequire } from 'node:module';
import { chromium } from 'playwright';
import { translate } from '../../src/i18n/runtime.js';

const { parseExpression } = createRequire(import.meta.url)('@babel/parser');
const base = process.env.FOR_SALE_DEV_URL || 'http://127.0.0.1:5194';
const output = '.browser-check/for-sale-applied';
const locales = ['zh-CN', 'zh-TW', 'en'];
const text = (key, locale, options = {}) => translate('for-sale:' + key, locale, options);
const scenes = [
    ['buying', '购买阶段与最高出价', 'buying-turn', 0],
    ['waiting', '等待其他玩家出价', 'buying-turn', 1],
    ['manual-pass', '现金不足，必须手动退出', 'manual-pass', 0],
    ['pending', '等待回执 · 模拟', 'buying-turn', 0],
    ['selling', '出售阶段', 'selling-partial', 0],
    ['selected', '已选中，尚未提交', 'selling-partial', 0],
    ['submitted', '本人已提交', 'selling-partial', 1],
    ['spectator', '观战者', 'selling-partial', 'spectator'],
    ['six-buying', '六人购买阶段', '6-player-buying', 0],
    ['six-selling', '六人出售阶段', 'six-player-selling', 0],
    ['rankings', '终局与并列赢家', 'game-over', 0],
    ['finished', '关闭排名后的资产', 'game-over', 0],
    ['loading', '缺失数据兜底 · 模拟', 'buying-turn', 0],
];
const captures = [], viewportChecks = [], localeChecks = [], errors = [], sources = [];
function scenarioURL(scenario, seat, locale, id) {
    return base + '/dev/for-sale/' + scenario + '?mode=view&seat=' + seat + '&locale=' + locale + '&capture=1' +
        (['pending', 'loading'].includes(id) ? '&boardReviewState=' + id : '');
}
async function switchLocale(page, current, next) {
    await page.getByRole('button', { name: translate('common:navigation.more', current), exact: true }).click();
    await page.locator('#game-more-menu button[data-open-settings]').click();
    await page.locator('dialog.settings-panel select').selectOption(next);
    await page.keyboard.press('Escape');
    await page.waitForFunction(locale => document.documentElement.lang === locale, next);
}
await mkdir(output, { recursive: true });
const browser = await chromium.launch({ channel: 'chrome', headless: true });
try {
    // Sequential pages limit memory use on the shared Windows machine.
    for (const locale of locales) {
        for (const [id, , scenario, seat] of scenes) {
            const context = await browser.newContext({ viewport: { width: 390, height: 844 }, reducedMotion: 'reduce' });
            const page = await context.newPage();
            page.setDefaultTimeout(15000);
            page.on('pageerror', error => errors.push({ id, locale, message: error.message }));
            await page.goto(scenarioURL(scenario, seat, locale, id), { waitUntil: 'domcontentloaded' });
            await page.waitForFunction(() => !!window.__dev?.getState());
            await page.addStyleTag({ content: '*,*::before,*::after{transition:none!important;animation:none!important}' });
            if (id === 'loading') await page.getByText(text('board.loading', locale), { exact: true }).waitFor();
            else {
                await page.locator('[data-game-hub-trigger]:visible').waitFor();
                if (id === 'selected') {
                    await page.locator('.fs-hand .fs-property-button').first().click();
                    await page.locator('.fs-hand .fs-property-button[aria-pressed="true"]').waitFor();
                }
                if (id === 'pending') {
                    await page.getByText(text('controls.serverPending', locale), { exact: true }).waitFor();
                }
                if (id === 'finished') await page.getByRole('button', { name: text('rankings.closeRankings', locale), exact: true }).click();
                if (id === 'rankings') await page.getByRole('heading', { name: text('rankings.rankings', locale), exact: true }).waitFor();
                if (id === 'spectator') await page.getByText(text('hand.spectating', locale), { exact: true }).waitFor();
                if (id === 'manual-pass') {
                    assert.equal(await page.locator('.fs-offer .fs-section-heading strong').innerText(), text('offer.yourTurn', locale));
                    assert.ok(await page.locator('[data-fs-action="bid"]').isDisabled());
                    assert.ok(await page.locator('[data-fs-action="pass"]').isEnabled());
                }
                if (id === 'submitted') {
                    assert.equal(await page.locator('.fs-offer .fs-section-heading strong').innerText(), text('offer.waitingForPlayers', locale));
                    assert.ok(await page.locator('[data-fs-action="play"]').isDisabled());
                }
                if (id === 'selling') {
                    assert.equal(await page.locator('.fs-offer .fs-section-heading strong').innerText(), text('offer.chooseSecretly', locale));
                }
                if (id === 'buying') {
                    await page.locator('.fs-section-heading small').filter({ hasText: '·' }).waitFor();
                    assert.equal(await page.locator('.fs-current-bidder').innerText(), 'Mira');
                    assert.deepEqual(await page.locator('.fs-current-bidder').evaluate(node => {
                        const css = getComputedStyle(node); return { size: css.fontSize, weight: css.fontWeight };
                    }), { size: '16px', weight: '750' });
                }
                assert.ok(await page.locator('.fs-shell').evaluate(node => node.scrollWidth <= node.clientWidth + 1), id + ' board overflow');
            }
            assert.ok(await page.evaluate(() => document.documentElement.scrollWidth <= innerWidth + 1), id + ' viewport overflow');
            const png = id + '-' + locale + '.png';
            await page.screenshot({ path: output + '/' + png, animations: 'disabled' });
            captures.push({ id, locale, png, scenario, seat });
            if (id === 'buying') {
                for (const width of [300, 320, 1440]) {
                    await page.setViewportSize({ width, height: width > 1000 ? 900 : 700 });
                    const badge = await page.locator('.fs-player-you').evaluate(node => {
                        const badge = node.getBoundingClientRect(), ring = node.parentElement.getBoundingClientRect();
                        return { x: (badge.x + badge.width / 2 - ring.x) / ring.width, y: (badge.y + badge.height / 2 - ring.y) / ring.height };
                    });
                    assert.ok(Math.abs(badge.x - .2) < .02 && Math.abs(badge.y - .2) < .02);
                    assert.ok(await page.evaluate(() => document.documentElement.scrollWidth <= innerWidth + 1));
                    const png = 'layout-' + width + '-' + locale + '.png';
                    await page.screenshot({ path: output + '/' + png, animations: 'disabled' });
                    viewportChecks.push({ locale, width, badge, png });
                }
                await page.setViewportSize({ width: 390, height: 844 });
                await page.locator('[data-fs-action="increase"]').click();
                const amount = await page.locator('.fs-stepper output').innerText();
                const next = locales[(locales.indexOf(locale) + 1) % locales.length];
                await switchLocale(page, locale, next);
                assert.equal(await page.locator('.fs-stepper output').innerText(), amount);
                await page.getByRole('button', { name: text('controls.bid', next), exact: true }).waitFor();
                localeChecks.push({ id, locale, next, bidRetained: true });
            }
            if (id === 'selected') {
                const value = await page.locator('.fs-hand .fs-property-button[aria-pressed="true"] .fs-property-value').innerText();
                const next = locales[(locales.indexOf(locale) + 1) % locales.length];
                await switchLocale(page, locale, next);
                assert.equal(await page.locator('.fs-hand .fs-property-button[aria-pressed="true"] .fs-property-value').innerText(), value);
                await page.getByText(text('controls.selectedProperty', next, { value }), { exact: true }).waitFor();
                localeChecks.push({ id, locale, next, selectionRetained: true });
            }
            if (id === 'pending') {
                const next = locales[(locales.indexOf(locale) + 1) % locales.length];
                await switchLocale(page, locale, next);
                await page.getByText(text('controls.serverPending', next), { exact: true }).waitFor();
                assert.ok(await page.locator('[data-fs-action="bid"]').isDisabled());
                localeChecks.push({ id, locale, next, pendingRetained: true });
            }
            if (id === 'rankings') {
                const next = locales[(locales.indexOf(locale) + 1) % locales.length];
                const peer = await page.context().newPage();
                await peer.goto(base + '/for-sale?locale=' + next);
                await peer.locator('form input:visible').first().waitFor();
                await page.waitForFunction(locale => document.documentElement.lang === locale, next);
                await page.getByRole('heading', { name: text('rankings.rankings', next), exact: true }).waitFor();
                assert.ok(await page.locator('.fs-modal-backdrop[open]').count());
                localeChecks.push({ id, locale, next, rankingPanelRetained: true });
                await peer.close();
            }
            await context.close();
        }
    }
    assert.deepEqual(errors, []);
} finally { await browser.close(); }
for (const locale of locales) {
    const file = 'platform/web/src/i18n/locales/' + locale + '/for-sale.json';
    function collect(node, parts = []) {
        if (node.type === 'ObjectExpression') {
            for (const property of node.properties) collect(property.value, [...parts, property.key.value]);
        } else if (node.type === 'StringLiteral') sources.push({ locale, key: parts.join('.'), file, line: node.loc.start.line, value: node.value });
    }
    collect(parseExpression(await readFile(file, 'utf8')));
}
await writeFile(output + '/results.json', JSON.stringify({ captures, viewportChecks, localeChecks, sources, errors }, null, 2));
const escape = value => String(value).replaceAll('&', '&amp;').replaceAll('<', '&lt;').replaceAll('"', '&quot;');
await writeFile(output + '/index.html', '<!doctype html><html lang="zh-CN"><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1">' +
    '<title>For Sale 棋盘 · 三语已应用</title><style>body{max-width:1450px;margin:auto;padding:24px;background:#f1f5f9;color:#172033;font:15px/1.6 system-ui}a{color:#1752a2}' +
    'section{border-top:2px solid #b7c4d6;padding-top:12px;margin-top:28px}.shots{display:grid;grid-template-columns:repeat(3,minmax(0,1fr));gap:12px}article{background:white;border:1px solid #ccd5df;border-radius:10px;padding:12px}' +
    'img{width:100%;height:auto}nav{display:flex;gap:12px;flex-wrap:wrap}code{overflow-wrap:anywhere}td{vertical-align:top;border-bottom:1px solid #ccd5df;padding:8px}@media(max-width:750px){.shots{grid-template-columns:1fr}}</style>' +
    '<h1>For Sale 棋盘 · 三语已应用</h1><p>文案直接来自正式 for-sale.json 和 React 组件。13 个状态、39 张截图，另有 300px / 320px / 桌面布局。</p>' +
    '<p>等待回执和缺失数据使用已标记的状态模拟，不替换文案。游戏记录、操作错误和完整规则书尚在后续语言支持范围。</p><nav>' +
    scenes.map(([id, title]) => '<a href="#' + id + '">' + title + '</a>').join('') + '<a href="#sources">文案文件与行号</a></nav>' +
    scenes.map(([id, title, scenario, seat]) => '<section id="' + id + '"><h2>' + title + '</h2>' +
        (['pending', 'loading'].includes(id) ? '<p>下方链接直接打开同一模拟状态，可调整视口。</p>' : '') +
        (id === 'selected' ? '<p>打开场景后点击一张房产牌。</p>' : id === 'finished' ? '<p>打开场景后关闭排名。</p>' : '') +
        '<div class="shots">' + locales.map(locale => '<article><h3>' + locale + '</h3><p><a target="_blank" href="' + escape(scenarioURL(scenario, seat, locale, id)) + '">打开实际场景并调整视口</a></p>' +
            '<a href="' + id + '-' + locale + '.png"><img loading="lazy" src="' + id + '-' + locale + '.png"></a></article>').join('') + '</div></section>').join('') +
    '<section><h2>其他视口</h2>' + viewportChecks.map(item => '<a href="' + item.png + '">' + item.width + 'px · ' + item.locale + '</a> · ').join('') + '</section>' +
    '<section id="sources"><h2>正式词典 · 文件与行号</h2><table>' + sources.map(item => '<tr><td>' + item.locale + '<br><code>' + escape(item.key) + '</code></td><td>' + escape(item.value) +
        '</td><td><code>D:/OnlineGames/.worktrees/bilingual-i18n/' + item.file + ':' + item.line + '</code></td></tr>').join('') + '</table></section></html>');
console.log(JSON.stringify({ screenshots: captures.length + viewportChecks.length, localeChecks: localeChecks.length, errors }));
