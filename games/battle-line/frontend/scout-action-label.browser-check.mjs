import assert from 'node:assert/strict';
import { chromium } from 'playwright';

const base = process.env.BATTLE_LINE_DEV_URL || 'http://127.0.0.1:5191';
const browser = await chromium.launch({ channel: 'msedge', headless: true });
try {
    const page = await browser.newPage({ viewport: { width: 390, height: 844 } });
    for (const id of ['scout-nine-cards', 'scout-eight-cards', 'scout-two-cards-left']) {
        await page.goto(new URL('/dev/battle-line/' + id + '?mode=view&seat=0&locale=en', base).href);
        const draw = id === 'scout-two-cards-left';
        const action = page.locator('[data-bl-confirm]');
        const expected = draw ? 'Draw' : 'Return';
        await action.waitFor();
        assert.equal(await action.textContent(), expected);
        assert.ok(await action.isDisabled(), id);

        const options = page.locator(draw ? '[data-bl-group="decks"]' : '[data-bl-group="hand"]');
        await options.first().focus();
        await page.keyboard.press('Space');
        if (draw) {
            assert.ok(await action.isDisabled(), 'One deck selection is not enough');
            assert.equal(await action.textContent(), expected);
            await options.nth(1).focus();
            await page.keyboard.press('Space');
        }
        assert.equal(await action.textContent(), expected);
        assert.ok(await action.isEnabled(), id);
    }
    console.log('PASS Scout Draw and both Return steps retain their labels through keyboard selection');
} finally {
    await browser.close();
}
