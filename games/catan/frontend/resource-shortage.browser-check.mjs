// Existing scenario, real server actions: gold choices then Year of Plenty.
import assert from 'node:assert/strict';
import { chromium } from 'playwright';
import { fileURLToPath } from 'node:url';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { io } from 'socket.io-client';
import { CLIENT_EVENTS, SERVER_EVENTS } from '../../../shared/events.js';
import { ACTIONS, PHASES, TERRAINS } from '../shared/constants.js';
import engine from '../backend/engine.js';
import { scenarios } from './devScenarios.js';

const baseUrl = process.env.CATAN_DEV_URL || 'http://localhost:5173';
const eventsPath = `/@fs/${fileURLToPath(new URL('../../../shared/events.js', import.meta.url)).replaceAll('\\', '/')}`;
const browser = await chromium.launch({ channel: 'msedge', headless: true });
const ack = (sock, event, payload) => new Promise((resolve, reject) => {
    sock.timeout(5000).emit(event, payload, (error, result) => error ? reject(error) : resolve(result));
});
const nextState = (sock, matches = () => true) => new Promise((resolve, reject) => {
    const timer = setTimeout(() => { sock.off(SERVER_EVENTS.GAME_STATE_UPDATED, receive); reject(new Error('State broadcast timeout')); }, 5000);
    function receive(state) {
        if (!matches(state)) return;
        sock.off(SERVER_EVENTS.GAME_STATE_UPDATED, receive);
        clearTimeout(timer); resolve(state);
    }
    sock.on(SERVER_EVENTS.GAME_STATE_UPDATED, receive);
});

async function competingGold() {
    const clients = [];
    let roomId;
    try {
        for (let seat = 0; seat < 4; seat++) {
            const { playerId, session } = await (await fetch(`${baseUrl}/api/dev/session`)).json();
            const sock = io(baseUrl, { auth: { developmentSession: session }, transports: ['websocket'], forceNew: true, reconnection: false });
            clients.push({ sock, playerId });
            await new Promise((resolve, reject) => { sock.once('connect', resolve); sock.once('connect_error', reject); });
            const joined = await ack(sock, CLIENT_EVENTS.JOIN_OR_CREATE_ROOM, { roomId: roomId || null, playerName: `Gold ${seat}`, gameType: 'catan' });
            assert.ok(joined.success, joined.error);
            roomId = joined.room.id;
            assert.ok((await ack(sock, CLIENT_EVENTS.TAKE_SEAT, { seatIndex: seat })).success);
        }
        const host = clients[0].sock;
        assert.ok((await ack(host, CLIENT_EVENTS.START_GAME, {})).success);
        for (const mode of ['public', 'half-hidden', 'hidden']) {
            const seed = scenarios.find(s => s.id === `resource-workbench-${mode}`).seed.state({ ids: clients.map(c => c.playerId) });
            seed.pendingGoldChoices[clients[1].playerId] = 1;
            const seeded = nextState(host);
            host.emit(CLIENT_EVENTS.DEV_SEED_STATE, { roomId, gameType: 'catan', gameState: seed });
            await seeded;
            const update = nextState(host);
            clients[1].sock.emit(CLIENT_EVENTS.GAME_ACTION, { type: 'PICK_GOLD_RESOURCE', payload: { resource: 'WOOD' } });
            const view = await update;
            assert.equal(mode === 'half-hidden' ? view.bank.WOOD.available : view.bank.WOOD, mode === 'half-hidden' ? false : 0, 'other player broadcasts empty wood');
            assert.equal(view.pendingGoldChoices[clients[0].playerId], 6);
            assert.equal(view.resourceChoiceLimits, undefined);
            const rejected = new Promise(resolve => host.once(SERVER_EVENTS.GAME_ERROR, resolve));
            host.emit(CLIENT_EVENTS.GAME_ACTION, { type: 'PICK_GOLD_RESOURCE', payload: { resource: 'WOOD' } });
            assert.equal(await rejected, 'INSUFFICIENT_RESOURCES');
            const retry = nextState(host);
            host.emit(CLIENT_EVENTS.GAME_ACTION, { type: 'PICK_GOLD_RESOURCE', payload: { resource: 'SHEEP' } });
            assert.equal((await retry).pendingGoldChoices[clients[0].playerId], 5);

            // Finishing your own gold cannot resume play before the other client.
            const waiting = scenarios.find(s => s.id === `resource-workbench-${mode}`).seed.state({ ids: clients.map(c => c.playerId) });
            waiting.pendingGoldChoices = { [clients[0].playerId]: 1, [clients[1].playerId]: 1 };
            const waitingSeeded = nextState(host);
            host.emit(CLIENT_EVENTS.DEV_SEED_STATE, { roomId, gameType: 'catan', gameState: waiting });
            await waitingSeeded;
            const ownDone = nextState(host);
            host.emit(CLIENT_EVENTS.GAME_ACTION, { type: 'PICK_GOLD_RESOURCE', payload: { resource: 'SHEEP' } });
            assert.equal((await ownDone).pendingGoldChoices[clients[0].playerId], undefined);
            for (const type of ['END_TURN', 'PLAY_DEV_CARD', 'PROPOSE_TRADE']) {
                const blocked = new Promise(resolve => host.once(SERVER_EVENTS.GAME_ERROR, resolve));
                host.emit(CLIENT_EVENTS.GAME_ACTION, { type, payload: { cardType: 'YEAR_OF_PLENTY', resources: ['WOOD', 'WHEAT'] } });
                assert.equal(await blocked, 'GOLD_PICK_PENDING');
            }
            const everyoneDone = nextState(host);
            clients[1].sock.emit(CLIENT_EVENTS.GAME_ACTION, { type: 'PICK_GOLD_RESOURCE', payload: { resource: 'WOOD' } });
            assert.equal((await everyoneDone).pendingGoldChoices, undefined);
            const resumed = nextState(host);
            host.emit(CLIENT_EVENTS.GAME_ACTION, { type: 'END_TURN', payload: {} });
            assert.equal((await resumed).currentPlayerIndex, 1);

            // Replay production: two gold recipients cannot share the one-card bank.
            const last = scenarios.find(s => s.id === 'resource-last-card').seed.state({ ids: clients.map(c => c.playerId) });
            last.settings = { ...last.settings, hiddenBank: seed.settings.hiddenBank };
            delete last.pendingGoldChoices;
            delete last.diceBalance;
            last.phase = PHASES.TURN_START;
            last.map = [{ q: 0, r: 0, terrain: TERRAINS.GOLD, number: 6 }];
            last.robberHex = null;
            last.cities = [{ q: 0, r: 0, vertex: 0, color: last.players[0].color }];
            last.settlements = [{ q: 0, r: 0, vertex: 2, color: last.players[1].color }];
            assert.ok(engine.processAction(last, clients[0].playerId, { type: ACTIONS.ROLL_DICE }, { rng: () => 2 / 6 }).success);
            assert.equal(last.pendingGoldChoices, undefined);
            last.message = `Gold shortage replay ${mode}`;
            const lastSeeded = clients.slice(0, 2).map(c => nextState(c.sock, view => view.message === last.message));
            host.emit(CLIENT_EVENTS.DEV_SEED_STATE, { roomId, gameType: 'catan', gameState: last });
            const views = await Promise.all(lastSeeded);
            const errors = clients.slice(0, 2).map(c => new Promise(resolve => c.sock.once(SERVER_EVENTS.GAME_ERROR, resolve)));
            const action = { type: ACTIONS.PICK_GOLD_RESOURCE, payload: { resource: 'WOOD' } };
            host.emit(CLIENT_EVENTS.GAME_ACTION, action);
            clients[1].sock.emit(CLIENT_EVENTS.GAME_ACTION, action);
            assert.deepEqual(await Promise.all(errors), ['NO_PENDING_GOLD', 'NO_PENDING_GOLD']);
            assert.equal(views.reduce((n, view, i) => n + view.players[i].resources.WOOD - last.players[i].resources.WOOD, 0), 0);
            for (const view of views) {
                assert.equal(mode === 'half-hidden' ? view.bank.WOOD.available : view.bank.WOOD, mode === 'half-hidden' ? true : mode === 'hidden' ? null : 1);
                assert.equal(view.pendingGoldChoices, undefined);
                assert.equal(view.resourceChoiceLimits, undefined);
            }
        }
        console.log('Real multi-client gold broadcasts, stale-pick retry, and shortage replay rejection passed in all three modes.');
    } finally {
        if (roomId && clients[0]) clients[0].sock.emit(CLIENT_EVENTS.DEV_DESTROY_ROOM, { roomId, gameType: 'catan' });
        clients.forEach(c => c.sock.disconnect());
    }
}
try {
    await competingGold();
    const page = await browser.newPage({ viewport: { width: 320, height: 568 } });
    const errors = [];
    page.on('pageerror', error => errors.push(error.message));
    await page.goto(`${baseUrl}/dev/catan/resource-shortage?locale=zh-CN&mode=live&seat=0`);
    const modal = page.locator('.catan-resource-picker');
    await modal.getByText('金矿产出 (Gold)', { exact: true }).waitFor();
    await modal.getByText('待领取 2 张 · 每次点击领取 1 张', { exact: true }).waitFor();
    const brick = modal.getByRole('button', { name: '砖块', exact: true });
    assert.ok(await brick.isDisabled(), 'empty bank resource cannot be selected');
    await modal.getByRole('button', { name: '羊毛', exact: true }).click();
    await modal.getByText('已领取 1 张 · 待领取 1 张 · 每次点击领取 1 张', { exact: true }).waitFor();
    await modal.getByRole('button', { name: '羊毛', exact: true }).click();
    await modal.waitFor({ state: 'hidden' });
    const plenty = page.locator('.catan-owned-dev-card[aria-label^="丰收"]').first();
    await plenty.evaluate(button => button.click());
    await modal.getByText('丰收 (Year of Plenty)', { exact: true }).waitFor();
    await modal.getByRole('button', { name: '木材', exact: true }).click();
    await modal.getByText('已选：').waitFor();
    assert.ok(await modal.getByRole('button', { name: '木材', exact: true }).isDisabled(), 'one wood cannot be picked twice');
    await modal.getByRole('button', { name: '从丰收移除木材', exact: true }).click({ timeout: 2000 });
    await modal.getByText('已选：', { exact: true }).waitFor({ state: 'hidden' });
    assert.ok(await modal.getByRole('button', { name: '木材', exact: true }).isEnabled(), 'removing the pending wood restores its available slot');
    assert.equal(await plenty.count(), 1, 'removing a local choice keeps the development card');
    await modal.getByRole('button', { name: '木材', exact: true }).click();
    // Inject one delayed invalid payload to exercise a real server rejection and retry.
    await page.evaluate(async path => {
        const { socket } = await import('/src/core/services/socket.js');
        const { CLIENT_EVENTS } = await import(path);
        const emit = socket.emit;
        socket.emit = function (event, ...args) {
            if (event === CLIENT_EVENTS.GAME_ACTION && args[0]?.type === 'PLAY_DEV_CARD') {
                socket.emit = emit;
                const action = { ...args[0], payload: { ...args[0].payload, resources: ['WOOD', 'WOOD'] } };
                setTimeout(() => emit.call(socket, event, action), 500);
                return socket;
            }
            return emit.call(this, event, ...args);
        };
    }, eventsPath);
    await modal.getByRole('button', { name: '小麦', exact: true }).click();
    await modal.getByText('等待服务器确认…', { exact: true }).waitFor();
    assert.ok(await modal.locator('button[aria-description]').evaluateAll(buttons => buttons.every(button => button.disabled)), 'waiting for the server disables duplicate submissions');
    await modal.getByRole('alert').getByText('资源不足，请重新选择。', { exact: true }).waitFor();
    assert.equal(await plenty.count(), 1, 'rejection keeps both card and picker available');
    await modal.getByRole('button', { name: '木材', exact: true }).click();
    await modal.getByRole('button', { name: '小麦', exact: true }).click();
    await modal.waitFor({ state: 'hidden' });
    await page.locator('.catan-owned-dev-card[aria-label^="丰收"]').waitFor({ state: 'hidden' });

    await page.goto(`${baseUrl}/dev/catan/resource-last-card?locale=zh-CN&mode=live&seat=0`);
    await modal.getByText('待领取 2 张 · 每次点击领取 1 张', { exact: true }).waitFor();
    await modal.getByRole('button', { name: '木材', exact: true }).click();
    await modal.waitFor({ state: 'hidden' });
    await page.getByRole('region', { name: '通知', exact: true }).getByText('银行已空，剩余 1 张金矿资源无法领取。', { exact: true }).waitFor();
    await page.getByRole('button', { name: '关闭通知：银行已空，剩余 1 张金矿资源无法领取。', exact: true }).click();
    await page.getByRole('button', { name: '打开聊天和规则', exact: true }).click();
    await page.getByText(/银行已空，.*放弃剩余金矿选择/).first().waitFor({ state: 'attached' });
    await page.keyboard.press('Escape');
    assert.equal(await page.getByRole('button', { name: /^金矿/ }).count(), 0, 'unpayable remaining gold does not reopen the picker');
    await plenty.evaluate(button => button.click());
    await modal.getByText('银行已空', { exact: true }).waitFor();
    assert.ok(await modal.locator('button[aria-description]').evaluateAll(buttons => buttons.length === 5 && buttons.every(button => button.disabled)), 'empty bank disables all five choices');
    assert.equal(await plenty.count(), 1, 'opening an empty picker does not consume Year of Plenty');
    await modal.getByRole('button', { name: '取消', exact: true }).click();

    await page.goto(`${baseUrl}/dev/catan/plenty-last-card-public?locale=zh-CN&mode=live&seat=0`);
    await plenty.evaluate(button => button.click());
    await modal.getByText('银行只剩 1 张资源，可领取这 1 张', { exact: true }).waitFor();
    await modal.getByRole('button', { name: '木材', exact: true }).click();
    await modal.waitFor({ state: 'hidden' });
    await plenty.waitFor({ state: 'hidden' });
    const resourceNames = { SHEEP: '羊毛', WHEAT: '小麦', WOOD: '木材' };
    for (const mode of ['public', 'half-hidden', 'hidden']) {
        await page.goto(`${baseUrl}/dev/catan/resource-workbench-${mode}?locale=zh-CN&mode=live&seat=0`);
        await modal.getByText('待领取 6 张 · 每次点击领取 1 张', { exact: true }).waitFor();
        const wood = modal.getByRole('button', { name: '木材', exact: true });
        assert.equal(await wood.locator('.catan-resource-stock').textContent(), mode === 'public' ? '可选 1' : mode === 'hidden' ? '?' : '1-4');
        const picks = ['SHEEP', 'SHEEP', 'WHEAT', 'WHEAT', 'WHEAT', 'WHEAT'];
        for (let i = 0; i < picks.length; i++) {
            await modal.getByRole('button', { name: resourceNames[picks[i]], exact: true }).click();
            if (i < 5) {
                await modal.getByText(`已领取 ${i + 1} 张 · 待领取 ${5 - i} 张 · 每次点击领取 1 张`, { exact: true }).waitFor();
                await modal.locator('.catan-resource-received').getByText(`${resourceNames[picks[i]]}×${i < 2 ? i + 1 : i - 1}`, { exact: true }).waitFor();
                if (i === 3) {
                    for (const [width, height] of [[320, 568], [568, 320]]) {
                        await page.setViewportSize({ width, height });
                        await page.evaluate(() => new Promise(resolve => requestAnimationFrame(() => requestAnimationFrame(resolve))));
                        assert.ok(await modal.evaluate(el => {
                            const box = el.getBoundingClientRect();
                            return box.left >= 0 && box.top >= 0 && box.right <= innerWidth + 1 && box.bottom <= innerHeight + 1
                                && el.scrollWidth <= el.clientWidth + 1;
                        }), `gold progress fits ${mode} ${width}×${height}`);
                        await page.screenshot({ path: join(tmpdir(), `catan-gold-progress-${mode}-${width}x${height}.png`) });
                    }
                    await page.setViewportSize({ width: 320, height: 568 });
                }
            }
        }
        await modal.waitFor({ state: 'hidden' });
        await plenty.evaluate(button => button.click());
        await wood.click();
        if (mode !== 'public') {
            await modal.getByText('已选：').waitFor();
            assert.ok(await wood.isEnabled(), 'hidden stock of one does not disable the second intent');
            assert.equal(await wood.locator('.catan-resource-stock').textContent(), mode === 'hidden' ? '?' : '1-4');
            await wood.click();
        }
        await modal.waitFor({ state: 'hidden' });
        await plenty.waitFor({ state: 'hidden' });
        await page.getByRole('region', { name: '通知', exact: true }).getByText('已领取木材×1，银行已空。', { exact: true }).waitFor();
    }
    for (const mode of ['half-hidden', 'hidden']) {
        await page.goto(`${baseUrl}/dev/catan/plenty-shortage-${mode}?locale=zh-CN&mode=live&seat=0`);
        await plenty.evaluate(button => button.click());
        await modal.getByRole('button', { name: '木材', exact: true }).click();
        const stockBeforeRemove = await modal.getByRole('button', { name: '木材', exact: true }).locator('.catan-resource-stock').textContent();
        await modal.getByRole('button', { name: '从丰收移除木材', exact: true }).click();
        assert.equal(await modal.getByRole('button', { name: '木材', exact: true }).locator('.catan-resource-stock').textContent(), stockBeforeRemove, 'hidden stock stays redacted after removal');
        assert.equal(await plenty.count(), 1);
        await modal.getByRole('button', { name: '木材', exact: true }).click();
        await modal.getByRole('button', { name: '木材', exact: true }).click();
        await modal.getByRole('alert').getByText('资源不足，请重新选择。', { exact: true }).waitFor();
        assert.equal(await plenty.count(), 1);
        await modal.getByRole('button', { name: '木材', exact: true }).click();
        await modal.getByRole('button', { name: '小麦', exact: true }).click();
        await modal.waitFor({ state: 'hidden' });
        await plenty.waitFor({ state: 'hidden' });

        await page.goto(`${baseUrl}/dev/catan/resource-last-card-${mode}?locale=zh-CN&mode=live&seat=0`);
        await modal.getByRole('button', { name: '木材', exact: true }).click();
        await modal.waitFor({ state: 'hidden' });
        await page.getByRole('region', { name: '通知', exact: true }).getByText('银行已空，剩余 1 张金矿资源无法领取。', { exact: true }).waitFor();
        await plenty.evaluate(button => button.click());
        await modal.getByText('银行已空', { exact: true }).waitFor();
        assert.ok(await modal.locator('button[aria-description]').evaluateAll(buttons => buttons.length === 5 && buttons.every(button => button.disabled)));
    }
    for (const [width, height] of [[280, 568], [320, 568], [568, 320], [768, 1024], [1280, 720]]) {
      for (const mode of ['public', 'half-hidden', 'hidden']) {
        await page.setViewportSize({ width, height });
        await page.goto(`${baseUrl}/dev/catan/plenty-last-card-${mode}?locale=zh-CN&mode=view&seat=0`);
        await plenty.evaluate(button => button.click());
        await modal.getByText(mode === 'public' ? '银行只剩 1 张资源，可领取这 1 张' : '选择 2 张资源（可重复）；银行总共仅剩 1 张时领取 1 张', { exact: true }).waitFor();
        assert.ok(await modal.evaluate(el => {
            const box = el.getBoundingClientRect();
            return box.left >= 0 && box.top >= 0 && box.right <= innerWidth + 1
                && box.bottom <= innerHeight + 1 && el.scrollWidth <= el.clientWidth + 1;
        }), `last-card picker stays inside ${width}×${height}`);
        await modal.getByRole('button', { name: '取消', exact: true }).scrollIntoViewIfNeeded();
        if (width === 320 || height === 320) {
            const path = join(tmpdir(), `catan-last-card-${mode}-${width}x${height}.png`);
            await page.screenshot({ path });
            console.log(path);
        }
      }
    }
    assert.deepEqual(errors, []);
    console.log('Three-mode privacy, six sequential gold picks, retry, last-card Plenty, empty bank, and 15 viewport layouts passed.');
} finally {
    await browser.close();
}
