import assert from 'node:assert/strict';
import { chromium } from 'playwright';
import { fileURLToPath } from 'node:url';

const origin = process.env.DEV_SCENARIOS_URL || 'http://127.0.0.1:5191';
const games = (process.env.ROSTER_GAMES || 'treasure-hunt,marrakech,battle-line,catan,no-thanks,high-society,for-sale').split(',');
const shared = '/@fs/' + fileURLToPath(new URL('../../../../../shared/', import.meta.url)).replaceAll('\\', '/');
const browser = await chromium.launch({ channel: 'msedge', headless: true });
try {
  const page = await browser.newPage({ viewport: { width: 1280, height: 900 } });
  const errors = [];
  page.setDefaultTimeout(15000);
  page.on('pageerror', error => errors.push(error.message));
  await page.goto(`${origin}/dev`);
  const scenes = await page.evaluate(async games => {
    const { listScenarios, getScenarioModes } = await import('/src/lib/dev/devRegistry.js');
    return listScenarios().filter(sc => games.includes(sc.gameId)).map(sc => ({
      game: sc.gameId, id: sc.id, modes: getScenarioModes(sc),
      min: sc.playerCount?.min ?? sc.seats.length,
      max: sc.playerCount?.max ?? sc.seats.length,
      initial: sc.playerCount?.default ?? sc.seats.length,
      reason: sc.playerCount?.reason,
    }));
  }, games);
  assert.ok(scenes.length, 'registered scenarios discovered');
  let cases = 0;
  const openControls = async () => {
    const summary = page.locator('summary[aria-label^="展开或收起开发场景控制"]');
    if (!await summary.evaluate(node => node.parentElement.open)) await summary.click();
  };
  const visit = async (scene, query, count) => {
    await page.goto(`${origin}/dev/${scene.game}/${scene.id}?${new URLSearchParams(query)}`);
    await page.waitForFunction(count => Object.keys(window.__dev?.getState()?.players ?? {}).length === count, count);
    const mount = { 'for-sale': '.fs-shell', 'no-thanks': '.nt-shell' }[scene.game] ?? `[data-chrome="${scene.game}"]`;
    await page.locator(mount).first().waitFor();
    if (await page.locator('dialog[open]').count()) await page.keyboard.press('Escape');
    await openControls();
    assert.equal(await page.getByLabel('Player count', { exact: true }).inputValue(), String(count));
    assert.equal(await page.getByLabel('Player count', { exact: true }).isDisabled(), scene.min === scene.max);
    if (scene.reason) assert.ok((await page.locator('#dev-player-count-reason').innerText()).length > 0);
    const ids = await page.evaluate(() => Object.values(window.__dev.getState().players).map(p => p.id));
    assert.equal(new Set(ids).size, count);
    assert.ok(ids.every(id => typeof id === 'string' && id.length > 0));
    const maximum = await page.getByLabel('Spectator count', { exact: true }).locator('option').last().getAttribute('value');
    assert.equal(Number(maximum), 20 - count);
    cases++;
  };
  for (const scene of scenes) {
    await visit(scene, { mode: 'view', seat: '0' }, scene.initial);
    if (scene.min === scene.max) assert.ok(scene.reason, `${scene.game}/${scene.id}: fixed count explained`);
    for (const count of new Set([scene.min, scene.max])) {
      if (count !== scene.initial) await visit(scene, { mode: 'view', seat: '0', players: String(count) }, count);
      if (scene.modes.includes('animate')) {
        await visit(scene, { mode: 'animate', seat: '0', players: String(count), speed: '0' }, count);
        await page.waitForFunction(() => window.__dev.index === window.__dev.frames.length - 1);
      }
    }
  }
  for (const scene of scenes.filter(sc => (sc.game === 'catan' && sc.id === 'roll-production')
    || (sc.game === 'for-sale' && ['opening-bid', 'full-hand', 'manual-pass', 'resolution-motion'].includes(sc.id)))) {
    const counts = scene.game === 'catan' ? [2, 3] : [3, 6];
    for (const count of counts) for (const seed of [1, 8]) {
      await visit(scene, { mode: 'view', seat: '0', players: String(count), seed: String(seed) }, count);
    }
  }
  for (const game of games) {
    const scene = scenes.find(sc => sc.game === game && sc.min < sc.max) ?? scenes.find(sc => sc.game === game);
    assert.ok(scene, `${game}: registered scene available`);
    await visit(scene, { mode: 'view', seat: 'spectator', players: '999', observers: '0' }, scene.max);
    assert.equal(await page.getByLabel('Spectator count', { exact: true }).inputValue(), '1');
    assert.equal(await page.getByLabel('Perspective seat', { exact: true }).inputValue(), 'spectator');
    await visit(scene, { mode: 'view', seat: '0', players: String(scene.min), observers: '999' }, scene.min);
    assert.equal(await page.getByLabel('Spectator count', { exact: true }).inputValue(), String(20 - scene.min));
    if (scene.min < scene.max) await page.getByLabel('Player count', { exact: true }).selectOption(String(scene.max));
    await page.waitForFunction(count => Object.keys(window.__dev?.getState()?.players ?? {}).length === count, scene.max);
    await page.reload();
    await page.waitForFunction(count => Object.keys(window.__dev?.getState()?.players ?? {}).length === count, scene.max);
    await openControls();
    assert.equal(await page.getByLabel('Player count', { exact: true }).inputValue(), String(scene.max));
  }
  await page.goto(`${origin}/dev`);
  for (const summary of await page.locator('details > summary').all()) {
    if (!await summary.evaluate(node => node.parentElement.open)) await summary.click();
  }
  for (const game of games) {
    const scene = scenes.find(sc => sc.game === game && sc.min < sc.max) ?? scenes.find(sc => sc.game === game);
    const badge = scene.min === scene.max ? `${scene.min} seats` : `${scene.min}–${scene.max} seats · default ${scene.initial}`;
    await page.getByText(badge, { exact: true }).first().waitFor();
  }
  const explained = scenes.find(scene => scene.reason);
  if (explained) {
    for (const viewport of [{ width: 320, height: 568 }, { width: 568, height: 320 }]) {
      await page.setViewportSize(viewport);
      await visit(explained, { mode: 'view', players: String(explained.initial) }, explained.initial);
      const summary = page.locator('summary[aria-label^="展开或收起开发场景控制"]');
      const bounds = await summary.evaluate(node => {
        const panel = node.parentElement;
        const rect = panel.getBoundingClientRect();
        return { left: rect.left, right: rect.right, top: rect.top,
          fits: panel.scrollWidth <= panel.clientWidth + 1 };
      });
      assert.ok(bounds.left >= 0 && bounds.right <= viewport.width && bounds.top >= 0 && bounds.fits,
        'expanded roster controls fit narrow and short viewports');
      await page.getByRole('button', { name: 'Restart', exact: true }).scrollIntoViewIfNeeded();
      assert.equal(await page.getByRole('button', { name: 'Restart', exact: true }).isVisible(), true);
    }
  }
  let liveCases = 0;
  for (const game of games) {
    const scene = scenes.find(sc => sc.game === game && sc.id === (game === 'catan' ? 'roll-production' : game === 'for-sale' ? 'opening-bid' : '') && sc.modes.includes('live'))
      ?? scenes.find(sc => sc.game === game && sc.min < sc.max && sc.modes.includes('live'));
    if (!scene) continue;
    for (const count of new Set([scene.min, scene.max])) {
      const live = await browser.newPage({ viewport: { width: 1280, height: 900 } });
      live.setDefaultTimeout(15000);
      live.on('pageerror', error => errors.push(error.message));
      await live.addInitScript(async shared => {
        const { socket } = await import('/src/core/services/socket.js');
        const { SERVER_EVENTS } = await import(shared + 'events.js');
        socket.on(SERVER_EVENTS.GAME_STATE_UPDATED, state => { window.rosterLiveState = state; });
        socket.on(SERVER_EVENTS.ROOM_UPDATED, room => { window.rosterLiveRoom = room; });
      }, shared);
      await live.goto(`${origin}/dev/${game}/${scene.id}?mode=live&players=${count}&observers=2&speed=60000&seed=1`);
      await live.waitForFunction(count => Object.keys(window.rosterLiveState?.players ?? {}).length === count, count);
      await live.waitForFunction(count => window.rosterLiveRoom?.players?.length === count + 2, count);
      const mount = { 'for-sale': '.fs-shell', 'no-thanks': '.nt-shell' }[game] ?? `[data-chrome="${game}"]`;
      await live.locator(mount).first().waitFor();
      const members = await live.evaluate(() => window.rosterLiveRoom.players);
      assert.equal(members.filter(member => member.seated).length, count);
      assert.equal(members.filter(member => !member.seated).length, 2);
      assert.equal(new Set(members.map(member => member.playerId)).size, count + 2);
      liveCases++;
      await live.goto(`${origin}/dev`);
      await live.close();
    }
  }
  assert.deepEqual(errors, [], 'no browser errors');
  console.log(`${scenes.length} scenarios / ${cases} roster visits / ${liveCases} Live rooms passed; counts, defaults, reasons, spectator bounds, Animate and reload verified.`);
} finally { await browser.close(); }
