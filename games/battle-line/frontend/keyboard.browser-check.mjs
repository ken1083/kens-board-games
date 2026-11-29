import assert from 'node:assert/strict';
import { chromium } from 'playwright';
import { join } from 'node:path';
import { tmpdir } from 'node:os';
import engine from '../backend/engine.js';
import { scenarios } from './devScenarios.js';
import { CLIENT_EVENTS, SERVER_EVENTS } from '../../../shared/events.js';

const base = process.env.BATTLE_LINE_DEV_URL || 'http://127.0.0.1:5191';
const browser = await chromium.launch({ channel: 'msedge', headless: true });
const page = await browser.newPage();
const errors = [], results = [];
page.on('pageerror', error => errors.push(error.message));
const confirm = page.locator('[data-bl-confirm]');
const panel = page.locator('.game-members-dialog');
let state, playerId;

async function load(id, seat = '0') {
    await page.goto(`${base}/dev/battle-line/${id}?mode=view&seat=${seat}&locale=zh-CN`);
    try { await page.locator('.gl-hub').waitFor({ state: 'attached' }); }
    catch (error) {
        console.log({ scenario: id, errors, screen: (await page.locator('body').innerText()).slice(0, 1500) });
        throw error;
    }
    await page.evaluate(async eventName => {
        const { socket } = await import('/src/core/services/socket.js');
        const emit = socket.emit;
        window.__battleLineActions = [];
        socket.emit = function (event, payload, ...rest) {
            if (event === eventName) window.__battleLineActions.push(structuredClone(payload));
            return emit.call(this, event, payload, ...rest);
        };
    }, CLIENT_EVENTS.GAME_ACTION);
    const ids = Object.keys(await page.evaluate(() => window.__dev.getState().players));
    playerId = ids[0];
    state = scenarios.find(scenario => scenario.id === id).seed.state?.({ ids });
}

async function actions() { return page.evaluate(() => window.__battleLineActions.splice(0)); }
async function inject() {
    await page.evaluate(({ event, state }) => window.__dev.inject(event, state), {
        event: SERVER_EVENTS.GAME_STATE_UPDATED, state: engine.getStateForPlayer(state, playerId),
    });
    await page.evaluate(() => new Promise(resolve => requestAnimationFrame(() => requestAnimationFrame(resolve))));
}
async function tabTo(selector) {
    for (let index = 0; index < 100; index++) {
        if (await page.evaluate(selector => document.activeElement?.matches(selector), selector)) return;
        await page.keyboard.press('Tab');
    }
    throw new Error(`Tab cannot reach ${selector}`);
}
async function choose(group, label) {
    await tabTo(`[data-bl-group="${group}"]:not(:disabled)`);
    for (let index = 0; index < 15; index++) await page.keyboard.press('ArrowLeft');
    for (let index = 0; index < 15; index++) {
        if (await page.evaluate(({ group, label }) => {
            const name = document.activeElement?.getAttribute(group === 'hand' ? 'data-card-id' : 'aria-label');
            return name === label || (group === 'flags' && name?.startsWith(label + ' · '));
        }, { group, label })) {
            await page.keyboard.press('Space');
            return;
        }
        await page.keyboard.press('ArrowRight');
    }
    throw new Error(`Keyboard cannot choose ${group}: ${label}`);
}
async function target(lane, row = 0) {
    await tabTo('[data-bl-group="targets"]');
    for (let index = 0; index < 10; index++) await page.keyboard.press('ArrowLeft');
    for (let index = 0; index < 10; index++) {
        if (await page.evaluate(lane => Number(document.activeElement?.dataset.blLane) === lane, lane)) break;
        await page.keyboard.press('ArrowRight');
    }
    for (let index = 0; index < 4; index++) await page.keyboard.press('ArrowUp');
    for (let index = 0; index < row; index++) await page.keyboard.press('ArrowDown');
    assert.deepEqual(await page.evaluate(() => [Number(document.activeElement.dataset.blLane), Number(document.activeElement.dataset.blRow)]), [lane, row]);
    await page.keyboard.press('Space');
}
async function submit(expected) {
    const focusedChoice = await page.evaluate(() => document.activeElement?.matches('[data-bl-group]:not(:disabled)'));
    if (!focusedChoice) await tabTo('[data-bl-confirm]');
    assert.equal(await confirm.isEnabled(), true);
    assert.equal(await page.evaluate(() => document.activeElement?.matches('[data-bl-confirm], [data-bl-group]:not(:disabled)')), true);
    await page.keyboard.press('Enter');
    const sent = await actions();
    assert.deepEqual(sent, [expected], 'only confirmation sends the expected payload');
    const result = engine.processAction(state, playerId, expected);
    assert.equal(result.success, true, result.error || 'the real engine accepts the keyboard action');
    await inject();
}
async function drawAndEnd() {
    if (state.subPhase === 'DRAWING') {
        await choose('decks', '选择部队牌库');
        await submit({ type: 'DRAW_CARD', payload: { deckType: 'TROOP' } });
    }
    if (state.subPhase === 'CLAIMING') await submit({ type: 'END_TURN' });
}

async function playGuile(name) {
    await load('keyboard-tactics');
    const cardIndex = state.players[playerId].hand.findIndex(card => card.id === name);
    await choose('hand', name);
    await submit({ type: 'PLAY_GUILE', payload: { cardIndex } });
    assert.equal(state.guileAction.type, name);
}

try {
    for (const [width, height] of [[300, 650], [568, 320], [1440, 900]]) {
        await page.setViewportSize({ width, height });
        for (const scenario of ['keyboard-classic', 'keyboard-tactics']) {
            await load(scenario);
            const card = state.players[playerId].hand[0];
            await choose('hand', card.id);
            assert.deepEqual(await actions(), []);
            await page.keyboard.press('Escape');
            assert.equal(await page.locator('[data-bl-group="hand"][aria-pressed="true"]').count(), 0);
            await choose('hand', card.id);
            await choose('flags', '旗帜 9');
            assert.equal(await page.getByRole('button', { name: '旗帜 9 · 尚未夺取', exact: true }).evaluate(node => getComputedStyle(node).outlineColor), 'rgb(29, 78, 216)', 'focus is distinct from selection');
            assert.deepEqual(await actions(), []);
            await page.screenshot({ path: join(tmpdir(), `battle-line-keyboard-${width}.png`) });
            await submit({ type: 'PLAY_CARD', payload: { cardIndex: 0, flagIndex: 8 } });
            await drawAndEnd();
            assert.equal(await page.locator('[data-bl-group="hand"]:enabled').count(), 0);
            await page.keyboard.press('Enter');
            assert.deepEqual(await actions(), []);
            results.push(`${scenario} complete turn ${width}`);
        }

        await load('keyboard-discard');
        const discarded = state.players[playerId].hand[0];
        await choose('hand', discarded.id);
        await choose('discard', '选择弃牌堆');
        await submit({ type: 'DISCARD_CARD', payload: { cardIndex: 0 } });
        await drawAndEnd();
        results.push(`discard turn ${width}`);

        await load('keyboard-claiming');
        await choose('flags', '旗帜 1');
        await submit({ type: 'CLAIM_FLAG', payload: { flagIndex: 0 } });
        assert.equal(state.flags[0].claimedBy, playerId);
        assert.equal(await page.locator('[data-bl-group="flags"]').first().isDisabled(), true);
        await submit({ type: 'END_TURN' });
        results.push(`claim/end turn ${width}`);

        for (const name of ['ALEXANDER', 'FOG', 'MUD']) {
            await load('keyboard-tactics');
            if (name === 'MUD') {
                const hand = state.players[playerId].hand;
                const handIndex = hand.findIndex(card => card.id === 'FOG');
                const deckIndex = state.tacticsDeck.findIndex(card => card.id === 'MUD');
                [hand[handIndex], state.tacticsDeck[deckIndex]] = [state.tacticsDeck[deckIndex], hand[handIndex]];
                await inject();
            }
            const cardIndex = state.players[playerId].hand.findIndex(card => card.id === name);
            await choose('hand', name);
            await choose('flags', '旗帜 9');
            await submit({ type: 'PLAY_CARD', payload: { cardIndex, flagIndex: 8 } });
            await drawAndEnd();
            results.push(`${name} ${width}`);
        }

        for (const destination of ['flag', 'discard']) {
            await playGuile('REDEPLOY');
            await target(1);
            await page.keyboard.press('Escape');
            assert.equal(await page.locator('[data-bl-group="targets"][aria-pressed="true"]').count(), 0);
            await target(1);
            await submit({ type: 'RESOLVE_GUILE', payload: { flagIndex: 1, cardIndex: 0 } });
            await page.keyboard.press('Escape');
            assert.equal(state.guileAction.step, 'SELECT_DESTINATION');
            assert.equal(state.flags[1].cards[playerId].length, 1, 'confirmed source remains until destination resolution');
            if (destination === 'flag') {
                await choose('flags', '旗帜 9');
                await submit({ type: 'RESOLVE_GUILE', payload: { destinationFlagIndex: 8 } });
            } else {
                await choose('discard', '选择弃牌堆');
                await submit({ type: 'RESOLVE_GUILE', payload: { isDiscard: true } });
            }
            await drawAndEnd();
            results.push(`redeploy ${destination} ${width}`);
        }

        await playGuile('DESERTER');
        await target(1, 1);
        await submit({ type: 'RESOLVE_GUILE', payload: { flagIndex: 1, cardIndex: 1 } });
        await drawAndEnd();
        results.push(`deserter ${width}`);

        await playGuile('TRAITOR');
        await target(1);
        await submit({ type: 'RESOLVE_GUILE', payload: { flagIndex: 1, cardIndex: 0 } });
        await choose('flags', '旗帜 9');
        await submit({ type: 'RESOLVE_GUILE', payload: { destinationFlagIndex: 8 } });
        await drawAndEnd();
        results.push(`traitor ${width}`);

        for (const shortDeck of [false, true]) {
            if (shortDeck) await load('scout-two-cards-left');
            else await playGuile('SCOUT');
            await tabTo('[data-bl-group="decks"]:enabled');
            await page.keyboard.press('Space');
            await page.keyboard.press('Escape');
            assert.equal(await confirm.isDisabled(), true);
            const count = shortDeck ? 1 : 2;
            for (let index = 0; index < count; index++) await page.keyboard.press('Space');
            await page.keyboard.press('ArrowRight');
            await page.keyboard.press('Space');
            await submit({ type: 'RESOLVE_GUILE', payload: { drawSet: { troop: count, tactics: 1 } } });
            await page.keyboard.press('Escape');
            assert.equal(state.guileAction.step, 'RETURNING_FIRST');
            for (let index = 0; index < 2 && state.guileAction; index++) {
                const card = state.players[playerId].hand[0];
                await choose('hand', card.id);
                await submit({ type: 'RESOLVE_GUILE', payload: { handIndex: 0 } });
            }
            assert.equal(state.guileAction, undefined);
            await drawAndEnd();
            results.push(`scout ${shortDeck ? 'short deck' : 'draw/return'} ${width}`);
        }

        await load('keyboard-tactics');
        await tabTo('[data-bl-group="hand"]');
        assert.equal(await confirm.isDisabled(), true);
        await page.keyboard.press('Enter');
        assert.equal(await page.locator('[data-bl-group="hand"][aria-pressed="true"]').count(), 0, 'disabled confirmation does not select the focused card');
        assert.deepEqual(await actions(), []);
        for (const chord of ['Shift+Enter', 'Control+Enter', 'Alt+Space', 'Meta+Space']) {
            await page.keyboard.press(chord);
            assert.equal(await page.locator('[data-bl-group="hand"][aria-pressed="true"]').count(), 0);
        }
        const repeated = await page.evaluate(() => {
            const event = new KeyboardEvent('keydown', { key: 'Enter', repeat: true, bubbles: true, cancelable: true });
            document.activeElement.dispatchEvent(event);
            return event.defaultPrevented;
        });
        assert.equal(repeated, true);
        for (const options of [{ isComposing: true }, { keyCode: 229 }]) {
            assert.equal(await page.evaluate(options => {
                const event = new KeyboardEvent('keydown', { key: 'Enter', ...options, bubbles: true, cancelable: true });
                document.activeElement.dispatchEvent(event);
                return event.defaultPrevented;
            }, options), true);
        }
        await page.keyboard.press('Space');
        const overview = page.getByRole('button', { name: /^(显示|隐藏)战场总览$/ });
        if (await overview.isVisible()) {
            const label = await overview.getAttribute('aria-label');
            await overview.focus(); await page.keyboard.press('Enter');
            assert.notEqual(await overview.getAttribute('aria-label'), label, 'navigation retains native Enter');
            assert.deepEqual(await actions(), []);
            await page.keyboard.press('Enter');
            assert.equal(await overview.getAttribute('aria-label'), label);
        }
        await page.keyboard.press('o');
        await panel.waitFor();
        await panel.getByRole('tab', { name: '快捷键', exact: true }).click();
        assert.equal(await panel.locator('.game-keybindings-row').count(), 13);
        assert.match(await panel.locator('.game-keybindings-row').filter({ hasText: '查看结果' }).innerText(), /Enter/);
        assert.doesNotMatch(await panel.innerText(), /选择仍需鼠标或触屏/);
        assert.ok(await panel.locator('.game-members-panel').evaluate(node => node.scrollWidth <= node.clientWidth + 1));
        await page.keyboard.press('Escape');
        assert.equal(await page.locator('[data-bl-group="hand"][aria-pressed="true"]').count(), 1, 'closing the panel preserves game selection');
        assert.deepEqual(await actions(), []);
        const expand = page.getByRole('button', { name: '展开游戏中心', exact: true });
        if (await expand.isVisible()) await expand.click();
        else if (!await page.locator('[data-chat-scroll]:visible').count()) await page.locator('[data-game-hub-trigger]:visible').click();
        const desktopChat = page.getByRole('button', { name: '切换到聊天', exact: true });
        if (await desktopChat.isVisible()) await desktopChat.click();
        else await page.getByRole('button', { name: /^聊天/ }).and(page.locator('button:not([data-chat-filter])')).click();
        const input = page.getByPlaceholder('输入消息…').filter({ visible: true });
        await input.fill('keyboard guard');
        await page.keyboard.press('o');
        await page.keyboard.press('Shift+Enter');
        assert.equal(await panel.isVisible(), false);
        assert.equal(engine.processAction(state, playerId, { type: 'PLAY_CARD', payload: { cardIndex: 0, flagIndex: 8 } }).success, true);
        await inject();
        assert.equal(await input.evaluate(node => node === document.activeElement), true, 'a phase update does not steal chat focus');
        await page.keyboard.press('Escape');
        assert.deepEqual(await actions(), []);
        results.push(`input guards/panel ${width}`);

        for (const [scenario, seat] of [['keyboard-tactics', '1'], ['keyboard-tactics', 'spectator'], ['endgame-winner', '0']]) {
            await load(scenario, seat);
            assert.equal(await page.locator('[data-bl-group]:enabled').count(), 0);
            await page.keyboard.press('Enter');
            await page.keyboard.press('Space');
            await page.keyboard.press('Escape');
            assert.deepEqual(await actions(), []);
            await page.keyboard.press('o');
            await panel.waitFor();
            await page.keyboard.press('Escape');
            results.push(`inactive ${scenario}/${seat} ${width}`);
        }
        console.log(`PASS: complete Battle Line keyboard phases and guards at ${width}x${height}`);
    }
    assert.deepEqual(errors, []);
    console.log(`PASS: ${results.length} cases; captured payloads accepted by real engine; screenshots in ${tmpdir()}`);
} finally { await browser.close(); }
