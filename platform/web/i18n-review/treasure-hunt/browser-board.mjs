import assert from 'node:assert/strict';
import { mkdir, readFile, writeFile } from 'node:fs/promises';
import { chromium } from 'playwright';
import { SERVER_EVENTS } from '../../../../shared/events.js';
import { translate } from '../../src/i18n/runtime.js';
import { boardUrl, cellSelector, scenes } from './board-scenes.mjs';

const before = process.argv.includes('--before');
const output = `.browser-check/treasure-hunt-board-${before ? 'before' : 'applied'}`;
const base = process.env.TREASURE_HUNT_DEV_URL || 'http://127.0.0.1:5194';
const locales = before ? ['zh-CN'] : ['zh-CN', 'zh-TW', 'en'];
const t = (key, locale) => translate(`treasure-hunt:${key}`, locale);
const screenshotRows = [];
const errors = [];
const browser = await chromium.launch({ channel: 'chrome', headless: true });
await mkdir(output, { recursive: true });

async function open(page, scene, locale) {
    await page.goto(boardUrl(base, scene, locale, !before));
    if (!before && (scene.select || scene.closeRankings || scene.invalid)) {
        try {
            await page.waitForFunction(id => {
                if (document.documentElement.dataset.treasureBoardError) throw new Error(document.documentElement.dataset.treasureBoardError);
                return document.documentElement.dataset.treasureBoardReady === id;
            }, scene.id);
        } catch (error) {
            throw new Error(`${scene.id} · ${locale} · ${page.viewportSize().width}px · ${page.url()}`, { cause: error });
        }
        await page.evaluate(() => document.fonts.ready);
        return;
    }
    await page.locator('.th-board').waitFor();
    if (scene.select) {
        await page.locator(cellSelector(scene.select)).click();
        await page.locator('[data-treasure-confirm]').waitFor();
    }
    if (scene.closeRankings) {
        await page.getByRole('button', { name: before ? '关闭排行榜' : t('rankings.close', locale), exact: true }).click();
        await page.locator('[data-treasure-rankings]').waitFor();
    }
    if (scene.invalid) {
        await page.waitForFunction(() => !!window.__dev?.inject);
        await page.evaluate(event => window.__dev.inject(event, {}), SERVER_EVENTS.GAME_STATE_UPDATED);
        await page.getByText(before ? 'Invalid game state received' : t('board.invalidState', locale), { exact: true }).waitFor();
    }
    await page.evaluate(() => document.fonts.ready);
}

try {
    for (const locale of locales) {
        const page = await browser.newPage({ viewport: { width: 390, height: 844 }, reducedMotion: 'reduce' });
        page.setDefaultTimeout(15000);
        page.on('pageerror', error => errors.push(error.message));
        for (const scene of scenes) {
            await open(page, scene, locale);
            if (!before && scene.id === 'spectator') {
                assert.equal(await page.getByText(t('action.spectating', locale), { exact: true }).count(), 1);
                assert.equal(await page.locator('[data-treasure-confirm]').count(), 0);
                assert.ok(await page.evaluate(() => window.__dev.getState().players.every(player => player.targetPos === null)));
                assert.equal(await page.locator('.th-board [data-treasure-cell]:not(:disabled)').count(), 0);
                const visibleIntel = page.locator('.th-player-intel:visible');
                assert.equal(await visibleIntel.getByText(translate('treasure-hunt:intel.target', locale, { value: '?' }), { exact: true }).count(), 3);
            }
            if (!before && scene.select) {
                assert.equal(await page.locator(cellSelector(scene.select)).getAttribute('aria-pressed'), 'true');
            }
            if (!before && scene.invalid) await page.getByText(t('board.invalidState', locale), { exact: true }).waitFor();
            assert.ok(await page.evaluate(() => document.documentElement.scrollWidth <= innerWidth + 1));
            const png = `${scene.id}-${locale}.png`;
            await page.screenshot({ path: `${output}/${png}`, animations: 'disabled' });
            screenshotRows.push({ id: scene.id, locale, png });
        }
        if (!before) {
            for (const width of [300, 1440]) {
                await page.setViewportSize({ width, height: width === 300 ? 680 : 900 });
                for (const id of ['place-confirm', 'spectator', 'rankings']) {
                    const scene = scenes.find(item => item.id === id);
                    await open(page, scene, locale);
                    assert.ok(await page.evaluate(() => document.documentElement.scrollWidth <= innerWidth + 1));
                    if (id === 'spectator' && width === 300) {
                        assert.ok(await page.locator('.th-player-details:visible').evaluateAll(details => details.every(detail => {
                            const [start, treasure] = [...detail.children].map(child => child.getBoundingClientRect());
                            return start.bottom <= treasure.top + 1;
                        })), 'narrow three-player information stacks without overlap');
                    }
                    const png = `${id}-${locale}-${width}.png`;
                    await page.screenshot({ path: `${output}/${png}`, animations: 'disabled' });
                    screenshotRows.push({ id, locale, width, png });
                }
            }
            await open(page, scenes.find(scene => scene.id === 'place-confirm'), locale);
            const next = locales[(locales.indexOf(locale) + 1) % locales.length];
            await page.evaluate(language => window.dispatchEvent(new StorageEvent('storage', { key: 'boardgames.locale', newValue: language })), next);
            await page.waitForFunction(language => document.documentElement.lang === language, next);
            assert.equal(await page.locator(cellSelector([5, 5])).getAttribute('aria-pressed'), 'true');
            assert.equal(await page.locator('[data-treasure-confirm]').innerText(), translate('treasure-hunt:action.confirmObstacle', next, { row: 5, column: 5 }));
            await open(page, scenes.find(scene => scene.id === 'rankings'), locale);
            const dialog = page.locator('dialog[open]').filter({ has: page.locator('#treasure-hunt-ranking-title') });
            const ranking = await dialog.elementHandle();
            await page.evaluate(language => window.dispatchEvent(new StorageEvent('storage', { key: 'boardgames.locale', newValue: language })), next);
            await page.getByRole('heading', { name: `🏆 ${t('rankings.title', next)}`, exact: true }).waitFor();
            assert.ok(await ranking.evaluate(node => node.isConnected && node.open));
        }
        await page.close();
    }
} finally {
    await browser.close();
}
assert.deepEqual(errors, []);
await writeFile(`${output}/results.json`, JSON.stringify(screenshotRows, null, 2));
if (!before) {
    const previous = JSON.parse(await readFile('.browser-check/treasure-hunt-board-before/results.json', 'utf8'));
    assert.equal(previous.length, scenes.length);
}
console.log(`${output}: ${screenshotRows.length} screenshots, no page errors.`);
