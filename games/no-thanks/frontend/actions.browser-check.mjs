import assert from 'node:assert/strict';
import { chromium } from 'playwright';
import { CLIENT_EVENTS, SERVER_EVENTS } from '../../../shared/events.js';

const base = process.env.NO_THANKS_DEV_URL || 'http://localhost:5173';
const browser = await chromium.launch({ channel: 'msedge', headless: true });
const page = await browser.newPage();
const errors = [];
page.on('pageerror', error => errors.push(error.message));
const takeButton = () => page.locator('.nt-btn.primary');
const errorToast = text => page.locator('[data-toast-type="error"]').filter({ hasText: text });

async function open(scenario, mode = 'view', seat = 0) {
    await page.goto(`${base}/dev/no-thanks/${scenario}?mode=${mode}&seat=${seat}&locale=zh-CN`);
    await page.locator('.nt-root, .nt-shell').waitFor();
}

async function observeSocket() {
    await page.evaluate(async ({ CLIENT_EVENTS, SERVER_EVENTS }) => {
        const { socket } = await import('/src/core/services/socket.js');
        window.ntCheck = { requests: [], updates: [], errors: [], socket, CLIENT_EVENTS, SERVER_EVENTS };
        const emit = socket.emit.bind(socket);
        socket.emit = (...args) => {
            if (args[0] === CLIENT_EVENTS.GAME_ACTION) window.ntCheck.requests.push(args[1]);
            return emit(...args);
        };
        socket.on(SERVER_EVENTS.GAME_STATE_UPDATED, state => window.ntCheck.updates.push(state));
        socket.on(SERVER_EVENTS.GAME_ERROR, error => window.ntCheck.errors.push(error));
    }, { CLIENT_EVENTS, SERVER_EVENTS });
}

try {
    for (const [width, height] of [[390, 844], [844, 390], [1440, 900]]) {
        await page.setViewportSize({ width, height });
        await open('decision-guard', 'live');
        await takeButton().waitFor();
        await observeSocket();
        await takeButton().evaluate(button => { button.click(); button.click(); });
        await page.waitForFunction(() => window.ntCheck.updates.length === 1);
        assert.equal(await page.evaluate(() => window.ntCheck.requests.length), 1, 'same-tick double click submits once');
        assert.deepEqual(await page.evaluate(() => window.ntCheck.updates[0].players[0].cards), [13]);
        await page.waitForFunction(() => !document.querySelector('.nt-btn.primary').disabled);

        // Bypass the client lock to prove the server rejects the exact old request.
        await page.evaluate(() => window.ntCheck.socket.emit(window.ntCheck.CLIENT_EVENTS.GAME_ACTION, window.ntCheck.requests[0]));
        await page.waitForFunction(() => window.ntCheck.errors.length === 1);
        assert.match(await page.evaluate(() => window.ntCheck.errors[0]), /牌桌已更新/);
        assert.equal(await page.evaluate(() => window.ntCheck.updates.length), 1);
        await takeButton().click();
        await page.waitForFunction(() => window.ntCheck.updates.length === 2);
        assert.deepEqual(await page.evaluate(() => window.ntCheck.updates[1].players[0].cards), [13, 14]);
        await page.waitForFunction(() => !document.querySelector('.nt-btn.primary').disabled);

        if (width === 390) {
            const showError = text => page.evaluate(message => {
                window.ntCheck.socket.emitEvent([window.ntCheck.SERVER_EVENTS.GAME_ERROR, message]);
            }, text);
            await showError('计时错误 A');
            const first = errorToast('计时错误 A');
            await first.waitFor();
            await page.waitForTimeout(3000);
            await showError('计时错误 B');
            const second = errorToast('计时错误 B');
            await second.waitFor();
            await first.waitFor({ state: 'detached', timeout: 3500 });
            assert.equal(await second.isVisible(), true, 'a newer error has its own dismissal deadline');
            await second.waitFor({ state: 'detached', timeout: 4500 });
            console.log('game errors use the independent shared toast dismissal deadlines');
        }

        // An error and a lost response must each release the controls for a new decision.
        await page.evaluate(() => { window.ntCheck.socket.emit = () => window.ntCheck.socket; });
        await takeButton().click();
        assert.equal(await takeButton().isDisabled(), true);
        await page.evaluate(() => window.ntCheck.socket.emitEvent([window.ntCheck.SERVER_EVENTS.GAME_ERROR, '测试拒绝']));
        await page.waitForFunction(() => !document.querySelector('.nt-btn.primary').disabled);
        await takeButton().click();
        await page.waitForFunction(() => !document.querySelector('.nt-btn.primary').disabled, null, { timeout: 10000 });
        await errorToast('未能确认操作').waitFor();
        await page.evaluate(() => window.ntCheck.socket.disconnect());
        await takeButton().click();
        await errorToast('连接已断开').waitFor();

        await open('no-chips', 'live');
        await observeSocket();
        assert.equal(await page.locator('.nt-btn').first().isDisabled(), true);
        await takeButton().click();
        await page.waitForFunction(() => window.ntCheck.updates.length === 1);
        assert.deepEqual(await page.evaluate(() => window.ntCheck.updates[0].players[0].cards), [13]);

        await open('bridge-runs', 'live');
        await observeSocket();
        await takeButton().click();
        await page.waitForFunction(() => window.ntCheck.updates.length === 1);
        const merged = await page.evaluate(() => window.ntCheck.updates[0].players[0]);
        assert.equal(merged.cardScore, 13);
        assert.equal(merged.chips, 7);
        assert.equal(merged.score, 6);

        for (const seat of [0, 'spectator']) {
            await open('tied-game-over', 'view', seat);
            assert.ok((await page.locator('.nt-winbanner').innerText()).includes('并列获胜'));
            assert.equal(await page.locator('.nt-gorow.win').count(), 2);
            assert.equal(await page.locator('.nt-btn').count(), 0);
        }
        await open('no-chips', 'view', 'spectator');
        assert.equal(await page.locator('.nt-btn').count(), 0);
        assert.equal(await page.locator('.nt-speak').count(), 0);
        console.log(`${width}×${height}: live double click, server rejection, fresh take, error/timeout/disconnect, no chips, bridge and spectator tie passed`);
    }
    await page.emulateMedia({ reducedMotion: 'reduce' });
    await open('replay-motion', 'animate');
    await page.evaluate(() => window.__dev.play(0)); // Animate waits on frame 0 until played.
    await page.waitForFunction(() => document.querySelector('.nt-seat')?.textContent.includes('牌'));
    assert.deepEqual(errors, [], 'no browser runtime errors');
} finally {
    await browser.close();
}
