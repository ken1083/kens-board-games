import assert from 'node:assert/strict';
import { chromium } from 'playwright';
import { fileURLToPath } from 'node:url';
import { translate } from '../../../platform/web/src/i18n/runtime.js';

const base = process.env.HIGH_SOCIETY_DEV_URL || 'http://localhost:5173';
const locale = 'zh-CN';
const t = (key, params) => translate(key, locale, params);
const shared = '/@fs/' + fileURLToPath(new URL('../../../shared/', import.meta.url)).replaceAll('\\', '/');
const browser = await chromium.launch({ channel: 'msedge', headless: true });
const errors = [];
async function open(viewport, scenario, mode = 'live', seat = '0') {
    const page = await browser.newPage({ viewport });
    page.setDefaultTimeout(10000);
    page.on('pageerror', error => errors.push(error.message));
    await page.addInitScript(async shared => {
        const { socket } = await import('/src/core/services/socket.js');
        const { CLIENT_EVENTS, SERVER_EVENTS } = await import(shared + 'events.js');
        const emit = socket.emit.bind(socket);
        window.keyboardSocket = socket;
        window.keyboardActions = [];
        window.heldActions = [];
        socket.on(SERVER_EVENTS.GAME_STATE_UPDATED, state => { window.keyboardState = state; });
        socket.emit = (event, ...args) => {
            if (event === CLIENT_EVENTS.GAME_ACTION) {
                window.keyboardActions.push(structuredClone(args[0]));
                if (window.holdActions) { window.heldActions.push([event, ...args]); return socket; }
            }
            return emit(event, ...args);
        };
        window.releaseHeld = () => {
            window.holdActions = false;
            for (const args of window.heldActions.splice(0)) emit(...args);
        };
    }, shared);
    await page.goto(`${base}/dev/high-society/${scenario}?mode=${mode}&seat=${seat}&locale=${locale}`);
    await page.locator('.hsm-shell').waitFor();
    if (mode === 'live') await page.waitForFunction(() => window.keyboardState?.phase);
    return page;
}
const count = page => page.evaluate(() => window.keyboardActions.length);
const blur = page => page.evaluate(() => document.activeElement?.blur());
try {
    for (const viewport of [{ width: 320, height: 568 }, { width: 1440, height: 900 }]) {
        const page = await open(viewport, 'committed-bid');
        const three = page.getByRole('button', { name: t('high-society:wallet.select', { value: 3 }), exact: true });
        const four = page.getByRole('button', { name: t('high-society:wallet.select', { value: 4 }), exact: true });
        const pass = page.locator('[data-hs-action="pass"]');
        await blur(page);
        await page.keyboard.press('ArrowRight');
        assert.ok(await three.evaluate(node => node === document.activeElement));
        assert.equal(await three.getAttribute('aria-pressed'), 'false');
        await page.keyboard.press('Space');
        assert.equal(await three.getAttribute('aria-pressed'), 'true');
        await pass.focus();
        await page.keyboard.press('Enter'); // 3 + 3 equals the current 6; never Pass.
        assert.equal(await count(page), 0);
        await page.keyboard.press('Escape');
        assert.equal(await three.getAttribute('aria-pressed'), 'false');
        assert.deepEqual(await page.evaluate(() => window.keyboardState.players[0].bid), [1, 2]);
        await three.focus(); await page.keyboard.press('ArrowRight');
        assert.ok(await four.evaluate(node => node === document.activeElement));
        await page.keyboard.press('Space');
        assert.equal(await four.getAttribute('aria-pressed'), 'true');
        await page.keyboard.press('o');
        const panel = page.locator('dialog.game-members-dialog[open]');
        await panel.waitFor();
        await panel.getByRole('tab', { name: t('common:help.keyboard'), exact: true }).click();
        await panel.getByText(t('shortcuts:high-society.clearSelection.detail'), { exact: true }).waitFor();
        await page.keyboard.press('p');
        assert.equal(await count(page), 0);
        await page.screenshot({ path: `.browser-check/high-society-keybindings-${viewport.width}.png` });
        await page.keyboard.press('Escape');
        await panel.waitFor({ state: 'detached' });
        assert.equal(await four.getAttribute('aria-pressed'), 'true');
        await page.evaluate(() => {
            const input = document.createElement('input'); input.id = 'keyboard-input-check';
            document.querySelector('.hsm-game').append(input); input.focus();
        });
        await page.keyboard.press('p'); await page.keyboard.press('Enter');
        assert.equal(await count(page), 0);
        await page.evaluate(() => document.getElementById('keyboard-input-check').remove());
        await pass.focus();
        for (const extra of [{ repeat: true }, { isComposing: true }, { ctrlKey: true }, { shiftKey: true }]) {
            assert.equal(await pass.evaluate((button, extra) => {
                const event = new KeyboardEvent('keydown', { key: 'Enter', bubbles: true, cancelable: true, ...extra });
                button.dispatchEvent(event); return event.defaultPrevented;
            }, extra), true);
        }
        assert.equal(await count(page), 0);
        await page.evaluate(() => { window.holdActions = true; });
        await pass.focus(); await page.keyboard.press('Enter');
        await page.locator('.hsm-play[aria-busy="true"]').waitFor();
        await blur(page); await page.keyboard.press('p'); await page.keyboard.press('Enter');
        assert.equal(await count(page), 1);
        assert.deepEqual(await page.evaluate(() => window.keyboardActions[0]), {
            type: 'BID', payload: { cards: [4], actionSeq: 3 },
        });
        await page.evaluate(() => window.releaseHeld());
        await page.waitForFunction(() => window.keyboardState.actionSeq > 3);
        await page.close();
        console.log(`PASS bid, selection, guards, guide ${viewport.width}`);

        for (const scenario of ['reverse-faux-pas', 'committed-empty-wallet', 'opening']) {
            const p = await open(viewport, scenario);
            if (scenario === 'opening') {
                await p.locator('[data-hs-action="pass"]').focus(); await p.keyboard.press('Space');
            } else await p.keyboard.press('p');
            await p.waitForFunction(() => window.keyboardActions.length === 1);
            assert.equal(await p.evaluate(() => window.keyboardActions[0].type), 'PASS');
            await p.waitForFunction(() => window.keyboardState.actionSeq > window.keyboardActions[0].payload.actionSeq);
            if (scenario === 'reverse-faux-pas') assert.equal(await p.evaluate(() => window.keyboardState.players[0].pendingFauxPas), true);
            if (scenario === 'committed-empty-wallet') assert.ok(await p.evaluate(() => window.keyboardState.players[0].money.includes(3)));
            await p.close();
            console.log(`PASS ${scenario} pass ${viewport.width}`);
        }
        for (const seat of ['1', 'spectator']) {
            const p = await open(viewport, 'committed-bid', 'view', seat);
            await p.keyboard.press('p'); await p.keyboard.press('Enter'); await p.keyboard.press('ArrowRight');
            assert.equal(await count(p), 0);
            assert.equal(await p.locator('.hsm-money button:not(:disabled)').count(), 0);
            await p.close();
            console.log(`PASS locked view ${seat} ${viewport.width}`);
        }
        const offline = await open(viewport, 'opening');
        await offline.evaluate(() => window.keyboardSocket.disconnect());
        await offline.locator('[data-offline-notice]').getByRole('button').waitFor();
        await offline.keyboard.press('p'); await offline.keyboard.press('Enter');
        assert.equal(await count(offline), 0);
        await offline.close();
        console.log(`PASS disconnected ${viewport.width}`);

        for (const seat of ['0', 'spectator']) {
            const p = await open(viewport, 'ended-tie-highest-luxury', 'view', seat);
            await p.locator('dialog.hsm-ranking[open]').waitFor();
            await p.keyboard.press('Escape');
            await p.locator('dialog.hsm-ranking[open]').waitFor({ state: 'detached' });
            await blur(p); await p.keyboard.press('Enter');
            await p.locator('dialog.hsm-ranking[open]').waitFor();
            await p.keyboard.press('Escape');
            await p.getByRole('button', { name: t('high-society:ranking.open'), exact: true }).focus();
            await p.keyboard.press('Space');
            await p.locator('dialog.hsm-ranking[open]').waitFor();
            assert.equal(await count(p), 0);
            await p.close();
            console.log(`PASS terminal rankings ${seat} ${viewport.width}`);
        }
    }
    assert.deepEqual(errors, []);
} finally { await browser.close(); }
