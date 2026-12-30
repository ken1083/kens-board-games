import assert from 'node:assert/strict';
import { chromium } from 'playwright';
import { join } from 'node:path';
import { tmpdir } from 'node:os';
import engine from '../backend/engine.js';
import { CLIENT_EVENTS, SERVER_EVENTS } from '../../../shared/events.js';
import { scenarios } from './devScenarios.js';

const base = process.env.TREASURE_HUNT_DEV_URL || 'http://127.0.0.1:5191';
const browser = await chromium.launch({ channel: 'msedge', headless: true });
const page = await browser.newPage();
const errors = [];
page.on('pageerror', error => errors.push(error.message));
const cell = (r, c) => page.locator(`[data-treasure-cell][data-r="${r}"][data-c="${c}"]`);
const confirm = page.locator('[data-treasure-confirm]');
const panel = page.locator('.game-members-dialog');

async function load(scenario, seat = '0') {
    await page.goto(`${base}/dev/treasure-hunt/${scenario}?mode=view&seat=${seat}&locale=zh-CN`);
    await page.locator('.th-board').waitFor();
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
async function recordActions() {
    await page.evaluate(async eventName => {
        const { socket } = await import('/src/core/services/socket.js');
        const emit = socket.emit;
        window.__treasureActions = [];
        socket.emit = function (event, payload, ...rest) {
            if (event === eventName) window.__treasureActions.push(structuredClone(payload));
            return emit.call(this, event, payload, ...rest);
        };
    }, CLIENT_EVENTS.GAME_ACTION);
}
async function actions() {
    return page.evaluate(() => window.__treasureActions.splice(0));
}
async function interactive(scenario) {
    await load(scenario);
    const players = (await page.evaluate(() => window.__dev.getState())).players;
    const viewerId = players[0].id;
    const state = engine.initializeGame(players.map(player => ({ playerId: player.id, name: player.name })));
    const { actions: replay } = scenarios.find(item => item.id === scenario).seed.replay;
    for (const action of typeof replay === 'function' ? replay({ seats: players }) : replay) {
        assert.equal(engine.processAction(state, players[action.seat].id, { type: action.type, payload: action.payload || {} }).success, true);
    }
    await recordActions();
    return async expected => {
        assert.deepEqual(await actions(), [expected], 'keyboard sends the expected frontend payload');
        assert.equal(engine.processAction(state, viewerId, expected).success, true, 'the real engine accepts it');
        await page.evaluate(({ event, state }) => window.__dev.inject(event, state), {
            event: SERVER_EVENTS.GAME_STATE_UPDATED, state: engine.getStateForPlayer(state, viewerId),
        });
    };
}

try {
    for (const [width, height] of [[300, 650], [568, 320], [1440, 900]]) {
        await page.setViewportSize({ width, height });
        for (const scenario of ['opening', 'partial-setup', 'playing', 'moving', 'game-over']) {
            for (const seat of ['0', 'spectator']) {
                await load(scenario, seat);
                if (scenario === 'game-over') {
                    await page.getByRole('button', { name: '关闭排行榜', exact: true }).click();
                }
                await page.locator('body').click({ position: { x: 1, y: 1 } });
                await page.keyboard.press('o');
                await panel.waitFor();
                await panel.getByRole('tab', { name: '房间设置', exact: true }).click();
                await panel.locator('summary').click();
                assert.match(await panel.innerText(), /支持 2–3 位玩家/);
                await panel.getByRole('tab', { name: '快捷键', exact: true }).click();
                assert.equal(await panel.locator('.game-keybindings-row').count(), 10);
                assert.ok(await panel.locator('.game-members-panel').evaluate(node => node.scrollWidth <= node.clientWidth + 1));
                if (scenario === 'playing' && seat === '0') await page.screenshot({ path: join(tmpdir(), `treasure-hunt-keys-${width}.png`) });
                await page.keyboard.press('Escape');
                const reader = await openRules();
                assert.equal(await reader.locator('.rr-section').count(), 6);
                assert.equal(await reader.locator('.rr-note').count(), 3);
                assert.ok(await reader.locator('.rr-example').count() >= 3);
                const preparationExamples = reader.locator('.rr-section').nth(1).locator('.rr-example');
                assert.equal(await preparationExamples.count(), 1, 'the submitted preparation example renders');
                assert.match(await preparationExamples.nth(0).innerText(), /Alice 替 Bob 选点/);
                assert.match(await preparationExamples.nth(0).innerText(), /只有 Alice 能看到 H/);
                assert.ok(await reader.locator('strong').filter({ hasText: '藏宝点' }).count());
                assert.ok(await reader.evaluate(node => node.scrollWidth <= node.clientWidth + 1));
                if (scenario === 'opening' && seat === '0') await page.screenshot({ path: join(tmpdir(), `treasure-hunt-rules-${width}.png`) });
            }
        }
        const setup = await interactive('opening');
        await cell(1, 1).focus();
        await page.keyboard.press('ArrowRight');
        assert.equal(await cell(1, 5).evaluate(node => node === document.activeElement), true);
        assert.deepEqual(await actions(), [], 'focus movement does not select');
        await page.keyboard.press('Enter');
        await setup({ payload: { r: 1, c: 5 } });
        await confirm.waitFor();
        await page.keyboard.press('Enter');
        await setup({ type: 'CONFIRM_SETUP_SELECTION', payload: {} });
        await cell(1, 9).focus();
        await page.keyboard.press('Space');
        await setup({ payload: { r: 1, c: 9 } });
        await confirm.waitFor();
        await page.keyboard.press('Escape');
        await setup({ type: 'CANCEL_SETUP_SELECTION', payload: {} });
        await confirm.waitFor({ state: 'detached' });
        const play = await interactive('playing');
        await cell(5, 5).focus();
        await page.keyboard.press('Enter');
        await confirm.waitFor();
        assert.deepEqual(await actions(), [], 'first Enter selects without confirming');
        await page.keyboard.press('o');
        await panel.waitFor();
        await page.keyboard.press('Escape');
        await panel.waitFor({ state: 'hidden' });
        assert.equal(await cell(5, 5).getAttribute('aria-pressed'), 'true', 'closing a panel preserves the board selection');
        await cell(5, 5).focus();
        await page.keyboard.press('Control+Enter');
        assert.deepEqual(await actions(), [], 'modified Enter does not submit');
        await page.keyboard.press('Enter');
        await play({ type: 'PLACE_X', payload: { r: 5, c: 5 } });
        await cell(2, 4).focus();
        await page.keyboard.press('Space');
        await confirm.waitFor();
        await page.keyboard.press('Escape');
        await confirm.waitFor({ state: 'detached' });
        assert.deepEqual(await actions(), [], 'play cancellation is local');
        await cell(2, 4).focus();
        await page.keyboard.press('Enter');
        await confirm.waitFor();
        await page.keyboard.press('Enter');
        await play({ type: 'MOVE', payload: { r: 2, c: 4 } });
        await confirm.waitFor({ state: 'detached' });
        await page.keyboard.press('Enter');
        assert.deepEqual(await actions(), [], 'Enter does not act on the other player turn');

        await load('game-over');
        const rankingState = await page.evaluate(() => window.__dev.getState());
        // Inject a public terminal view to isolate the leaderboard's path calculation.
        rankingState.board = engine.initializeGame(rankingState.players.map(player => ({ playerId: player.id, name: player.name }))).board;
        for (let r = 2; r <= 7; r++) rankingState.board[r][4] = 'x';
        Object.assign(rankingState.players[0], { currentPos: { r: 1, c: 1 }, targetPos: { r: 1, c: 9 } });
        Object.assign(rankingState.players[1], { currentPos: { r: 1, c: 9 }, targetPos: { r: 9, c: 9 } });
        assert.equal(engine.getShortestPathLength(rankingState.board, rankingState.players[0].currentPos, rankingState.players[0].targetPos), 15);
        await page.evaluate(({ event, state }) => window.__dev.inject(event, state), {
            event: SERVER_EVENTS.GAME_STATE_UPDATED, state: rankingState,
        });
        const ranking = page.getByRole('dialog', { name: '🏆 寻宝排行榜' });
        await ranking.getByRole('row').filter({ hasText: rankingState.players[0].name }).getByRole('cell', { name: '15 步', exact: true }).waitFor();
        assert.equal(await ranking.locator('tbody tr').first().getByRole('cell').nth(1).innerText(), '8 步');
    }
    for (const [width, height] of [[300, 650], [568, 320], [1440, 900]]) {
        await page.setViewportSize({ width, height });
        await page.goto(`${base}/treasure-hunt?locale=zh-CN`);
        const rulesTab = page.getByRole('button', { name: '游戏规则', exact: true });
        await page.getByRole('heading', { name: '寻宝之战' }).first().waitFor();
        if (await rulesTab.isVisible()) await rulesTab.click();
        const reader = page.locator('.gm-rules:visible');
        await reader.getByRole('heading', { name: '替下一位玩家选两个点' }).waitFor();
        assert.ok(await reader.locator('.rr-example').count() >= 3, 'GameMenu uses the same examples');
        const examples = reader.locator('.rr-section').nth(1).locator('.rr-example');
        assert.equal(await examples.count(), 1, 'GameMenu renders the preparation example');
        await examples.nth(0).scrollIntoViewIfNeeded();
        assert.ok(await page.evaluate(() => document.documentElement.scrollWidth <= window.innerWidth + 1), 'submitted examples do not overflow the menu');
        await page.screenshot({ path: join(tmpdir(), `treasure-hunt-submitted-examples-${width}.png`) });
    }
    assert.deepEqual(errors, []);
    console.log('PASS: 30 scenario/viewport/role cases, keyboard payloads accepted by the real replay engine, leaderboard grid bounds, and GameMenu rules. Frozen previews do not verify real Socket delivery.');
} finally {
    await browser.close();
}
