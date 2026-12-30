import assert from 'node:assert/strict';
import { chromium } from 'playwright';

// Covers what unit tests cannot: effect re-runs, lost clicks and focus in the scenario dock.
const origin = process.env.DEV_SCENARIOS_URL || 'http://127.0.0.1:5191';
const browser = await chromium.launch({ channel: 'msedge', headless: true });
try {
  const page = await browser.newPage({ viewport: { width: 1280, height: 900 }, locale: 'en-US' });
  page.setDefaultTimeout(20000);
  const errors = [];
  page.on('pageerror', error => errors.push(error.message));
  const param = key => new URL(page.url()).searchParams.get(key);
  const until = (key, value) => page.waitForFunction(([key, value]) => new URLSearchParams(location.search).get(key) === value && window.__dev, [key, value]);
  const open = async path => {
    await page.goto(`${origin}/dev/${path}`);
    await page.waitForFunction(() => window.__dev);
    await page.locator('[aria-controls="dev-scenario-panel"]').click();
  };
  const seat = index => page.getByRole('group', { name: 'Perspective' }).getByRole('button').nth(index);
  const input = name => page.locator(`#dev-scenario-panel input[name="${name}"]`);
  const focused = () => page.evaluate(() => document.activeElement?.name || document.activeElement?.getAttribute('aria-label'));
  // Real mouse events: a held button leaves time for the page to reload under the pointer.
  const press = async (target, hold) => {
    const box = await target.boundingBox();
    await page.mouse.move(box.x + box.width / 2, box.y + box.height / 2);
    await page.mouse.down();
    await page.waitForTimeout(hold);
    await page.mouse.up();
  };
  const scene = 'no-thanks/replay-motion?mode=animate&seat=0';

  for (const speed of ['-5', 'abc', '', '0500', '1e3']) {
    await open(`${scene}&speed=${speed}`);
    assert.match(param('speed') ?? '900', /^[1-9]\d*$/, `speed=${speed} is corrected and the scenario loads`);
  }
  await open('no_thanks/replay-motion?mode=animate&frame=2');
  assert.deepEqual([new URL(page.url()).pathname, param('frame')], ['/dev/no-thanks/replay-motion', '2'], 'a legacy game id keeps the frame');

  for (const name of ['seed', 'speed']) for (const hold of [0, 60, 150]) {
    await open(`${scene}&frame=3`);
    await input(name).fill('55');
    await press(seat(1), hold);
    await until('seat', '1');
    assert.equal(param(name), '55', `${name} survives a click on another seat (held ${hold}ms)`);
    assert.equal(param('frame'), name === 'seed' ? null : '3', `frame after ${name}`);
  }
  await open(`${scene}&speed=5000`);
  await page.getByRole('button', { name: 'Play', exact: true }).click();
  await input('speed').fill('4000');
  await press(page.getByRole('button', { name: 'Pause', exact: true }), 0);
  await page.waitForTimeout(500);
  assert.equal(param('speed'), '4000', 'speed survives a click on Pause');

  await open(scene);
  await seat(1).focus();
  await page.keyboard.press('Enter');
  await until('seat', '1');
  assert.equal(await focused(), await seat(1).getAttribute('aria-label'), 'focus stays on the seat button');
  for (const name of ['speed', 'seed']) {
    await input(name).fill('0700');
    await page.keyboard.press('Enter');
    await until(name, '700');
    await page.waitForFunction(name => document.querySelector(`#dev-scenario-panel input[name="${name}"]`).value === '700', name);
    assert.equal(await focused(), name, `focus stays in ${name}`);
  }
  await page.goBack();
  await page.waitForFunction(() => window.__dev && document.querySelector('input[name="seed"]').value === '');

  // A click on the game closes the pop-up but still applies the number being typed.
  await open(scene);
  await input('speed').fill('3000');
  await page.mouse.click(900, 700);
  await until('speed', '3000');
  assert.equal(await page.locator('#dev-scenario-panel').count(), 0, 'a click outside closes the pop-up');

  const dockSizes = [[320, 568, 44], [390, 844, 44], [568, 320, 44], [844, 390, 44], [1024, 700, 32], [1280, 800, 32]];
  for (const [width, height, target] of dockSizes) {
    const small = await browser.newPage({ viewport: { width, height }, locale: 'en-US' });
    small.setDefaultTimeout(20000);
    small.on('pageerror', error => errors.push(error.message));
    await small.goto(`${origin}/dev/no-thanks/replay-motion?mode=view&seat=0&players=7`);
    await small.waitForFunction(() => window.__dev);
    const wrench = small.locator('[data-dev-dock] button').first();
    const size = `${width}x${height}`;
    if (width < 384) {
      assert.equal(await small.locator('[data-dev-dock] button').count(), 1, `${size} starts as only the wrench`);
      await wrench.click();
    }
    // Every box stays on screen, no control is cut off sideways and each is large enough to press.
    const check = async state => assert.deepEqual(await small.evaluate(target => {
      const dock = document.querySelector('[data-dev-dock]');
      return [...dock.children].flatMap(box => {
        const rect = box.getBoundingClientRect();
        const inside = rect.left >= 0 && rect.top >= 0 && rect.right <= innerWidth && rect.bottom <= innerHeight && box.scrollWidth <= box.clientWidth + 1;
        const tiny = [...box.querySelectorAll('button, a, input')].filter(node => { const r = node.getBoundingClientRect(); return r.width < target || r.height < target; });
        return [...(inside ? [] : [box.id || 'bar']), ...tiny.map(node => node.getAttribute('aria-label') ?? node.name ?? node.textContent)];
      });
    }, target), [], `${size} ${state}`);
    await check('bar');
    if (target === 44) {
      const seatButton = small.locator('[aria-controls="dev-scenario-seats"]');
      await seatButton.click();
      await check('seats');
      await small.getByRole('button', { name: 'Spectator', exact: true }).click();
      await small.waitForFunction(() => new URLSearchParams(location.search).get('seat') === 'spectator');
      assert.equal(await seatButton.evaluate(node => node === document.activeElement), true, `${size}: focus returns to the seat button`);
      assert.equal(await small.locator('#dev-scenario-seats').count(), 0, `${size}: choosing a seat closes the list`);
    }
    for (const corner of ['top right', 'bottom left', 'bottom right', 'top left']) {
      await wrench.click(); // one row -> full
      await small.getByRole('button', { name: `Dock ${corner}`, exact: true }).click();
      await check(corner);
      await small.keyboard.press('Escape');
      assert.equal(await small.locator('#dev-scenario-panel').count(), 0, `${size}: Escape closes the pop-up`);
      assert.equal(await wrench.evaluate(node => node === document.activeElement), true, `${size}: focus returns to the wrench`);
    }
    const shown = async () => [await small.locator('[data-dev-dock] button').count() > 1, await small.locator('#dev-scenario-panel').count() === 1];
    for (const next of [[true, true], [false, false], [true, false], [true, true], [false, false]]) {
      await wrench.click();
      assert.deepEqual(await shown(), next, `${size}: the wrench cycles one row, full, minimised`);
    }
    await small.reload();
    await small.waitForFunction(() => window.__dev);
    assert.equal(await small.locator('[data-dev-dock] button').count(), 1, `${size}: stays collapsed after a reload`);
    await small.close();
  }
  assert.deepEqual(errors, []);
  console.log('dock passed: speed correction, legacy redirect, paired changes, focus, Back and six screen sizes.');
} finally { await browser.close(); }
