import assert from 'node:assert/strict';
import { chromium } from 'playwright';
import { SERVER_EVENTS } from '../../../shared/events.js';

const base = process.env.BATTLE_LINE_DEV_URL || 'http://127.0.0.1:5191';
const browser = await chromium.launch({ channel: 'msedge', headless: true });
const page = await browser.newPage({ viewport: { width: 1440, height: 900 } });
const errors = [];
page.on('pageerror', error => errors.push(error.message));
const confirm = page.locator('[data-bl-confirm]');
const names = ['ALEXANDER', 'FOG', 'MUD', 'SCOUT', 'REDEPLOY', 'DESERTER', 'TRAITOR'];
const settle = () => page.evaluate(() => new Promise(resolve => requestAnimationFrame(() => requestAnimationFrame(resolve))));

async function select(control) {
    await control.focus();
    await page.keyboard.press('Space');
}
async function commit() {
    assert.equal(await confirm.isEnabled(), true);
    await confirm.focus();
    await page.keyboard.press('Enter');
}
async function waitStep(step) {
    await page.waitForFunction(step => window.__labState?.guileAction?.step === step, step);
    await settle();
}
async function waitPhase(phase) {
    await page.waitForFunction(phase => window.__labState?.subPhase === phase, phase);
    await settle();
}

try {
    for (let index = 0; index < names.length; index++) {
        if (index === 0) await page.goto(`${base}/dev/battle-line/tactics-lab?mode=live&seat=0`);
        else await page.reload();
        await page.getByRole('button', { name: 'SCOUT', exact: true }).waitFor({ timeout: 15000 });
        assert.match(page.url(), /mode=live/);
        assert.equal(await page.locator('[data-bl-group="hand"]').count(), 7);
        for (const name of names) assert.equal(await page.getByRole('button', { name, exact: true }).count(), 1);
        assert.equal(await page.getByRole('button', { name: '旗帜 1', exact: true }).isDisabled(), true);
        assert.equal(await page.getByRole('button', { name: '旗帜 3', exact: true }).isDisabled(), true);
        await page.evaluate(async event => {
            const { socket } = await import('/src/core/services/socket.js');
            window.__labState = null;
            const recordLabState = state => { window.__labState = state; };
            socket.on(event, recordLabState);
            window.__labCleanup = () => socket.off(event, recordLabState);
        }, SERVER_EVENTS.GAME_STATE_UPDATED);

        const name = names[index];
        await select(page.getByRole('button', { name, exact: true }));
        if (['ALEXANDER', 'FOG', 'MUD'].includes(name)) {
            await select(page.getByRole('button', { name: '旗帜 6', exact: true }));
            await commit();
            await waitPhase('DRAWING');
            if (name !== 'ALEXANDER') assert.equal(await page.evaluate(() => window.__labState.flags[5].environment), name);
        } else {
            await commit();
            if (name === 'SCOUT') {
                await waitStep('DRAWING');
                await select(page.getByRole('button', { name: /Scout 部队牌库/ }));
                await page.keyboard.press('Space');
                await select(page.getByRole('button', { name: /Scout 战术牌库/ }));
                await commit();
                await waitStep('RETURNING_FIRST');
                assert.equal(await page.locator('[data-bl-group="hand"]').count(), 9);
                await select(page.locator('[data-bl-group="hand"]').first());
                await commit();
                await waitStep('RETURNING_SECOND');
                await select(page.locator('[data-bl-group="hand"]').first());
                await commit();
                await waitPhase('CLAIMING');
                assert.equal(await page.locator('[data-bl-group="hand"]').count(), 7);
            } else {
                await waitStep(name === 'DESERTER' ? 'SELECT_TARGET' : 'SELECT_SOURCE');
                const label = name === 'REDEPLOY' ? '己方战场 2：Black 1' : '对方战场 2：Green 2';
                await select(page.getByRole('button', { name: label, exact: true }));
                await commit();
                if (name !== 'DESERTER') {
                    await waitStep('SELECT_DESTINATION');
                    await select(page.getByRole('button', { name: '旗帜 9', exact: true }));
                    await commit();
                }
                await waitPhase('DRAWING');
            }
        }
        if (name !== 'SCOUT') {
            await select(page.getByRole('button', { name: '选择部队牌库', exact: true }));
            await commit();
            await waitPhase('CLAIMING');
        }
        const actor = await page.evaluate(() => window.__labState.turn);
        await commit();
        await page.waitForFunction(actor => window.__labState?.turn !== actor, actor);
        if (index === names.length - 1) {
            await page.waitForTimeout(900);
            assert.notEqual(await page.evaluate(() => window.__labState.turn), actor, 'opponent remains paused');
        }
        await page.evaluate(() => window.__labCleanup());
        console.log(`PASS real Socket Live: ${name}; refresh restored seven tactics`);
    }
    assert.deepEqual(errors, []);
    await page.goto(`${base}/dev`);
} finally { await browser.close(); }
