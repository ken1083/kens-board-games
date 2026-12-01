import assert from 'node:assert/strict';
import { mkdir, writeFile } from 'node:fs/promises';
import { chromium } from 'playwright';
import { createTranslationInstance } from '../../src/i18n/runtime.js';
import { GAME_REGISTRY } from '../../../../shared/game-registry.js';
import { locales } from './catalog.mjs';

const output = '.browser-check/room-draft';
const base = 'http://127.0.0.1:5190';
const instance = createTranslationInstance();
const scenes = [
    ['host-open', '房主／未坐满', 'host-open'], ['spectator', '观战者与空位', 'spectator'],
    ['host-unseated', '未入座的房主', 'host-unseated'], ['nonhost-seated', '非房主／已入座', 'nonhost-seated'],
    ['rename', '修改昵称', 'spectator'], ['rename-empty', '昵称为空', 'spectator'],
    ['take-seat', '观战者入座', 'spectator'], ['switch-seat', '已入座玩家换座', 'host-open'], ['leave-seat', '离座回到观战', 'host-open'],
    ['host-full', '全部入座', 'host-full'], ['offline', '离线座位提醒', 'host-offline'], ['offline-confirm', '离线玩家开始确认', 'host-offline'],
    ['shrink-confirm', '缩减人数确认', 'shrink'], ['shrink-result', '房主看到人数调整结果', 'shrink'], ['affected', '自己的座位被移除', 'affected'],
    ['stale-seats', '确认期间座位发生变化', 'shrink'], ['stale-connection', '确认期间连接发生变化', 'host-offline'],
    ['playing-seated', '对局进行中／回到游戏', 'playing-seated'], ['playing-spectator', '对局进行中／观战', 'playing-spectator'],
    ['disconnected', '连接断开', 'disconnected'], ['recovering', '房间恢复等待', 'recovering'],
    ['recovery-timeout', '恢复超时', 'recovery-timeout'], ['recovery-denied', '恢复请求被拒绝', 'recovery-denied'],
    ['recovery-fallback', '恢复失败默认提示', 'recovery-fallback'], ['recovery-retry', '重试后恢复', 'recovery-timeout'],
    ['membership-lost', '成员身份失效并返回菜单', 'host-open'],
    ['reconnect-denied', '已有房间自动恢复被拒绝', 'host-open'],
    ['connection-capacity', '服务器连接已满', 'host-open'],
    ['start-fallback', '开始游戏失败默认反馈', 'host-full'], ['take-rejected', '入座请求被拒绝', 'spectator'],
    ['leave-rejected', '离座请求被拒绝', 'host-open'], ['host-only', '修改设置权限反馈', 'nonhost-seated'],
    ['server-feedback', '服务端错误反馈（模拟回调）', 'server-feedback'],
    ...GAME_REGISTRY.map(game => ['settings-' + game.id, game.name_en + ' · 房间设置', 'host-open', game.id]),
    ...GAME_REGISTRY.find(game => game.id === 'catan').variants.map(variant => ['help-' + variant.key, 'Catan · 设置说明 ' + variant.key, 'host-open', 'catan']),
    ['help-hiddenTokens', 'No Thanks · 筹码可见性说明', 'host-open', 'no-thanks'],
    ['help-cardScoreVisibility', 'No Thanks · 分数可见性说明', 'host-open', 'no-thanks'],
    ['goal-low', '胜利点偏低提醒', 'host-open', 'catan'], ['goal-high', '胜利点偏高提醒', 'host-open', 'catan'],
    ['time-option', '回合时限选项', 'host-open', 'catan'], ['mode-option', '战术模式选项', 'host-open', 'battle-line'],
    ['dark', '深色房间', 'host-unseated'], ['desktop', '桌面房间', 'host-offline'],
];
await mkdir(output, { recursive: true });
const browser = await chromium.launch({ channel: 'chrome', headless: true });
const records = [];
const errors = [];
const checks = [];
const realTransports = [];
let activePage;
let activeScene;

async function changeLocale(page, locale) {
    await page.locator('button.settings-trigger:visible').waitFor();
    await page.evaluate(() => document.activeElement?.blur()); await page.keyboard.press('s');
    await page.locator('dialog.settings-panel select').selectOption(locale); await page.keyboard.press('Escape');
    await page.waitForFunction(value => document.documentElement.lang === value, locale);
}

try {
    for (const locale of locales) {
        const t = instance.getFixedT(locale);
        for (const [id, title, scene, gameId = 'for-sale'] of scenes) {
            const context = await browser.newContext({ viewport: { width: 390, height: 844 } });
            await context.addInitScript(() => localStorage.setItem('onlinegames.theme', 'light'));
            const page = await context.newPage(); activePage = page; activeScene = { id, locale, gameId };
            page.setDefaultTimeout(15000);
            page.on('pageerror', error => errors.push({ locale, error: error.message }));
            page.on('websocket', transport => { if (transport.url().includes('/socket.io')) realTransports.push(transport.url()); });
            await page.setViewportSize({ width: id === 'desktop' ? 1440 : 390, height: id === 'desktop' ? 900 : 844 });
            await page.goto(`${base}/${gameId}/DRAF?locale=${locale}&roomScene=${scene}&capture=1`);
            const errorScreen = ['recovery-timeout', 'recovery-denied', 'recovery-fallback'].includes(scene);
            if (scene === 'recovering') await page.getByText(t('menu:request.entering'), { exact: true }).waitFor();
            else if (errorScreen) await page.getByRole('button', { name: t('room:recovery.retry'), exact: true }).waitFor();
            else await page.locator('.room-nav-code-text').waitFor();
            const start = () => page.getByRole('button', { name: t('room:actions.startGame'), exact: true });
            const count = () => page.getByRole('combobox', { name: t('room:configuration.playerCount'), exact: true });
            const dialog = page.locator('dialog.room-confirm-dialog[open]');
            if (id.startsWith('rename')) {
                await page.getByRole('button', { name: t('room:rename.edit'), exact: true }).click();
                const input = page.getByRole('textbox', { name: t('room:nickname'), exact: true });
                await input.fill(id === 'rename-empty' ? ' ' : 'Mira <&>');
                if (id === 'rename-empty') { await page.getByRole('button', { name: t('room:rename.save'), exact: true }).click(); await page.getByText(t('room:rename.empty'), { exact: true }).waitFor(); }
            } else if (['take-seat', 'switch-seat', 'take-rejected'].includes(id)) {
                if (id === 'take-rejected') await page.evaluate(() => window.__roomDraft.feedback('seat_occupied'));
                await page.getByTitle(t(id === 'switch-seat' ? 'room:seats.switchHint' : 'room:seats.takeHint'), { exact: true }).first().click();
                if (id !== 'take-rejected') await page.getByRole('button', { name: t('room:seats.leave'), exact: true }).waitFor();
            } else if (['leave-seat', 'leave-rejected'].includes(id)) {
                if (id === 'leave-rejected') await page.evaluate(() => window.__roomDraft.feedback('leave_seat_game_started'));
                await page.getByRole('button', { name: t('room:seats.leave'), exact: true }).click();
                if (id === 'leave-seat') await page.getByText(t('room:seats.spectatingHint'), { exact: true }).waitFor();
            } else if (['offline-confirm', 'stale-connection'].includes(id)) {
                await start().click(); await dialog.waitFor();
                if (id === 'stale-connection') { await page.evaluate(() => window.__roomDraft.disconnect()); await page.getByRole('button', { name: t('room:confirmation.startAnyway'), exact: true }).click(); }
            } else if (['shrink-confirm', 'shrink-result', 'stale-seats'].includes(id)) {
                await count().selectOption('3'); await dialog.waitFor();
                if (id === 'stale-seats') await page.evaluate(() => window.__roomDraft.changeRoster());
                if (id !== 'shrink-confirm') { await page.getByRole('button', { name: t('room:confirmation.confirmChange'), exact: true }).click();
                    if (id === 'shrink-result') await page.locator('[data-room-seat-notice]').waitFor(); }
            } else if (id === 'affected') {
                await page.evaluate(() => window.__roomDraft.resize(3)); await page.locator('[data-room-seat-notice]').waitFor();
            } else if (id === 'recovery-retry') {
                await page.getByRole('button', { name: t('room:recovery.retry'), exact: true }).click(); await page.locator('.room-nav-code-text').waitFor();
            } else if (id === 'membership-lost') {
                await page.evaluate(() => window.__roomDraft.membershipLost()); await page.waitForURL('**/for-sale');
            } else if (id === 'reconnect-denied') {
                await page.evaluate(() => window.__roomDraft.reconnectWithRefusal());
                await page.getByRole('alert').filter({ hasText: t('room:feedback.gameUnavailable') }).waitFor();
                assert.equal(await count().count(), 0, 'the old Room is no longer actionable');
            } else if (id === 'connection-capacity') {
                await page.evaluate(() => window.__roomDraft.connectionCapacity());
                await page.getByRole('alert').filter({ hasText: t('common:connection.capacityReached') }).waitFor();
                await page.locator('button.settings-trigger:visible').click({ trial: true });
            } else if (['start-fallback', 'server-feedback'].includes(id)) {
                if (id === 'start-fallback') await page.evaluate(() => window.__roomDraft.feedback('fallback'));
                await start().click();
            } else if (id === 'host-only') {
                await count().selectOption('4');
            } else if (id.startsWith('help-')) {
                const variantKey = id.slice(5);
                const label = t(`games:${gameId}.roomSettings.${variantKey}.label`);
                await page.getByText(label, { exact: true }).locator('..').getByRole('button', { name: t('room:configuration.help'), exact: true }).click();
                await page.locator('.variant-description').filter({ visible: true }).waitFor();
            } else if (id === 'goal-low' || id === 'goal-high') {
                await page.getByRole('slider', { name: t('games:catan.roomSettings.goalVp.label'), exact: true }).press(id === 'goal-low' ? 'Home' : 'End');
                await page.getByText(t('games:catan.roomSettings.goalVp.' + (id === 'goal-low' ? 'lowWarning' : 'highWarning')), { exact: false }).waitFor();
            } else if (id === 'time-option') {
                const slider = page.getByRole('slider', { name: t('games:catan.roomSettings.turnLimitSec.label'), exact: true });
                await slider.press('Home');
                assert.equal(await slider.getAttribute('aria-valuetext'), t('games:catan.roomSettings.turnLimitSec.options.30'));
                await slider.press('End');
                assert.equal(await slider.getAttribute('aria-valuetext'), t('games:catan.roomSettings.turnLimitSec.options.null'));
            } else if (id === 'mode-option') {
                await page.getByRole('combobox', { name: t('room:configuration.mode'), exact: true }).selectOption('TACTICS');
            } else if (id === 'dark') {
                await page.keyboard.press('s'); await page.getByRole('switch').click(); await page.keyboard.press('Escape');
            }
            const toasts = page.locator('[data-toast-type]');
            if (['start-fallback', 'take-rejected', 'leave-rejected', 'host-only', 'server-feedback', 'stale-seats', 'stale-connection', 'membership-lost'].includes(id)) {
                await toasts.first().waitFor(); await page.waitForFunction(() => [...document.querySelectorAll('[data-toast-type]')].every(node => Number(getComputedStyle(node).opacity) > .99));
            }
            await page.screenshot({ path: `${output}/${id}-${locale}.png`, fullPage: true,
                style: 'body > small { visibility: hidden !important; }' });
            records.push({ id, locale, title, scene, gameId, text: await page.locator('#root').innerText(),
                attributes: await page.locator('#root [title], #root [aria-label], #root [placeholder]').evaluateAll(nodes => nodes.map(node => ({ tag: node.tagName, title: node.getAttribute('title'), aria: node.getAttribute('aria-label'), placeholder: node.getAttribute('placeholder') }))),
            });
            await context.close();
        }
    }
    const context = await browser.newContext({ viewport: { width: 390, height: 844 } });
    const page = await context.newPage(); activePage = page; activeScene = { id: 'continuity-checks' }; page.on('pageerror', error => errors.push({ error: error.message }));
    await page.goto(base + '/for-sale/DRAF?roomScene=spectator&locale=en&capture=1');
    await page.getByRole('button', { name: 'Edit nickname', exact: true }).click();
    const name = page.getByRole('textbox', { name: 'Nickname', exact: true });
    await name.fill('Ken <&>'); await changeLocale(page, 'zh-TW');
    assert.equal(await page.getByRole('textbox', { name: '暱稱', exact: true }).inputValue(), 'Ken <&>');
    checks.push('Actual Settings language change preserves nickname draft.');
    await page.goto(base + '/catan/DRAF?roomScene=host-open&locale=en&capture=1');
    await page.locator('.room-nav-code-text').waitFor();
    await page.evaluate(() => window.__roomDraft.connectionCapacity());
    await page.getByText(instance.getFixedT('en')('common:connection.capacityReached'), { exact: true }).waitFor();
    await changeLocale(page, 'zh-TW');
    const tw = instance.getFixedT('zh-TW');
    await page.getByText(tw('common:connection.capacityReached'), { exact: true }).waitFor();
    const slider = page.getByRole('slider', { name: tw('games:catan.roomSettings.turnLimitSec.label'), exact: true });
    assert.equal(await slider.getAttribute('aria-valuetext'), tw('games:catan.roomSettings.turnLimitSec.options.null'));
    checks.push('A visible capacity notice and the time-limit accessibility value follow live locale changes.');
    await page.goto(base + '/for-sale/DRAF?roomScene=host-offline&locale=en&capture=1');
    await page.getByRole('button', { name: 'Start game', exact: true }).click();
    const confirmation = await page.locator('dialog.room-confirm-dialog[open]').elementHandle();
    const second = await context.newPage(); await second.goto(base + '/for-sale/DRAF?roomScene=host-open');
    await changeLocale(second, 'zh-TW');
    await page.waitForFunction(() => document.documentElement.lang === 'zh-TW');
    assert(await confirmation.evaluate(node => node.isConnected && node.open));
    assert((await page.locator('dialog.room-confirm-dialog').innerText()).includes('Lee、Jr'));
    checks.push('Cross-tab language change preserves the open confirmation and raw nickname boundaries.');
    await second.close();
    await page.goto(base + '/for-sale/DRAF?roomScene=nonhost-seated&locale=en&capture=1');
    await page.getByRole('combobox', { name: 'Player count', exact: true }).selectOption('4');
    const toast = page.locator('[data-toast-type="error"]'); await toast.waitFor();
    const toastNode = await toast.elementHandle(); const started = Date.now();
    await changeLocale(page, 'zh-TW'); assert(await toastNode.evaluate(node => node.isConnected));
    await toast.waitFor({ state: 'detached', timeout: 6000 });
    assert(Date.now() - started < 6500); checks.push('Local permission notification keeps its node and original five-second lifetime across language change.');
    for (const width of [300, 320, 390, 844, 1440]) {
        await page.setViewportSize({ width, height: 900 });
        await page.goto(base + '/catan/DRAF?roomScene=host-open&locale=en&capture=1');
        await page.getByRole('combobox', { name: 'Player count', exact: true }).waitFor();
        assert(await page.locator('html').evaluate(node => node.scrollWidth <= innerWidth), 'Room fits width ' + width);
    }
    checks.push('English Catan settings fit 300/320/390/844/1440px without horizontal page overflow.');
    await context.close();
    assert.deepEqual(errors, []); assert.deepEqual(realTransports, []);
    checks.push('All screenshots use production Room and Dialog with local socket fixtures.');
    await writeFile(output + '/results.json', JSON.stringify({ scenes: scenes.map(([id, title, scene, gameId = 'for-sale']) => ({ id, title, scene, gameId })), captures: records.length, errors, realTransports, checks, records }, null, 2));
    console.log(JSON.stringify({ scenes: scenes.length, screenshots: records.length, errors, realTransports }));
} catch (error) {
    let pageState;
    if (activePage && !activePage.isClosed()) {
        await activePage.screenshot({ path: output + '/failed-scene.png', fullPage: true });
        pageState = await activePage.evaluate(() => ({ url: location.href, text: document.querySelector('#root')?.innerText, calls: window.__roomDraft?.calls }));
    }
    await writeFile(output + '/partial-results.json', JSON.stringify({ error: error.stack, activeScene, pageState, completed: records.map(record => [record.id, record.locale]), errors, realTransports }, null, 2));
    throw error;
} finally {
    await browser.close();
}
