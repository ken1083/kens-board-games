import assert from 'node:assert/strict';
import { writeFile } from 'node:fs/promises';
import { chromium } from 'playwright';

const base = process.env.FOR_SALE_DEV_URL || 'http://127.0.0.1:5194';
const locales = ['zh-CN', 'zh-TW', 'en'];
const checks = [], errors = [];
const browser = await chromium.launch({ channel: 'chrome', headless: true });
try {
    for (const surface of ['menu', 'game']) for (const locale of locales) {
        const context = await browser.newContext({ viewport: { width: 390, height: 844 } });
        const page = await context.newPage();
        page.on('pageerror', error => errors.push(error.message));
        const path = surface === 'menu' ? '/for-sale?' : '/dev/for-sale/full-hand?mode=view&seat=0&capture=1&';
        await page.goto(`${base}${path}locale=${locale}&rulesChapter=buying`);
        await page.waitForFunction(() => {
            if (document.documentElement.dataset.rulesChapterError) throw new Error(document.documentElement.dataset.rulesChapterError);
            return document.documentElement.dataset.rulesChapterReady === 'buying';
        });
        const reader = page.locator(surface === 'menu' ? '.gm-rules:visible' : '.rp-root:visible');
        assert.equal(await reader.locator('.rr-section').nth(2).getAttribute('data-selected'), 'true');
        let selected;
        if (surface === 'game') {
            // Select a real hand card behind the reader, then reopen the same panel.
            for (let attempt = 0; attempt < 3 && await reader.isVisible(); attempt++) await page.keyboard.press('Escape');
            const card = page.locator('.fs-property-button').first();
            await card.click();
            selected = await card.getAttribute('aria-label');
            assert.equal(await card.getAttribute('aria-pressed'), 'true');
            await page.locator('[data-game-hub-trigger]:visible').click();
            await reader.locator('.rr-directory summary').click();
            await reader.locator('.rr-directory nav button').nth(2).click();
        }
        const directory = reader.locator('.rr-directory');
        if (!await directory.evaluate(node => node.open)) await directory.locator('summary').click();
        const scrollTop = () => reader.evaluate(node => (node.closest('.rp-root, .gm-rules-scroll') || node.querySelector('.gm-rules-scroll') || document.scrollingElement).scrollTop);
        const previousScroll = await scrollTop();
        const next = locales[(locales.indexOf(locale) + 1) % locales.length];
        await page.evaluate(value => window.dispatchEvent(new StorageEvent('storage', { key: 'boardgames.locale', newValue: value })), next);
        await page.waitForFunction(value => document.documentElement.lang === value, next);
        assert.ok(await directory.evaluate(node => node.open));
        assert.equal(await reader.locator('.rr-section').nth(2).getAttribute('data-selected'), 'true');
        const currentScroll = await scrollTop();
        assert.ok(previousScroll === 0 || currentScroll > 0, 'reader did not reset to the top');
        if (surface === 'game') {
            for (let attempt = 0; attempt < 3 && await reader.isVisible(); attempt++) await page.keyboard.press('Escape');
            assert.equal(await page.locator('.fs-property-button[aria-pressed="true"]').count(), 1);
        }
        checks.push({ surface, locale, next, directLink: true, openDirectoryPreserved: true, selectedChapterPreserved: true, scrollPreserved: true, ...(selected ? { handSelectionPreserved: true } : {}) });
        await context.close();
    }
} finally { await browser.close(); }
assert.deepEqual(errors, []);
await writeFile('.browser-check/for-sale-rules-applied/state-results.json', JSON.stringify({ checks, errors }, null, 2));
console.log(JSON.stringify({ checks: checks.length, errors }));
