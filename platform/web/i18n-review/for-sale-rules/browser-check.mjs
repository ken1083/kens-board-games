import assert from 'node:assert/strict';
import { mkdir, readFile, writeFile } from 'node:fs/promises';
import { createRequire } from 'node:module';
import { chromium } from 'playwright';
import { translate } from '../../src/i18n/runtime.js';

const before = process.argv.includes('--before');
const style = process.argv.includes('--treasure-hunt-style');
const treasure = style || process.argv.includes('--treasure-hunt');
const marrakech = process.argv.includes('--marrakech');
const noThanks = process.argv.includes('--no-thanks');
const highSociety = process.argv.includes('--high-society');
const battleLine = process.argv.includes('--battle-line');
const game = battleLine ? 'battle-line' : highSociety ? 'high-society' : noThanks ? 'no-thanks' : marrakech ? 'marrakech' : treasure ? 'treasure-hunt' : 'for-sale';
const scenario = battleLine ? 'keyboard-classic' : highSociety ? 'opening' : noThanks ? 'fresh' : marrakech ? 'opening' : treasure ? 'playing' : 'full-hand';
const board = battleLine ? '.bl-board-scroll' : highSociety ? '.hsm-shell' : noThanks ? '.nt-shell' : marrakech ? '[data-board="marrakech"]' : treasure ? '.th-board' : '.fs-property-button';
const phase = before ? 'before' : 'applied';
const output = `.browser-check/${game}-rules${style ? '-style' : ''}-${phase}`;
const base = battleLine ? (process.env.BATTLE_LINE_DEV_URL || 'http://127.0.0.1:5210')
    : highSociety ? (process.env.HIGH_SOCIETY_DEV_URL || 'http://127.0.0.1:5201')
    : noThanks ? (process.env.NO_THANKS_DEV_URL || 'http://127.0.0.1:5197')
    : marrakech ? (process.env.MARRAKECH_DEV_URL || 'http://127.0.0.1:5197')
    : (treasure ? process.env.TREASURE_HUNT_DEV_URL : process.env.FOR_SALE_DEV_URL) || 'http://127.0.0.1:5194';
const locales = before ? ['zh-CN'] : ['zh-CN', 'zh-TW', 'en'];
const chapters = battleLine ? (before
    ? ['setup', 'goal', 'turn', 'claim', 'claim-limit', 'formations', 'comparison', 'discard', 'exhaustion', 'tactics', 'morale', 'environment', 'guile']
    : ['goal', 'setup', 'turn', 'formations', 'comparison', 'claim', 'claim-limit', 'discard', 'exhaustion', 'tactics', 'morale', 'environment', 'guile'])
    : highSociety ? [...(before ? [] : ['goal']), 'setup', 'normal-auction', 'reverse-auction', 'special-cards', 'end', 'scoring']
    : noThanks ? ['goal', 'setup', 'turn', 'end', 'scoring', 'ties', 'visibility']
    : marrakech ? ['setup', 'movement', 'payment', 'placement', 'scoring']
    : treasure ? ['board', 'setup', 'place-obstacle', 'move', 'find-treasure', 'deadlock']
    : ['cards', 'setup', 'buying', 'selling', 'scoring', 'visibility'];
const captures = [], checks = [], errors = [], sources = [];
const { parseExpression } = createRequire(import.meta.url)('@babel/parser');
const url = (surface, locale) => surface === 'menu' ? `${base}/${game}?locale=${locale}`
    : `${base}/dev/${game}/${scenario}?mode=view&seat=0&locale=${locale}&capture=1`;
const text = (key, locale) => translate(key, locale);

async function openReader(page, surface, locale) {
    if (surface === 'menu') {
        const tab = page.getByRole('button', { name: text('menu:tabs.rules', locale), exact: true });
        const reader = page.locator('.gm-rules:visible').first();
        await tab.or(reader).first().waitFor();
        if (await tab.isVisible()) await tab.click();
        return reader;
    }
    const reader = page.locator('.rp-root:visible').first();
    if (await reader.isVisible()) return reader;
    const desktop = page.getByRole('button', { name: text('common:gameHub.switchRules', locale), exact: true })
        .or(page.getByRole('button', { name: text('common:gameHub.openRules', locale), exact: true }));
    if (await desktop.isVisible()) await desktop.click();
    else {
        if (!await page.locator('.gamehub-modal').isVisible()) await page.locator('[data-game-hub-trigger]:visible').click();
        await page.getByRole('button', { name: text('common:gameHub.rulesTab', locale), exact: true }).click();
    }
    return reader;
}
async function scroll(page, reader, value) {
    await reader.evaluate((node, target) => {
        let parent = node;
        while (parent && parent !== document.body) {
            if (/(auto|scroll)/.test(getComputedStyle(parent).overflowY) && parent.scrollHeight > parent.clientHeight) break;
            parent = parent.parentElement;
        }
        (parent && parent !== document.body ? parent : document.scrollingElement).scrollTop = target;
    }, value);
    await page.evaluate(() => new Promise(requestAnimationFrame));
}
async function chapterPositions(section) {
    return section.evaluate(node => {
        let parent = node.parentElement;
        while (parent && parent !== document.body) {
            if (/(auto|scroll)/.test(getComputedStyle(parent).overflowY) && parent.scrollHeight > parent.clientHeight) break;
            parent = parent.parentElement;
        }
        const scroller = parent && parent !== document.body ? parent : document.scrollingElement;
        const documentScroll = scroller === document.scrollingElement;
        const height = documentScroll ? innerHeight : scroller.clientHeight;
        const rect = node.getBoundingClientRect();
        const top = rect.top - (documentScroll ? 0 : scroller.getBoundingClientRect().top) + scroller.scrollTop;
        const max = scroller.scrollHeight - height;
        const start = Math.max(0, Math.min(max, top - 150));
        const end = Math.max(start, Math.min(max, top + rect.height - height + 36));
        const positions = [start];
        for (let next = start + height * .6; next < end; next += height * .6) positions.push(next);
        if (end - positions.at(-1) > 1) positions.push(end);
        return positions;
    });
}
async function checkChipDenominations(reader) {
    const item = reader.locator('.rr-section').nth(chapters.indexOf('setup')).locator('.rr-list > li').first();
    const { values, split } = await item.evaluate(element => {
        const nodes = document.createTreeWalker(element, NodeFilter.SHOW_TEXT);
        const values = [];
        const split = [];
        while (nodes.nextNode()) {
            const node = nodes.currentNode;
            for (const match of node.data.matchAll(/\$\d+(?:,\d{3})+/g)) {
                values.push(match[0]);
                const range = document.createRange();
                range.setStart(node, match.index);
                range.setEnd(node, match.index + match[0].length);
                if (range.getClientRects().length > 1) split.push(match[0]);
            }
        }
        return { values, split };
    });
    assert.equal(values.length, 12, 'The total and all 11 denominations are shown');
    assert.deepEqual(split, [], 'Each currency amount fits on one line');
}
await mkdir(output, { recursive: true });
const browser = await chromium.launch({ channel: 'chrome', headless: true });
try {
    for (const locale of locales) for (const surface of ['menu', 'game']) {
        const context = await browser.newContext({ viewport: { width: 390, height: 844 }, reducedMotion: 'reduce' });
        const page = await context.newPage();
        page.on('pageerror', error => errors.push({ locale, surface, message: error.message }));
        await page.goto(url(surface, locale));
        if (surface === 'game') await page.locator(board).first().waitFor();
        const reader = await openReader(page, surface, locale);
        await reader.waitFor();
        await page.addStyleTag({ content: '*,*::before,*::after{transition:none!important;animation:none!important}' });
        assert.equal(await reader.locator('.rr-section').count(), chapters.length);
        if (style && !before) {
            const setup = reader.locator('.rr-section').nth(1);
            assert.equal(await setup.locator('.rr-note li').count(), 3);
            await setup.getByText(text('treasure-hunt:rules.chapters.setup.list.2', locale), { exact: true }).waitFor();
            assert.equal(await reader.locator('.rr-section').nth(3).locator('.rr-example').count(), 1);
            assert.equal(await reader.locator('.rr-section').nth(5).locator('.rr-note li').count(), 2);
        }
        if (!treasure) {
            const book = reader.locator('.rr-rulebook');
            const bookHref = await book.getAttribute('href');
            const response = highSociety ? null : await page.request.get(new URL(bookHref, base).href);
            if (highSociety) {
                assert.equal(bookHref, 'https://www.ospreypublishing.com/media/1fohbutt/hisoc_rulebook_for_web.pdf');
                if (!before) {
                    assert.equal(await book.locator('.rr-rulebook-label').first().innerText(), text('high-society:rules.rulebookLabel', locale));
                    assert.equal(await reader.locator('.rr-source p').innerText(), text('high-society:rules.source', locale));
                    const scoring = reader.locator('.rr-section').nth(chapters.indexOf('scoring'));
                    assert.equal(await scoring.locator('ol.rr-list').count(), 3);
                    assert.equal(await scoring.locator('.rr-example').count(), 3);
                    await checkChipDenominations(reader);
                }
            } else assert.ok(response.ok());
            if (battleLine) {
                assert.match(bookHref, /BattleLineRules\.pdf(?:\?|$)/);
                assert.equal((await response.body()).subarray(0, 5).toString(), '%PDF-');
                if (!before) {
                    assert.equal(await book.locator('.rr-rulebook-label').first().innerText(), text('battle-line:rules.rulebookLabel', locale));
                    assert.equal(await reader.locator('.rr-source p').innerText(), text('battle-line:rules.source', locale));
                    const claim = reader.locator('.rr-section').nth(chapters.indexOf('claim'));
                    const manualClaim = claim.locator(':scope > ul > li').first();
                    assert.equal(await manualClaim.locator(':scope > ul > li').count(), 3);
                    assert.deepEqual(
                        await claim.locator(':scope > .rr-example, :scope > .rr-note').evaluateAll(nodes =>
                            nodes.map(node => node.className)),
                        ['rr-example', 'rr-note', 'rr-example'],
                    );
                    assert.equal(await reader.locator('.rr-section').nth(chapters.indexOf('guile')).locator('.rr-note').count(), 1);
                }
            }
            if (noThanks && !before) {
                assert.match(bookHref, /02455-GB-AmigoRule\.pdf(?:\?|$)/);
                assert.equal((await response.body()).subarray(0, 5).toString(), '%PDF-');
                assert.equal(await book.locator('.rr-rulebook-label').first().innerText(), text('no-thanks:rules.rulebookLabel', locale));
            }
            if (marrakech && !before) {
                assert.match(bookHref, /GIGAMIC_MARRAKESH_RULES_EN\.pdf(?:\?|$)/);
                assert.equal((await response.body()).subarray(0, 5).toString(), '%PDF-');
                assert.equal(await book.locator('.rr-rulebook-label').first().innerText(), text('marrakech:rules.rulebookLabel', locale));
                const payment = reader.locator('.rr-section').nth(chapters.indexOf('payment'));
                assert.equal(await payment.locator('.rr-note').count(), 2);
                assert.equal(await payment.locator('.rr-example').count(), 2);
                await payment.getByText(text('marrakech:rules.chapters.payment.callouts.0.note', locale), { exact: true }).waitFor();
            }
        }
        async function shot(id, part = 0) {
            assert.ok(await page.evaluate(() => document.documentElement.scrollWidth <= innerWidth + 1));
            const png = `${surface}-${id}-${locale}-${part}.png`;
            await page.screenshot({ path: `${output}/${png}`, animations: 'disabled' });
            captures.push({ surface, id, locale, part, png });
        }
        await scroll(page, reader, 0);
        await shot('intro');
        for (let index = 0; index < chapters.length; index++) {
            if (!before) assert.equal(await reader.locator('.rr-section h2').nth(index).innerText(),
                translate(`${game}:rules.chapters.${chapters[index]}.title`, locale));
            const positions = await chapterPositions(reader.locator('.rr-section').nth(index));
            for (let part = 0; part < positions.length; part++) {
                await scroll(page, reader, positions[part]);
                await shot(chapters[index], part);
            }
        }
        await scroll(page, reader, Number.MAX_SAFE_INTEGER);
        await shot('source');
        if (!before) {
            await scroll(page, reader, 0);
            await reader.locator('.rr-directory summary').click();
            assert.equal(await reader.locator('.rr-directory nav button').count(), chapters.length);
            await reader.locator('.rr-directory nav button').nth(2).click();
            assert.equal(await reader.locator('.rr-section').nth(2).getAttribute('data-selected'), 'true');
            const next = locales[(locales.indexOf(locale) + 1) % locales.length];
            const old = await reader.locator('.rr-section').nth(2).elementHandle();
            await page.evaluate(value => window.dispatchEvent(new StorageEvent('storage', { key: 'boardgames.locale', newValue: value })), next);
            await page.waitForFunction(value => document.documentElement.lang === value, next);
            assert.ok(await old.evaluate(node => node.isConnected));
            assert.equal(await reader.locator('.rr-section').nth(2).getAttribute('data-selected'), 'true');
            const nextTitle = translate(`${game}:rules.chapters.${chapters[2]}.title`, next);
            assert.equal(await reader.locator('.rr-section h2').nth(2).innerText(), nextTitle);
            checks.push({ surface, locale, next, selectedChapterPreserved: true });
            for (const width of [300, 1440]) {
                await page.setViewportSize({ width, height: width === 300 ? 700 : 1000 });
                const resized = await openReader(page, surface, next);
                await scroll(page, resized, 0);
                assert.ok(await page.evaluate(() => document.documentElement.scrollWidth <= innerWidth + 1));
                assert.equal(await page.locator('html').getAttribute('lang'), next);
                if (highSociety) await checkChipDenominations(resized);
                const png = `${surface}-width-${width}-${next}.png`;
                await page.screenshot({ path: `${output}/${png}`, animations: 'disabled' });
                checks.push({ surface, locale: next, width, png });
                if (highSociety && surface === 'menu' && width === 1440) {
                    await resized.locator('.rr-directory summary').click();
                    const scoringIndex = chapters.indexOf('scoring');
                    await resized.locator('.rr-directory nav button').nth(scoringIndex).click();
                    const scoring = resized.locator('.rr-section').nth(scoringIndex);
                    await page.keyboard.press('s');
                    const settings = page.locator('dialog.settings-panel[open]');
                    await settings.getByRole('combobox').selectOption(locale);
                    await page.waitForFunction(value => document.documentElement.lang === value, locale);
                    await page.keyboard.press('Escape');
                    await settings.waitFor({ state: 'hidden' });
                    assert.equal(await scoring.getAttribute('data-selected'), 'true');
                    await scoring.focus();
                    await page.keyboard.press('Escape');
                    assert.equal(await scoring.getAttribute('data-selected'), 'false');
                    checks.push({ surface, locale, settingsEscapePreservedChapter: true });
                }
            }
        }
        await context.close();
    }
} finally { await browser.close(); }
assert.deepEqual(errors, []);
if (!before) for (const locale of locales) {
    const file = `platform/web/src/i18n/locales/${locale}/${game}.json`;
    function visit(node, prefix = '') {
        for (const property of node.properties) {
            const key = prefix ? `${prefix}.${property.key.value}` : property.key.value;
            if (property.value.type === 'ObjectExpression') visit(property.value, key);
            else if (property.value.type === 'ArrayExpression') property.value.elements.forEach((item, index) => {
                if (item.type === 'StringLiteral') sources.push({ locale, file, line: item.loc.start.line, key: `${key}.${index}`, value: item.value });
                else visit(item, `${key}.${index}`);
            });
            else if (key.startsWith('rules.')) sources.push({ locale, file, line: property.loc.start.line, key, value: property.value.value });
        }
    }
    const catalog = parseExpression(await readFile(file, 'utf8'));
    if (highSociety || battleLine) visit(catalog.properties.find(property => property.key.value === 'rules').value, 'rules');
    else visit(catalog);
    if (treasure) continue;
    const commonFile = `platform/web/src/i18n/locales/${locale}/common.json`;
    const common = parseExpression(await readFile(commonFile, 'utf8'));
    const ruleKeys = common.properties.find(property => property.key.value === 'rules').value;
    const pdf = ruleKeys.properties.find(property => property.key.value === 'pdf');
    sources.push({ locale, file: commonFile, line: pdf.loc.start.line, key: 'common:rules.pdf', value: pdf.value.value });
    if (marrakech || noThanks || highSociety || battleLine) {
        const note = ruleKeys.properties.find(property => property.key.value === 'pdfNote');
        sources.push({ locale, file: commonFile, line: note.loc.start.line, key: 'common:rules.pdfNote', value: note.value.value });
    }
}
if (!before && game === 'for-sale') assert.equal(sources.length, 150);
await writeFile(`${output}/results.json`, JSON.stringify({ captures, checks, errors, sources }, null, 2));
console.log(JSON.stringify({ phase, screenshots: captures.length + checks.filter(check => check.png).length, checks: checks.length, errors }));
