import assert from 'node:assert/strict';
import { chromium } from 'playwright';
import { join } from 'node:path';
import { tmpdir } from 'node:os';
import engine from '../backend/engine.js';
import { CLIENT_EVENTS, SERVER_EVENTS } from '../../../shared/events.js';

const base = process.env.MARRAKECH_DEV_URL || 'http://127.0.0.1:5191';
const browser = await chromium.launch({ channel: 'msedge', headless: true });
const page = await browser.newPage();
const errors = [];
page.on('pageerror', error => errors.push(error.message));
const cell = (r, c) => page.locator(`[data-marrakech-cell="${r}-${c}"]`);
const direction = value => page.locator(`[data-marrakech-direction="${value}"]`);
const confirm = page.locator('[data-marrakech-confirm]');
const panel = page.locator('.game-members-dialog');
const pdf = 'GIGAMIC_MARRAKESH_RULES_EN.pdf';

async function load(scenario, seat = '0') {
    await page.goto(`${base}/dev/marrakech/${scenario}?mode=view&seat=${seat}&locale=zh-CN`);
    await page.locator('[data-board="marrakech"]').waitFor();
}
async function openRules() {
    const expand = page.getByRole('button', { name: '展开游戏中心', exact: true });
    if (await expand.isVisible()) await expand.click();
    else if (!await page.locator('[data-chat-scroll]:visible').count()) await page.locator('[data-game-hub-trigger]:visible').click();
    const desktop = page.getByRole('button', { name: '切换到规则', exact: true });
    if (await desktop.isVisible()) await desktop.click();
    else await page.getByRole('button', { name: '规则', exact: true }).click();
    const reader = page.locator('.rp-root:visible');
    await reader.waitFor();
    return reader;
}
async function checkRules(reader) {
    assert.equal(await reader.locator('.rr-section').count(), 5);
    assert.equal(await reader.locator('.rr-note').count(), 4);
    assert.equal(await reader.locator('.rr-example').count(), 5);
    const payment = reader.locator('.rr-section').nth(2);
    assert.deepEqual(await payment.locator('aside').evaluateAll(nodes => nodes.map(node => node.className)),
        ['rr-note', 'rr-example', 'rr-note', 'rr-example']);
    assert.match(await payment.locator('.rr-note').first().innerText(), /只有不足额支付才会出局/);
    assert.match(await payment.locator('.rr-example').first().innerText(), /若正好有 5 迪拉姆/);
    assert.match(await payment.locator('.rr-note').last().innerText(), /两种自有颜色分别计算/);
    assert.match(await payment.locator('.rr-example').last().innerText(), /Alice 和 Bob/);
    assert.doesNotMatch(await reader.innerText(), /变体.*未实现/);
    assert.match(await reader.innerText(), /包括自己的地毯/);
    assert.ok(await reader.evaluate(node => node.scrollWidth <= node.clientWidth + 1));
    const link = reader.locator(`a[href*="${pdf}"]`);
    assert.equal(await link.count(), 1);
    assert.equal(await link.getAttribute('target'), '_blank');
    const response = await page.request.get(new URL(await link.getAttribute('href'), base).href);
    assert.equal(response.status(), 200);
    assert.equal((await response.body()).subarray(0, 5).toString(), '%PDF-');
}
async function actions() {
    return page.evaluate(() => window.__marrakechActions.splice(0));
}
async function interactive(payment = false) {
    await load('opening');
    const players = (await page.evaluate(() => window.__dev.getState())).players;
    const viewerId = players[0].id;
    const state = engine.initializeGame(players.map(player => ({ playerId: player.id, name: player.name })), {}, { rng: () => 0 });
    if (payment) {
        const rug = { id: 'tax-rug', ownerId: players[1].id, color: state.players[1].currentRugColor, cells: [{ r: 3, c: 4 }, { r: 3, c: 5 }] };
        for (const { r, c } of rug.cells) state.board[r][c] = rug;
        for (const action of [{ type: 'TURN_ASSAM', payload: { direction: 1 } }, { type: 'ROLL_DICE' }]) {
            assert.equal(engine.processAction(state, viewerId, action, { rng: () => 0 }).success, true);
        }
        assert.equal(state.phase, 'PAY_TAX');
    }
    const inject = async () => page.evaluate(({ event, state }) => window.__dev.inject(event, state), {
        event: SERVER_EVENTS.GAME_STATE_UPDATED, state: engine.getStateForPlayer(state, viewerId),
    });
    await inject();
    await page.evaluate(async eventName => {
        const { socket } = await import('/src/core/services/socket.js');
        const emit = socket.emit;
        window.__marrakechActions = [];
        socket.emit = function (event, payload, ...rest) {
            if (event === eventName) window.__marrakechActions.push(structuredClone(payload));
            return emit.call(this, event, payload, ...rest);
        };
    }, CLIENT_EVENTS.GAME_ACTION);
    return async expected => {
        assert.deepEqual(await actions(), [expected], 'keyboard emits the expected frontend payload');
        assert.equal(engine.processAction(state, viewerId, expected, { rng: () => 0 }).success, true, 'the real engine accepts it');
        await inject();
        return state;
    };
}

try {
    for (const [width, height] of [[300, 650], [568, 320], [1440, 900]]) {
        await page.setViewportSize({ width, height });
        for (const scenario of ['opening', 'ready-to-roll', 'payment-phase', 'mid-game-bankrupt', 'game-over']) {
            for (const seat of ['0', 'spectator']) {
                await load(scenario, seat);
                if (scenario === 'game-over') await page.getByRole('button', { name: '关闭排名', exact: true }).click();
                await page.locator('body').click({ position: { x: 1, y: 1 } });
                await page.keyboard.press('o');
                await panel.waitFor();
                await panel.getByRole('tab', { name: '房间设置', exact: true }).click();
                await panel.locator('summary').click();
                assert.match(await panel.innerText(), /支持 2–4 位玩家/);
                await panel.getByRole('tab', { name: '快捷键', exact: true }).click();
                assert.equal(await panel.locator('.game-keybindings-row').count(), 10);
                assert.ok(await panel.locator('.game-members-panel').evaluate(node => node.scrollWidth <= node.clientWidth + 1));
                if (scenario === 'opening' && seat === '0') await page.screenshot({ path: join(tmpdir(), `marrakech-keys-${width}.png`) });
                await page.keyboard.press('Escape');
                const reader = await openRules();
                await checkRules(reader);
                if (scenario === 'opening' && seat === '0') await page.screenshot({ path: join(tmpdir(), `marrakech-rules-${width}.png`) });
            }
        }
        const commit = await interactive();
        await direction(3).focus();
        await page.keyboard.press('ArrowRight');
        assert.equal(await direction(0).evaluate(node => node === document.activeElement), true);
        assert.equal(await direction(0).getAttribute('aria-pressed'), 'false');
        await page.keyboard.press('Enter');
        assert.equal(await direction(0).getAttribute('aria-pressed'), 'true');
        await page.keyboard.press('Escape');
        assert.equal(await direction(0).getAttribute('aria-pressed'), 'false');
        assert.deepEqual(await actions(), []);
        await direction(1).focus();
        await page.keyboard.press('Space');
        await page.keyboard.press('Control+Enter');
        assert.deepEqual(await actions(), []);
        await page.keyboard.press('Enter');
        await commit({ type: 'TURN_ASSAM', payload: { direction: 1 } });
        await page.locator('body').focus();
        await page.keyboard.press('Enter');
        await commit({ type: 'ROLL_DICE' });
        await page.locator('[aria-busy="true"]').waitFor();
        await page.keyboard.press('Enter');
        assert.deepEqual(await actions(), [], 'animation pauses shortcuts');
        await page.locator('[aria-busy="true"]').waitFor({ state: 'detached' });
        await cell(2, 4).focus();
        await page.keyboard.press('ArrowRight');
        assert.equal(await cell(2, 5).evaluate(node => node === document.activeElement), true);
        assert.equal(await cell(2, 5).getAttribute('aria-pressed'), 'false');
        await page.keyboard.press('Space');
        await page.keyboard.press('Escape');
        assert.equal(await cell(2, 5).getAttribute('aria-pressed'), 'false');
        await page.keyboard.press('Space');
        await cell(2, 4).focus();
        await page.keyboard.press('Enter');
        assert.equal(await cell(2, 4).getAttribute('aria-pressed'), 'true');
        await page.keyboard.press('o');
        await panel.waitFor();
        await page.keyboard.press('Escape');
        await panel.waitFor({ state: 'hidden' });
        assert.equal(await cell(2, 4).getAttribute('aria-pressed'), 'true', 'closing panel preserves rug selection');
        await cell(2, 4).focus();
        await page.keyboard.press('Enter');
        await commit({ type: 'PLACE_RUG', payload: { rugC1: { r: 2, c: 5 }, rugC2: { r: 2, c: 4 } } });
        await page.locator('body').focus();
        await page.keyboard.press('Enter');
        assert.deepEqual(await actions(), [], 'other player turn does not submit');
        const pay = await interactive(true);
        await page.getByRole('button', { name: '支付 2', exact: true }).waitFor();
        await page.locator('body').focus();
        await page.keyboard.press('Enter');
        const paidState = await pay({ type: 'CONFIRM_PAYMENT' });
        await confirm.waitFor();
        assert.equal(paidState.players[0].dirhams, 28);

        await page.goto(`${base}/marrakech?locale=zh-CN`);
        await page.locator('.gm-rules').first().waitFor({ state: 'attached' });
        const rulesTab = page.getByRole('button', { name: '游戏规则', exact: true });
        if (await rulesTab.isVisible()) await rulesTab.click();
        await checkRules(page.locator('.gm-rules:visible'));
    }
    assert.deepEqual(errors, []);
    console.log('PASS: 30 Marrakech phase/role/viewport cases, both PDF readers, direction/dice/rug/payment keyboard payloads accepted by the engine. Frozen previews do not verify real Socket delivery.');
} finally {
    await browser.close();
}
