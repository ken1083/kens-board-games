import assert from 'node:assert/strict';
import { chromium } from 'playwright';
import { io } from 'socket.io-client';
import { scenarios } from './devScenarios.js';
import { CLIENT_EVENTS, SERVER_EVENTS } from '../../../shared/events.js';
import { translate } from '../../../platform/web/src/i18n/runtime.js';

const base = process.env.BATTLE_LINE_DEV_URL || 'http://127.0.0.1:5191';
const waitUntil = async predicate => {
    const deadline = Date.now() + 6000;
    while (!predicate()) {
        if (Date.now() > deadline) throw new Error('Timed out waiting for Socket state');
        await new Promise(resolve => setTimeout(resolve, 20));
    }
};
const ack = (socket, event, payload) => socket.timeout(5000).emitWithAck(event, payload);
const clients = [];
let roomId;
try {
    for (let index = 0; index < 3; index++) {
        const response = await fetch(`${base}/api/dev/session`);
        assert.equal(response.ok, true);
        const { playerId, session } = await response.json();
        const socket = io(base, { auth: { developmentSession: session }, transports: ['websocket'], reconnection: false });
        const client = { playerId, socket, messages: [], state: null, history: null };
        clients.push(client);
        const recordState = state => { client.state = state; };
        const recordChat = message => client.messages.push(message);
        const recordHistory = history => { client.history = history; };
        socket.on(SERVER_EVENTS.GAME_STATE_UPDATED, recordState);
        socket.on(SERVER_EVENTS.NEW_CHAT_MESSAGE, recordChat);
        socket.on(SERVER_EVENTS.CHAT_HISTORY, recordHistory);
        client.cleanup = () => {
            socket.off(SERVER_EVENTS.GAME_STATE_UPDATED, recordState);
            socket.off(SERVER_EVENTS.NEW_CHAT_MESSAGE, recordChat);
            socket.off(SERVER_EVENTS.CHAT_HISTORY, recordHistory);
            socket.disconnect();
        };
        await new Promise((resolve, reject) => { socket.once('connect', resolve); socket.once('connect_error', reject); });
    }
    const [A, B, spectator] = clients;
    for (const id of ['empty-hand-claim', 'exhaustion-win-a', 'exhaustion-win-b', 'exhaustion-draw']) {
        const created = await ack(A.socket, CLIENT_EVENTS.JOIN_OR_CREATE_ROOM, { gameType: 'battle-line', playerName: 'A', roomId: null });
        assert.equal(created.success, true);
        roomId = created.room.id;
        for (const [index, client] of clients.entries()) {
            if (index) assert.equal((await ack(client.socket, CLIENT_EVENTS.JOIN_OR_CREATE_ROOM, { gameType: 'battle-line', roomId, playerName: index === 1 ? 'B' : 'Spectator' })).success, true);
            if (index < 2) assert.equal((await ack(client.socket, CLIENT_EVENTS.TAKE_SEAT, { seatIndex: index })).success, true);
        }
        assert.equal((await ack(A.socket, CLIENT_EVENTS.START_GAME, {})).success, true);
        const state = scenarios.find(scenario => scenario.id === id).seed.state({ ids: [A.playerId, B.playerId] });
        A.state = null;
        A.socket.emit(CLIENT_EVENTS.DEV_SEED_STATE, { gameType: 'battle-line', roomId, gameState: state });
        await waitUntil(() => A.state?.message === state.message);
        clients.forEach(client => { client.messages = []; });
        if (id === 'empty-hand-claim') {
            A.socket.emit(CLIENT_EVENTS.GAME_ACTION, { type: 'END_TURN' });
            await waitUntil(() => B.state?.turn === B.playerId && B.state.subPhase === 'PLAYING');
            B.socket.emit(CLIENT_EVENTS.GAME_ACTION, { type: 'PLAY_CARD', payload: { cardIndex: 0, flagIndex: 8 } });
            await waitUntil(() => B.state?.subPhase === 'CLAIMING');
            B.socket.emit(CLIENT_EVENTS.GAME_ACTION, { type: 'END_TURN' });
            await waitUntil(() => A.state?.turn === A.playerId && A.messages.some(message => message.isPrivate));
            assert.equal(A.state.subPhase, 'CLAIMING');
            assert.equal(A.messages.filter(message => message.isPrivate).length, 1);
            assert.match(A.messages.find(message => message.isPrivate).text, /手牌已空且牌库也已空/);
            assert.deepEqual(A.messages.find(message => message.isPrivate).message, { code: 'battleLine.emptyHand', params: {} });
            assert.equal(B.messages.some(message => message.isPrivate), false);
            assert.equal(spectator.messages.some(message => message.isPrivate), false);
            for (const client of clients) {
                client.history = null;
                await ack(client.socket, CLIENT_EVENTS.REJOIN_ROOM, { gameId: 'battle-line', roomId });
                await waitUntil(() => client.history);
                assert.equal(client.history.messages.some(message => message.isPrivate && message.message?.code === 'battleLine.emptyHand'), client === A);
                assert.equal(JSON.stringify(client.state).includes('手牌已空且牌库也已空'), false);
            }
        } else {
            A.socket.emit(CLIENT_EVENTS.GAME_ACTION, { type: 'DISCARD_CARD', payload: { cardIndex: 0 } });
            await waitUntil(() => clients.every(client => client.state?.phase === 'FINISHED'));
            const winner = id === 'exhaustion-win-a' ? A.playerId : id === 'exhaustion-win-b' ? B.playerId : null;
            for (const client of clients) {
                assert.equal(client.state.winner, winner);
                assert.equal(Boolean(client.state.isDraw), winner === null);
                assert.equal(client.messages.some(message => message.isPrivate), false);
                assert.deepEqual(client.messages.map(message => message.message?.code), [
                    'battleLine.discarded', 'battleLine.exhaustion',
                    winner ? 'battleLine.exhaustedPartial' : 'battleLine.exhaustedNeitherFull',
                    winner ? 'battleLine.won' : 'battleLine.draw',
                ], 'discard, settlement start, flag result and final result each arrive once');
            }
        }
        assert.equal((await ack(A.socket, CLIENT_EVENTS.DEV_DESTROY_ROOM, { gameType: 'battle-line', roomId })).success, true);
        roomId = null;
        console.log(`PASS real Socket messages, history and projections: ${id}`);
    }
} finally {
    if (roomId && clients[0]?.socket.connected) await ack(clients[0].socket, CLIENT_EVENTS.DEV_DESTROY_ROOM, { gameType: 'battle-line', roomId }).catch(() => {});
    clients.forEach(client => client.cleanup?.());
}

const browser = await chromium.launch({ channel: 'msedge', headless: true });
const page = await browser.newPage();
const errors = [];
page.on('pageerror', error => errors.push(error.message));
try {
    for (const width of [300, 1440]) {
        await page.setViewportSize({ width, height: width === 300 ? 650 : 900 });
        for (const seat of ['0', '1', 'spectator']) {
            await page.goto(`${base}/dev/battle-line/endgame-draw?mode=view&seat=${seat}&locale=zh-CN`);
            const banner = page.getByRole('status', { name: '平局', exact: true });
            await banner.waitFor({ timeout: 15000 });
            assert.match(await banner.innerText(), /双方都已无牌可出，且无人达成夺旗胜利条件/);
            const box = await banner.boundingBox();
            assert.ok(box.x >= 0 && box.x + box.width <= width + 1);
            if (seat === '0') await page.screenshot({ path: `.browser-check/battle-line-draw-${width}.png`, fullPage: true });
        }
        await page.goto(`${base}/dev/battle-line/empty-hand-claim?mode=live&seat=0&locale=zh-CN`);
        await page.locator('.gl-hub').waitFor({ state: 'attached', timeout: 15000 });
        const emptyConfirm = page.locator('[data-bl-confirm]');
        await emptyConfirm.focus(); await page.keyboard.press('Enter');
        if (!await page.locator('[data-chat-scroll]:visible').count()) {
            const expand = page.getByRole('button', { name: '展开游戏中心', exact: true });
            if (await expand.isVisible()) await expand.click();
            else await page.locator('[data-game-hub-trigger]:visible').click();
        }
        const notification = page.locator('[data-chat-scroll]:visible [data-chat-message="private"]', { hasText: translate('battle-line:records.emptyHand', 'zh-CN') });
        await notification.waitFor({ timeout: 10000 });
        assert.equal(await notification.count(), 1);
        await page.evaluate(async ({ actionEvent, stateEvent, destroyEvent }) => {
            const { socket, emitSocketMaintenance } = await import('/src/core/services/socket.js');
            const state = await new Promise(resolve => {
                const record = state => { socket.off(stateEvent, record); resolve(state); };
                socket.on(stateEvent, record);
                socket.emit(actionEvent, { type: 'END_TURN' });
            });
            await new Promise(resolve => emitSocketMaintenance(destroyEvent, { gameType: 'battle-line', roomId: state.roomId }, resolve));
        }, { actionEvent: CLIENT_EVENTS.GAME_ACTION, stateEvent: SERVER_EVENTS.GAME_STATE_UPDATED, destroyEvent: CLIENT_EVENTS.DEV_DESTROY_ROOM });
        for (const id of ['exhaustion-win-a', 'exhaustion-win-b', 'exhaustion-draw']) {
            await page.goto(`${base}/dev/battle-line/${id}?mode=live&seat=0&locale=zh-CN`);
            const hand = page.locator('[data-bl-group="hand"]');
            await hand.waitFor({ timeout: 15000 });
            await page.evaluate(async event => {
                const { socket } = await import('/src/core/services/socket.js');
                const record = state => { window.__exhaustionCheckState = state; };
                socket.on(event, record);
                window.__exhaustionCheckCleanup = () => socket.off(event, record);
            }, SERVER_EVENTS.GAME_STATE_UPDATED);
            assert.equal(await hand.count(), 1);
            await hand.focus(); await page.keyboard.press('Space');
            await page.getByRole('button', { name: '选择弃牌堆', exact: true }).focus(); await page.keyboard.press('Space');
            const confirm = page.locator('[data-bl-confirm]');
            assert.equal(await confirm.isEnabled(), true);
            await confirm.focus(); await page.keyboard.press('Enter');
            const banner = page.getByRole('status', { name: id === 'exhaustion-draw' ? '平局' : '对局胜者', exact: true });
            await banner.waitFor({ timeout: 10000 });
            assert.match(await banner.innerText(), id === 'exhaustion-draw' ? /平局/ : id === 'exhaustion-win-a' ? /红方 You 获胜/i : /蓝方 Opp 获胜/i);
            assert.equal(await confirm.isDisabled(), true);
            await page.evaluate(async ({ event }) => {
                const { emitSocketMaintenance } = await import('/src/core/services/socket.js');
                await new Promise(resolve => emitSocketMaintenance(event, {
                    gameType: 'battle-line', roomId: window.__exhaustionCheckState.roomId,
                }, resolve));
                window.__exhaustionCheckCleanup();
            }, { event: CLIENT_EVENTS.DEV_DESTROY_ROOM });
        }
        console.log(`PASS banners for both players/spectator and keyboard Live results: ${width}px`);
    }
    assert.deepEqual(errors, []);
    await page.goto(`${base}/dev`);
} finally { await browser.close(); }
