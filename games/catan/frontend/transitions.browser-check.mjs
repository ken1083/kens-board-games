import assert from 'node:assert/strict';
import { chromium } from 'playwright';
import { fileURLToPath } from 'node:url';
import { vertexKey } from '../shared/hexGeometry.js';

const base = process.env.CATAN_DEV_URL || 'http://localhost:5173';
const shared = '/@fs/' + fileURLToPath(new URL('../../../shared/', import.meta.url)).replaceAll('\\', '/');
const browser = await chromium.launch({ channel: 'msedge', headless: true });
try {
    for (const viewport of [{ width: 320, height: 568 }, { width: 1440, height: 900 }]) {
        for (const id of ['road-building-blocked', 'road-building-last-space', 'trade-confirm-insufficient', 'turn-entry-victory', 'simultaneous-victory']) {
            const page = await browser.newPage({ viewport });
            page.setDefaultTimeout(10000);
            const errors = [];
            page.on('pageerror', error => errors.push(error.message));
            await page.addInitScript(async shared => {
                const { socket } = await import('/src/core/services/socket.js');
                const { SERVER_EVENTS } = await import(shared + 'events.js');
                socket.on(SERVER_EVENTS.GAME_STATE_UPDATED, state => { window.transitionState = state; });
            }, shared);
            await page.goto(`${base}/dev/catan/${id}?locale=zh-CN&mode=live&seat=0`);
            await page.waitForFunction(() => window.transitionState?.phase === 'MAIN_PHASE');
            await page.locator('[data-catan-map-phase="MAIN_PHASE"]').waitFor({ state: 'attached' });
            const confirm = async target => {
                await target.click();
                await page.locator('.catan-placement-prompt').getByRole('button', { name: '确认放置', exact: true }).click();
            };
            if (id.startsWith('road-building')) {
                const summary = page.locator('[data-dev-summary]:visible');
                if (await summary.count()) await summary.click();
                await page.locator('.catan-owned-dev-card[data-dev-type="ROAD_BUILDING"]:visible').click();
                await page.waitForFunction(() => window.transitionState.players[0].devCards.length === 0);
                if (id.endsWith('last-space')) {
                    const targets = page.locator('[data-catan-map-target]');
                    assert.equal(await targets.count(), 1);
                    await confirm(targets.first());
                    await page.waitForFunction(() => window.transitionState.phase === 'MAIN_PHASE');
                    assert.equal(await page.evaluate(() => window.transitionState.players[0].piecesLeft.ROAD), 10);
                }
                assert.equal(await page.evaluate(() => window.transitionState.phase), 'MAIN_PHASE');
                assert.equal(await page.locator('[data-catan-map-target]').count(), 0);
            } else if (id === 'trade-confirm-insufficient') {
                await page.getByRole('button', { name: '道路', exact: true }).click();
                await confirm(page.locator('[data-catan-map-target]').first());
                await page.waitForFunction(() => window.transitionState.players[0].resources.WOOD === 0);
                await page.locator('[data-action="trade"]').click();
                const trade = page.locator('dialog[open]');
                await trade.getByRole('button', { name: '成交', exact: true }).click();
                await trade.getByText('资源不足', { exact: false }).first().waitFor();
                await page.waitForFunction(() => !document.querySelector('dialog[open][aria-busy="true"]'));
                assert.ok(await page.evaluate(() => window.transitionState.pendingTrade));
                await trade.getByRole('button', { name: '撤销方案', exact: true }).click();
                await page.waitForFunction(() => !window.transitionState.pendingTrade);
            } else {
                await page.getByRole('button', { name: '村庄', exact: true }).click();
                const target = page.locator(`[data-catan-map-target="v-${vertexKey(0, 0, 2)}"]`);
                await confirm(target);
                await page.waitForFunction(() => window.transitionState.players[1].score === 10);
                await page.waitForFunction(() => window.transitionState.phase === 'END_GAME');
                await page.locator('dialog[open]').waitFor();
                const expected = id === 'simultaneous-victory' ? [0, 1] : [1];
                assert.deepEqual(await page.evaluate(() => window.transitionState.winnerIds),
                    await page.evaluate(seats => seats.map(i => window.transitionState.players[i].id), expected));
                if (id === 'simultaneous-victory') {
                    await page.locator('dialog[open]').getByText('共同获胜', { exact: true }).waitFor();
                    assert.equal(await page.locator('dialog[open] tbody tr[style*="background: rgb(248, 237, 207)"]').count(), 2);
                    const frame = page.locator('.catan-endgame-modal');
                    const rect = await frame.boundingBox();
                    assert.ok(rect.width <= viewport.width && rect.height <= viewport.height);
                    await page.screenshot({ path: `.browser-check/catan-co-win-${viewport.width}.png` });
                } else assert.ok(await page.evaluate(() => window.transitionState.winnerId === window.transitionState.players[1].id));
            }
            assert.deepEqual(errors, []);
            console.log(`PASS ${id} ${viewport.width}x${viewport.height}`);
            await page.close();
        }
    }
} finally { await browser.close(); }
