// Existing mid-game live room, with controlled Road Building / low-stock fixtures.
import assert from 'node:assert/strict';
import { chromium } from 'playwright';
import { fileURLToPath } from 'node:url';

const base = process.env.CATAN_DEV_URL || 'http://localhost:5173';
const root = '/@fs/' + fileURLToPath(new URL('../../../', import.meta.url)).replaceAll('\\', '/');
const browser = await chromium.launch({ channel: 'msedge', headless: true });
const results = [];
try {
    for (const viewport of [{ width: 1440, height: 900 }, { width: 320, height: 568 }]) {
        for (const stock of [13, 1]) {
            const page = await browser.newPage({ viewport });
            const errors = [];
            page.on('pageerror', error => errors.push(error.message));
            page.on('console', message => { if (message.type() === 'error') errors.push(message.text()); });
            try {
                await page.addInitScript(async root => {
                    const { socket } = await import('/src/core/services/socket.js');
                    const { CLIENT_EVENTS, SERVER_EVENTS } = await import(root + 'shared/events.js');
                    window.roadActions = []; window.roadErrors = [];
                    socket.on(SERVER_EVENTS.GAME_STATE_UPDATED, state => { window.roadState = state; });
                    socket.on(SERVER_EVENTS.GAME_ERROR, error => window.roadErrors.push(error));
                    const emit = socket.emit.bind(socket);
                    socket.emit = (event, ...args) => {
                        if (event === CLIENT_EVENTS.GAME_ACTION) window.roadActions.push(args[0]);
                        return emit(event, ...args);
                    };
                }, root);
                await page.goto(base + '/dev/catan/mid-game?locale=zh-CN&mode=live&seat=0');
                await page.waitForFunction(() => window.roadState?.phase === 'MAIN_PHASE');
                await page.evaluate(async ({ root, stock }) => {
                    const { socket } = await import('/src/core/services/socket.js');
                    const { CLIENT_EVENTS } = await import(root + 'shared/events.js');
                    const { scenarios } = await import(root + 'games/catan/frontend/devScenarios.js');
                    const live = window.roadState;
                    const seeded = scenarios.find(s => s.id === 'mid-game').seed.state({ ids: live.players.map(p => p.id) });
                    seeded.players[0].devCards = [{ type: 'ROAD_BUILDING', boughtThisTurn: false }];
                    seeded.players[0].piecesLeft.ROAD = stock;
                    socket.emit(CLIENT_EVENTS.DEV_SEED_STATE, { roomId: live.roomId, gameType: 'catan', gameState: seeded });
                }, { root, stock });
                await page.waitForFunction(stock => window.roadState?.players[0].piecesLeft.ROAD === stock
                    && window.roadState.players[0].devCards[0]?.type === 'ROAD_BUILDING', stock);
                const before = await page.evaluate(() => structuredClone(window.roadState));
                const ghosts = page.locator('[data-catan-map-target]');
                await page.getByRole('button', { name: '道路', exact: true }).click();
                await ghosts.first().waitFor();
                const summary = page.locator('[data-dev-summary]:visible');
                if (await summary.count()) await summary.click();
                await page.locator('.catan-owned-dev-card[data-dev-type="ROAD_BUILDING"]:visible').click();
                await page.waitForFunction(() => window.roadState.phase === 'ROAD_BUILDING');
                const played = await page.evaluate(() => window.roadState);
                assert.equal(played.players[0].devCards.length, 0);
                assert.ok(played.players[0].playedDevCards.includes('ROAD_BUILDING'));
                const count = Math.min(2, stock);
                for (let i = 0; i < count; i++) {
                    await ghosts.first().click();
                    assert.equal(await page.evaluate(() => window.roadState.roads.length), before.roads.length + i);
                    await page.locator('.catan-placement-prompt').getByRole('button', { name: '确认放置', exact: true }).click();
                    await page.waitForFunction(n => window.roadState.roads.length === n, before.roads.length + i + 1);
                    assert.deepEqual((await page.evaluate(() => window.roadState.players[0].resources)), before.players[0].resources);
                }
                await page.waitForFunction(() => window.roadState.phase === 'MAIN_PHASE');
                await page.waitForFunction(() => !document.querySelector('[data-catan-map-target]'));
                const actions = await page.evaluate(() => window.roadActions.filter(a => a.type === 'BUILD_ROAD'));
                assert.equal(actions.length, count);
                assert.ok(actions.every(a => a.payload.free === true));
                assert.deepEqual(await page.evaluate(() => window.roadState.bank), before.bank);
                if (stock > 1) {
                    // A delayed free click on another still-legal edge must reject, never charge.
                    await page.evaluate(async root => {
                        const { socket } = await import('/src/core/services/socket.js');
                        const { CLIENT_EVENTS } = await import(root + 'shared/events.js');
                        const { allLandEdges } = await import(root + 'games/catan/shared/hexGeometry.js');
                        const { canPlaceRoad } = await import(root + 'games/catan/shared/placementRules.js');
                        const state = window.roadState;
                        const edge = allLandEdges(state.map).find(e => canPlaceRoad(state, state.players[0].color, e.q, e.r, e.edge));
                        window.lateRoad = { q: edge.q, r: edge.r, edge: edge.edge };
                        socket.emit(CLIENT_EVENTS.GAME_ACTION, { type: 'BUILD_ROAD', payload: { ...window.lateRoad, free: true } });
                    }, root);
                    await page.waitForFunction(() => window.roadErrors.length > 0);
                    assert.deepEqual(await page.evaluate(() => window.roadState.players[0].resources), before.players[0].resources);
                    // Explicitly choosing a normal road still pays its normal cost.
                    await page.getByRole('button', { name: '道路', exact: true }).click();
                    await ghosts.first().click();
                    await page.locator('.catan-placement-prompt').getByRole('button', { name: '确认放置', exact: true }).click();
                    await page.waitForFunction(n => window.roadState.roads.length === n, before.roads.length + count + 1);
                    const paid = await page.evaluate(() => window.roadState.players[0].resources);
                    assert.equal(paid.WOOD, before.players[0].resources.WOOD - 1);
                    assert.equal(paid.BRICK, before.players[0].resources.BRICK - 1);
                }
                assert.deepEqual(errors, []);
                results.push({ viewport, stock, status: 'PASS' });
            } finally { await page.close(); }
        }
    }
    console.log(JSON.stringify(results, null, 2));
} finally { await browser.close(); }
