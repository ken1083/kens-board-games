// Real Board and server in the existing mid-game live room, with asset-gallery seeded for legal builds.
import assert from 'node:assert/strict';
import { chromium } from 'playwright';
import { fileURLToPath } from 'node:url';

const base = process.env.CATAN_DEV_URL || 'http://localhost:5173';
const root = '/@fs/' + fileURLToPath(new URL('../../../', import.meta.url)).replaceAll('\\', '/');
const browser = await chromium.launch({ channel: 'msedge', headless: true });
const results = [];
try {
    for (const viewport of [{ width: 1440, height: 900 }, { width: 320, height: 568 }]) {
        const page = await browser.newPage({ viewport });
        const errors = [];
        page.on('pageerror', error => errors.push(error.message));
        page.on('console', message => { if (message.type() === 'error') errors.push(message.text()); });
        try {
            await page.addInitScript(async root => {
                const { socket } = await import('/src/core/services/socket.js');
                const { CLIENT_EVENTS, SERVER_EVENTS } = await import(root + 'shared/events.js');
                window.shortcutActions = [];
                socket.on(SERVER_EVENTS.GAME_STATE_UPDATED, state => { window.shortcutState = state; });
                const emit = socket.emit.bind(socket);
                socket.emit = (event, ...args) => {
                    if (event === CLIENT_EVENTS.GAME_ACTION) window.shortcutActions.push(args[0]);
                    return emit(event, ...args);
                };
            }, root);
            await page.goto(base + '/dev/catan/mid-game?locale=zh-CN&mode=live&seat=0');
            await page.waitForFunction(() => window.shortcutState?.phase === 'MAIN_PHASE');
            await page.evaluate(async root => {
                const { socket } = await import('/src/core/services/socket.js');
                const { CLIENT_EVENTS } = await import(root + 'shared/events.js');
                const { scenarios } = await import(root + 'games/catan/frontend/devScenarios.js');
                const live = window.shortcutState;
                const seeded = scenarios.find(s => s.id === 'asset-gallery').seed.state({ ids: live.players.map(p => p.id) });
                for (const resource of Object.keys(seeded.players[0].resources)) {
                    seeded.bank[resource] -= 6 - seeded.players[0].resources[resource];
                    seeded.players[0].resources[resource] = 6;
                }
                seeded.devDeck = ['KNIGHT', 'KNIGHT'];
                socket.emit(CLIENT_EVENTS.DEV_SEED_STATE, { roomId: live.roomId, gameType: 'catan', gameState: seeded });
            }, root);
            await page.waitForFunction(() => window.shortcutState?.players[0].resources.ORE === 6);
            await page.locator('.catan-canvas').waitFor();
            const initial = await page.evaluate(() => structuredClone(window.shortcutState));
            const actions = () => page.evaluate(() => window.shortcutActions);
            const ghosts = page.locator('[data-catan-map-target]');
            await page.evaluate(() => {
                document.activeElement?.blur();
                const input = document.createElement('input'); input.id = 'shortcut-input';
                document.body.append(input); input.focus();
            });
            for (const key of ['1', '2', '3', 'd', 't']) await page.keyboard.press(key);
            assert.deepEqual(await actions(), []);
            assert.equal(await ghosts.count(), 0);
            await page.evaluate(() => document.getElementById('shortcut-input').remove());
            // Held D buys once; Shift+D buys the second card, then the empty deck blocks D.
            await page.keyboard.down('d'); await page.keyboard.down('d'); await page.keyboard.up('d');
            await page.waitForFunction(n => window.shortcutState.players[0].devCards.length === n, initial.players[0].devCards.length + 1);
            assert.equal((await actions()).length, 1);
            assert.deepEqual(await page.evaluate(() => window.shortcutState.players[0].resources),
                { WOOD: 6, BRICK: 6, SHEEP: 5, WHEAT: 5, ORE: 5 });
            await page.keyboard.press('Shift+d');
            await page.waitForFunction(() => window.shortcutState.devDeckRemaining === 0);
            await page.waitForFunction(() => document.querySelector('[data-action="dev"]').getAttribute('aria-disabled') === 'true');
            await page.keyboard.press('d');
            assert.equal((await actions()).length, 2);
            assert.ok((await actions()).every(action => action.type === 'BUY_DEV_CARD'));
            await page.keyboard.press('t');
            await page.locator('.catan-trade-modal').waitFor();
            for (const key of ['1', '2', '3', 'd', 't']) await page.keyboard.press(key);
            assert.equal((await actions()).length, 2);
            assert.equal(await ghosts.count(), 0);
            await page.keyboard.press('Escape');
            await page.locator('.catan-trade-modal').waitFor({ state: 'hidden' });
            await page.keyboard.press('Shift+t');
            await page.locator('.catan-trade-modal').waitFor();
            await page.keyboard.press('Escape');
            await page.locator('.catan-trade-modal').waitFor({ state: 'hidden' });
            const expectedResources = { WOOD: 6, BRICK: 6, SHEEP: 4, WHEAT: 4, ORE: 4 };
            for (const [key, kind, type, costs] of [
                ['1', 'road', 'BUILD_ROAD', { WOOD: 1, BRICK: 1 }],
                ['2', 'settlement', 'BUILD_SETTLEMENT', { WOOD: 1, BRICK: 1, SHEEP: 1, WHEAT: 1 }],
                ['3', 'city', 'BUILD_CITY', { WHEAT: 2, ORE: 3 }],
            ]) {
                const face = page.locator(`[data-action="${kind}"] .catan-action-face`);
                await page.keyboard.press(key);
                await page.waitForFunction(kind => document.querySelector(`[data-action="${kind}"] .catan-action-face`).style.borderWidth === '2px', kind);
                await ghosts.first().waitFor();
                const before = (await actions()).length;
                assert.deepEqual(await page.evaluate(() => window.shortcutState.players[0].resources), expectedResources);
                await page.keyboard.press(key);
                await page.waitForFunction(kind => document.querySelector(`[data-action="${kind}"] .catan-action-face`).style.borderWidth !== '2px', kind);
                assert.equal((await actions()).length, before);
                await page.keyboard.press(key); await ghosts.first().waitFor();
                await ghosts.first().click();
                assert.equal((await actions()).length, before, 'preview does not submit or spend');
                await page.locator('.catan-placement-prompt').getByRole('button', { name: '确认放置', exact: true }).click();
                for (const [resource, count] of Object.entries(costs)) expectedResources[resource] -= count;
                await page.waitForFunction(resources => JSON.stringify(window.shortcutState.players[0].resources) === JSON.stringify(resources), expectedResources);
                assert.equal((await actions()).at(-1).type, type);
                assert.equal(await face.evaluate(el => el.style.borderWidth), '1.5px');
            }
            assert.deepEqual(errors, []);
            results.push({ viewport, status: 'PASS', checks: '1/2/3 select/cancel/build, D/Shift+D/held/empty-deck, T/Shift+T, typing and modal guards, authoritative costs' });
        } finally { await page.close(); }
    }
    console.log(JSON.stringify(results, null, 2));
} finally { await browser.close(); }
