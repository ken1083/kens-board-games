import assert from 'node:assert/strict';
import { chromium } from 'playwright';
import engine from '../backend/engine.js';
import { winningGuileState } from './winning-guile.test-fixture.js';
import { CLIENT_EVENTS, SERVER_EVENTS } from '../../../shared/events.js';

const base = process.env.BATTLE_LINE_DEV_URL || 'http://127.0.0.1:5191';
const browser = await chromium.launch({ channel: 'msedge', headless: true });
const page = await browser.newPage();
const errors = [];
page.on('pageerror', error => errors.push(error.message));
try {
    for (const [width, height] of [[300, 650], [1440, 900]]) {
        await page.setViewportSize({ width, height });
        for (const guile of ['REDEPLOY', 'TRAITOR']) for (const seat of ['0', '1', 'spectator']) {
            await page.goto(`${base}/dev/battle-line/tactics-lab?mode=view&seat=${seat}`);
            await page.locator('.hand-slot-inner, .bl-spectator-dock').waitFor();
            const ids = await page.evaluate(() => Object.keys(window.__dev.getState().players));
            const state = winningGuileState(ids, guile), [A] = ids;
            const decksBefore = structuredClone([state.troopDeck, state.tacticsDeck]);
            for (const action of [
                { type: 'PLAY_GUILE', payload: { cardIndex: 0 } },
                { type: 'RESOLVE_GUILE', payload: { flagIndex: 1, cardIndex: 0 } },
                { type: 'RESOLVE_GUILE', payload: { destinationFlagIndex: 8 } },
            ]) assert.ok(engine.processAction(state, A, action).success);
            assert.equal(state.phase, 'FINISHED');
            assert.equal(state.winner, A);
            assert.equal(state.guileAction, undefined);
            assert.deepEqual([state.troopDeck, state.tacticsDeck], decksBefore);
            const viewer = seat === 'spectator' ? null : ids[Number(seat)];
            await page.evaluate(async ({ event, actionEvent, state }) => {
                const { socket } = await import('/src/core/services/socket.js');
                const emit = socket.emit;
                window.__winningGuileActions = [];
                socket.emit = function (event, payload, ...rest) {
                    if (event === actionEvent) window.__winningGuileActions.push(payload);
                    return emit.call(this, event, payload, ...rest);
                };
                window.__dev.inject(event, state);
            }, { event: SERVER_EVENTS.GAME_STATE_UPDATED, actionEvent: CLIENT_EVENTS.GAME_ACTION, state: engine.getStateForPlayer(state, viewer) });
            await page.getByRole('status', { name: '对局胜者', exact: true }).waitFor();
            assert.ok((await page.getByRole('status', { name: '对局胜者', exact: true }).innerText()).includes('A 赢得了战争'));
            assert.equal(await page.locator('[data-bl-group]:enabled').count(), 0);
            if (seat !== 'spectator') assert.equal(await page.locator('[data-bl-confirm]').isDisabled(), true);
            await page.locator('body').click({ position: { x: 1, y: 1 } });
            await page.keyboard.press('Enter');
            await page.keyboard.press('Space');
            await page.keyboard.press('Escape');
            assert.deepEqual(await page.evaluate(() => window.__winningGuileActions), []);
            assert.deepEqual(errors, []);
            console.log(`PASS winning ${guile}, seat ${seat}, ${width}px: banner, disabled controls, no extra draw or keyboard submission`);
        }
    }
} finally { await browser.close(); }
