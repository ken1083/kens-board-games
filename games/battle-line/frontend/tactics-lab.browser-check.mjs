import assert from 'node:assert/strict';
import { chromium } from 'playwright';
import { SERVER_EVENTS } from '../../../shared/events.js';
import { translate } from '../../../platform/web/src/i18n/runtime.js';

const base = process.env.BATTLE_LINE_DEV_URL || 'http://127.0.0.1:5191';
const locale = process.env.BATTLE_LINE_LOCALE || 'zh-CN';
const t = (key, params) => translate(`battle-line:${key}`, locale, params);
const browser = await chromium.launch({ channel: 'msedge', headless: true });
const page = await browser.newPage({ viewport: { width: 1440, height: 900 } });
const errors = [];
page.on('pageerror', error => errors.push(error.message));
const confirm = page.locator('[data-bl-confirm]');
const names = ['ALEXANDER', 'FOG', 'MUD', 'SCOUT', 'REDEPLOY', 'DESERTER', 'TRAITOR'];
const button = name => page.getByRole('button', { name, exact: true });
const flag = number => page.locator('[data-bl-group="flags"]').nth(number - 1);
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
        if (index === 0) await page.goto(`${base}/dev/battle-line/tactics-lab?mode=live&seat=0&locale=${locale}`);
        else await page.reload();
        await button(t('tactics.SCOUT')).waitFor({ timeout: 15000 });
        assert.match(page.url(), /mode=live/);
        assert.equal(await page.locator('[data-bl-group="hand"]').count(), 7);
        for (const name of names) assert.equal(await button(t(`tactics.${name}`)).count(), 1);
        assert.equal(await flag(1).isDisabled(), true);
        assert.equal(await flag(3).isDisabled(), true);
        await page.evaluate(async event => {
            const { socket } = await import('/src/core/services/socket.js');
            window.__labState = null;
            const recordLabState = state => { window.__labState = state; };
            socket.on(event, recordLabState);
            window.__labCleanup = () => socket.off(event, recordLabState);
        }, SERVER_EVENTS.GAME_STATE_UPDATED);

        const name = names[index];
        await select(button(t(`tactics.${name}`)));
        if (['ALEXANDER', 'FOG', 'MUD'].includes(name)) {
            await select(flag(6));
            await commit();
            await waitPhase('DRAWING');
            if (name !== 'ALEXANDER') assert.equal(await page.evaluate(() => window.__labState.flags[5].environment), name);
        } else {
            await commit();
            if (name === 'SCOUT') {
                await waitStep('DRAWING');
                await select(button(t('decks.troopScout', { count: 0 })));
                await page.keyboard.press('Space');
                await select(button(t('decks.tacticsScout', { count: 0 })));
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
                const redeploy = name === 'REDEPLOY';
                const card = t('cards.troop', { suit: t(redeploy ? 'suits.Black' : 'suits.Green'), value: redeploy ? 1 : 2 });
                await select(button(t(redeploy ? 'battlefield.myCard' : 'battlefield.opponentCard', { lane: 2, card })));
                await commit();
                if (name !== 'DESERTER') {
                    await waitStep('SELECT_DESTINATION');
                    await select(flag(9));
                    await commit();
                }
                await waitPhase('DRAWING');
            }
        }
        if (name !== 'SCOUT') {
            await select(button(t('decks.troopChoose')));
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
