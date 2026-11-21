import assert from 'node:assert/strict';
import { mkdir, readFile, writeFile } from 'node:fs/promises';
import { createRequire } from 'node:module';
import { chromium } from 'playwright';
import { extraScenes, scenes, sceneUrl } from './scenes.mjs';

const before = process.argv.includes('--before');
const base = process.env.MARRAKECH_DEV_URL || 'http://127.0.0.1:5197';
const locales = ['zh-CN', 'zh-TW', 'en'];
const allScenes = [...scenes, ...extraScenes];
const directionViewports = [[320, 568], [360, 800], [400, 844], [430, 932], [568, 320], [1279, 900], [1280, 900]];
const baseline = '.browser-check/marrakech-board-before';
const applied = '.browser-check/marrakech-board-applied';
const output = before ? baseline : applied;
const cases = [];
const errors = [];
const browser = await chromium.launch({ channel: 'chrome', headless: true });
await mkdir(output, { recursive: true });

async function open(page, scene, locale) {
    const url = sceneUrl(base, scene, locale);
    await page.goto(url, { waitUntil: 'domcontentloaded' });
    if (scene.step) {
        await page.waitForFunction(step => {
            const { marrakechReviewError, marrakechReviewReady } = document.documentElement.dataset;
            if (marrakechReviewError) throw new Error(marrakechReviewError);
            return marrakechReviewReady === step;
        }, scene.step);
    }
    if (scene.id === 'loading') await page.getByText(/Loading game|正在加载|正在載入/).waitFor();
    else if (scene.id !== 'invalid') await page.locator('[data-action-dock="marrakech"]').waitFor();
    if (scene.id === 'ranking') await page.locator('dialog[open] #marrakech-ranking-title').waitFor();
    return url;
}

async function checkCopy(page, scene, t) {
    const action = page.locator('[data-action-dock="marrakech"]');
    const key = {
        direction: 'action.chooseDirection', 'direction-selected': 'action.directionSelected',
        roll: 'action.rollInstruction', rug: 'action.rugStart',
        'rug-one': 'action.rugOne', 'rug-two': 'action.rugTwo',
        end: 'rankings.scoreTitle', 'singular-score': 'rankings.scoreTitle', spectator: 'action.spectating',
    }[scene.id];
    if (key) await action.getByText(t(key), { exact: true }).waitFor();
    if (scene.id === 'direction') {
        const turnLabel = action.locator('[data-dock-row="turn"]').getByText(t('action.yourTurn'), { exact: true });
        const { textWidth, labelWidth } = await turnLabel.evaluate(node => {
            const range = document.createRange();
            range.selectNodeContents(node);
            return { textWidth: range.getBoundingClientRect().width, labelWidth: node.getBoundingClientRect().width };
        });
        assert.ok(Math.abs(labelWidth - textWidth) <= 1,
            `Short turn label must fit its text (${labelWidth}px vs ${textWidth}px): ${page.url()} at ${page.viewportSize().width}px`);
        const buttons = action.locator('[data-marrakech-direction]');
        assert.deepEqual(await buttons.allTextContents(),
            ['left', 'forward', 'right'].map(direction => t(`action.${direction}`)));
        assert.ok(await buttons.evaluateAll(items => items.every(button => {
            const range = document.createRange();
            range.selectNodeContents(button);
            const [label] = range.getClientRects();
            const bounds = button.getBoundingClientRect();
            return range.getClientRects().length === 1 && bounds.height >= 44
                && label.left >= bounds.left + 5 && label.right <= bounds.right - 5;
        })), `Direction labels must fit in one line: ${page.url()} at ${page.viewportSize().width}px`);
        assert.ok(await action.locator('[data-dock-row="body"]').evaluate(body => {
            const region = key => body.querySelector(`[data-dock-region="${key}"]`).getBoundingClientRect();
            const die = region('die');
            const phase = region('phase');
            const actions = region('actions');
            const dieOnLeft = die.right <= phase.left + 1;
            const compactActions = actions.top >= Math.max(die.bottom, phase.bottom) - 1
                && actions.left <= die.left + 1 && actions.right >= phase.right - 1;
            return dieOnLeft && (!matchMedia('(width < 640px)').matches || compactActions);
        }), `Die and direction controls must follow the expected layout: ${page.url()} at ${page.viewportSize().width}px`);
    }
    if (scene.id === 'payment') await action.getByRole('button', { name: t('action.pay', { amount: 4 }), exact: true }).waitFor();
    if (scene.id === 'payment-shortfall') {
        await action.getByText(t('action.bankruptcyWarning'), { exact: true }).waitFor();
        await action.getByRole('button', { name: t('action.confirmPayment'), exact: true }).waitFor();
    }
    if (scene.id === 'rankings-empty') await page.locator('dialog[open]').getByText(t('rankings.empty'), { exact: true }).waitFor();
    if (scene.id === 'waiting-long-name') {
        const hint = action.getByText(t('action.waitingForTurn', { name: 'W'.repeat(15) }), { exact: true });
        await hint.waitFor();
        assert.ok(await hint.evaluate(node => {
            const phase = node.closest('[data-dock-region="phase"]').getBoundingClientRect();
            const range = document.createRange();
            range.selectNodeContents(node);
            return [...range.getClientRects()].every(rect => rect.left >= phase.left - 1 && rect.right <= phase.right + 1);
        }), `The waiting hint must fit at ${page.viewportSize().width}px: ${page.url()}`);
        assert.ok(await action.locator('[data-dock-row="turn"]').evaluate(row => {
            const [label, divider, rug, compass] = row.children;
            const [labelBox, dividerBox, rugBox, compassBox] = [...row.children].map(element => element.getBoundingClientRect());
            return label.title === label.textContent && label.scrollWidth > label.clientWidth
                && getComputedStyle(label).textOverflow === 'ellipsis'
                && rug.clientWidth === 56 && compassBox.width === 40
                && labelBox.right <= dividerBox.left && dividerBox.right <= rugBox.left && rugBox.right <= compassBox.left;
        }), `The turn label, rug, and compass must stay separate at ${page.viewportSize().width}px: ${page.url()}`);
    }
    if (scene.id === 'end' || scene.id === 'singular-score') {
        assert.equal(await page.locator('[data-current-turn="true"]:visible').count(), 0);
    }
    if (scene.id === 'singular-score') {
        const countDetails = await page.evaluate(() => document.documentElement.lang) === 'en'
            ? '(1 dirham + 1 rug cell)' : '（1 迪拉姆 + 1 格地毯）';
        await action.getByText(countDetails, { exact: false }).waitFor();
        await page.getByText(t('intel.finalScore', { score: 2 }), { exact: true }).waitFor();
    }
    if (scene.id === 'rug-one') {
        const selected = page.locator('[data-marrakech-cell][aria-pressed="true"]');
        assert.ok((await selected.getAttribute('aria-label')).includes(t('cell.notAdjacent')));
    }
    if (scene.id === 'rolling') await action.locator('button[aria-busy="true"]').filter({ hasText: t('action.rolling') }).waitFor();
    if (scene.id === 'invalid') await page.locator('[role="alert"]').getByText(t('board.invalidState'), { exact: true }).waitFor();
    if (scene.id === 'ranking' || scene.id === 'rank-states') {
        const ranking = page.locator('dialog[open]').filter({ has: page.locator('#marrakech-ranking-title') });
        await ranking.getByRole('heading', { name: t('rankings.title'), exact: true }).waitFor();
        const description = ranking.locator('#marrakech-ranking-description p');
        assert.deepEqual(await description.allTextContents(), [t('rankings.description'), t('rankings.bankruptcyNote')]);
        assert.deepEqual(await description.evaluateAll(paragraphs => paragraphs.map(paragraph => {
            const range = document.createRange();
            range.selectNodeContents(paragraph);
            return range.getClientRects().length;
        })), [1, 1], `Ranking description must use two lines at ${page.viewportSize().width}px: ${page.url()}`);
        if (scene.id === 'rank-states') {
            const bankrupt = ranking.locator('[data-bankrupt="true"]');
            await bankrupt.getByText('Chi', { exact: true }).waitFor();
            await bankrupt.getByText(t('intel.bankrupt'), { exact: true }).waitFor();
            await ranking.locator('[data-winner="true"]').getByText(t('rankings.winner'), { exact: true }).waitFor();
            assert.deepEqual((await bankrupt.getByRole('cell').allTextContents()).slice(0, 2), ['—', '0']);
        }
        // Check the translated labels themselves, since a fixed-width table can
        // clip a heading without overflowing the whole document.
        assert.ok(await ranking.getByRole('columnheader').evaluateAll(headers => headers.every(header => {
            const range = document.createRange();
            range.selectNodeContents(header);
            const cell = header.getBoundingClientRect();
            return [...range.getClientRects()].every(rect => rect.left >= cell.left - 1 && rect.right <= cell.right + 1);
        })), `Ranking headers must fit at ${page.viewportSize().width}px: ${page.url()}`);
    }
}

const translate = before ? null : (await import('../../src/i18n/runtime.js')).translate;
const text = locale => (key, options) => translate('marrakech:' + key, locale, options);

async function readAccessibleLabels(page, scene, t) {
    if (scene.id === 'inventory') {
        const panel = page.getByRole('region', { name: t('intel.label'), exact: true });
        const colors = ['red', 'blue', 'purple', 'green'].map(color => t(`color.${color}`));
        const groups = panel.getByRole('group');
        const labels = await groups.evaluateAll(nodes => nodes.map(node => node.getAttribute('aria-label')));
        assert.equal(labels.length, 4);
        for (const color of colors) assert.ok(labels.some(label => label?.includes(color)), color);
        return labels;
    }
    if (scene.id === 'rug') {
        const labels = [];
        for (const [cell, coordinate] of [['0-0', 1], ['6-6', 7]]) {
            const label = await page.locator(`[data-marrakech-cell="${cell}"]`).getAttribute('aria-label');
            assert.ok(label.startsWith(t('cell.coordinate', { row: coordinate, column: coordinate })), label);
            labels.push(label);
        }
        return labels;
    }
    return [];
}

async function capture(scene, locale, width = 390, height = 844) {
    const page = await browser.newPage({ viewport: { width, height }, reducedMotion: 'reduce' });
    page.setDefaultTimeout(12000);
    page.on('pageerror', error => errors.push(`${scene.id}/${locale}: ${error.message}`));
    try {
        const url = await open(page, scene, locale);
        await page.evaluate(() => document.fonts.ready);
        if (!before) await checkCopy(page, scene, text(locale));
        const labels = before ? [] : await readAccessibleLabels(page, scene, text(locale));
        assert.ok(await page.evaluate(() => document.documentElement.scrollWidth <= innerWidth + 1), url);
        if (scene.id === 'waiting-long-name' || scene.id === 'singular-score') {
            await page.locator('[data-action-dock="marrakech"]').scrollIntoViewIfNeeded();
        }
        const png = `${scene.id}-${locale}-${width}.png`;
        await page.screenshot({ path: `${output}/${png}`, animations: 'disabled' });
        cases.push({ id: scene.id, locale, width, url, png, labels });
    } finally {
        await page.close();
    }
}

try {
    for (const locale of before ? ['zh-CN'] : locales) {
        for (const scene of scenes) await capture(scene, locale);
        if (!before) {
            for (const scene of extraScenes) await capture(scene, locale);
            for (const id of ['direction', 'payment', 'rug-two', 'ranking']) {
                const scene = scenes.find(item => item.id === id);
                await capture(scene, locale, 300, 650);
                await capture(scene, locale, 1440, 900);
            }
            const opening = scenes.find(scene => scene.id === 'direction');
            for (const [width, height] of directionViewports) await capture(opening, locale, width, height);
            const waiting = extraScenes.find(scene => scene.id === 'waiting-long-name');
            for (const [width, height] of [[300, 650], [320, 568], [640, 844]]) await capture(waiting, locale, width, height);
            await capture(extraScenes.find(scene => scene.id === 'inventory'), locale, 1440, 900);
            await capture(extraScenes.find(scene => scene.id === 'rank-states'), locale, 300, 650);
            const page = await browser.newPage({ viewport: { width: 390, height: 844 } });
            try {
                await open(page, scenes.find(scene => scene.id === 'direction-selected'), locale);
                const pressed = page.locator('[data-marrakech-direction][aria-pressed="true"]');
                const direction = await pressed.getAttribute('data-marrakech-direction');
                const next = locales[(locales.indexOf(locale) + 1) % locales.length];
                await page.evaluate(language => window.dispatchEvent(new StorageEvent('storage', { key: 'boardgames.locale', newValue: language })), next);
                await page.waitForFunction(language => document.documentElement.lang === language, next);
                assert.equal(await pressed.getAttribute('data-marrakech-direction'), direction);
                await checkCopy(page, { id: 'direction-selected' }, text(next));
            } finally {
                await page.close();
            }
        }
    }
} finally {
    await browser.close();
}

assert.deepEqual(errors, []);
await writeFile(`${output}/results.json`, JSON.stringify(cases, null, 2));
console.log(`${output}: ${cases.length} screenshots`);
if (before) process.exit(0);

const previous = JSON.parse(await readFile(`${baseline}/results.json`, 'utf8'));
const { parseExpression } = createRequire(import.meta.url)('@babel/parser');
const sources = [];
for (const locale of locales) {
    for (const namespace of ['marrakech', 'common']) {
        const file = `platform/web/src/i18n/locales/${locale}/${namespace}.json`;
        const tree = parseExpression(await readFile(file, 'utf8'));
        if (namespace === 'common') {
            const you = tree.properties.find(entry => entry.key.value === 'you').value;
            sources.push({ locale, key: 'common:you', file, line: you.loc.start.line, value: you.value });
        }
        for (const group of tree.properties.filter(entry => entry.value.type === 'ObjectExpression')) {
            for (const entry of group.value.properties) {
                const key = `${group.key.value}.${entry.key.value}`;
                if (namespace === 'common' && !['gameFeedback.loading', 'navigation.backToLobby'].includes(key)) continue;
                sources.push({ locale, key: `${namespace}:${key}`, file, line: entry.value.loc.start.line, value: entry.value.value });
            }
        }
    }
}
const escape = value => String(value).replaceAll('&', '&amp;').replaceAll('<', '&lt;').replaceAll('>', '&gt;').replaceAll('"', '&quot;');
const shot = (png, alt) => `<a href="${png}"><img loading="lazy" width="390" height="844" src="${png}" alt="${escape(alt)}"></a>`;
const card = (label, png, url, labels = []) => `<article><h3>${label}</h3>${url ? `<p><a href="${escape(url)}" target="_blank" rel="noopener">打开场景</a></p>` : ''}${labels.length ? `<details><summary>无障碍读法</summary><ul>${labels.map(value => `<li>${escape(value)}</li>`).join('')}</ul></details>` : ''}${shot(png, label)}</article>`;
const sections = scenes.map(scene => {
    const old = previous.find(item => item.id === scene.id);
    const rows = cases.filter(item => item.id === scene.id && item.width === 390);
    assert.equal(rows.length, 3);
    return `<section id="${scene.id}"><h2>${scene.title}</h2><div class="four">${card('修改前', `../marrakech-board-before/${old.png}`)}${rows.map(item => card(item.locale, item.png, item.url, item.labels)).join('')}</div></section>`;
}).join('\n');
const extras = extraScenes.map(scene => `<section id="${scene.id}"><h2>${scene.title}</h2><div class="three">${cases.filter(row => row.id === scene.id && row.width === 390).map(row => card(row.locale, row.png, row.url, row.labels)).join('')}</div></section>`).join('\n');
const sourceGroups = [...new Set(sources.map(item => item.key.split('.')[0]))];
const root = process.cwd().replaceAll('\\', '/');
const sourceTable = sourceGroups.map(group => `<details><summary>${group}</summary><div class="three">${locales.map(locale => `<article><h3>${locale}</h3>${sources.filter(item => item.locale === locale && item.key.split('.')[0] === group).map(item => `<p><code>${item.key}</code><br>${escape(item.value)}<br><a href="/@fs/${root}/${item.file}#L${item.line}">${item.file}:${item.line}</a></p>`).join('')}</article>`).join('')}</div></details>`).join('');
await writeFile(`${output}/index.html`, `<!doctype html><html lang="zh-CN"><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1"><title>Marrakech 局内文案三语验收</title>
<style>body{max-width:1700px;margin:auto;padding:24px;font:15px/1.55 system-ui;background:#f4f1ec;color:#2e241b}a{color:#234f89}nav a{display:inline-block;margin:4px 12px 4px 0}section{margin-top:30px;border-top:1px solid #d9cbbc}.four,.three{display:grid;gap:12px}.four{grid-template-columns:repeat(4,minmax(0,1fr))}.three{grid-template-columns:repeat(3,minmax(0,1fr))}article{min-width:0;background:#fff;border:1px solid #dfd5c7;border-radius:10px;padding:12px}article img{width:100%;height:auto;max-height:880px;object-fit:contain}details{padding:7px;margin-bottom:8px}summary{cursor:pointer}p{overflow-wrap:anywhere}@media(max-width:900px){.four{grid-template-columns:repeat(2,minmax(0,1fr))}}@media(max-width:580px){.four,.three{grid-template-columns:1fr}}</style>
<h1>地毯商人 · 局内文案三语验收</h1>
<nav>${allScenes.map(scene => `<a href="#${scene.id}">${scene.title}</a>`).join('')}<a href="#widths">更多视口</a><a href="#sources">文案文件与行号</a></nav>
${sections}
${extras}
<section id="widths"><h2>更多视口</h2><div class="three">${cases.filter(item => item.width !== 390).map(item => card(`${allScenes.find(scene => scene.id === item.id).title} · ${item.locale} · ${item.width}px`, item.png, item.url, item.labels)).join('')}</div></section>
<section id="sources"><h2>文案文件与行号</h2>${sourceTable}</section></html>`);
