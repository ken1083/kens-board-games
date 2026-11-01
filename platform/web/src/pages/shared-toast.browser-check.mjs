import assert from 'node:assert/strict';
import { chromium } from 'playwright';

const baseUrl = process.env.SHARED_TOAST_DEV_URL || 'http://localhost:5175';
const browser = await chromium.launch({ channel: 'msedge', headless: true });
const page = await browser.newPage({ viewport: { width: 390, height: 844 } });
const errors = [];
page.on('pageerror', error => errors.push(error.message));

try {
    await page.goto(`${baseUrl}/dev-ui/shared/toasts`);
    const stack = page.getByRole('region', { name: '通知' });
    const cards = stack.locator('[data-toast-type]');
    const announcements = page.getByRole('log', { name: '通知播报' });
    assert.equal(await announcements.count(), 1, 'one announcement region exists before any toast');
    assert.equal(await announcements.getAttribute('aria-live'), 'polite');
    assert.equal(await announcements.getAttribute('aria-relevant'), 'additions');
    assert.equal(await announcements.getAttribute('aria-atomic'), 'false');
    const dismissAll = async () => {
        while (await cards.count()) await cards.first().getByRole('button').click();
    };

    await page.getByRole('button', { name: '连续显示三条普通提示' }).click();
    assert.equal(await cards.count(), 3, 'three rapid notifications remain visible');
    await cards.getByText('提示 A', { exact: true }).waitFor();
    await cards.getByText('提示 B', { exact: true }).waitFor();
    await cards.getByText('提示 C', { exact: true }).waitFor();
    await dismissAll();

    await page.getByRole('button', { name: '四条普通提示只留最新三条' }).click();
    assert.equal(await cards.count(), 3);
    await cards.getByText('提示 A', { exact: true }).waitFor({ state: 'detached' });
    await cards.getByText('提示 B', { exact: true }).waitFor();
    await cards.getByText('提示 C', { exact: true }).waitFor();
    await cards.getByText('提示 D', { exact: true }).waitFor();
    await dismissAll();

    await page.getByRole('button', { name: '不同类型也替换最旧提示' }).click();
    assert.equal(await cards.count(), 3);
    await cards.getByText('错误提示 A', { exact: true }).waitFor({ state: 'detached' });
    await cards.getByText('普通提示 B', { exact: true }).waitFor();
    await cards.getByText('普通提示 C', { exact: true }).waitFor();
    await cards.getByText('错误提示 D', { exact: true }).waitFor();
    await dismissAll();

    await page.getByRole('button', { name: '普通提示替换最旧错误' }).click();
    assert.equal(await cards.count(), 3);
    await cards.getByText('错误提示 A', { exact: true }).waitFor({ state: 'detached' });
    await cards.getByText('错误提示 B', { exact: true }).waitFor();
    await cards.getByText('错误提示 C', { exact: true }).waitFor();
    await cards.getByText('普通提示 D', { exact: true }).waitFor();
    await page.getByRole('button', { name: '新错误同样替换最旧提示' }).click();
    assert.equal(await cards.count(), 3);
    await cards.getByText('错误提示 B', { exact: true }).waitFor({ state: 'detached' });
    await cards.getByText('错误提示 C', { exact: true }).waitFor();
    await cards.getByText('普通提示 D', { exact: true }).waitFor();
    await cards.getByText('错误提示 E', { exact: true }).waitFor();
    await dismissAll();

    await page.getByRole('button', { name: '重复点击非法操作（合并并续时）' }).click();
    assert.equal(await cards.count(), 1, 'same error text does not create duplicate cards');
    await cards.getByText('操作被拒绝：当前不是你的回合。', { exact: true }).waitFor();
    await page.waitForTimeout(4100);
    await page.getByRole('button', { name: '重复点击非法操作（合并并续时）' }).click();
    await page.waitForTimeout(1100);
    assert.equal(await cards.count(), 1, 'repeating the same error renews the visible toast');
    await page.waitForTimeout(4100);
    assert.equal(await cards.count(), 0, 'the repeated error expires five seconds after the last click');

    await page.getByRole('button', { name: '两种不同原因的错误分别显示' }).click();
    assert.equal(await stack.locator('[data-toast-type="error"]').count(), 2, 'different errors of the same type remain separate');
    assert.equal(await stack.locator('[role="alert"], [role="status"]').count(), 0, 'visual cards do not create competing live regions');
    assert.deepEqual(await announcements.locator('p').allTextContents(), ['操作被拒绝：当前不是你的回合。', '无法出价：筹码总额不足。']);
    await cards.getByText('操作被拒绝：当前不是你的回合。', { exact: true }).waitFor();
    await cards.getByText('无法出价：筹码总额不足。', { exact: true }).waitFor();
    await dismissAll();

    await page.getByRole('button', { name: 'GameErrorBanner 浮动错误' }).click();
    await cards.getByText('游戏操作被拒绝，请检查当前状态。', { exact: true }).waitFor();
    assert.equal(await stack.locator('[data-toast-type="error"]').count(), 1, 'GameErrorBanner enters the shared error channel');
    await page.waitForTimeout(2100);
    await page.getByRole('button', { name: 'GameErrorBanner 浮动错误' }).click();
    await page.waitForTimeout(3100);
    assert.equal(await cards.count(), 1, 'repeated identical GameErrorBanner events renew the toast');
    await page.waitForTimeout(2100);
    assert.equal(await cards.count(), 0, 'the repeated GameErrorBanner event expires five seconds after the last event');

    await page.getByRole('button', { name: '检查两条通知各自倒计时' }).click();
    await cards.getByText('5 秒时到期', { exact: true }).waitFor();
    await cards.getByText('7 秒时到期', { exact: true }).waitFor();
    // The second notice appeared two seconds after the click, so another three
    // seconds reaches five seconds from the first notice's own start time.
    await page.waitForTimeout(3100);
    assert.equal(await cards.count(), 1, 'the first toast expires after five seconds');
    await cards.getByText('7 秒时到期', { exact: true }).waitFor();
    await page.waitForTimeout(2100);
    assert.equal(await cards.count(), 0, 'the later toast keeps its own deadline');

    await page.getByRole('button', { name: '创建房间成功' }).click();
    await cards.getByText('房间已创建', { exact: true }).waitFor();
    await page.waitForTimeout(4100);
    await page.getByRole('button', { name: '重复相同文案并续时' }).click();
    await page.waitForTimeout(1100);
    assert.equal(await cards.count(), 1, 'the old deadline cannot expire a refreshed duplicate');
    await page.waitForTimeout(4100);
    assert.equal(await cards.count(), 0, 'a duplicate expires five seconds after its latest occurrence');

    await page.setViewportSize({ width: 320, height: 568 });
    await page.getByRole('button', { name: '320px 长文与三条提示' }).click();
    assert.equal(await cards.count(), 3);
    const bounds = await stack.evaluate(element => {
        const box = element.getBoundingClientRect();
        const buttons = [...element.querySelectorAll('button')].map(button => {
            const rect = button.getBoundingClientRect();
            return { width: rect.width, height: rect.height };
        });
        return {
            left: box.left,
            right: box.right,
            width: box.width,
            buttons,
            scrollWidth: element.scrollWidth,
            clientWidth: element.clientWidth,
        };
    });
    assert.ok(bounds.left >= 0 && bounds.right <= 320, 'toast stack stays inside the 320px viewport');
    assert.ok(bounds.buttons.every(button => button.width >= 44 && button.height >= 44), 'close targets stay at least 44px');
    assert.ok(bounds.scrollWidth <= bounds.clientWidth + 1, 'long messages do not make the stack overflow horizontally');
    await dismissAll();
    assert.deepEqual(errors, [], 'the page has no uncaught errors');
    console.log('Shared toast browser checks passed: three-toast limit, type-neutral overflow, duplicate renewal, expiry, dismissal and 320px layout.');
} finally {
    await browser.close();
}
