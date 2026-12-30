import assert from 'node:assert/strict';
import { mkdirSync } from 'node:fs';
import { resolve } from 'node:path';
import { chromium } from 'playwright';
import { CLIENT_EVENTS, SERVER_EVENTS } from '../../../shared/events.js';

const base = process.env.NO_THANKS_DEV_URL || 'http://localhost:5173';
const output = resolve(process.env.NO_THANKS_KEY_OUTPUT || '.browser-check/no-thanks-keyboard');
mkdirSync(output, { recursive: true });
const browser = await chromium.launch({ channel: 'msedge', headless: true });
const page = await browser.newPage();
const errors = [];
page.on('pageerror', error => errors.push(error.message));
const take = () => page.locator('[data-nt-action="take"]');
const pass = () => page.locator('[data-nt-action="pass"]');
const requests = () => page.evaluate(() => window.ntKeys.requests.length);
const blur = () => page.evaluate(() => document.activeElement.blur());

async function open(scenario = 'decision-guard', seat = 0, mode = 'live') {
    await page.goto(`${base}/dev/no-thanks/${scenario}?mode=${mode}&seat=${seat}&locale=zh-CN`);
    await page.locator('.nt-shell').waitFor();
    await page.evaluate(async ({ CLIENT_EVENTS, SERVER_EVENTS }) => {
        const { socket } = await import('/src/core/services/socket.js');
        window.ntKeys = { requests: [], updates: [], blockSend: false, socket, CLIENT_EVENTS, SERVER_EVENTS };
        const emit = socket.emit.bind(socket);
        socket.emit = (...args) => {
            if (args[0] === CLIENT_EVENTS.GAME_ACTION) {
                window.ntKeys.requests.push(args[1]);
                if (window.ntKeys.blockSend) return socket;
            }
            return emit(...args);
        };
        socket.on(SERVER_EVENTS.GAME_STATE_UPDATED, state => window.ntKeys.updates.push(state));
    }, { CLIENT_EVENTS, SERVER_EVENTS });
    await blur();
}

async function checkGuide(width) {
    const before = await requests();
    await blur(); await page.keyboard.press('o');
    const dialog = page.locator('.game-members-dialog[open]');
    await dialog.waitFor();
    await page.keyboard.press('n'); await page.keyboard.press('t');
    assert.equal(await requests(), before, 'room dialog blocks game shortcuts');
    await dialog.getByRole('tab', { name: '快捷键', exact: true }).click();
    assert.equal(await dialog.locator('kbd').filter({ hasText: /^N$/ }).count(), 1);
    assert.equal(await dialog.locator('kbd').filter({ hasText: /^T$/ }).count(), 1);
    const refusal = await dialog.locator('.game-keybindings-row').filter({ hasText: '拒绝拿牌' }).first().innerText();
    assert.match(refusal, /1 枚筹码/);
    assert.match(refusal, /下一位/);
    assert.match(refusal, /没有筹码/);
    assert.ok(await dialog.locator('.game-room-keybindings').evaluate(node => [...node.querySelectorAll('.game-keybindings-row')].every(row => row.scrollWidth <= row.clientWidth)));
    await dialog.screenshot({ path: resolve(output, `guide-${width}.png`) });
    await page.keyboard.press('Escape');
    await page.keyboard.press('t');
    assert.equal(await requests(), before, 'restored navigation-button focus keeps its own behavior');
    await blur();
    if (width >= 1280) {
        const chat = page.getByRole('textbox', { name: '聊天消息' }).filter({ visible: true });
        await chat.fill(''); await chat.press('n'); await chat.press('t');
        assert.equal(await chat.inputValue(), 'nt');
        assert.equal(await requests(), before);
        await blur();
    }
}

try {
    for (const [width, height] of [[390, 844], [844, 390], [1440, 900]]) {
        await page.setViewportSize({ width, height });
        await open();
        if (width !== 390) {
            await page.keyboard.press('t');
            await page.waitForFunction(() => window.ntKeys.updates.length === 1);
            await page.waitForFunction(() => !document.querySelector('[data-nt-action="take"]').disabled);
            await checkGuide(width);
            await page.keyboard.press('n');
            await page.waitForFunction(() => window.ntKeys.updates.length === 2);
            assert.equal(await page.evaluate(() => window.ntKeys.requests[1].type), 'PASS_CARD');
            console.log(`PASS ${width}×${height}: live N/T, guide/modal/nav guards and desktop chat`);
            continue;
        }
        await take().waitFor({ state: 'visible' });
        await page.keyboard.down('t');
        await page.waitForFunction(() => window.ntKeys.updates.length === 1);
        assert.equal(await take().isDisabled(), true, 'take/deal animation blocks the next action');
        await page.keyboard.press('n');
        assert.equal(await requests(), 1);
        await page.waitForFunction(() => !document.querySelector('[data-nt-action="take"]').disabled);
        await page.keyboard.down('t');
        assert.equal(await requests(), 1, 'held T remains blocked after animation unlocks');
        await page.keyboard.up('t');
        await page.keyboard.press('t');
        await page.waitForFunction(() => window.ntKeys.updates.length === 2);
        assert.deepEqual(await page.evaluate(() => window.ntKeys.updates[1].players[0].cards), [13, 14]);
        await page.waitForFunction(() => !document.querySelector('[data-nt-action="take"]').disabled);

        await page.evaluate(() => { window.ntKeys.blockSend = true; });
        await page.keyboard.press('t');
        await page.keyboard.press('t'); await page.keyboard.press('n');
        assert.equal(await requests(), 3, 'pending request cannot be duplicated by either shortcut');
        await page.evaluate(() => {
            window.ntKeys.socket.emitEvent([window.ntKeys.SERVER_EVENTS.GAME_ERROR, '测试：释放提交锁']);
            window.ntKeys.blockSend = false;
        });
        await page.waitForFunction(() => !document.querySelector('[data-nt-action="take"]').disabled);

        await page.keyboard.press('t');
        await page.waitForFunction(() => window.ntKeys.updates.length === 3);
        await page.waitForFunction(() => document.querySelector('div[style*="z-index: 80"]')?.getAnimations({ subtree: true }).length > 0);
        await page.evaluate(() => document.querySelector('div[style*="z-index: 80"]').getAnimations({ subtree: true }).forEach(animation => animation.cancel()));
        await page.waitForFunction(() => !document.querySelector('[data-nt-action="take"]').disabled, null, { timeout: 2500 });
        await page.keyboard.press('n');
        await page.waitForFunction(() => window.ntKeys.updates.length === 4);

        await open();
        await pass().focus();
        await page.keyboard.press('Enter');
        await page.waitForFunction(() => window.ntKeys.updates.length === 1);
        assert.equal(await page.evaluate(() => window.ntKeys.requests[0].type), 'PASS_CARD');
        await page.keyboard.press('t');
        assert.equal(await requests(), 1, 'waiting after refusal blocks T');

        await open();
        await pass().focus();
        await page.keyboard.press('Space');
        await page.waitForFunction(() => window.ntKeys.updates.length === 1);
        assert.equal(await page.evaluate(() => window.ntKeys.requests[0].type), 'PASS_CARD');

        await open();
        await take().focus();
        await page.keyboard.down('Enter');
        await page.waitForFunction(() => window.ntKeys.updates.length === 1);
        await page.waitForFunction(() => !document.querySelector('[data-nt-action="take"]').disabled);
        await page.keyboard.down('Enter');
        assert.equal(await requests(), 1, 'native held Enter does not take the next card');
        await page.keyboard.up('Enter');
        await blur();
        await page.keyboard.press('Enter'); await page.keyboard.press('Space');
        assert.equal(await requests(), 1, 'Enter/Space on the background do not take');

        await open();
        await page.keyboard.press('n');
        await page.waitForFunction(() => window.ntKeys.updates.length === 1);
        assert.equal(await page.evaluate(() => window.ntKeys.updates[0].players[0].chips), 10);
        assert.equal(await page.evaluate(() => window.ntKeys.updates[0].currentCardChips), 1);

        await open('no-chips');
        await page.keyboard.press('n');
        assert.equal(await requests(), 0);
        await page.keyboard.press('t');
        await page.waitForFunction(() => window.ntKeys.updates.length === 1);
        assert.deepEqual(await page.evaluate(() => window.ntKeys.updates[0].players[0].cards), [13]);

        for (const seat of [1, 'spectator']) {
            await open('decision-guard', seat, 'view');
            await page.keyboard.press('n'); await page.keyboard.press('t');
            assert.equal(await requests(), 0);
            if (seat === 'spectator') assert.equal(await page.locator('[data-nt-action]').count(), 0);
        }
        await open('tied-game-over', 0, 'view');
        await page.keyboard.press('Escape'); await blur();
        await page.keyboard.press('n'); await page.keyboard.press('t');
        assert.equal(await requests(), 0);

        await open();
        await page.evaluate(() => {
            for (const extra of [{ isComposing: true }, { keyCode: 229 }, { ctrlKey: true }, { altKey: true }, { metaKey: true }, { shiftKey: true }]) {
                document.body.dispatchEvent(new KeyboardEvent('keydown', { key: 't', bubbles: true, cancelable: true, ...extra }));
            }
        });
        assert.equal(await requests(), 0);
        await checkGuide(width);
        console.log(`PASS ${width}×${height}: N/T, pending, animation, native focus/repeat, zero chips, waiting/spectator/end, guards and guide`);
    }
    await page.setViewportSize({ width: 300, height: 650 });
    await open('decision-guard', 0, 'view');
    await checkGuide(300);
    assert.deepEqual(errors, [], 'no browser runtime errors');
} finally {
    await browser.close();
}
