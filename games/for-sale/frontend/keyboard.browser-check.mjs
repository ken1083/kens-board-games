import assert from 'node:assert/strict';
import { mkdirSync } from 'node:fs';
import { resolve } from 'node:path';
import { chromium } from 'playwright';
import { CLIENT_EVENTS, SERVER_EVENTS } from '../../../shared/events.js';

const base = process.env.FOR_SALE_DEV_URL || 'http://localhost:5173';
const output = resolve(process.env.FOR_SALE_KEY_OUTPUT || '.browser-check/for-sale-keyboard');
mkdirSync(output, { recursive: true });
const browser = await chromium.launch({ channel: 'msedge', headless: true });
const page = await browser.newPage();
const errors = [];
page.on('pageerror', error => errors.push(error.message));
const requests = () => page.evaluate(() => window.fsKeys.requests);
const blur = () => page.evaluate(() => document.activeElement.blur());
async function open(scenario, mode = 'live', seat = 0) {
    await page.goto(`${base}/dev/for-sale/${scenario}?mode=${mode}&seat=${seat}`);
    await page.locator('.fs-shell').waitFor();
    await page.evaluate(async ({ CLIENT_EVENTS, SERVER_EVENTS }) => {
        const { socket } = await import('/src/core/services/socket.js');
        const emit = socket.emit.bind(socket);
        window.fsKeys = { requests: [], updates: [], socket };
        socket.emit = (...args) => {
            if (args[0] === CLIENT_EVENTS.GAME_ACTION) window.fsKeys.requests.push(args[1]);
            return emit(...args);
        };
        socket.on(SERVER_EVENTS.GAME_STATE_UPDATED, state => window.fsKeys.updates.push(state));
        document.activeElement.blur();
    }, { CLIENT_EVENTS, SERVER_EVENTS });
}
async function guide(width) {
    const before = (await requests()).length;
    const more = page.getByRole('button', { name: '更多操作', exact: true });
    await more.focus();
    await page.keyboard.press('Enter');
    await page.locator('#game-more-menu').waitFor();
    await page.keyboard.press('p');
    assert.equal((await requests()).length, before);
    await page.keyboard.press('Escape');
    await blur();
    await page.keyboard.press('o');
    const dialog = page.locator('.game-members-dialog[open]');
    await dialog.waitFor();
    await dialog.getByRole('tab', { name: '快捷键', exact: true }).click();
    const selection = dialog.locator('.game-keybindings-row').filter({ hasText: '选择房产' });
    assert.equal(await selection.locator('kbd').innerText(), 'Space');
    assert.ok((await selection.innerText()).includes('选中焦点所在的房产，不会提交。'));
    assert.ok(await dialog.locator('.game-room-keybindings').evaluate(node => node.scrollWidth <= node.clientWidth + 1));
    await page.keyboard.press('Enter');
    await page.keyboard.press('p');
    assert.equal((await requests()).length, before);
    await dialog.screenshot({ path: resolve(output, `guide-${width}.png`) });
    await selection.scrollIntoViewIfNeeded();
    await dialog.screenshot({ path: resolve(output, `guide-selection-${width}.png`) });
    await page.keyboard.press('Escape');
    assert.ok(await more.evaluate(node => node === document.activeElement));
}
try {
    for (const [width, height] of [[390, 844], [844, 390], [1440, 900]]) {
        await page.setViewportSize({ width, height });
        await open('opening-bid');
        await guide(width);
        if (width >= 1280) {
            const chat = page.getByRole('textbox', { name: '聊天消息' }).filter({ visible: true });
            await chat.fill(''); await chat.press('p');
            assert.equal(await chat.inputValue(), 'p');
            assert.equal((await requests()).length, 0);
            await chat.fill('');
        }
        if (width === 390) {
            await page.locator('[data-fs-action="increase"]').focus();
            await page.keyboard.press('Space');
            assert.equal(await page.locator('.fs-stepper output').innerText(), '$2,000');
            await page.locator('[data-fs-action="decrease"]').focus();
        } else await page.locator('[data-fs-action="pass"]').focus();
        await page.keyboard.press('Enter');
        await page.waitForFunction(() => window.fsKeys.updates.length === 1);
        assert.deepEqual(await requests(), [{ type: 'BID', payload: { amount: width === 390 ? 2 : 1 } }]);
        await blur(); await page.keyboard.press('Enter');
        assert.equal((await requests()).length, 1, 'waiting cannot submit another action');
        console.log(`PASS ${width}×${height}: Enter confirms Bid from game controls; guide, menu and input guards`);
    }
    await page.setViewportSize({ width: 390, height: 844 });
    for (const key of ['Space', 'p']) {
        await open('manual-pass');
        const pass = page.locator('[data-fs-action="pass"]');
        await pass.focus(); await page.keyboard.press('Enter');
        assert.equal((await requests()).length, 0, 'disabled Bid cannot fall back to Pass');
        await page.keyboard.press(key);
        await page.waitForFunction(() => window.fsKeys.updates.length === 1);
        assert.equal((await requests())[0].type, 'PASS');
    }
    await open('full-hand');
    const cards = page.locator('.fs-property-button');
    await cards.nth(0).focus(); await page.keyboard.press('Enter');
    assert.equal(await page.locator('.fs-property-button[aria-pressed="true"]').count(), 0);
    assert.equal((await requests()).length, 0);
    await page.keyboard.press('Space');
    assert.equal(await cards.nth(0).getAttribute('aria-pressed'), 'true');
    await page.keyboard.press('Escape');
    assert.equal(await page.locator('.fs-property-button[aria-pressed="true"]').count(), 0);
    await page.keyboard.press('Space');
    const selected = Number((await cards.nth(0).getAttribute('aria-label')).split(' ').at(-1));
    await page.keyboard.press('ArrowRight');
    assert.ok(await cards.nth(1).evaluate(node => node === document.activeElement));
    for (const key of ['Control+Enter', 'Shift+Enter']) await page.keyboard.press(key);
    await cards.nth(1).evaluate(node => node.dispatchEvent(new KeyboardEvent('keydown', { key: 'Enter', bubbles: true, cancelable: true, isComposing: true })));
    assert.equal((await requests()).length, 0);
    assert.equal(await cards.nth(0).getAttribute('aria-pressed'), 'true');
    await page.keyboard.press('Enter');
    await page.waitForFunction(() => window.fsKeys.updates.length === 1);
    assert.deepEqual(await requests(), [{ type: 'PLAY_PROPERTY', payload: { property: selected } }]);
    assert.equal(await page.evaluate(() => window.fsKeys.updates[0].players[0].playedProperty), selected);
    await page.keyboard.press('Enter'); await page.keyboard.press('Space');
    assert.equal((await requests()).length, 1, 'submitted cards cannot be selected or submitted again');
    await page.setViewportSize({ width: 300, height: 650 });
    await open('opening-bid', 'view'); await guide(300);
    await open('full-hand', 'view', 'spectator');
    await page.keyboard.press('Enter'); await page.keyboard.press('p');
    assert.equal((await requests()).length, 0);
    for (const [width, height] of [[300, 650], [844, 390], [1440, 900]]) {
        await page.setViewportSize({ width, height });
        for (const seat of [0, 'spectator']) {
            await open('game-over', 'view', seat);
            const ranking = page.locator('.fs-modal-backdrop[open]');
            await ranking.waitFor();
            await ranking.getByRole('button', { name: 'Close rankings', exact: true }).focus();
            await page.keyboard.press('Enter');
            await ranking.waitFor({ state: 'hidden' });
            await blur();
            for (const key of ['Control+Enter', 'Shift+Enter']) await page.keyboard.press(key);
            assert.equal(await ranking.count(), 0);
            await page.keyboard.press('Enter'); await ranking.waitFor();
            await page.keyboard.press('Escape');
            const reopen = page.getByRole('button', { name: 'View Rankings', exact: true });
            for (const key of ['Enter', 'Space']) {
                await reopen.focus(); await page.keyboard.press(key); await ranking.waitFor();
                await page.keyboard.press('Escape');
            }
            if (width === 1440) {
                const chat = page.getByRole('textbox', { name: '聊天消息' }).filter({ visible: true });
                await chat.fill(''); await chat.press('Enter');
                assert.equal(await ranking.count(), 0, 'chat Enter must not open rankings');
            }
            await page.getByRole('button', { name: '更多操作', exact: true }).focus();
            await page.keyboard.press('Enter');
            await page.locator('#game-more-menu').waitFor();
            assert.equal(await ranking.count(), 0, 'navigation Enter must not open rankings');
            await page.keyboard.press('Escape');
            assert.equal((await requests()).length, 0);
            console.log(`PASS terminal ${width}×${height}, seat=${seat}: background Enter; focused Enter/Space; navigation/input guards`);
        }
    }
    assert.deepEqual(errors, []);
    console.log('PASS: disabled main action, Space/P, selected versus focused property, guards, spectator, rankings and 300px guide');
} finally { await browser.close(); }
