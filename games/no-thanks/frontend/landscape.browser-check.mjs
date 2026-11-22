import assert from 'node:assert/strict';
import { chromium } from 'playwright';
import { fileURLToPath } from 'node:url';
import { SERVER_EVENTS } from '../../../shared/events.js';

const base = process.env.NO_THANKS_DEV_URL || 'http://localhost:5173';
const browser = await chromium.launch({ channel: 'msedge', headless: true });
const errors = [];
const sourceUrl = relative => '/@fs/' + fileURLToPath(new URL(relative, import.meta.url)).replaceAll('\\', '/');
const cases = [
    [480, 320, 'stack'], [568, 320, 'split'], [844, 390, 'split'],
    [1024, 768, 'split'], [1024, 960, 'stack'], [1280, 1024, 'stack'],
    [1440, 900, 'split'], [1920, 1080, 'stack'], [2560, 1440, 'stack'],
];
try {
    for (const [width, height] of [[390,844],[844,390],[1440,900]]) {
        for (const seat of [0, 'spectator']) {
            const page = await browser.newPage({ viewport: { width, height } });
            page.on('pageerror', error => errors.push(error.message));
            await page.goto(`${base}/dev/no-thanks/fresh?mode=view&seat=${seat}&locale=zh-CN`);
            await page.locator('.nt-controls').waitFor();
            for (const hand of await page.locator('.nt-handrow > div:has(> span)').all()) {
                const box = await hand.boundingBox();
                const text = await hand.locator(':scope > span').boundingBox();
                assert.ok(Math.abs(text.x + text.width / 2 - box.x - box.width / 2) < 1, 'empty hand text centers horizontally');
                assert.ok(Math.abs(text.y + text.height / 2 - box.y - box.height / 2) < 1, 'empty hand text centers vertically');
            }
            if (seat === 'spectator') {
                const status = page.locator('.nt-spectator');
                assert.equal((await status.innerText()).trim(), '你正在观战');
                assert.equal(await status.locator('svg, p').count(), 0, 'spectator row has only its plain status text');
                assert.equal(await page.locator('.nt-dock, .nt-btn').count(), 0, 'spectator status replaces the action buttons');
                const box = await status.boundingBox();
                const text = await status.locator('span').boundingBox();
                assert.ok(Math.abs(box.x + box.width / 2 - text.x - text.width / 2) < 1 && Math.abs(box.y + box.height / 2 - text.y - text.height / 2) < 1, 'spectator text centers in the action row');
                const currentName = await page.evaluate(() => window.__dev.getState().players[window.__dev.getState().currentPlayerIndex].name);
                assert.equal(await page.locator('.nt-hint').innerText(), `${currentName} 的回合`, 'spectators see whose turn it is');
                const turn = await page.locator('.nt-hint').boundingBox();
                assert.ok(turn.y >= box.y + box.height, 'turn status remains below the replacement action row');
            }
            await page.close();
        }
    }
    for (const [width, height, mode] of cases) {
        for (const seat of [1, 'spectator']) {
            const page = await browser.newPage({ viewport: { width, height } });
            page.on('pageerror', error => errors.push(error.message));
            await page.goto(`${base}/dev/no-thanks/layout-7?mode=view&seat=${seat}`);
            await page.locator('.nt-seats').waitFor();
            assert.equal(await page.locator('.nt-rail .nt-seat').count(), 7, 'all landscape seats include self');
            assert.equal(await page.locator('[id^="nt-hand-"]').count(), 7, 'one collection target per seat');
            assert.equal(await page.locator('.nt-own-hand').count(), 0, 'action area does not duplicate own cards');
            assert.deepEqual(await page.locator('.nt-rail [id^="nt-hand-"]').evaluateAll(elements => elements.map(element => element.id)), ['nt-hand-0', 'nt-hand-1', 'nt-hand-2', 'nt-hand-3', 'nt-hand-4', 'nt-hand-5', 'nt-hand-6']);
            await page.locator(`.nt-shell[data-nt-layout="${mode}"]`).waitFor();
            assert.equal(await page.evaluate(() => document.documentElement.scrollWidth), width, 'no horizontal page overflow');
            const rail = await page.locator('.nt-rail').boundingBox();
            const table = await page.locator('.nt-stage').boundingBox();
            const footer = await page.locator('.nt-controls').boundingBox();
            const name = page.locator('.nt-who').first();
            await name.evaluate(element => { element.textContent = '很长的玩家名字'.repeat(12); });
            await page.mouse.move(0, 0);
            const restingScrollbar = await name.evaluate(element => getComputedStyle(element).scrollbarColor);
            assert.ok(restingScrollbar.includes('rgba(0, 0, 0, 0)'), 'name scrollbar is transparent at rest at every viewport');
            await name.focus();
            assert.notEqual(await name.evaluate(element => getComputedStyle(element).scrollbarColor), restingScrollbar, 'keyboard focus reveals the name scrollbar');
            await name.evaluate(element => { element.scrollLeft = element.scrollWidth; });
            assert.ok(await name.evaluate(element => element.scrollLeft > 0), 'overflowing name remains scrollable');
            await name.evaluate(element => element.blur());
            if (mode === 'split') {
                const publicCards = await page.locator('.nt-grid').boundingBox();
                assert.ok(footer.y - publicCards.y - publicCards.height <= 24, 'split actions/status sit directly below the public cards');
                assert.equal(await page.locator('.nt-controls').evaluate(element => getComputedStyle(element).backgroundColor), 'rgba(0, 0, 0, 0)', 'split actions/status have no dock backing');
                if (width >= 1024) assert.ok(rail.width > table.width && table.width <= 480, 'regular/large public column is bounded and players receive more width');
                assert.ok(rail.x + rail.width <= table.x, 'players and public table occupy separate columns');
                assert.ok(table.y + table.height <= footer.y + 1, 'public table cannot sit behind the controls');
                assert.ok(footer.y >= 0 && footer.y + footer.height <= height + 1, 'controls/status stay inside the viewport');
                assert.ok(await page.locator('.nt-rail').evaluate(element => getComputedStyle(element).overflowY === 'auto'), 'player list scrolls independently');
                await page.locator('.nt-rail').evaluate(element => { element.scrollTop = element.scrollHeight; });
                const last = await page.locator('.nt-seat').last().boundingBox();
                assert.ok(last.y >= rail.y && last.y + last.height <= rail.y + rail.height + 1, 'last player can be fully viewed');
                assert.ok(Math.abs((await page.locator('.nt-stage').boundingBox()).y - table.y) < 1, 'player scrolling leaves the public table in place');
            } else {
                assert.ok(table.y + table.height <= rail.y + 1, 'near-square/narrow landscape retains stacked ordering');
            }
            const deck = await page.locator('#nt-deck svg').boundingBox();
            const card = await page.locator('#nt-center-card svg').boundingBox();
            assert.ok(Math.abs(deck.width - card.width) < 1 && Math.abs(deck.height - card.height) < 1, 'public deck and card remain equally sized');
            assert.ok(card.width >= 72 && card.width <= 128, 'public cards have readable bounded sizes');
            if (seat !== 'spectator') {
                if (mode === 'stack') {
                    const radius = await page.locator('.nt-controls').evaluate(element => getComputedStyle(element).borderTopLeftRadius);
                    assert.equal(radius, await page.locator('.nt-btn').first().evaluate(element => getComputedStyle(element).borderTopLeftRadius), 'stacked action strip top radius matches its buttons');
                }
                assert.equal(await page.locator('.nt-seat:has(.nt-roles) #nt-hand-1 svg').count(), 7, 'dense self hand stays in its fixed seat');
                for (const button of await page.locator('.nt-btn').all()) assert.ok((await button.boundingBox()).height >= 44, 'actions retain touch height');
                await page.evaluate(async event => {
                    const { socket } = await import('/src/core/services/socket.js');
                    socket.emitEvent([event, '连接已断开，请重试。']);
                }, SERVER_EVENTS.GAME_ERROR);
                const toast = page.locator('[data-toast-type="error"]').filter({ hasText: '连接已断开，请重试。' });
                await toast.waitFor();
                const alert = await toast.boundingBox();
                assert.ok(alert.y >= 0 && alert.y + alert.height <= height + 1, 'error feedback stays reachable');
            } else assert.equal(await page.locator('.nt-btn').count(), 0, 'spectators have no actions');
            if (seat === 'spectator' && mode === 'split') {
                const grid = await page.locator('.nt-grid').boundingBox();
                assert.ok(grid.y >= table.y && grid.y + grid.height <= table.y + table.height + 1, 'spectator status leaves the full public card and pot visible');
            }
            await page.close();
        }
    }
    for (const [count, width, height, mode] of [[3,568,320,'split'],[3,844,390,'split'],[3,1440,900,'stack'],[4,1440,900,'stack'],[4,1920,1080,'stack'],[5,1920,1080,'stack'],[7,2560,1440,'stack']]) {
        const page = await browser.newPage({ viewport: { width, height } });
        page.on('pageerror', error => errors.push(error.message));
        await page.goto(`${base}/dev/no-thanks/layout-${count}?mode=view&seat=1`);
        await page.locator(`.nt-shell[data-nt-layout="${mode}"]`).waitFor();
        if (mode === 'stack') {
            assert.equal(await page.locator('.nt-shell').getAttribute('data-nt-players-and-dock-fits'), 'true');
            await page.evaluate(() => window.scrollTo(0, document.documentElement.scrollHeight));
            const footer = await page.locator('.nt-controls').boundingBox();
            const last = await page.locator('.nt-seat').last().boundingBox();
            const first = await page.locator('.nt-seat').first().boundingBox();
            const navHeight = await page.evaluate(() => document.querySelector('.nt-main > .gl-bar')?.offsetHeight || (innerWidth >= 1280 ? 80 : 64));
            assert.ok(first.y >= navHeight - 1 && last.y + last.height <= footer.y + 1, 'all desktop stacked seats visible above controls after public-area scrolling');
            if (count === 5) assert.ok((await page.locator('#nt-center-card svg').boundingBox()).width < 128, 'five-player stack uses remaining height for smaller public cards');
        } else {
            const rail = await page.locator('.nt-rail').boundingBox();
            const list = await page.locator('.nt-seats').boundingBox();
            if (list.height <= rail.height) assert.ok(Math.abs(list.y + list.height / 2 - rail.y - rail.height / 2) < 1, 'short split player list centers vertically at every viewport');
            else assert.ok(Math.abs(list.y - rail.y) < 1, 'overflowing list starts at the top');
        }
        await page.close();
    }
    const stablePage = await browser.newPage({ viewport: { width: 1352, height: 566 } });
    stablePage.on('pageerror', error => errors.push(error.message));
    await stablePage.goto(`${base}/dev/no-thanks/layout-many-runs?mode=view&seat=0`);
    await stablePage.locator('.nt-shell[data-nt-layout="split"]').waitFor();
    const hypotheticalMode = await stablePage.evaluate(async ({ engineUrl, scenariosUrl, layoutUrl, event }) => {
        const [{ default: engine }, { scenarios }, { getResponsiveLayout }, { getPlayerId }, { assignIds }, { socket }] = await Promise.all([
            import(engineUrl), import(scenariosUrl), import(layoutUrl), import('/src/hooks/useIdentity.js'),
            import('/src/lib/dev/devRegistry.js'), import('/src/core/services/socket.js'),
        ]);
        const viewerId = getPlayerId();
        const scenario = scenarios.find(scenario => scenario.id === 'layout-many-runs');
        const ids = assignIds(3, { mode: 'view', seat: 0, myId: viewerId });
        const state = scenario.seed.state({ ids });
        state.roundId = window.__dev.getState().roundId;
        window.ntNextRound = engine.getStateForPlayer(scenario.seed.state({ ids }), viewerId);
        const result = engine.processAction(state, viewerId, { type: 'TAKE_CARD', payload: { roundId: state.roundId, actionSeq: state.actionSeq } });
        if (!result.success) throw new Error(result.error);
        const view = engine.getStateForPlayer(state, viewerId);
        socket.emitEvent([event, view]);
        return getResponsiveLayout(1012, 486, 1352, { players: view.players }).mode;
    }, { engineUrl: sourceUrl('../backend/engine.js'), scenariosUrl: sourceUrl('./devScenarios.js'), layoutUrl: sourceUrl('./responsiveLayout.js'), event: SERVER_EVENTS.GAME_STATE_UPDATED });
    assert.equal(hypotheticalMode, 'stack', 'legal bridge makes a fresh stack calculation fit');
    await stablePage.waitForFunction(() => document.querySelectorAll('#nt-hand-0 svg').length === 12);
    assert.equal(await stablePage.locator('.nt-shell').getAttribute('data-nt-layout'), 'split', 'same-size action does not switch the layout');
    await stablePage.setViewportSize({ width: 1353, height: 566 });
    await stablePage.locator('.nt-shell[data-nt-layout="stack"]').waitFor();
    await stablePage.evaluate(async event => {
        const { socket } = await import('/src/core/services/socket.js');
        socket.emitEvent([event, window.ntNextRound]);
    }, SERVER_EVENTS.GAME_STATE_UPDATED);
    await stablePage.locator('.nt-shell[data-nt-layout="split"]').waitFor();
    await stablePage.close();

    const resizePage = await browser.newPage({ viewport: { width: 1280, height: 900 } });
    resizePage.on('pageerror', error => errors.push(error.message));
    await resizePage.goto(`${base}/dev/no-thanks/layout-7-long?mode=view&seat=2&locale=zh-CN`);
    await resizePage.locator('.nt-shell[data-nt-layout="stack"]').waitFor();
    await resizePage.getByPlaceholder('输入消息…').filter({ visible: true }).fill('保留横屏草稿');
    await resizePage.getByRole('button', { name: '收起游戏中心', exact: true }).click();
    await resizePage.locator('.nt-shell[data-nt-layout="split"]').waitFor();
    assert.equal(await resizePage.locator('#nt-hand-2').count(), 1, 'Hub collapse does not duplicate the own collection');
    await resizePage.getByRole('button', { name: '展开游戏中心', exact: true }).click();
    await resizePage.locator('.nt-shell[data-nt-layout="stack"]').waitFor();
    assert.equal(await resizePage.getByPlaceholder('输入消息…').filter({ visible: true }).inputValue(), '保留横屏草稿');
    await resizePage.close();

    const lab = await browser.newPage({ viewport: { width: 1280, height: 900 } });
    lab.on('pageerror', error => errors.push(error.message));
    await lab.goto(`${base}/dev-ui/no-thanks/layouts?layout=play&players=7&device=widePhone&seat=2`);
    await lab.frameLocator('iframe').locator('.nt-shell[data-nt-layout="split"]').waitFor();
    assert.equal(await lab.locator('iframe').getAttribute('width'), '844');
    assert.equal(await lab.locator('iframe').getAttribute('height'), '390');
    assert.equal(await lab.frameLocator('iframe').locator('.nt-rail .nt-seat').count(), 7, 'preview displays the actual production Board');
    await lab.getByRole('combobox', { name: '屏幕', exact: true }).selectOption('hubSquare');
    await lab.frameLocator('iframe').locator('.nt-shell[data-nt-layout="stack"]').waitFor();
    await lab.getByRole('combobox', { name: '人数', exact: true }).selectOption('3');
    await lab.frameLocator('iframe').locator('.nt-shell').waitFor();
    assert.equal(await lab.frameLocator('iframe').locator('.nt-seat').count(), 3);
    await lab.getByRole('combobox', { name: '视角', exact: true }).selectOption('spectator');
    await lab.frameLocator('iframe').locator('.nt-spectator').waitFor();
    await lab.getByRole('combobox', { name: '视角', exact: true }).selectOption('player');
    await lab.getByRole('combobox', { name: '布局策略', exact: true }).selectOption('split');
    await lab.frameLocator('iframe').locator('.nt-shell[data-nt-layout="split"]').waitFor();
    await lab.getByRole('combobox', { name: '布局策略', exact: true }).selectOption('stack');
    await lab.frameLocator('iframe').locator('.nt-shell[data-nt-layout="stack"]').waitFor();
    await lab.getByRole('combobox', { name: '屏幕', exact: true }).selectOption('widePhone');
    assert.equal(await lab.getByRole('combobox', { name: '布局策略', exact: true }).isDisabled(), false);
    await lab.frameLocator('iframe').locator('.nt-shell[data-nt-layout="stack"]').waitFor();
    await lab.getByRole('combobox', { name: '布局策略', exact: true }).selectOption('auto');
    await lab.frameLocator('iframe').locator('.nt-shell[data-nt-layout="split"]').waitFor();
    await lab.close();
    assert.deepEqual(errors, []);
    console.log('No Thanks landscape: compact/regular/large, near-square fallback, fixed self seats, independent scrolling and errors passed.');
} finally {
    await browser.close();
}
