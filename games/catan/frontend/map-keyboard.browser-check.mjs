import assert from 'node:assert/strict';
import { chromium } from 'playwright';
import { fileURLToPath } from 'node:url';
import { mkdir } from 'node:fs/promises';
import { join } from 'node:path';
import { tmpdir } from 'node:os';

const base = process.env.CATAN_DEV_URL || 'http://localhost:5173';
const shared = '/@fs/' + fileURLToPath(new URL('../../../shared/', import.meta.url)).replaceAll('\\', '/');
const output = join(tmpdir(), 'catan-map-keyboard');
await mkdir(output, { recursive: true });
const browser = await chromium.launch({ channel: 'msedge', headless: true });
try {
    for (const [width, height] of [[320, 568], [568, 320], [1440, 900]]) {
        const page = await browser.newPage({ viewport: { width, height } });
        page.setDefaultTimeout(10000);
        const errors = [];
        page.on('pageerror', error => errors.push(error.message));
        await page.goto(`${base}/dev/catan/mid-game?locale=zh-CN&mode=view&seat=0`);
        await page.locator('.catan-map-svg').waitFor();
        await page.locator('summary[aria-label^="展开或收起开发场景控制"]').evaluate(node => { node.parentElement.style.display = 'none'; });
        await page.evaluate(async shared => {
            const { socket } = await import('/src/core/services/socket.js');
            const { CLIENT_EVENTS, SERVER_EVENTS } = await import(shared + 'events.js');
            const emit = socket.emit.bind(socket);
            window.mapBase = structuredClone(window.__dev.getState());
            window.mapActions = [];
            window.mapInject = state => window.__dev.inject(SERVER_EVENTS.GAME_STATE_UPDATED, state);
            window.mapReject = () => window.__dev.inject(SERVER_EVENTS.GAME_ERROR, 'INVALID_ROBBER_HEX');
            socket.emit = (event, ...args) => {
                if (event === CLIENT_EVENTS.GAME_ACTION) { window.mapActions.push(args[0]); return socket; }
                return emit(event, ...args);
            };
        }, shared);
        const targets = page.locator('[data-catan-map-target]');
        const entry = page.locator('[data-catan-map-target][tabindex="0"]');
        const prompt = page.locator('.catan-placement-prompt');
        const actions = () => page.evaluate(() => window.mapActions);
        const inject = async (changes = {}) => {
            await page.evaluate(changes => {
                const state = structuredClone(window.mapBase);
                Object.assign(state.players[0].resources, { WOOD: 20, BRICK: 20, SHEEP: 20, WHEAT: 20, ORE: 20 });
                Object.assign(state, changes);
                window.mapActions = [];
                window.mapInject(state);
            }, changes);
            await page.waitForFunction(phase => document.querySelector('[data-catan-map-phase]')?.dataset.catanMapPhase === phase, changes.phase || 'MAIN_PHASE');
            await prompt.waitFor({ state: 'hidden' });
        };
        const preview = async () => {
            await entry.focus(); await page.keyboard.press('Space'); await prompt.waitFor();
            assert.equal(await page.locator('[data-catan-map-target][aria-selected="true"]').count(), 1);
            assert.deepEqual(await actions(), []);
        };
        const confirm = async (type, key = 'Enter') => {
            if (key === 'Space') await page.keyboard.press('Tab');
            await page.keyboard.press(key);
            await page.waitForFunction(() => window.mapActions.length === 1);
            assert.equal((await actions())[0].type, type);
            await page.keyboard.press('Enter');
            assert.equal((await actions()).length, 1, 'only one submission while awaiting the server');
        };

        await inject({ phase: 'SETUP_ROUND_1', settlements: [], cities: [], roads: [], pendingSetupRoad: null });
        assert.equal(await entry.count(), 1, 'one map Tab entry');
        await entry.focus(); await page.keyboard.press('Shift+Tab'); await page.keyboard.press('Tab');
        assert.ok(await entry.evaluate(node => node === document.activeElement), 'Tab re-enters the map');
        await page.keyboard.press('Enter'); assert.deepEqual(await actions(), []);
        await preview();
        const selected = await page.locator('[aria-selected="true"][data-catan-map-target]').getAttribute('data-catan-map-target');
        const oldFocus = await entry.getAttribute('data-catan-map-target');
        await page.keyboard.press('ArrowRight');
        if (await entry.getAttribute('data-catan-map-target') === oldFocus) await page.keyboard.press('ArrowLeft');
        assert.notEqual(await entry.getAttribute('data-catan-map-target'), oldFocus, 'arrows move spatial focus');
        assert.equal(await page.locator('[aria-selected="true"][data-catan-map-target]').getAttribute('data-catan-map-target'), selected, 'arrows only move focus');
        await page.keyboard.press('Escape'); await prompt.waitFor({ state: 'hidden' });
        assert.ok(await targets.count() > 0, 'Escape cannot skip setup');
        await preview(); await page.keyboard.press('Tab');
        assert.equal(await page.evaluate(() => document.activeElement.textContent), '确认放置');
        await page.keyboard.press('Shift+Tab');
        await page.screenshot({ path: join(output, `setup-${width}.png`) });
        await confirm('PLACE_SETTLEMENT');
        const settlement = (await actions())[0].payload;
        await page.keyboard.press('Space'); assert.equal(await prompt.count(), 0);
        const color = await page.evaluate(() => window.mapBase.players[0].color);
        await inject({ phase: 'SETUP_ROUND_1', settlements: [{ ...settlement, color }], cities: [], roads: [], pendingSetupRoad: settlement });
        await preview(); await confirm('PLACE_ROAD');
        for (const roadsLeft of [2, 1]) {
            await inject({ phase: 'ROAD_BUILDING', pendingRoadBuilding: { roadsLeft } });
            await preview(); await page.keyboard.press('Escape');
            assert.ok(await targets.count() > 0, 'Escape cannot skip free roads');
            await preview(); await confirm('BUILD_ROAD');
            assert.equal((await actions())[0].payload.free, true);
        }
        for (const [key, kind, type] of [['1', 'road', 'BUILD_ROAD'], ['3', 'city', 'BUILD_CITY']]) {
            await inject(); await page.locator('.catan-canvas').focus(); await page.keyboard.press(key);
            await targets.first().waitFor(); assert.equal(await entry.getAttribute('data-kind'), kind);
            if (kind === 'road') {
                await entry.focus(); await entry.click(); await prompt.waitFor();
                assert.deepEqual(await actions(), [], 'pointer click only previews');
                await prompt.getByRole('button', { name: '取消', exact: true }).click();
                await prompt.waitFor({ state: 'hidden' });
            }
            await preview(); await confirm(type, kind === 'city' ? 'Space' : 'Enter');
        }
        const roads = await page.evaluate(color => [...window.mapBase.roads, { q: 0, r: -1, edge: 2, color }], color);
        await inject({ roads }); await page.locator('.catan-canvas').focus(); await page.keyboard.press('2');
        await targets.first().waitFor(); await preview(); await confirm('BUILD_SETTLEMENT');
        await inject({ phase: 'MOVE_ROBBER', pendingSteal: null }); await preview();
        assert.equal(await page.locator('[data-catan-robber-preview]').count(), 1);
        await page.keyboard.press('Escape'); assert.equal(await page.locator('[data-catan-robber-preview]').count(), 0);
        await preview();
        await page.evaluate(() => {
            const input = document.createElement('input'); input.id = 'map-typing-guard';
            document.querySelector('.catan-canvas').append(input); input.focus();
        });
        await page.keyboard.press('Enter'); await page.keyboard.press('Space'); assert.deepEqual(await actions(), []);
        await page.evaluate(() => document.querySelector('#map-typing-guard').remove());
        await entry.focus();
        for (const key of ['Enter', ' ', 'ArrowRight']) for (const flags of [{ repeat: true }, { isComposing: true }, { ctrlKey: true }]) {
            await entry.dispatchEvent('keydown', { key, ...flags });
        }
        assert.deepEqual(await actions(), []);
        await page.keyboard.press('o'); const dialog = page.locator('.game-members-dialog[open]'); await dialog.waitFor();
        await entry.dispatchEvent('keydown', { key: 'Enter' }); assert.deepEqual(await actions(), []);
        await page.keyboard.press('Escape'); await dialog.waitFor({ state: 'hidden' });
        assert.equal(await prompt.count(), 1, 'closing dialog retains map preview');
        await page.locator('.catan-canvas').focus(); await confirm('MOVE_ROBBER'); await page.evaluate(() => window.mapReject());
        await page.waitForFunction(() => document.querySelector('[data-catan-map-target]')?.getAttribute('aria-disabled') === 'false');
        if (width === 320) {
            await page.waitForTimeout(4200);
            assert.equal(await entry.getAttribute('aria-disabled'), 'false', 'auto-clearing an error must not re-lock a rejected submission');
        }
        await page.evaluate(() => { window.mapActions = []; }); await preview(); await confirm('MOVE_ROBBER');
        await inject({ phase: 'MOVE_ROBBER', pendingSteal: null }); await preview();
        await inject({ phase: 'MOVE_ROBBER', currentPlayerIndex: 1 }); assert.equal(await targets.count(), 0);
        await page.locator('.catan-canvas').focus(); await page.keyboard.press('Enter'); assert.deepEqual(await actions(), []);
        const id = await page.evaluate(() => window.mapBase.players[0].id);
        await inject({ phase: 'MOVE_ROBBER', pendingGoldChoices: { [id]: 1 } }); assert.equal(await targets.count(), 0);
        assert.deepEqual(errors, []);
        console.log(`PASS Catan map ${width}x${height}: setup, paid/free builds, robber, guards, stale preview, rejection`);
        await page.close();
    }
    const spectator = await browser.newPage({ viewport: { width: 320, height: 568 } });
    spectator.setDefaultTimeout(10000);
    await spectator.goto(`${base}/dev/catan/mid-game?locale=zh-CN&mode=view&seat=spectator`);
    await spectator.locator('.catan-map-svg').waitFor();
    await spectator.evaluate(async shared => {
        const { SERVER_EVENTS } = await import(shared + 'events.js');
        const state = structuredClone(window.__dev.getState()); state.phase = 'MOVE_ROBBER'; state.pendingSteal = null;
        window.__dev.inject(SERVER_EVENTS.GAME_STATE_UPDATED, state);
    }, shared);
    await spectator.waitForFunction(() => document.querySelector('[data-catan-map-phase]')?.dataset.catanMapPhase === 'MOVE_ROBBER');
    for (const key of ['1', ' ', 'Enter', 'ArrowRight', 'Escape']) await spectator.keyboard.press(key);
    assert.equal(await spectator.locator('[data-catan-map-target]').count(), 0, 'spectator has no actionable map targets');
    console.log('PASS spectator cannot select or confirm map targets');
    await spectator.close();
    const live = await browser.newPage({ viewport: { width: 1440, height: 900 } });
    live.setDefaultTimeout(10000);
    await live.addInitScript(async shared => {
        const { socket } = await import('/src/core/services/socket.js');
        const { SERVER_EVENTS } = await import(shared + 'events.js');
        const observe = state => { window.mapLiveState = state; };
        socket.on(SERVER_EVENTS.GAME_STATE_UPDATED, observe);
    }, shared);
    await live.goto(`${base}/dev/catan/mid-game?locale=zh-CN&mode=live&seat=0`); await live.locator('.catan-map-svg').waitFor();
    await live.waitForFunction(() => window.mapLiveState);
    const before = await live.evaluate(() => structuredClone(window.mapLiveState));
    await live.locator('.catan-canvas').focus(); await live.keyboard.press('1');
    await live.locator('[data-catan-map-target][tabindex="0"]').focus(); await live.keyboard.press('Space');
    assert.equal(await live.evaluate(() => window.mapLiveState.roads.length), before.roads.length);
    await live.keyboard.press('Enter');
    await live.waitForFunction(count => window.mapLiveState.roads.length === count + 1, before.roads.length);
    const after = await live.evaluate(() => window.mapLiveState);
    assert.equal(after.players[0].resources.WOOD, before.players[0].resources.WOOD - 1);
    assert.equal(after.players[0].resources.BRICK, before.players[0].resources.BRICK - 1);
    console.log('PASS live road: preview spends nothing; server builds and pays once');
    await live.close();
} finally { await browser.close(); }
