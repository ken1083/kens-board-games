import assert from 'node:assert/strict';
import { mkdir, readFile, writeFile } from 'node:fs/promises';
import { createRequire } from 'node:module';
import { chromium } from 'playwright';
import { translate } from '../../src/i18n/runtime.js';

const before = process.argv.includes('--before');
const base = process.env.TREASURE_HUNT_DEV_URL || 'http://127.0.0.1:5194';
const dir = '.browser-check/game-feedback-review-followup';
const mode = before ? 'before' : 'applied';
const locales = ['zh-CN', 'zh-TW', 'en'];
const rows = [
    ['obstacles', '障碍格读屏', 'moving', 'treasureReview', ['cell.permanentObstacle', 'cell.placedObstacle']],
    ['confirmed-treasure', '已确认的藏宝点', 'partial-setup', 'treasureReview', ['cell.confirmedTreasure']],
    ['tie', '死锁排行榜与平手顺序', 'game-over', 'treasureReview', ['rankings.description']],
    ['gameStarted', '轮到首位玩家放置障碍', 'playing', 'treasureFeedback', ['records.gameStarted']],
    ['obstaclePlaced', '已放置障碍，等待移动', 'moving', 'treasureFeedback', ['records.obstaclePlaced']],
    ['placeFirst', '先放置障碍', 'playing', 'treasureFeedback', ['errors.placeFirst']],
    ['placeOccupied', '格子已有棋子', 'playing', 'treasureFeedback', ['errors.placeOccupied']],
    ['moveFirst', '本回合已经放置障碍', 'moving', 'treasureFeedback', ['errors.moveFirst']],
    ['moveAdjacent', '移动距离限制', 'moving', 'treasureFeedback', ['errors.moveAdjacent']],
    ['setup-wait', '等待其他玩家完成准备', 'partial-setup', 'treasureBoardScene', ['action.setupWaiting', 'intel.setupProgress'], 'zh-CN'],
    ['place-confirm', '放置障碍确认按钮', 'playing', 'treasureBoardScene', ['action.confirmObstacle'], 'zh-CN'],
    ['deadlock', '棋盘与死锁记录的胜者', 'game-over', 'treasureFeedback', ['records.deadlock']],
    ['invalid-bid', '无效出价金额', 'opening-bid', 'feedbackScene', ['errors.invalidBid']],
    ['player-passed-free', '从未出价，免费取得房产', 'opening-bid', 'feedbackScene', ['records.playerPassed', 'records.playerPassedFree']],
    ['player-passed-paid', '退款 $0，实际支付 $1,000', 'opening-bid', 'feedbackScene', ['records.playerPassed']],
    ['sale-zero-check', '收到面额为 $0 的支票', 'opening-bid', 'feedbackScene', ['records.saleResult'], 'zh-TW'],
].map(([id, title, scenario, parameter, keys, baseline = 'en']) => ({
    id, title, scenario, parameter, keys, baseline,
    game: parameter === 'feedbackScene' ? 'for-sale' : 'treasure-hunt',
}));
const statusKey = {
    treasureReview: 'treasureReviewReady',
    treasureFeedback: 'treasureFeedbackReady',
    treasureBoardScene: 'treasureBoardReady',
    feedbackScene: 'forSaleFeedbackApplied',
};
const url = (row, locale) => `${base}/dev/${row.game}/${row.scenario}?mode=view&seat=0&locale=${locale}&capture=1&${row.parameter}=${row.id}`;
const results = {};

await mkdir(`${dir}/${mode}`, { recursive: true });
const browser = await chromium.launch({ channel: 'chrome', headless: true });
try {
    for (const locale of locales) {
        const page = await browser.newPage({ viewport: { width: 390, height: 844 }, reducedMotion: 'reduce' });
        for (const row of rows.filter(row => !before || row.baseline === locale)) {
            await page.goto(url(row, locale), { waitUntil: 'domcontentloaded' });
            await page.waitForFunction(({ key, id }) => {
                const el = document.documentElement;
                if (el.dataset[key] === id) return true;
                const error = Object.entries(el.dataset).find(([name]) => name.endsWith('Error') && /treasure|forSale/.test(name));
                if (error) throw new Error(error[1]);
                return false;
            }, { key: statusKey[row.parameter], id: row.id }, { timeout: 16000 });
            const result = {};
            const t = key => translate(`${row.game}:${key}`, locale);
            if (!before && row.id === 'obstacles') {
                for (const [r, c, key] of [[1, 4, 'cell.permanentObstacle'], [5, 5, 'cell.placedObstacle']]) {
                    const name = await page.locator(`[data-treasure-cell][data-r="${r}"][data-c="${c}"]`).getAttribute('aria-label');
                    assert.ok(name.includes(t(key)), name);
                }
            }
            if (!before && row.id === 'confirmed-treasure') {
                const name = translate('treasure-hunt:cell.confirmedTreasure', locale, { name: 'Mira' });
                const cell = page.locator('[data-treasure-cell][data-r="9"][data-c="9"]');
                assert.ok((await cell.getAttribute('aria-label')).includes(name));
                assert.equal(await cell.locator('[title]').getAttribute('title'), name);
            }
            if (!before && row.id === 'tie') {
                const rankRows = page.locator('dialog[open] tbody tr');
                for (const i of [0, 1]) {
                    assert.ok((await rankRows.nth(i).textContent()).includes(translate('treasure-hunt:rankings.steps', locale, { count: 2 })));
                }
                assert.ok((await rankRows.first().textContent()).includes('Alice'));
                assert.ok((await page.locator('dialog[open]').textContent()).includes(t('rankings.description')));
            }
            if (row.keys[0].startsWith('errors.')) {
                assert.ok((await page.locator('[data-toast-type="error"]').last().textContent()).includes(t(row.keys[0])));
            }
            assert.ok(await page.evaluate(() => document.documentElement.scrollWidth <= innerWidth + 1), row.id);
            const png = `${row.id}-${locale}.png`;
            await page.screenshot({ path: `${dir}/${mode}/${png}`, animations: 'disabled' });
            if (row.id === 'deadlock') {
                assert.ok((await page.locator('[data-chat-entry="treasure-review-deadlock"]').textContent()).includes('Bob'));
                await page.keyboard.press('Escape');
                await page.locator('[data-treasure-rankings]:visible').first().click();
                result.firstPlace = await page.locator('dialog[open] tbody tr:first-child td:nth-child(2)').innerText();
                if (!before) assert.equal(result.firstPlace, 'Bob');
            }
            results[`${row.id}:${locale}`] = { png, ...result };
        }
        await page.close();
    }
} finally {
    await browser.close();
}
await writeFile(`${dir}/${mode}/results.json`, JSON.stringify(results, null, 2));
console.log(`${mode}: ${Object.keys(results).length} screenshots`);

if (!before) {
    const baseline = JSON.parse(await readFile(`${dir}/before/results.json`, 'utf8'));
    const { parseExpression } = createRequire(import.meta.url)('@babel/parser');
    const sources = {};
    for (const locale of locales) {
        for (const game of ['treasure-hunt', 'for-sale']) {
            const path = `platform/web/src/i18n/locales/${locale}/${game}.json`;
            const tree = parseExpression(await readFile(path, 'utf8'));
            for (const group of tree.properties.filter(entry => entry.value.type === 'ObjectExpression')) {
                for (const entry of group.value.properties) {
                    if (entry.value.type !== 'StringLiteral') continue;
                    sources[`${game}:${locale}:${group.key.value}.${entry.key.value}`] = { path, line: entry.value.loc.start.line };
                }
            }
        }
    }
    const esc = value => String(value).replaceAll('&', '&amp;').replaceAll('<', '&lt;').replaceAll('>', '&gt;').replaceAll('"', '&quot;');
    const picture = (kind, row, label) => `<a href="${kind}/${row.png}"><img src="${kind}/${row.png}" alt="${label}" loading="lazy"></a>${row.firstPlace ? `<p>实际排行榜第一位 · ${esc(row.firstPlace)}</p>` : ''}`;
    const sections = rows.map(row => `<section id="${row.id}"><h2>${esc(row.title)}</h2><div class="grid"><article><h3>修改前 · ${row.baseline}</h3>${picture('before', baseline[`${row.id}:${row.baseline}`], '修改前')}</article>${locales.map(locale => {
        const labels = row.keys.map(key => {
            const source = sources[`${row.game}:${locale}:${key}`];
            assert.ok(source, `Missing source for ${locale}:${key}`);
            return `<li><a href="/@fs/D:/OnlineGames/.worktrees/bilingual-i18n/${source.path}#L${source.line}">${key} · ${source.path}:${source.line}</a></li>`;
        }).join('');
        return `<article><h3>${locale}</h3><a href="${esc(url(row, locale))}">打开场景并调整视口</a>${picture('applied', results[`${row.id}:${locale}`], locale)}<details><summary>文案文件与行号</summary><ul>${labels}</ul></details></article>`;
    }).join('')}</div></section>`).join('');
    await writeFile(`${dir}/index.html`, `<!doctype html><html lang="zh-CN"><meta charset="utf-8"><meta name="viewport" content="width=device-width, initial-scale=1"><title>寻宝之战与 For Sale · 审查修订</title><style>body{max-width:1700px;margin:auto;padding:24px;background:#f4f1ec;color:#2e241b;font:15px/1.55 system-ui}section{margin-top:24px;border-top:1px solid #d9cbbc}.grid{display:grid;grid-template-columns:repeat(4,minmax(0,1fr));gap:12px}article{min-width:0;padding:12px;background:white;border:1px solid #dfd5c7;border-radius:10px;overflow-wrap:anywhere}img{width:100%;display:block;margin:8px 0}a{color:#234f89}@media(max-width:900px){.grid{grid-template-columns:repeat(2,minmax(0,1fr))}}@media(max-width:550px){.grid{grid-template-columns:1fr}}</style><h1>寻宝之战与 For Sale · 审查修订</h1><p>四栏对照。ARIA 与 Hover 的小卡直接读取格子当前的属性，便于查看读屏与悬停用词。</p><nav>${rows.map(row => `<a href="#${row.id}">${esc(row.title)}</a>`).join(' · ')}</nav>${sections}</html>`);
}
