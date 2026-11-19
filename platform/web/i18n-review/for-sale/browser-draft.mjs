import assert from 'node:assert/strict';
import { mkdir, readFile, writeFile } from 'node:fs/promises';
import { createRequire } from 'node:module';
import { resolve } from 'node:path';
import { chromium } from 'playwright';
const { parse } = createRequire(import.meta.url)('@babel/parser');
const file = 'games/for-sale/frontend/Board.jsx';
const draftFile = 'platform/web/i18n-review/for-sale/copy-draft.json';
const output = '.browser-check/for-sale-draft';
const base = process.env.FOR_SALE_DEV_URL || 'http://127.0.0.1:5192';
import { copy, byEnglish, draftCSS, draftModule, templateKey, visit } from './draft-transform.mjs';
const scenes = [
    ['buying', '购买阶段与最高出价', 'buying-turn', 0],
    ['waiting', '等待其他玩家出价', 'buying-turn', 1],
    ['manual-pass', '现金不足，必须手动退出', 'manual-pass', 0],
    ['pending', '等待服务器确认', 'buying-turn', 0],
    ['selling', '选择房产，其他玩家已暗置提交', 'selling-partial', 0],
    ['selected', '已选中，尚未提交', 'selling-partial', 0],
    ['submitted', '本人已提交', 'selling-partial', 1],
    ['spectator', '观战者查看出售阶段', 'selling-partial', 'spectator'],
    ['six-buying', '六人购买阶段', '6-player-buying', 0],
    ['six-selling', '六人出售阶段', 'six-player-selling', 0],
    ['rankings', '终局与并列获胜者', 'game-over', 0],
    ['finished', '关闭排名后查看资产', 'game-over', 0],
    ['loading', '异常数据兜底（强制模拟）', 'buying-turn', 0],
];
const sources = new Map();
visit(parse(await readFile(file, 'utf8'), { sourceType: 'module', plugins: ['jsx'] }), node => {
    const literal = node.type === 'StringLiteral' ? node.value : node.type === 'JSXText' ? node.value
        : node.type === 'TemplateLiteral' ? templateKey(node) : null;
    const entry = byEnglish.get(literal) ?? (node.type === 'JSXText'
        ? [...byEnglish].find(([text]) => text.trim() === literal.trim())?.[1] : undefined);
    if (entry) {
        const locations = sources.get(entry[0]) || [];
        locations.push(node.loc.start.line);
        sources.set(entry[0], locations);
    }
});
await mkdir(output, { recursive: true });
const captures = [];
const errors = [];
const typography = [];
const viewportChecks = [];
async function inspectTypography(page, locale) {
    const metrics = await page.evaluate(() => {
        return Object.fromEntries(['.fs-player-status', '.fs-current-bidder', '.fs-current-bid-amount', '.gl-bar-title'].map(selector => {
            const element = [...document.querySelectorAll(selector)].find(node => node.getClientRects().length);
            const css = getComputedStyle(element);
            return [selector, { size: css.fontSize, weight: css.fontWeight, family: css.fontFamily }];
        }));
    });
    const cdp = await page.context().newCDPSession(page);
    await cdp.send('DOM.enable');
    await cdp.send('CSS.enable');
    const { root } = await cdp.send('DOM.getDocument');
    const fonts = {};
    for (const selector of ['.fs-player-you', '.fs-player-status', '.fs-section-heading strong']) {
        const { nodeId } = await cdp.send('DOM.querySelector', { nodeId: root.nodeId, selector });
        fonts[selector] = (await cdp.send('CSS.getPlatformFontsForNode', { nodeId })).fonts;
    }
    await cdp.detach();
    return { locale, metrics, fonts };
}
const browser = await chromium.launch({ channel: 'chrome', headless: true });
try {
    await Promise.all(['zh-CN', 'zh-TW', 'en'].map(async locale => {
        for (const [id, , scenario, seat] of scenes) {
            const page = await browser.newPage({ viewport: { width: 390, height: 844 }, reducedMotion: 'reduce' });
            page.setDefaultTimeout(12_000);
            page.on('pageerror', error => errors.push({ locale, id, message: error.message }));
            await page.route(url => url.pathname.endsWith('/games/for-sale/frontend/Board.jsx'), async route => {
                const response = await route.fetch();
                await route.fulfill({ response, body: draftModule(await response.text(), locale, id) });
            });
            await page.goto(base + '/dev/for-sale/' + scenario + '?mode=view&seat=' + seat + '&capture=1&locale=' + locale,
                { waitUntil: 'domcontentloaded' });
            await page.waitForFunction(() => !!window.__dev?.getState());
            if (id === 'buying') {
                await page.locator('[data-game-hub-trigger]:visible').waitFor();
                typography.push(await inspectTypography(page, locale));
            }
            await page.addStyleTag({ content: draftCSS });
            if (id === 'buying') {
                const bidder = await page.locator('.fs-current-bidder').evaluate(node => {
                    const css = getComputedStyle(node);
                    return { size: css.fontSize, weight: css.fontWeight };
                });
                assert.deepEqual(bidder, { size: '16px', weight: '750' });
                await page.locator('.fs-section-heading small').filter({ hasText: '·' }).waitFor();
            }
            if (id === 'loading') await page.getByText(copy.loading[locale], { exact: true }).waitFor();
            else {
                await page.locator('[data-game-hub-trigger]:visible').waitFor();
                if (id === 'selected') {
                    await page.locator('.fs-hand .fs-property-button').first().click();
                    const status = await page.locator('.fs-play-status').innerText();
                    assert.ok(status.includes(locale === 'en' ? 'selected' : locale === 'zh-CN' ? '已选中' : '已選取'));
                }
                if (id === 'pending') {
                    await page.locator('[data-fs-action="bid"]').click();
                    await page.getByText(copy.serverPending[locale], { exact: true }).waitFor();
                }
                if (id === 'finished') {
                    await page.getByRole('button', { name: copy.closeRankings[locale] }).click();
                    await page.getByRole('button', { name: copy.viewRankings[locale] }).waitFor();
                }
                if (id === 'rankings') await page.getByRole('heading', { name: copy.rankings[locale] }).waitFor();
                if (id === 'spectator') await page.getByText(copy.spectating[locale], { exact: true }).waitFor();
                assert.ok(await page.locator('.fs-shell').evaluate(node => node.scrollWidth <= node.clientWidth + 1), id + ' board overflow');
            }
            assert.ok(await page.evaluate(() => document.documentElement.scrollWidth <= innerWidth + 1), id + ' viewport overflow');
            const png = id + '-' + locale + '.png';
            await page.screenshot({ path: output + '/' + png, animations: 'disabled' });
            captures.push({ locale, id, png });
            if (id === 'buying') {
                for (const [width, height] of [[320, 700], [390, 844], [1440, 900]]) {
                    await page.setViewportSize({ width, height });
                    const badge = await page.locator('.fs-player-you').evaluate(node => {
                        const b = node.getBoundingClientRect();
                        const r = node.parentElement.getBoundingClientRect();
                        return { x: (b.x + b.width / 2 - r.x) / r.width, y: (b.y + b.height / 2 - r.y) / r.height };
                    });
                    assert.ok(Math.abs(badge.x - 0.2) < 0.02 && Math.abs(badge.y - 0.2) < 0.02, 'badge anchored to ring');
                    assert.ok(await page.evaluate(() => document.documentElement.scrollWidth <= innerWidth + 1), 'viewport containment');
                    await page.screenshot({ path: output + '/layout-' + width + '-' + locale + '.png', animations: 'disabled' });
                    viewportChecks.push({ locale, width, badge });
                }
            }
            await page.close();
        }
    }));
} finally {
    await browser.close();
    await writeFile(output + '/results.json', JSON.stringify({ captures, errors }, null, 2));
    await writeFile(output + '/typography.json', JSON.stringify(typography, null, 2));
    await writeFile(output + '/viewport-checks.json', JSON.stringify(viewportChecks, null, 2));
}
assert.deepEqual(errors, []);
assert.equal(captures.length, scenes.length * 3);
const escape = value => String(value).replaceAll('&', '&amp;').replaceAll('<', '&lt;').replaceAll('>', '&gt;');
const pathLink = (path, line, label = path + ':' + line) =>
    '<a href="vscode://file/' + encodeURI(resolve(path).replaceAll('\\', '/')) + ':' + line + '">' + escape(label) + '</a>';
const lines = (await readFile(draftFile, 'utf8')).split(/\r?\n/);
const sourceRows = Object.entries(copy).map(([key, value]) => {
    assert.ok(sources.get(key)?.length, 'missing source location for ' + key);
    const heading = lines.findIndex(line => line.trimStart().startsWith('"' + key + '":'));
    return '<tr><td>' + escape(key) + '</td>' + ['zh-CN', 'zh-TW', 'en'].map(locale => {
        const line = lines.findIndex((line, i) => i > heading && line.trimStart().startsWith('"' + locale + '":')) + 1;
        return '<td>' + escape(value[locale] || '（省略此前缀）') + '<br>' + pathLink(draftFile, line, 'copy-draft.json:' + line) + '</td>';
    }).join('') + '<td>' + (sources.get(key) || []).map(line => pathLink(file, line)).join('<br>') + '</td></tr>';
});
const hints = {
    selected: '进入后选择一张房产。',
    pending: '等待确认需要 Live 模式或回执模拟，冻结场景提供操作前的起点。',
    finished: '进入后关闭排名弹窗。',
    loading: '截图强制显示源码里的兜底状态。缺少对局状态或 players 时可能进入这里，正常入口会先准备身份和状态。普通链接提供该游戏的正常入口。',
};
const sections = scenes.map(([id, title, scenario, seat], index) => '<section id="' + id + '"><h2>' + (index + 1) + '. ' + title +
    '</h2><p>' + (hints[id] || '') + '</p><div class="shots">' + ['zh-CN', 'zh-TW', 'en'].map(locale => '<article><h3>' + locale +
    '</h3><p><a target="_blank" href="' + base + '/dev/for-sale/' + scenario + '?mode=view&amp;seat=' + seat + '&amp;locale=' + locale +
    '">打开正式场景 · ' + locale + '</a></p><a href="' +
    id + '-' + locale + '.png"><img loading="lazy" src="' + id + '-' + locale + '.png"></a></article>').join('') + '</div></section>');
const nav = scenes.map(([id, title], i) => '<li><a href="#' + id + '">' + (i + 1) + '. ' + title + '</a></li>').join('');
const navOptions = '<section id="nav-options"><h2>不同视口下的布局</h2><p>标题沿用左侧对齐，出价者沿用当前字号和字重。</p>' +
    [320, 390, 1440].map(width => '<h3>' + width + 'px</h3>' + ['zh-CN', 'zh-TW', 'en'].map(locale =>
        '<h4>' + locale + '</h4><div class="pair">' + [['layout', '当前候选布局']].map(([prefix, label]) =>
            '<article><p>' + label + '</p><a href="' + prefix + '-' + width + '-' + locale + '.png"><img loading="lazy" src="' +
            prefix + '-' + width + '-' + locale + '.png"></a></article>').join('') + '</div>').join('')).join('') + '</section>';
const typographySpecimen = '<section id="typography"><h2>三语字号与字重对照</h2>' +
    '<p>使用 For Sale 当前字体栈。这里显示浏览器实际呈现的字形，可作为字体讨论的基线。</p>' +
    '<p><label>字号 <input type="range" min="12" max="22" value="16" step="1" oninput="document.documentElement.style.setProperty(\'--specimen-size\',this.value+\'px\');this.nextElementSibling.value=this.value+\'px\'"><output>16px</output></label> ' +
    '<label>字重 <select onchange="document.documentElement.style.setProperty(\'--specimen-weight\',this.value)">' +
    [400, 500, 600, 700, 750, 800, 900].map(weight => '<option' + (weight === 700 ? ' selected' : '') + '>' + weight + '</option>').join('') +
    '</select></label></p><div class="shots specimens">' +
    [['zh-CN', '轮到你出价', '最高出价', '牌库 · 24', '请返回大厅选择其他游戏。'],
        ['zh-TW', '輪到你出價', '最高出價', '牌庫 · 24', '請返回大廳選擇其他遊戲。'],
        ['en', 'Your turn to bid', 'Highest bid', 'Deck · 24', 'Return to the lobby and choose another game.']]
        .map(([locale, ...text]) => '<article lang="' + locale + '"><h3>' + locale + '</h3><div class="type-sample">' +
            text.map(line => '<p>' + line + '</p>').join('') + '<p>$5,000 · Mira</p></div></article>').join('') +
    '</div><p>数值表示请求的 CSS 字重。实际效果取决于字体及可用的字重文件。</p></section>';
await writeFile(output + '/index.html', '<!doctype html><html lang="zh-CN"><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1">' +
    '<title>For Sale 游戏界面三语草稿</title><style>body{max-width:1240px;padding:24px;margin:auto;background:#f4f7fa;color:#18253a;font:16px/1.6 system-ui}' +
    'section{background:white;border:1px solid #dce3ed;border-radius:12px;padding:20px;margin:24px 0}.shots{display:grid;grid-template-columns:repeat(3,minmax(0,1fr));gap:16px}' +
    'img{max-width:100%}nav ul{display:flex;gap:8px 24px;flex-wrap:wrap}td,th{text-align:left;vertical-align:top;border-bottom:1px solid #ddd;padding:12px;overflow-wrap:anywhere}' +
    'table{width:100%;font-size:14px;border-collapse:collapse}.table-wrap{overflow:auto}td a{font-size:12px}.pair{display:block}.type-sample{font-family:"Avenir Next",Avenir,"Segoe UI",sans-serif;font-size:var(--specimen-size,16px);font-weight:var(--specimen-weight,700);line-height:1.5}input,select{font:inherit}@media(max-width:760px){.shots{grid-template-columns:1fr}}</style>' +
    '<h1>For Sale 游戏界面三语草稿</h1><p>实际组件与现有开发场景，通过浏览器网络注入候选文案。正式游戏源码仍保留当前版本。' +
    '本页先审棋盘、操作和排名。游戏错误、对局记录及完整规则属于同阶段的后续审阅。</p>' +
    '<p>术语建议：Bills 的余额写「现金 / 現金」，每张仍代表 $1,000。个人区域建议写「你的资产 / 你的資產」。昵称中的 You 保留原文。</p>' +
    '<p>本次调整了本人标记、购买状态、牌库计数及出价者前缀。每个场景附三语正式入口，应用后可用来检查其他视口。当前入口展示正式版本，候选文字和布局见本页截图。</p>' +
    '<nav><ul>' + nav + '<li><a href="#nav-options">不同视口下的布局</a></li><li><a href="#typography">三语字号与字重对照</a></li><li><a href="#sources">全部文案与文件行号</a></li></ul></nav>' + sections.join('\n') + navOptions + typographySpecimen +
    '<section id="sources"><h2>全部文案与文件行号</h2><p>{{0}}、{{1}} 表示原代码中的动态姓名、金额或房产编号。</p><div class="table-wrap">' +
    '<table><thead><tr><th>词条</th><th>简体中文</th><th>繁體中文</th><th>English</th><th>正式源码</th></tr></thead><tbody>' +
    sourceRows.join('') + '</tbody></table></div></section></html>');
console.log('Captured ' + captures.length + ' For Sale board draft screenshots; ' + Object.keys(copy).length + ' copy entries.');
