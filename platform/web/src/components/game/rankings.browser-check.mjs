import assert from 'node:assert/strict';
import { mkdirSync } from 'node:fs';
import { resolve } from 'node:path';
import { chromium } from 'playwright';
import { CLIENT_EVENTS } from '../../../../../shared/events.js';

const base = process.env.RANKINGS_DEV_URL || 'http://localhost:5173';
const output = resolve(process.env.RANKINGS_OUTPUT || '.browser-check/rankings');
mkdirSync(output, { recursive: true });
const browser = await chromium.launch({ channel: 'msedge', headless: true });
const page = await browser.newPage();
const errors = [];
page.on('pageerror', error => errors.push(error.message));
try {
    for (const [width, height] of [[300, 650], [844, 390], [1440, 900]]) {
        await page.setViewportSize({ width, height });
        for (const [game, title, label, scenario = 'game-over', guideLabel = label] of [
            ['treasure-hunt', 'treasure-hunt-ranking-title', '查看排行榜', 'game-over', '查看排名'],
            ['marrakech', 'marrakech-ranking-title', '查看排名'],
            ['no-thanks', 'nt-ranking-title', '查看本局排名', 'game-over', '查看排名'],
            ['for-sale', 'fs-ranking-title', '查看排名'],
            ['catan', 'catan-endgame-title', '战绩', 'end-game', '查看战绩'],
        ]) {
            for (const seat of [0, 'spectator']) {
                await page.goto(`${base}/dev/${game}/${scenario}?mode=view&seat=${seat}&locale=zh-CN`);
                const dialog = page.locator(`[aria-labelledby="${title}"]`);
                await dialog.waitFor();
                assert.ok(await dialog.evaluate(node => node.contains(document.activeElement)), 'opening moves focus into rankings');
                assert.equal(await dialog.evaluate(node => node.tagName), 'DIALOG');
                await page.evaluate(async eventName => {
                    const { socket } = await import('/src/core/services/socket.js');
                    const emit = socket.emit.bind(socket);
                    window.rankingActions = [];
                    socket.emit = (...args) => {
                        if (args[0] === eventName) window.rankingActions.push(args[1]);
                        return emit(...args);
                    };
                }, CLIENT_EVENTS.GAME_ACTION);
                if (game === 'catan') {
                    for (const tab of ['总览', '经济', '冲突']) {
                        await dialog.getByRole('button', { name: tab, exact: true }).focus();
                        await page.keyboard.press('Space');
                        assert.equal(await dialog.locator('.catan-endgame-table-frame').count(), tab === '经济' ? 3 : 2);
                    }
                    await dialog.getByRole('button', { name: '总览', exact: true }).click();
                    if (width === 1440) {
                        const box = dialog.locator('.catan-endgame-modal');
                        const before = await box.boundingBox();
                        const handle = await dialog.locator('[data-dialog-title]').boundingBox();
                        const x = handle.x + handle.width / 2, y = handle.y + handle.height / 2;
                        await page.mouse.move(x, y); await page.mouse.down();
                        await page.mouse.move(x + 24, y + 12, { steps: 3 }); await page.mouse.up();
                        const after = await box.boundingBox();
                        assert.ok(Math.abs(after.x - before.x) > 1 || Math.abs(after.y - before.y) > 1, 'Catan statistics remain draggable');
                        assert.equal(await dialog.count(), 1);
                    }
                }
                const controls = dialog.locator('button, [tabindex="0"]');
                await controls.first().focus(); await page.keyboard.press('Shift+Tab');
                assert.ok(await dialog.evaluate(node => node.contains(document.activeElement)), 'Shift+Tab wraps inside rankings');
                await controls.last().focus(); await page.keyboard.press('Tab');
                assert.ok(await dialog.evaluate(node => node.contains(document.activeElement)), 'Tab wraps inside rankings');
                await dialog.evaluate(node => {
                    document.querySelector('button[aria-label="更多操作"]').focus();
                    if (!node.contains(document.activeElement)) throw new Error('background must be inert');
                });
                await dialog.screenshot({ path: resolve(output, `${game}-${width}-${seat}.png`) });
                const imePrevented = await dialog.evaluate(node => !node.dispatchEvent(new KeyboardEvent('keydown', {
                    key: 'Escape', isComposing: true, bubbles: true, cancelable: true,
                })));
                assert.ok(imePrevented, 'IME Escape default is prevented');
                assert.equal(await dialog.count(), 1, 'IME Escape cannot close rankings');
                await page.keyboard.press('Escape'); await dialog.waitFor({ state: 'hidden' });
                const trigger = page.getByRole('button', { name: label, exact: true });
                await page.waitForFunction(name => document.activeElement?.textContent?.trim() === name, label);
                await page.evaluate(() => document.activeElement.blur());
                for (const key of ['Control+Enter', 'Shift+Enter']) await page.keyboard.press(key);
                assert.equal(await dialog.count(), 0);
                if (game === 'catan') {
                    await page.locator('.catan-board-slot').click();
                    assert.ok(await page.locator('[data-game-focus]').evaluate(node => node === document.activeElement), 'clicking the Catan map focuses the ordinary game canvas');
                    await page.keyboard.press('Enter');
                    await dialog.waitFor({ timeout: 2000 });
                    await page.keyboard.press('Escape'); await dialog.waitFor({ state: 'hidden' });
                    await page.evaluate(() => document.activeElement.blur());
                }
                await page.keyboard.press('Enter'); await dialog.waitFor();
                await page.keyboard.press('Escape'); await dialog.waitFor({ state: 'hidden' });
                for (const key of ['Enter', 'Space']) {
                    await trigger.focus(); await page.keyboard.press(key); await dialog.waitFor();
                    await page.keyboard.press('Escape'); await dialog.waitFor({ state: 'hidden' });
                }
                await page.evaluate(() => document.activeElement.blur());
                await page.keyboard.press('Enter'); await dialog.waitFor();
                const content = dialog.locator(':scope > *').first();
                const bounds = await content.boundingBox();
                const contentX = bounds.x + bounds.width / 2, contentY = bounds.y + 4;
                await page.mouse.click(contentX, contentY);
                assert.equal(await dialog.count(), 1, 'clicking content padding cannot dismiss rankings');
                await page.mouse.move(contentX, contentY); await page.mouse.down();
                await page.mouse.move(1, 1); await page.mouse.up();
                assert.equal(await dialog.count(), 1, 'dragging from content to backdrop cannot dismiss rankings');
                await page.mouse.move(1, 1); await page.mouse.down();
                await page.mouse.move(contentX, contentY); await page.mouse.up();
                assert.equal(await dialog.count(), 1, 'dragging from backdrop to content cannot dismiss rankings');
                await page.mouse.click(1, 1);
                await dialog.waitFor({ state: 'hidden', timeout: 2000 });
                const more = page.getByRole('button', { name: '更多操作', exact: true });
                await more.focus(); await page.keyboard.press('Enter');
                await page.locator('#game-more-menu').waitFor();
                assert.equal(await dialog.count(), 0, 'More keeps native Enter');
                await page.keyboard.press('Escape');
                if (width === 1440) {
                    const chat = page.getByRole('textbox', { name: '聊天消息' }).filter({ visible: true });
                    if (await chat.count()) {
                        await chat.fill(''); await chat.press('Enter');
                        assert.equal(await dialog.count(), 0, 'chat keeps Enter');
                    }
                }
                if (seat === 0) {
                    await more.click();
                    await page.locator('#game-more-menu').getByRole('button', { name: '快捷键', exact: true }).click();
                    const panel = page.locator('.game-members-dialog[open]');
                    const row = panel.locator('.game-keybindings-row').filter({ hasText: guideLabel });
                    assert.equal(await row.locator('kbd').innerText(), 'Enter');
                    assert.ok((await row.locator('.game-keybindings-condition').innerText()).trim().length > 0);
                    await row.scrollIntoViewIfNeeded();
                    assert.ok(await row.evaluate(node => node.scrollWidth <= node.clientWidth + 1));
                    await page.keyboard.press('Enter');
                    assert.equal(await dialog.count(), 0, 'the help panel blocks background rankings');
                    await panel.screenshot({ path: resolve(output, `${game}-guide-${width}.png`) });
                    await page.keyboard.press('Escape');
                }
                assert.deepEqual(await page.evaluate(() => window.rankingActions), []);
                console.log(`PASS ${game} ${width}×${height} seat=${seat}: focus, terminal Enter, native controls and guards`);
            }
        }
    }
    assert.deepEqual(errors, []);
} finally { await browser.close(); }
