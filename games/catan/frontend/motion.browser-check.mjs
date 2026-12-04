// Real Board, frozen dev scenario, and browser media-query emulation.
import assert from 'node:assert/strict';
import { chromium } from 'playwright';
import { fileURLToPath } from 'node:url';

const browser = await chromium.launch({ channel: 'msedge', headless: true });
const results = [], errors = [];
try {
    const page = await browser.newPage({ viewport: { width: 1440, height: 1000 }, reducedMotion: 'no-preference' });
    page.on('pageerror', error => errors.push(error.message));
    await page.goto(`${process.env.CATAN_DEV_URL || 'http://localhost:5173'}/dev/catan/asset-gallery?locale=zh-CN&mode=view&seat=0`);
    await page.locator('.catan-canvas').waitFor();
    await page.evaluate(async shared => {
        const { SERVER_EVENTS } = await import(shared + 'events.js');
        const { CLIENT_EVENTS } = await import(shared + 'events.js');
        const { socket } = await import('/src/core/services/socket.js');
        window.motionBase = structuredClone(window.__dev.getState());
        window.motionInject = state => window.__dev.inject(SERVER_EVENTS.GAME_STATE_UPDATED, state);
        window.motionActions = [];
        const emit = socket.emit.bind(socket);
        socket.emit = (event, ...args) => {
            if (event === CLIENT_EVENTS.GAME_ACTION) { window.motionActions.push(args[0]); return socket; }
            return emit(event, ...args);
        };
    }, '/@fs/' + fileURLToPath(new URL('../../../shared/', import.meta.url)).replaceAll('\\', '/'));
    await page.locator('summary[aria-label^="展开或收起开发场景控制"]').evaluate(el => { el.parentElement.style.display = 'none'; });
    const settle = () => page.evaluate(() => new Promise(resolve => requestAnimationFrame(() => requestAnimationFrame(resolve))));
    async function check(name, run) {
        try { await run(); results.push({ name, status: 'PASS' }); }
        catch (error) { results.push({ name, status: 'FAIL', message: error.message }); }
    }
    async function production(seq) {
        await page.evaluate(seq => {
            const state = structuredClone(window.motionBase);
            state.diceRoll = { seq, d1: 3, d2: 4, total: 7 };
            const hex = state.map.find(h => h.terrain !== 'FOG');
            state.lastProduction = { seq, distributions: [{ playerId: state.players[0].id, q: hex.q, r: hex.r, resource: 'WOOD', count: 1 }] };
            window.motionInject(state);
        }, seq);
        await settle();
    }
    const dice = page.locator('.catan-dice-button>div');
    const flying = page.locator('.catan-canvas [style*="will-change: transform, opacity"]');
    await page.getByRole('button', { name: '道路', exact: true }).click();
    await check('normal mode retains SVG build hints and animation', async () => {
        assert.ok(await page.locator('.catan-map-svg animate[attributeName="opacity"]').count() > 0);
    });
    await page.emulateMedia({ reducedMotion: 'reduce' }); await settle();
    await check('runtime preference change removes SMIL without removing build targets', async () => {
        assert.equal(await page.locator('.catan-map-svg animate, .catan-map-svg animateTransform').count(), 0);
        assert.ok(await page.locator('.catan-map-svg g[style*="cursor: pointer"] rect[fill="transparent"]').count() > 0);
    });
    await check('current-turn highlight is static under reduced motion', async () => {
        assert.equal(await page.locator('.catan-player-card[data-current-turn="true"]').evaluate(el => getComputedStyle(el).animationName), 'none');
    });
    await production(901);
    await check('reduced-motion dice show authoritative faces without shaking', async () => {
        await page.waitForTimeout(180);
        assert.ok(await dice.evaluateAll(nodes => nodes.length === 2 && nodes.every(el => getComputedStyle(el).transform === 'none')));
        assert.deepEqual(await dice.locator('svg').evaluateAll(nodes => nodes.map(el => el.querySelectorAll('circle').length)), [3, 4]);
    });
    await check('reduced-motion production creates no flying sprites', async () => {
        await page.waitForTimeout(650);
        assert.equal(await flying.count(), 0);
    });
    await page.emulateMedia({ reducedMotion: 'no-preference' }); await settle();
    await check('re-enabling motion does not replay an old production', async () => {
        await page.waitForTimeout(750);
        assert.equal(await flying.count(), 0);
        assert.ok(await page.locator('.catan-map-svg animate').count() > 0);
    });
    await production(902);
    await check('normal mode retains dice shaking and resource flight', async () => {
        await page.waitForTimeout(150);
        assert.ok(await dice.evaluateAll(nodes => nodes.some(el => getComputedStyle(el).transform !== 'none')));
        await flying.first().waitFor({ state: 'visible', timeout: 1500 });
    });
    await page.emulateMedia({ reducedMotion: 'reduce' }); await settle();
    await check('enabling reduced motion cancels an active flight and dice shake', async () => {
        assert.equal(await flying.count(), 0);
        assert.ok(await dice.evaluateAll(nodes => nodes.every(el => getComputedStyle(el).transform === 'none')));
    });
    await page.emulateMedia({ reducedMotion: 'no-preference' }); await settle();
    await production(903);
    await page.emulateMedia({ reducedMotion: 'reduce' }); await settle();
    await check('enabling reduced motion cancels a queued flight before it starts', async () => {
        await page.waitForTimeout(900);
        assert.equal(await flying.count(), 0);
    });
    await page.evaluate(() => {
        const state = structuredClone(window.motionBase);
        state.map[0].terrain = 'FOG'; window.motionInject(state);
    }); await settle();
    await check('fog retains its static masking without SVG animation', async () => {
        assert.equal(await page.locator('.catan-map-svg animate, .catan-map-svg animateTransform').count(), 0);
        assert.ok(await page.locator('[clip-path="url(#fog-union-clip)"] rect[filter="url(#fog-fx)"]').isVisible());
    });
    await check('reduced motion keeps static hints across small and large viewports', async () => {
        for (const [width, height] of [[320, 480], [568, 320], [768, 1024], [1024, 600], [1440, 900], [1440, 1920]]) {
            await page.setViewportSize({ width, height }); await settle();
            assert.equal(await page.locator('.catan-map-svg animate, .catan-map-svg animateTransform').count(), 0);
            assert.equal(await page.locator('.catan-player-card[data-current-turn="true"]').evaluate(el => getComputedStyle(el).animationName), 'none');
            assert.ok(await page.locator('[clip-path="url(#fog-union-clip)"] rect').isVisible());
        }
    });
    await page.evaluate(() => {
        const state = structuredClone(window.motionBase); state.phase = 'MOVE_ROBBER'; window.motionInject(state);
    }); await settle();
    await check('robber handle remains visible but does not pulse', async () => {
        assert.equal(await page.locator('.catan-robber-handle-frame').evaluate(el => getComputedStyle(el).animationName), 'none');
        assert.ok(await page.locator('.catan-robber-handle-hit').isVisible());
    });
    await check('motion preference changes never dispatch a game action', async () => {
        assert.deepEqual(await page.evaluate(() => window.motionActions), []);
    });
    await page.reload(); await page.locator('.catan-canvas').waitFor(); await settle();
    await check('a fresh page respects an already-enabled reduced-motion preference', async () => {
        assert.equal(await page.locator('.catan-map-svg animate, .catan-map-svg animateTransform').count(), 0);
        assert.equal(await page.locator('.catan-player-card[data-current-turn="true"]').evaluate(el => getComputedStyle(el).animationName), 'none');
    });
    assert.deepEqual(errors, []);
    console.log(JSON.stringify(results, null, 2));
    assert.equal(results.filter(result => result.status === 'FAIL').length, 0);
} finally { await browser.close(); }
