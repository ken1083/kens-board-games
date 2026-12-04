// Run against the Catan dev server: node games/catan/frontend/robber.browser-check.mjs
import assert from 'node:assert/strict';
import { fileURLToPath } from 'node:url';
import { chromium } from 'playwright';

const baseUrl = process.env.CATAN_DEV_URL || 'http://localhost:5173';
const frontendPath = `/@fs/${fileURLToPath(new URL('./', import.meta.url)).replaceAll('\\', '/')}`;
const browser = await chromium.launch({ channel: 'msedge', headless: true });

async function touchDrag(session, from, to, fingers = 1) {
    const pointsAt = (x, y) => Array.from({ length: fingers }, (_, index) => ({ x: x + index * 30, y, radiusX: 4, radiusY: 4, force: 1, id: index + 1 }));
    await session.send('Input.dispatchTouchEvent', {
        type: 'touchStart', touchPoints: pointsAt(from.x, from.y),
    });
    for (let step = 1; step <= 8; step++) {
        const progress = step / 8;
        await session.send('Input.dispatchTouchEvent', {
            type: 'touchMove',
            touchPoints: pointsAt(
                from.x + (to.x - from.x) * progress,
                from.y + (to.y - from.y) * progress,
            ),
        });
    }
    await session.send('Input.dispatchTouchEvent', { type: 'touchEnd', touchPoints: [] });
}

try {
    const page = await browser.newPage({
        viewport: { width: 320, height: 568 },
        isMobile: true,
        hasTouch: true,
    });
    const errors = [];
    page.on('pageerror', error => errors.push(error.message));
    await page.goto(`${baseUrl}/dev/catan/panel-workbench?locale=zh-CN&mode=live&seat=0&speed=6000`);

    const discard = page.locator('dialog.catan-modal-overlay > div').first();
    await discard.waitFor({ state: 'visible' });
    const cards = discard.getByRole('button', { name: /^添加.+到选择弃牌$/ });
    for (let i = 0; i < 5; i++) {
        const enabled = await cards.evaluateAll(buttons => buttons.findIndex(button => !button.disabled));
        assert.ok(enabled >= 0, 'an available card remains to discard');
        await cards.nth(enabled).click();
    }
    await discard.getByRole('button', { name: '弃牌', exact: true }).click();
    await page.locator('[data-catan-robber-reminder]:visible').first().waitFor({ state: 'visible' });
    await page.locator('summary[aria-label^="展开或收起开发场景控制"]').evaluate(el => { el.parentElement.style.display = 'none'; });

    for (const viewport of [
        { width: 320, height: 568 },
        { width: 568, height: 320 },
        { width: 667, height: 540 },
        { width: 360, height: 500 },
        { width: 768, height: 1024 },
        { width: 1024, height: 600 },
        { width: 1280, height: 720 },
        { width: 1440, height: 900 },
        { width: 1280, height: 1400 },
    ]) {
        await page.setViewportSize(viewport);
        await page.waitForTimeout(450);
        const { expected, handle } = await page.evaluate(() => {
            const robber = document.querySelector('[data-catan-robber]');
            const frame = document.querySelector('.catan-robber-handle-frame');
            const svg = frame.ownerSVGElement;
            const point = svg.createSVGPoint();
            const { e: x, f: y } = robber.getScreenCTM();
            const expected = { x, y };
            point.x = frame.x.baseVal.value + frame.width.baseVal.value / 2;
            point.y = frame.y.baseVal.value + frame.height.baseVal.value / 2;
            const screen = point.matrixTransform(svg.getScreenCTM());
            return { expected, handle: { x: screen.x, y: screen.y } };
        });
        assert.ok(
            Math.hypot(handle.x - expected.x, handle.y - expected.y) < 10,
            `robber handle follows the map at ${viewport.width}x${viewport.height} (${handle.x},${handle.y} vs ${expected.x},${expected.y})`,
        );
        const hitTargetWorks = await page.evaluate(() => {
            const frame = document.querySelector('.catan-robber-handle-frame');
            const rect = frame.getBoundingClientRect();
            const hit = document.elementFromPoint(rect.x + rect.width / 2 + 20, rect.y + rect.height / 2);
            return hit?.classList.contains('catan-robber-handle-hit');
        });
        assert.ok(hitTargetWorks, `robber touch target reaches 20px beyond its center at ${viewport.width}x${viewport.height}`);
        const reminder = page.locator('[data-catan-robber-reminder]:visible');
        assert.equal(await reminder.count(), 1, `one visible robber reminder at ${viewport.width}x${viewport.height}`);
        assert.equal(await reminder.textContent(), '拖动强盗到新的位置');
        assert.ok(await reminder.evaluate(el => el.classList.contains('catan-player-status')
            && Boolean(el.closest('.catan-player-slot')?.querySelector('[data-current-turn="true"]'))),
        `robber reminder belongs to the current player's status at ${viewport.width}x${viewport.height}`);
    }
    await page.waitForTimeout(450);
    const settledHitTarget = await page.evaluate(() => {
        const frame = document.querySelector('.catan-robber-handle-frame').getBoundingClientRect();
        const target = document.querySelector('.catan-robber-handle-hit').getBoundingClientRect();
        return {
            dx: target.x + target.width / 2 - frame.x - frame.width / 2,
            dy: target.y + target.height / 2 - frame.y - frame.height / 2,
        };
    });
    assert.ok(
        Math.abs(settledHitTarget.dx) < 1 && Math.abs(settledHitTarget.dy) < 1,
        `touch target follows the frame through the resize transition (${JSON.stringify(settledHitTarget)})`,
    );
    await page.setViewportSize({ width: 320, height: 568 });

    const session = await page.context().newCDPSession(page);
    const slot = await page.locator('.catan-board-slot').evaluate(el => {
        const { x, y, width, height } = el.getBoundingClientRect();
        return { x, y, width, height };
    });
    const panStart = { x: slot.x + 16, y: slot.y + 40 };
    const panEnd = { x: panStart.x + 24, y: panStart.y + 18 };
    const transformBeforePan = await page.locator('.catan-map-layer').evaluate(el => el.style.transform);
    await touchDrag(session, panStart, panEnd);
    await page.waitForTimeout(100);
    const transformAfterPan = await page.locator('.catan-map-layer').evaluate(el => el.style.transform);
    assert.notEqual(transformAfterPan, transformBeforePan, 'one finger outside the robber handle pans the board');

    const drag = await page.locator('.catan-robber-handle-hit').evaluate(el => {
        const rect = el.getBoundingClientRect();
        return { x: rect.x + rect.width / 2, y: rect.y + rect.height / 2 };
    });
    const destination = await page.evaluate(async path => {
        const { hexToPx } = await import(path + 'components/theme.js');
        const svg = document.querySelector('.catan-map-svg');
        const { x, y } = hexToPx(-1, 1);
        const point = svg.createSVGPoint();
        point.x = x;
        point.y = y;
        const screen = point.matrixTransform(svg.getScreenCTM());
        return { x: screen.x, y: screen.y };
    }, frontendPath);
    const transformBeforeRobberDrag = await page.locator('.catan-map-layer').evaluate(el => el.style.transform);
    await touchDrag(session, drag, destination);
    await page.locator('[data-catan-robber-preview]').waitFor({ state: 'visible', timeout: 5000 });
    await page.getByRole('button', { name: '确认放置' }).waitFor({ state: 'visible', timeout: 5000 });
    assert.equal(
        await page.locator('.catan-map-layer').evaluate(el => el.style.transform),
        transformBeforeRobberDrag,
        'dragging the robber does not pan the board',
    );

    for (const viewport of [{ width: 1024, height: 600 }, { width: 320, height: 568 }]) {
        await page.setViewportSize(viewport);
        await page.waitForTimeout(100);
        const expected = await page.evaluate(async path => {
            const { hexToPx } = await import(path + 'components/theme.js');
            const svg = document.querySelector('.catan-map-svg');
            const { x, y } = hexToPx(-1, 1);
            const point = svg.createSVGPoint();
            point.x = x;
            point.y = y;
            const screen = point.matrixTransform(svg.getScreenCTM());
            return { x: screen.x, y: screen.y };
        }, frontendPath);
        const preview = await page.locator('[data-catan-robber-preview]').evaluate(el => {
            const rect = el.getBoundingClientRect();
            return { x: rect.x + rect.width / 2, y: rect.y + rect.height / 2 };
        });
        assert.ok(Math.abs(preview.x - expected.x) < 8, 'pending robber preview follows the destination after resize');
        const controls = await page.getByRole('button', { name: '确认放置' }).evaluate(el => {
            const rect = el.parentElement.getBoundingClientRect();
            return { x: rect.x + rect.width / 2, top: rect.top };
        });
        assert.ok(Math.abs(controls.x - expected.x) < 12, 'pending controls follow the destination after resize');
        assert.ok(controls.top > expected.y + 14, 'pending controls remain below the robber');
    }

    await page.getByRole('button', { name: '确认放置' }).click();
    const picker = page.locator('.catan-steal-modal');
    await picker.waitFor({ state: 'visible' });
    assert.equal(await picker.locator('.catan-steal-target').count(), 2);
    await picker.locator('.catan-steal-target').first().click();
    await picker.waitFor({ state: 'hidden' });
    assert.deepEqual(errors, [], 'live touch drag browser errors');
    await page.close();
} finally {
    await browser.close();
}
