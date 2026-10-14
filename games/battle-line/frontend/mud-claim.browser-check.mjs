import assert from 'node:assert/strict';
import { chromium } from 'playwright';
import { CLIENT_EVENTS, SERVER_EVENTS } from '../../../shared/events.js';

const base = process.env.BATTLE_LINE_DEV_URL || 'http://127.0.0.1:5191';
const browser = await chromium.launch({ channel: 'msedge', headless: true });
const page = await browser.newPage();
const errors = [];
page.on('pageerror', error => errors.push(error.message));
async function teardown() {
    await page.evaluate(async event => {
        const state = window.__mudClaimState;
        if (!state?.roomId) return;
        const { emitSocketMaintenance } = await import('/src/core/services/socket.js');
        await new Promise(resolve => emitSocketMaintenance(event, { gameType: 'battle-line', roomId: state.roomId }, resolve));
        window.__mudClaimCleanup();
        window.__mudClaimState = null;
    }, CLIENT_EVENTS.DEV_DESTROY_ROOM);
}
try {
    for (const [width, height] of [[300, 650], [600, 900], [1440, 900]]) {
        await page.setViewportSize({ width, height });
        for (const [id, claimed] of [['mud-claim-blocked', false], ['mud-claim-valid', true], ['morale-claim-proof', false]]) {
            await page.goto(`${base}/dev/battle-line/${id}?mode=live&seat=0`);
            const flag = page.getByRole('button', { name: '旗帜 1', exact: true });
            await flag.waitFor({ timeout: 15000 });
            await page.evaluate(async event => {
                const { socket } = await import('/src/core/services/socket.js');
                window.__mudClaimState = null;
                const record = state => { window.__mudClaimState = state; };
                socket.on(event, record);
                window.__mudClaimCleanup = () => socket.off(event, record);
            }, SERVER_EVENTS.GAME_STATE_UPDATED);
            await flag.focus();
            await page.keyboard.press('Space');
            await page.keyboard.press('Enter');
            await page.waitForFunction(() => window.__mudClaimState);
            const state = await page.evaluate(() => window.__mudClaimState);
            assert.equal(state.flags[0].claimedBy, claimed ? state.turn : null);
            assert.equal(state.players[state.turn].claimChances, claimed ? 3 : 2);
            assert.equal(state.subPhase, 'CLAIMING');
            assert.match(state.message, claimed ? /成功/ : /失败/);
            if (id === 'morale-claim-proof') {
                assert.ok(state.message.includes('Black 5（ALEXANDER）'));
                assert.doesNotMatch(state.message, /替代|代替/);
                const expand = page.getByRole('button', { name: '展开游戏中心', exact: true });
                if (await expand.isVisible()) await expand.click();
                else await page.locator('[data-game-hub-trigger]:visible').click();
                await page.locator('[data-chat-scroll]:visible', { hasText: 'Black 5（ALEXANDER）' }).waitFor();
                if (width >= 1280) await page.waitForFunction(() => document.querySelector('.gl-hub').getBoundingClientRect().width >= 300);
                if (width === 300 || width === 1440) await page.screenshot({ path: `.browser-check/battle-line-morale-proof-${width}.png` });
            }
            await teardown();
            await page.goto(`${base}/dev`);
            console.log(`PASS Live Mud ${id}: ${width}px`);
        }
    }
    assert.deepEqual(errors, []);
} finally {
    await teardown().catch(() => {});
    await page.goto(`${base}/dev`).catch(() => {});
    await browser.close();
}
