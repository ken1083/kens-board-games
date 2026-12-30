// Run with a dev server: node games/catan/frontend/modal.browser-check.mjs
import assert from 'node:assert/strict';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { fileURLToPath } from 'node:url';
import { chromium } from 'playwright';

const baseUrl = process.env.CATAN_DEV_URL || 'http://localhost:5173';
const frontendPath = `/@fs/${fileURLToPath(new URL('./', import.meta.url)).replaceAll('\\', '/')}`;
const endGameOnly = process.env.CATAN_ENDGAME_ONLY === '1';
const browser = await chromium.launch({ channel: 'msedge', headless: true });

try {
    if (!endGameOnly) for (const [scenario, width, height] of [
        ['discard', 280, 480],
        ['discard', 320, 568],
        ['discard', 390, 844],
        ['discard', 568, 320],
        ['discard', 768, 1024],
        ['discard', 1280, 720],
        ['end-game', 320, 568],
    ]) {
        const page = await browser.newPage({ viewport: { width, height } });
        const errors = [];
        page.on('pageerror', error => errors.push(error.message));
        page.on('console', message => {
            if (message.type() === 'error') errors.push(message.text());
        });
        await page.goto(`${baseUrl}/dev/catan/${scenario}?locale=zh-CN&mode=view&seat=0`);
        const modal = page.locator('dialog.catan-modal-overlay > div').first();
        await modal.waitFor({ state: 'visible' });
        const withinViewport = async () => modal.evaluate(el => {
            const rect = el.getBoundingClientRect();
            return rect.left >= 7 && rect.top >= 7
                && rect.right <= innerWidth - 7 && rect.bottom <= innerHeight - 7;
        });
        assert.ok(await withinViewport(), `${scenario} modal must fit ${width}×${height}`);
        if (scenario === 'discard') {
            const cards = modal.getByRole('button', { name: /^添加.+到要弃的牌$/ });
            const submit = modal.getByRole('button', { name: '弃牌', exact: true });
            assert.equal(await submit.isDisabled(), true, 'cannot discard before selecting enough');
            for (let i = 0; i < 5; i++) {
                const enabled = await cards.evaluateAll(buttons => buttons.findIndex(button => !button.disabled));
                await cards.nth(enabled).click();
            }
            assert.equal(await submit.isEnabled(), true, 'five cards unlock submission');
            assert.ok(await cards.evaluateAll(buttons => buttons.every(button => button.disabled)), 'cannot select beyond the required total');
            await modal.getByRole('button', { name: /^从要弃的牌移除/ }).first().click();
            assert.equal(await submit.isDisabled(), true, 'removing one card requires another selection');
            const enabled = await cards.evaluateAll(buttons => buttons.findIndex(button => !button.disabled));
            await cards.nth(enabled).click();
            assert.ok(await modal.evaluate(el => el.scrollWidth <= el.clientWidth + 1 && el.scrollHeight <= el.clientHeight + 1), 'filled discard panel needs no internal scrolling');
            assert.ok(await modal.locator('button').evaluateAll(buttons => buttons.every(button => {
                const r = button.getBoundingClientRect();
                return r.width >= 44 && r.height >= 44;
            })), 'all discard buttons retain 44px targets');
        }
        if (width === 1280) {
            assert.ok(await modal.evaluate(el => el.getBoundingClientRect().width >= 440), 'desktop modal keeps its original minimum width');
        }
        if (width === 320) {
            const screenshot = join(tmpdir(), `catan-${scenario}-modal-${width}x${height}.png`);
            await page.screenshot({ path: screenshot });
            console.log(screenshot);
        }

        if (scenario === 'discard' && width === 320) {
            const handle = await page.locator('[title="拖动以移动面板"]').first().boundingBox();
            await page.mouse.move(handle.x + handle.width / 2, handle.y + handle.height / 2);
            await page.mouse.down();
            await page.mouse.move(width * 2, height * 2, { steps: 4 });
            await page.mouse.up();
            assert.ok(await withinViewport(), 'dragging must keep the modal in the viewport');
            await page.setViewportSize({ width: 568, height: 320 });
            await page.evaluate(() => new Promise(resolve => requestAnimationFrame(() => requestAnimationFrame(resolve))));
            assert.ok(await withinViewport(), 'resizing must recenter a dragged modal');
        }
        assert.deepEqual(errors, [], `${scenario} browser errors`);
        await page.close();
    }

    for (const [width, height] of [[280, 480], [320, 568], [390, 844], [430, 900], [480, 900], [568, 320], [700, 900], [768, 1024], [1024, 900], [1280, 720]]) {
        const page = await browser.newPage({ viewport: { width, height } });
        const errors = [];
        page.on('pageerror', error => errors.push(error.message));
        page.on('console', message => {
            if (message.type() === 'error') errors.push(message.text());
        });
        await page.goto(`${baseUrl}/dev/catan/end-game?locale=zh-CN&mode=view&seat=0`);
        const modal = page.locator('.catan-endgame-modal');
        await modal.waitFor({ state: 'visible' });
        assert.ok(await modal.evaluate(el => {
            const box = el.getBoundingClientRect();
            return box.left >= 7 && box.top >= 7 && box.right <= innerWidth - 7 && box.bottom <= innerHeight - 7;
        }), `end-game modal fits ${width}×${height}`);
        assert.ok(await modal.evaluate(el => {
            const padding = parseFloat(getComputedStyle(el).paddingTop);
            return padding >= 12 && padding <= 20;
        }), `end-game padding stays compact at ${width}px`);
        if (width === 320 && height === 568) {
            const screenshot = join(tmpdir(), 'catan-endgame-overview-320x568.png');
            await page.screenshot({ path: screenshot });
            console.log(screenshot);
        }

        const stablePanel = await modal.boundingBox();
        for (const [label, tableCount] of [['总览', 2], ['经济', 3], ['冲突', 2]]) {
            await modal.getByRole('button', { name: label, exact: true }).click();
            const box = await modal.boundingBox();
            assert.ok(Math.abs(box.width - stablePanel.width) < 1 && Math.abs(box.height - stablePanel.height) < 1
                && Math.abs(box.y - stablePanel.y) < 1, `${label} keeps the same panel size and position at ${width}×${height}`);
            const content = modal.locator('.catan-endgame-content');
            const tables = content.locator('.catan-endgame-table-frame');
            if (width === 320 && label === '经济') {
                const screenshot = join(tmpdir(), 'catan-endgame-economy-320x568.png');
                await page.screenshot({ path: screenshot });
                console.log(screenshot);
            }
            assert.equal(await tables.count(), tableCount, `${label} renders every stats table in its own horizontal scroller`);
            assert.ok(await content.evaluate(el => el.scrollWidth <= el.clientWidth + 1), `${label} does not widen the vertical content scroller`);
            const contentScroll = await content.evaluate(el => {
                const maxScroll = el.scrollHeight - el.clientHeight;
                el.scrollTop = maxScroll;
                const canScroll = maxScroll <= 0 || el.scrollTop > 0;
                el.scrollTop = 0;
                return { canScroll, overflowY: getComputedStyle(el).overflowY };
            });
            assert.ok(contentScroll.canScroll && contentScroll.overflowY === 'auto', `${label} content uses vertical scrolling when it overflows`);
            const layout = await tables.evaluateAll(wrappers => wrappers.map(wrapper => {
                const table = wrapper.querySelector('table');
                const scroller = wrapper.querySelector('.catan-endgame-table-scroll');
                const firstCell = table.querySelector('th');
                const hints = wrapper.querySelector('.catan-endgame-scroll-hints');
                const firstLeft = firstCell.getBoundingClientRect().left;
                scroller.scrollLeft = scroller.scrollWidth;
                const canScroll = scroller.scrollWidth > scroller.clientWidth && scroller.scrollLeft > 0;
                const playerStaysVisible = Math.abs(firstCell.getBoundingClientRect().left - firstLeft) < 1;
                scroller.scrollLeft = 0;
                const longName = [...scroller.querySelectorAll('.catan-endgame-player-name')]
                    .find(name => name.textContent.trim() === 'W'.repeat(15));
                if (longName) longName.scrollLeft = longName.scrollWidth;
                const longNameScrolls = !!longName && longName.scrollWidth > longName.clientWidth && longName.scrollLeft > 0;
                if (longName) longName.scrollLeft = 0;
                return {
                    tableWidth: table.getBoundingClientRect().width,
                    playerStaysVisible,
                    dataColumnWidth: table.querySelector('th:nth-child(2)').getBoundingClientRect().width,
                    hintsAboveTable: hints.getBoundingClientRect().bottom <= table.getBoundingClientRect().top,
                    firstColumnWidth: firstCell.getBoundingClientRect().width,
                    playerNameWidth: longName?.clientWidth || 0,
                    canScroll,
                    hiddenLeft: wrapper.dataset.scrollLeft === 'true',
                    hiddenRight: wrapper.dataset.scrollRight === 'true',
                    leftHint: getComputedStyle(hints, '::before').opacity === '1',
                    rightHint: getComputedStyle(hints, '::after').opacity === '1',
                    longNameScrolls,
                    color: getComputedStyle(scroller).scrollbarColor,
                    width: getComputedStyle(scroller).scrollbarWidth,
                };
            }));
            const playerColumn = width >= 700 ? 150 : 120;   // wider screens give long names more room
            assert.ok(layout.every(table => Math.abs(table.firstColumnWidth - playerColumn) < 1 && table.playerStaysVisible), `${label} player columns are ${playerColumn}px and remain pinned`);
            assert.ok(layout.every(table => table.playerNameWidth >= playerColumn - 37 && table.playerNameWidth <= playerColumn - 36), `${label} names get ${playerColumn - 36}px of readable space`);
            assert.ok(layout.every(table => table.dataColumnWidth >= 47.9 && table.dataColumnWidth <= 72.1
                && Math.abs(table.dataColumnWidth - layout[0].dataColumnWidth) < 1), `${label} data columns share a compact width`);
            assert.ok(layout.every(table => table.hintsAboveTable), `${label} hints sit in the heading, clear of data`);
            if (label === '冲突') {
                assert.ok(await tables.first().evaluate(frame => {
                    const cells = frame.querySelectorAll('thead th');
                    const center = el => { const box = el.getBoundingClientRect(); return box.left + box.width / 2; };
                    const expected = center(cells[3]) + cells[3].getBoundingClientRect().width;
                    return Math.abs(center(cells[4].firstElementChild) - expected) < 1
                        && [...frame.querySelectorAll('tbody td[colspan] > div > span:first-child')]
                            .every(count => Math.abs(center(count) - expected) < 1);
                }), 'blocked-production header and counts align to the first underlying column, not the merged midpoint');
            }
            const contentWidth = await content.evaluate(el => el.clientWidth);
            // Economy's 9 columns need 552px; a 568px landscape phone has 521px, so only that tab scrolls there.
            if (width >= 568 && !(label === '经济' && width < 600)) {
                assert.ok(contentWidth <= playerColumn + 433 && Math.abs(Math.max(...layout.map(t => t.tableWidth)) - contentWidth) <= 1,
                    `${label} widest table fits the compact panel without wasted space`);
            }
            if (label === '总览') {
                const chartWidth = await content.locator('.catan-endgame-dice-histogram').evaluate(el => el.getBoundingClientRect().width);
                assert.ok(layout.every(t => Math.abs(Math.min(t.tableWidth, contentWidth) - chartWidth) <= 1),
                    'overview chart and visible tables share the same width');
            }
            assert.ok(layout.every(table => table.width === 'thin' && table.color !== 'auto'), `${label} table scrollbar uses the Catan theme`);
            assert.ok(layout.every(table => table.longNameScrolls), `${label} W15 player names scroll inside their cells`);
            assert.ok(layout.every(table => table.hiddenLeft === false && table.hiddenRight === table.canScroll
                && table.leftHint === table.hiddenLeft && table.rightHint === table.hiddenRight),
                `${label} only shows arrows toward hidden table content at ${width}px`);
            if (label === '经济' && width === 320) {
                assert.ok(!layout[2].canScroll && Math.abs(layout[2].tableWidth - 264) < 1, '320px trade table fits without horizontal scrolling');
            }
            if (width <= 390) {
                const firstFrame = await tables.first().elementHandle();
                const firstScroller = tables.first().locator('.catan-endgame-table-scroll');
                const hintsVisible = frame => frame.evaluate(el => [
                    getComputedStyle(el.querySelector('.catan-endgame-scroll-hints'), '::before').opacity === '1',
                    getComputedStyle(el.querySelector('.catan-endgame-scroll-hints'), '::after').opacity === '1',
                ]);
                await firstScroller.evaluate(el => { el.scrollLeft = (el.scrollWidth - el.clientWidth) / 2; });
                await page.waitForFunction(el => el.dataset.scrollLeft === 'true' && el.dataset.scrollRight === 'true', firstFrame);
                assert.deepEqual(await hintsVisible(firstFrame), [true, true], `${label} shows both hints in the middle`);
                await firstScroller.evaluate(el => { el.scrollLeft = el.scrollWidth; });
                await page.waitForFunction(el => el.dataset.scrollLeft === 'true' && el.dataset.scrollRight === 'false', firstFrame);
                assert.deepEqual(await hintsVisible(firstFrame), [true, false], `${label} shows only the left hint at the end`);
                await firstScroller.evaluate(el => { el.scrollLeft = 0; });
                await page.waitForFunction(el => el.dataset.scrollLeft === 'false' && el.dataset.scrollRight === 'true', firstFrame);
                assert.deepEqual(await hintsVisible(firstFrame), [false, true], `${label} shows only the right hint at the start`);
            }
            if (label === '经济') {
                assert.deepEqual(await tables.evaluateAll(wrappers => wrappers.map(wrapper => {
                    const table = wrapper.querySelector('table');
                    return {
                        firstDataLabel: table.querySelector('thead th:nth-child(2) [title]')?.getAttribute('title'),
                        hasLeadingBlank: !!table.querySelector('thead th[aria-hidden="true"]'),
                    };
                })), [
                    { firstDataLabel: '骰子产出', hasLeadingBlank: false },
                    { firstDataLabel: '道路', hasLeadingBlank: false },
                    { firstDataLabel: '与玩家交易次数', hasLeadingBlank: false },
                ], 'economy tables align their first data column immediately after player names');
            }
            const names = content.locator('.catan-endgame-player-name');
            assert.ok(await names.count() >= tableCount * 4, `${label} has a single-line scroll region for every table player`);
            assert.ok(await names.evaluateAll(elements => elements.every(name => {
                const style = getComputedStyle(name);
                return style.whiteSpace === 'nowrap' && style.overflowX === 'auto';
            })), `${label} long player names stay single-line and scroll within their column`);
            assert.ok(await content.evaluate(el => getComputedStyle(el).scrollbarWidth === 'thin'
                && getComputedStyle(el).scrollbarColor !== 'auto'), `${label} vertical scrollbar uses the Catan theme`);
        }
        const winnerName = await modal.locator('.catan-endgame-player-name').first().evaluate(name => {
            const original = name.textContent;
            name.textContent = 'W'.repeat(15);
            name.scrollLeft = name.scrollWidth;
            const fits = name.scrollWidth <= name.clientWidth;
            const canScroll = !fits && name.scrollLeft > 0;
            const labelRight = name.nextElementSibling.getBoundingClientRect().right;
            const closeLeft = name.closest('.catan-endgame-modal').querySelector('button[aria-label]').getBoundingClientRect().left;
            const themed = getComputedStyle(name).scrollbarWidth === 'thin'
                && getComputedStyle(name).scrollbarColor !== 'auto';
            name.scrollLeft = 0;
            name.textContent = original;
            return { fits, canScroll, labelRight, closeLeft, themed };
        });
        // The name may use the whole header (fitting or scrolling), but the win label must stay clear of the close button.
        assert.ok((winnerName.fits || winnerName.canScroll) && winnerName.labelRight <= winnerName.closeLeft, `long winner name scrolls within its header at ${width}px`);
        assert.ok(winnerName.themed, 'winner name scrollbar uses the Catan theme');
        if (width === 1280) {
            const name = modal.locator('.catan-endgame-content .catan-endgame-player-name').filter({ hasText: /WWW/ }).first();
            const handle = await name.elementHandle();
            const visibleThumb = /139,\s*118,\s*88/;
            await page.mouse.move(1, 1);
            await name.evaluate(node => node.blur());
            await page.waitForFunction(node => !/139,\s*118,\s*88/.test(getComputedStyle(node).scrollbarColor), handle, { timeout: 2000 });
            const idleHeight = (await name.boundingBox()).height;
            await name.hover();
            assert.match(await name.evaluate(node => getComputedStyle(node).scrollbarColor), visibleThumb, 'hover reveals the themed scrollbar');
            await page.screenshot({ path: join(tmpdir(), 'catan-endgame-name-hover-1280x720.png') });
            await name.focus(); await page.keyboard.press('ArrowLeft'); await page.mouse.move(1, 1);
            assert.match(await name.evaluate(node => getComputedStyle(node).scrollbarColor), visibleThumb, 'keyboard focus keeps the scrollbar visible');
            await name.evaluate(node => { node.blur(); node.scrollLeft = 10; });
            await page.waitForFunction(node => /139,\s*118,\s*88/.test(getComputedStyle(node).scrollbarColor), handle);
            await page.waitForFunction(node => !/139,\s*118,\s*88/.test(getComputedStyle(node).scrollbarColor), handle, { timeout: 2000 });
            assert.ok(Math.abs((await name.boundingBox()).height - idleHeight) < 1, 'scrollbar visibility cannot shift the name row');
            console.log('PASS: themed name scrollbar is hidden idle, visible on hover/focus/scroll, then hides without reflow');
        }
        if (width === 320) {
            const name = modal.locator('.catan-endgame-player-name').first();
            await name.evaluate(el => { el.textContent = 'W'.repeat(15); el.scrollLeft = 0; });
            const before = await modal.boundingBox();
            const rect = await name.boundingBox();
            const session = await page.context().newCDPSession(page);
            const point = x => ({ x, y: rect.y + rect.height / 2, radiusX: 4, radiusY: 4, force: 1, id: 1 });
            await session.send('Input.dispatchTouchEvent', { type: 'touchStart', touchPoints: [point(rect.x + rect.width - 8)] });
            for (let step = 1; step <= 6; step++) {
                await session.send('Input.dispatchTouchEvent', { type: 'touchMove', touchPoints: [point(rect.x + rect.width - 8 - (rect.width - 16) * step / 6)] });
            }
            await session.send('Input.dispatchTouchEvent', { type: 'touchEnd', touchPoints: [] });
            await page.waitForFunction(() => document.querySelector('.catan-endgame-player-name').scrollLeft > 0);
            const after = await modal.boundingBox();
            assert.ok(Math.abs(after.x - before.x) < 1 && Math.abs(after.y - before.y) < 1, 'swiping winner name scrolls without dragging the panel');
            // A full-height phone modal has no room to move; give the handle free space.
            await page.setViewportSize({ width: 320, height: 1000 });
            await page.evaluate(() => new Promise(resolve => requestAnimationFrame(() => requestAnimationFrame(resolve))));
            const beforeDrag = await modal.boundingBox();
            const handle = await modal.locator('[title="拖动以移动面板"]').first().boundingBox();
            await page.mouse.move(handle.x + handle.width / 2, handle.y + handle.height / 2);
            await page.mouse.down();
            await page.mouse.move(handle.x + handle.width / 2, handle.y + handle.height / 2 + 16, { steps: 4 });
            await page.mouse.up();
            assert.ok((await modal.boundingBox()).y > beforeDrag.y + 8, 'winner avatar remains a usable drag handle');
            await session.detach();
        }
        assert.ok(await modal.evaluate(el => el.scrollWidth <= el.clientWidth + 1), `long winner name does not widen the ${width}px modal`);
        assert.deepEqual(errors, [], `end-game browser errors at ${width}×${height}`);
        await page.close();
    }

    if (!endGameOnly) {
    for (const [width, height] of [[280, 568], [320, 568], [360, 640], [568, 320], [1280, 720]]) {
        const page = await browser.newPage({ viewport: { width, height } });
        const errors = [];
        page.on('pageerror', error => errors.push(error.message));
        page.on('console', message => {
            if (message.type() === 'error') errors.push(message.text());
        });
        await page.goto(`${baseUrl}/dev/catan/mid-game?locale=zh-CN&mode=view&seat=0`);
        await page.locator('.catan-owned-dev-card[aria-label^="丰收"]').first().evaluate(button => button.click());
        const modal = page.locator('dialog.catan-modal-overlay > div').first();
        await modal.waitFor({ state: 'visible' });
        const cards = modal.locator('button').first().locator('xpath=..').locator('button');
        const layout = await modal.evaluate(el => {
            const box = el.getBoundingClientRect();
            const buttons = [...el.querySelectorAll('button')].slice(0, 5).map(button => button.getBoundingClientRect());
            return {
                inside: buttons.every(rect => rect.left >= box.left + 18 && rect.right <= box.right - 18),
                oneRow: buttons.every(rect => Math.abs(rect.top - buttons[0].top) < 1),
                touchable: buttons.every(rect => rect.width >= 44 && rect.height >= 44),
            };
        });
        assert.ok(layout.inside, `resource choices must fit the ${width}px modal without horizontal scrolling`);
        assert.equal(layout.oneRow, width >= 320, `${width}px picker row count`);
        assert.ok(layout.touchable, `${width}px choices must stay touchable`);
        if (width === 320 || width === 280) {
            const screenshot = join(tmpdir(), `catan-resource-picker-${width}x${height}.png`);
            await page.screenshot({ path: screenshot });
            console.log(screenshot);
        }
        await cards.nth(0).click();
        const remove = modal.getByRole('button', { name: '从丰收资源移除木材', exact: true });
        await remove.waitFor();
        const removeBox = await remove.boundingBox();
        assert.ok(removeBox.width >= 44 && removeBox.height >= 44, `${width}px removal remains touchable`);
        await remove.scrollIntoViewIfNeeded();
        assert.ok(await modal.evaluate(el => el.scrollWidth <= el.clientWidth + 1), `${width}px selected tray does not widen picker`);
        if (width === 320 || height === 320) {
            await page.screenshot({ path: join(tmpdir(), `catan-plenty-selected-${width}x${height}.png`) });
        }
        await remove.click();
        await remove.waitFor({ state: 'hidden' });
        assert.ok(await modal.isVisible(), 'removal leaves the picker open');
        if (width === 320) {
            // Choose a different first resource after undoing wood.
            await cards.nth(2).click();
            await cards.nth(1).click();
            // View mode freezes authoritative state, so submission stays pending.
            await modal.getByText('等待服务器确认…', { exact: true }).waitFor();
            assert.ok(await modal.getByRole('button', { name: '取消', exact: true }).isDisabled());
            await page.keyboard.press('Escape');
            assert.ok(await modal.isVisible(), 'frozen pending submission cannot be dismissed');
        }
        assert.deepEqual(errors, [], `${width}px resource picker browser errors`);
        await page.close();
    }

    for (const [width, height] of [[280, 568], [320, 480], [320, 568], [390, 667], [430, 932], [600, 800], [767, 768], [568, 320], [600, 501], [768, 600], [1280, 720]]) {
        const page = await browser.newPage({ viewport: { width, height } });
        const errors = [];
        page.on('pageerror', error => errors.push(error.message));
        page.on('console', message => {
            if (message.type() === 'error') errors.push(message.text());
        });
        await page.goto(`${baseUrl}/dev/catan/mid-game?locale=zh-CN&mode=view&seat=0`);
        await page.locator('[data-action="trade"]').click();
        const modal = page.locator('dialog.catan-modal-overlay > div').first();
        await modal.waitFor({ state: 'visible' });
        const give = await modal.getByText('你出', { exact: true }).boundingBox();
        const want = await modal.getByText('你要', { exact: true }).boundingBox();
        assert.equal(await modal.locator('.catan-trade-selected').count(), 2, 'both empty selection trays remain visible');
        assert.equal(want.y > give.y + 20, width < 548, `${width}px player trade section layout`);
        const badgesFollowCards = () => modal.locator('.catan-trade-card-count').evaluateAll(badges => badges.every(badge => {
            const face = badge.closest('button').querySelector('svg').getBoundingClientRect();
            const count = badge.getBoundingClientRect();
            return Math.abs(count.right - face.right) <= 1 && Math.abs(count.top - face.top) <= 1;
        }));
        assert.ok(await badgesFollowCards(), `${width}px own resource badges anchor to the card face`);
        assert.ok(await modal.evaluate(el => el.scrollWidth <= el.clientWidth + 1), `${width}px player trade has no horizontal overflow`);
        assert.equal(await modal.getByRole('button', { name: '+' }).count(), 0, 'player trade uses cards instead of steppers');
        assert.ok(await modal.getByRole('button', { name: /^添加.*到你[出要]的资源$/ }).evaluateAll(buttons =>
            buttons.length === 10 && buttons.every(button => button.getBoundingClientRect().width >= 44 && button.getBoundingClientRect().height >= 44)),
        `${width}px player trade resource cards are touchable`);
        if (width === 1280) {
            const handle = await modal.locator('[title="拖动以移动面板"]').boundingBox();
            await page.mouse.move(handle.x + handle.width / 2, handle.y + handle.height / 2);
            await page.mouse.down();
            await page.mouse.move(width * 2, height * 2, { steps: 4 });
            await page.mouse.up();
            const hub = await page.locator('.catan-hub-slot').boundingBox();
            assert.ok(await modal.evaluate((el, hubLeft) => el.getBoundingClientRect().right <= hubLeft - 7, hub.x), 'desktop trade drag stays clear of the Hub');
        }
        if (width === 320) {
            await modal.getByRole('button', { name: '添加木材到你出的资源' }).click({ clickCount: 2 });
            const selected = modal.getByRole('button', { name: '从你出的资源移除木材' });
            assert.equal(await selected.count(), 1, 'same resource uses one selected card');
            assert.equal(await selected.locator('.catan-trade-card-count').textContent(), '2', 'counter shows the selected quantity');
            await selected.first().click();
            assert.equal(await selected.count(), 1, 'clicking a selected card removes one');
            assert.equal(await selected.locator('.catan-trade-card-count').textContent(), '1', 'clicking removes one from the counter');
            await modal.getByRole('button', { name: '添加木材到你出的资源' }).click({ clickCount: 2 });
            assert.ok(await modal.getByRole('button', { name: '添加木材到你出的资源' }).isDisabled(), 'cannot add beyond the hand count');
            await selected.first().click();
            assert.ok(await modal.getByRole('button', { name: '添加木材到你出的资源' }).isEnabled(), 'removing a card restores availability');
            await selected.first().click();
        }
        // All resource types and repeated picks must fit without growing the panel.
        for (const resource of ['木材', '砖块', '羊毛', '小麦', '矿石']) {
            const giveCard = modal.getByRole('button', { name: `添加${resource}到你出的资源` });
            if (await giveCard.isEnabled()) await giveCard.click();
            await modal.getByRole('button', { name: `添加${resource}到你要的资源` }).click({ clickCount: 10 });
        }
        const selectedRows = await modal.locator('.catan-trade-selected').evaluateAll(rows => rows.map(row => {
            const cards = [...row.querySelectorAll('button')].map(card => card.getBoundingClientRect());
            return cards.length === 5 && cards.every(card => Math.abs(card.top - cards[0].top) < 1 && card.width >= 44 && card.height >= 44);
        }));
        if (width >= 320) {
            assert.ok(selectedRows.every(Boolean), `${width}px five selected resource types fit one row`);
            assert.ok(await modal.evaluate(el => el.scrollHeight <= el.clientHeight + 1), `${width}×${height} filled player trade needs no scrolling`);
        }
        assert.ok(await badgesFollowCards(), `${width}px selected resource badges anchor to the card face`);
        if (width === 320 || (width === 600 && height === 800)) {
            const screenshot = join(tmpdir(), `catan-player-trade-${width}x${height}.png`);
            await page.screenshot({ path: screenshot });
            console.log(screenshot);
        }
        await modal.getByRole('button', { name: '银行/港口' }).click();
        assert.ok(await modal.evaluate(el => el.scrollWidth <= el.clientWidth + 1), `${width}px bank trade has no horizontal overflow`);
        assert.equal(await modal.getByRole('button', { name: '+' }).count(), 0, 'bank trade uses cards instead of steppers');
        assert.ok(await modal.getByRole('button', { name: /^添加.*到你要的资源$/ }).evaluateAll(buttons =>
            buttons.length === 5 && buttons.every(button => button.getBoundingClientRect().width >= 44 && button.getBoundingClientRect().height >= 44)),
        `${width}px bank trade resource cards are touchable`);
        if (width === 320 && height === 568) {
            await modal.locator('.catan-trade-bank-give-tile').nth(3).click();
            await modal.getByRole('button', { name: '添加砖块到你要的资源' }).click();
            const selected = modal.getByRole('button', { name: '从你要的资源移除砖块' });
            assert.equal(await selected.count(), 1, 'bank want card appears in the selection');
            assert.ok(await modal.getByRole('button', { name: '添加砖块到你要的资源' }).isDisabled(), 'bank selection respects the exchange budget');
            await selected.click();
            assert.equal(await selected.count(), 0, 'bank want card can be removed');
            assert.ok(await modal.locator('.catan-trade-selected').isVisible(), 'bank tray stays visible after the last card is removed');
            assert.ok(await modal.getByRole('button', { name: '添加砖块到你要的资源' }).isEnabled(), 'removing a bank card restores the exchange budget');
            await modal.getByRole('button', { name: '添加砖块到你要的资源' }).click();
        }
        if (width >= 320) {
            assert.ok(await modal.evaluate(el => el.scrollHeight <= el.clientHeight + 1), `${width}×${height} bank trade needs no scrolling`);
        }
        assert.ok(await badgesFollowCards(), `${width}px bank resource badges anchor to the card face`);
        if (width === 320) {
            const screenshot = join(tmpdir(), `catan-bank-trade-${width}x${height}.png`);
            await page.screenshot({ path: screenshot });
            console.log(screenshot);
        }
        assert.deepEqual(errors, [], `${width}px trade browser errors`);
        await page.close();
    }

    const live = await browser.newPage({ viewport: { width: 320, height: 568 } });
    const liveErrors = [];
    live.on('pageerror', error => liveErrors.push(error.message));
    live.on('console', message => {
        if (message.type() === 'error') liveErrors.push(message.text());
    });
    await live.goto(`${baseUrl}/dev/catan/panel-workbench?locale=zh-CN&mode=live&seat=0&speed=100`);
    const discard = live.locator('dialog.catan-modal-overlay > div').first();
    await discard.waitFor({ state: 'visible' });
    // Keep wood for the player trade and four wheat for the bank trade below.
    for (const resource of ['砖块', '砖块', '羊毛', '矿石', '木材']) {
        await discard.getByRole('button', { name: `添加${resource}到要弃的牌`, exact: true }).click();
    }
    await discard.getByRole('button', { name: '弃牌', exact: true }).click();
    await live.locator('[data-catan-robber-reminder]:visible').first().waitFor();
    const handle = await live.locator('div[style*="cursor: grab"]').first().boundingBox();
    const target = await live.evaluate(async path => {
        const { hexToPx } = await import(`${path}components/theme.js`);
        const svg = document.querySelector('.catan-map-svg');
        const { x, y } = hexToPx(-1, 1);
        const point = svg.createSVGPoint();
        point.x = x;
        point.y = y;
        const screen = point.matrixTransform(svg.getScreenCTM());
        return { x: screen.x, y: screen.y };
    }, frontendPath);
    await live.mouse.move(handle.x + handle.width / 2, handle.y + handle.height / 2);
    await live.mouse.down();
    await live.mouse.move(target.x, target.y, { steps: 8 });
    await live.mouse.up();
    await live.getByRole('button', { name: '确认放置' }).click();
    const picker = live.locator('.catan-steal-modal');
    await picker.waitFor({ state: 'visible' });
    await picker.locator('.catan-steal-target').first().click();
    await picker.waitFor({ state: 'hidden' });
    await live.locator('[data-action="trade"]').click();
    const trade = live.locator('.catan-trade-modal');
    await trade.getByRole('button', { name: '添加木材到你出的资源' }).click();
    await trade.getByRole('button', { name: '添加矿石到你要的资源' }).click();
    await trade.getByRole('button', { name: '发送方案' }).click();
    await trade.getByRole('button', { name: /成交/ }).first().waitFor({ timeout: 15000 });
    assert.ok(await trade.evaluate(el => el.scrollWidth <= el.clientWidth + 1), 'trade waiting state has no horizontal overflow');
    await trade.getByRole('button', { name: /成交/ }).first().click();
    await trade.getByText('你出', { exact: true }).waitFor();
    await trade.getByRole('button', { name: '银行/港口' }).click();
    await trade.locator('.catan-trade-bank-give-tile').nth(3).click();
    await trade.getByRole('button', { name: '添加砖块到你要的资源' }).click();
    await trade.getByRole('button', { name: '交换' }).click();
    await trade.getByText('先选择要出的资源').waitFor();
    assert.deepEqual(liveErrors, [], 'live trade browser errors');
    await live.close();
    }
} finally {
    await browser.close();
}
