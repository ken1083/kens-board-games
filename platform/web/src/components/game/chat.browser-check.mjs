// Existing dev scenarios and their documented inbound-event hook; no production fixtures.
import assert from 'node:assert/strict';
import { chromium } from 'playwright';
import { mkdir, writeFile } from 'node:fs/promises';
import { join } from 'node:path';
import { tmpdir } from 'node:os';
import { CLIENT_EVENTS, SERVER_EVENTS } from '../../../../../shared/events.js';
import { getPlayerColor } from '../../../../../shared/player-colors.js';

const base = process.env.GAMEHUB_DEV_URL || 'http://localhost:5173';
const output = process.env.GAMEHUB_OUTPUT_DIR || join(tmpdir(), 'gamehub-chat');
await mkdir(output, { recursive: true });
const browser = await chromium.launch({ channel: 'msedge', headless: true });
const page = await browser.newPage({ locale: 'zh-CN' });
const results = [], errors = [];
page.on('pageerror', error => errors.push(error.message));
const scenarios = ['for-sale/opening-bid', 'no-thanks/fresh', 'catan/mid-game',
    'battle-line/dense-battlefield', 'marrakech/opening', 'treasure-hunt/opening', 'high-society/opening'];
const mobileChatTab = page.locator('.gamehub-modal').getByRole('button', { name: /^聊天(?:\s*\d+)?$/ })
    .and(page.locator('button:not([data-chat-filter])'));

async function openHub() {
    await page.locator('.gl-hub').waitFor({ state: 'attached' });
    if (await page.locator('[data-chat-scroll]:visible').count()) return;
    const expand = page.getByRole('button', { name: '展开游戏中心', exact: true });
    if (await expand.isVisible()) await expand.click();
    else await page.locator('[data-game-hub-trigger]:visible').click();
    await page.locator('[data-chat-scroll]:visible').waitFor();
    assert.equal(await page.locator('.gamehub-modal .gamehub-return-trigger').count(), 0, 'modal does not duplicate the chat invoker');
    await page.locator('.gl-hub').evaluate(async node => {
        await new Promise(resolve => requestAnimationFrame(() => requestAnimationFrame(resolve)));
        await Promise.all([...node.getAnimations({ subtree: true }), ...node.parentElement.getAnimations()]
            .filter(animation => animation.effect.getTiming().iterations !== Infinity)
            .map(animation => animation.finished.catch(() => {})));
    });
    const panel = page.locator('.gamehub-modal [data-gamehub-panel]:visible');
    if (await panel.count()) {
        const bounds = await panel.boundingBox();
        const viewport = await page.locator('.gamehub-modal').boundingBox();
        const boardFirst = await panel.getAttribute('data-gamehub-panel') === 'board-first';
        assert.ok(Math.abs(bounds.y - viewport.y - (boardFirst ? 8 : 0)) <= 1, 'mobile Hub retains its top gap');
        assert.ok(bounds.y + bounds.height <= viewport.y + viewport.height - (boardFirst ? 8 : 0), 'mobile Hub fits visible height');
    }
}
async function inject(messages) {
    await page.evaluate(({ messages, event }) => messages.forEach(message => window.__dev.inject(event, message)),
        { messages, event: SERVER_EVENTS.NEW_CHAT_MESSAGE });
}
try {
    for (const scenario of scenarios) {
        const viewports = [[390, 844], [568, 320], [1440, 900]];
        if (scenario === scenarios[0]) viewports.push([300, 650]);
        if (scenario === 'catan/mid-game') viewports.push([1280, 1600]);
        for (const [width, height] of viewports) {
            await page.setViewportSize({ width, height });
            await page.goto(`${base}/dev/${scenario}?mode=view&seat=0`);
            await page.waitForFunction(() => Object.keys(window.__dev?.getState()?.players || {}).length);
            await openHub();
            const players = await page.evaluate(() => Object.values(window.__dev.getState().players));
            const date = new Date(); date.setDate(date.getDate() - 1); date.setHours(23, 30, 0, 0);
            const time = date.getTime();
            const gameType = scenario.split('/')[0];
            const me = { senderId: players[0].id, sender: '同名', senderSeat: 0, senderColor: getPlayerColor(gameType, players[0].color, 0) };
            const peer = { senderId: players[1].id, sender: '同名', senderSeat: 1, senderColor: getPlayerColor(gameType, players[1].color, 1) };
            await inject([
                { ...me, text: '我先出价，你们怎么看？', time },
                { ...me, text: '这两句应该连续显示。', time: time + 1000 },
                { ...peer, text: 'a'.repeat(100), time: time + 2000 },
                ...Array.from({ length: 20 }, (_, i) => ({ isSystem: true, sender: '系统', text: `回合记录 ${i + 1}：玩家出价，下一位玩家行动。\n本轮的结果保留在聊天记录中。`, time: time + (i + 3) * 1000 })),
                { isSystem: true, isPrivate: true, text: '你的私密结果：保留原有仅你可见标记。', time: time + 24000 },
                { senderId: 'fixture-spectator', sender: 'Alex', senderSeat: null, senderColor: '#64748b', text: '<script>alert(1)</script>', time: time + 25000 },
                { isSystem: true, systemType: 'restart', text: '房主重开了游戏', time: time + 840000 },
                { isSystem: true, text: '隔了 15 分钟：开启下一回合。', time: time + 1740000 },
                { isSystem: true, text: '跨日：新一天的游戏记录。', time: time + 1800000 },
            ]);
            const log = page.locator('[data-chat-scroll]:visible');
            await log.locator('[data-chat-message="self"]').first().waitFor();
            assert.equal(await log.locator('[data-chat-message="self"]').count(), 2, scenario);
            assert.equal(await log.locator('[data-chat-message="peer"]').count(), 2, scenario);
            assert.equal(await log.locator('[data-chat-avatar]').count(), 3, scenario);
            assert.ok(await log.locator('[data-chat-avatar]').evaluateAll(nodes => nodes.every(node => {
                const background = getComputedStyle(node).backgroundColor;
                return background !== 'rgb(255, 255, 255)' && background !== 'rgba(0, 0, 0, 0)';
            })), 'avatars have a colored fill');
            assert.equal(await log.locator('[data-chat-message="private"]').count(), 1);
            assert.ok(await log.locator('[data-chat-message="system"], [data-chat-message="private"]').evaluateAll(nodes =>
                nodes.every(node => {
                    const style = getComputedStyle(node);
                    return style.borderLeftWidth === style.borderRightWidth && style.boxShadow === 'none';
                })), 'system/private cards have an even border and no decorative shadow');
            assert.equal(await log.locator('[data-chat-message="restart"]').count(), 1);
            assert.equal(await log.locator('.cp-meta').filter({ hasText: '观战者' }).count(), 1);
            assert.ok(await log.locator('[data-chat-divider]').count() >= 3);
            for (const label of await log.locator('[data-chat-divider] time').allTextContents()) {
                assert.match(label, /^\d{2}\/\d{2}\/\d{4} · \d{2}:\d{2}$/);
            }
            assert.equal(await log.locator('script').count(), 0);
            assert.equal(await log.locator('[data-chat-message="self"]').first().evaluate(node => getComputedStyle(node).flexDirection), 'row-reverse');
            const geometry = await log.evaluate(node => ({
                width: node.clientWidth, scrollWidth: node.scrollWidth,
                cards: [...node.querySelectorAll('[data-chat-message]')].map(card => ({
                    width: card.clientWidth, scrollWidth: card.scrollWidth,
                })),
            }));
            assert.ok(geometry.scrollWidth <= geometry.width + 1, JSON.stringify({ scenario, width, geometry }));
            assert.ok(geometry.cards.every(card => card.scrollWidth <= card.width + 1), JSON.stringify({ scenario, width, geometry }));
            const filters = page.locator('.cp-root:visible');
            await filters.locator('[data-chat-filter="chat"]').click();
            assert.equal(await log.locator('[data-chat-message="system"], [data-chat-message="private"]').count(), 0);
            assert.equal(await log.locator('[data-chat-message="peer"], [data-chat-message="self"]').count(), 4);
            assert.equal(await log.locator('[data-chat-message="restart"]').count(), 1);
            assert.equal(await filters.locator('[data-chat-fold-toggle]').count(), 0);
            await filters.locator('[data-chat-filter="system"]').click();
            assert.equal(await log.locator('[data-chat-message="peer"], [data-chat-message="self"]').count(), 0);
            assert.equal(await log.locator('[data-chat-message="private"]').count(), 1);
            await filters.locator('[data-chat-fold-toggle]').click();
            const foldedGroup = log.locator('[data-chat-fold]').first();
            assert.match(await foldedGroup.locator('summary').textContent(), /20 条/);
            assert.equal(await foldedGroup.locator('[data-chat-message="system"]:visible').count(), 0);
            await foldedGroup.locator('summary').click();
            await foldedGroup.locator('[data-chat-message="system"]:visible').nth(19).waitFor();
            const desktopRules = page.getByRole('button', { name: '切换到规则', exact: true });
            const desktopChat = page.getByRole('button', { name: '切换到聊天', exact: true });
            if (await desktopRules.isVisible()) await desktopRules.click();
            else await page.getByRole('button', { name: '规则', exact: true }).click();
            if (await desktopChat.isVisible()) await desktopChat.click();
            else await mobileChatTab.click();
            assert.equal(await filters.locator('[data-chat-filter="system"]').getAttribute('aria-pressed'), 'true');
            assert.equal(await foldedGroup.getAttribute('open'), '');
            await log.evaluate(node => { node.scrollTop = node.scrollHeight; node.dispatchEvent(new Event('scroll')); document.dispatchEvent(new Event('visibilitychange')); });
            await inject([{ ...peer, text: '系统筛选下收到的聊天', time: time + 1800300 }]);
            await page.getByRole('button', { name: '1 条新聊天 · 查看 →', exact: true }).waitFor();
            assert.ok(await filters.locator('[data-chat-fold-toggle]').isVisible(), 'fold remains reachable while system view has human unread');
            assert.ok(await filters.evaluate(node => node.scrollWidth <= node.clientWidth + 1));
            await inject([{ isSystem: true, text: '系统筛选下新记录不影响聊天未读', time: time + 1800500 }]);
            assert.equal(await page.getByRole('button', { name: '1 条新聊天 · 查看 →', exact: true }).count(), 1);
            await page.getByRole('button', { name: '1 条新聊天 · 查看 →', exact: true }).click();
            await page.waitForFunction(() => !document.querySelector('[data-chat-jump]'));
            assert.equal(await filters.locator('[data-chat-filter="chat"]').getAttribute('aria-pressed'), 'true');
            await filters.locator('[data-chat-filter="all"]').click();
            await filters.locator('[data-chat-fold-toggle]').click();
            assert.equal(await log.locator('[data-chat-fold]').count(), 0);
            assert.ok(await log.evaluate(node => node.clientHeight >= 35), `${scenario} ${width}×${height}: log remains usable with filters`);
            assert.ok(await filters.evaluate(node => node.scrollWidth <= node.clientWidth + 1));
            const input = page.getByRole('textbox', { name: '聊天消息' });
            await input.fill('保留草稿');
            assert.ok(await input.evaluate(node => node.scrollHeight <= node.clientHeight + 1));
            await log.evaluate(node => {
                node.scrollTop = node.scrollHeight; node.dispatchEvent(new Event('scroll'));
                return new Promise(resolve => requestAnimationFrame(() => requestAnimationFrame(resolve)));
            });
            await log.evaluate(node => { node.scrollTop = 0; node.dispatchEvent(new Event('scroll')); });
            await inject([{ ...peer, text: '读旧消息时收到的新消息', time: time + 1801000 }]);
            await page.getByRole('button', { name: '1 条新消息 ↓', exact: true }).waitFor();
            assert.equal(await log.evaluate(node => node.scrollTop), 0);
            assert.equal(await input.inputValue(), '保留草稿');
            if (width === 390 && scenario === scenarios[0]) {
                await page.getByRole('button', { name: '1 条新消息 ↓', exact: true }).click();
                await page.getByRole('button', { name: '规则', exact: true }).click();
                await inject([{ isSystem: true, text: '规则页内的系统通知不增加未读数', time: time + 1802000 }]);
                assert.equal(await page.locator('[data-hub-unread]').count(), 0);
                await mobileChatTab.click();
                assert.equal(await input.inputValue(), '保留草稿');
            }
            if (scenario === scenarios[0] && width !== 568) {
                await log.evaluate(node => { node.scrollTop = 0; });
                await page.screenshot({ path: join(output, `gamehub-chat-${width}.jpg`), type: 'jpeg' });
            }
            const chatColors = await log.locator('[data-chat-avatar]').evaluateAll(nodes =>
                nodes.slice(0, 2).map(node => getComputedStyle(node).borderTopColor));
            if (gameType === 'catan') {
                assert.equal(chatColors[0], await page.locator('svg path[fill="oklch(0.55 0.20 25)"]').first()
                    .evaluate(node => getComputedStyle(node).fill), 'Catan ring matches the actual board piece');
            }
            const closeHub = page.getByRole('button', { name: '关闭聊天和规则', exact: true });
            if (await closeHub.isVisible()) await closeHub.click();
            await page.getByRole('button', { name: '更多操作', exact: true }).click();
            await page.locator('#game-more-menu').getByRole('button', { name: /^成员/ }).click();
            const members = page.locator('.game-members-dialog');
            await members.waitFor();
            const memberColors = await members.locator('.game-member-avatar').evaluateAll(nodes =>
                nodes.slice(0, 2).map(node => getComputedStyle(node).borderTopColor));
            assert.deepEqual(memberColors, chatColors, `${scenario}: Members and chat rings match`);
            assert.ok(await members.locator('.game-member-avatar').evaluateAll(nodes => nodes.every(node =>
                getComputedStyle(node).backgroundColor !== 'rgba(0, 0, 0, 0)')), 'Members retain colored fill');
            if (gameType === 'catan' && width === 390) {
                await page.screenshot({ path: join(output, 'gamehub-members-catan-390.jpg'), type: 'jpeg' });
            }
            await page.getByRole('button', { name: '关闭房间面板', exact: true }).click();
            results.push({ scenario, width, height, status: 'PASS' });
            await writeFile(join(output, 'results.json'), JSON.stringify({ results, errors }, null, 2));
        }
    }
    await page.evaluate(() => localStorage.setItem('onlinegames.theme', 'dark'));
    for (const [width, height] of [[390, 844], [1440, 900]]) {
        await page.setViewportSize({ width, height });
        await page.goto(`${base}/dev/no-thanks/fresh?mode=view&seat=0`);
        await openHub();
        const me = await page.evaluate(() => window.__dev.getState().players[0]);
        await inject([
            { senderId: me.id, sender: me.name, senderColor: '#ff3b30', text: 'a'.repeat(100), time: Date.now() },
            { isSystem: true, text: '系统记录：玩家决定跳过，等待下一位玩家。', time: Date.now() },
            { isSystem: true, text: '系统记录：下一张牌已揭示。', time: Date.now() },
            { isSystem: true, isPrivate: true, text: '仅你可见：私密结果。', time: Date.now() },
        ]);
        const log = page.locator('[data-chat-scroll]:visible');
        await log.locator('[data-chat-message="self"]').waitFor();
        assert.ok(await log.evaluate(node => node.scrollWidth <= node.clientWidth + 1));
        await page.screenshot({ path: join(output, `gamehub-chat-dark-${width}.jpg`), type: 'jpeg' });
        await page.locator('.cp-root:visible [data-chat-filter="system"]').click();
        await page.locator('.cp-root:visible [data-chat-fold-toggle]').click();
        await log.locator('[data-chat-fold] summary').first().click();
        assert.ok(await log.locator('[data-chat-message="system"]:visible').count() >= 2);
        await page.screenshot({ path: join(output, `gamehub-chat-dark-folded-${width}.jpg`), type: 'jpeg' });
        results.push({ scenario: 'no-thanks/fresh', theme: 'dark', width, height, status: 'PASS' });
    }
    // Exercise the documented recovery event on a frozen scenario with a full queue.
    await page.setViewportSize({ width: 390, height: 844 });
    await page.goto(`${base}/dev/for-sale/opening-bid?mode=view&seat=0`);
    await openHub();
    const historyId = 'fixture-history';
    const historyEntry = seq => ({ id: `${historyId}:${seq}`, historyId, seq, time: Date.now(),
        senderId: 'fixture-peer', sender: 'Peer', senderSeat: 1, senderColor: '#007aff', text: `历史记录 ${seq}`, isSystem: seq % 3 !== 0 });
    const recover = async (firstSeq, messages) => page.evaluate(({ event, snapshot }) => window.__dev.inject(event, snapshot), {
        event: SERVER_EVENTS.CHAT_HISTORY, snapshot: { gameId: 'for-sale', roomId: 'DEV', historyId, firstSeq, messages },
    });
    await recover(1, Array.from({ length: 500 }, (_, index) => historyEntry(index + 1)));
    const recoveryLog = page.locator('[data-chat-scroll]:visible');
    await recoveryLog.locator('[data-chat-entry]').nth(499).waitFor();
    assert.equal(await page.locator('[data-chat-jump]:visible').count(), 0, 'initial history is quiet');
    const savedAnchor = await recoveryLog.evaluate(node => {
        const entry = node.querySelector('[data-chat-entry="fixture-history:260"]');
        node.scrollTop += entry.getBoundingClientRect().top - node.getBoundingClientRect().top;
        node.dispatchEvent(new Event('scroll'));
        return { id: entry.dataset.chatEntry, offset: entry.getBoundingClientRect().top - node.getBoundingClientRect().top };
    });
    await recover(2, Array.from({ length: 500 }, (_, index) => historyEntry(index + 2)));
    await page.getByRole('button', { name: '1 条新消息 ↓', exact: true }).waitFor();
    const recoveredOffset = await recoveryLog.evaluate((node, id) =>
        [...node.querySelectorAll('[data-chat-entry]')].find(entry => entry.dataset.chatEntry === id).getBoundingClientRect().top
        - node.getBoundingClientRect().top, savedAnchor.id);
    assert.ok(Math.abs(recoveredOffset - savedAnchor.offset) <= 2, 'head eviction preserves visible message position');
    assert.equal(await recoveryLog.locator('[data-chat-entry]').count(), 500);
    await recover(1000, Array.from({ length: 500 }, (_, index) => historyEntry(index + 1000)));
    await recoveryLog.getByText('只显示近期房间消息。较早的记录已移除。', { exact: true }).waitFor();
    assert.equal(await recoveryLog.evaluate(node => node.scrollTop), 0, 'expired anchor shows oldest retained record');
    results.push({ scenario: 'for-sale/opening-bid', mode: 'history-recovery-fixture', status: 'PASS' });
    await page.evaluate(() => localStorage.setItem('onlinegames.theme', 'light'));
    await page.setViewportSize({ width: 390, height: 844 });
    await page.goto(`${base}/dev/for-sale/opening-bid?mode=live&seat=0`);
    await openHub();
    // Hold only this page's real acknowledgement to exercise a filter + responsive remount race.
    await page.evaluate(async event => {
        const moduleUrl = performance.getEntriesByType('resource').find(entry => entry.name.includes('/core/services/socket.js'))?.name;
        if (!moduleUrl) throw new Error('Could not locate the application socket module');
        const { socket } = await import(moduleUrl);
        if (!socket.connected) throw new Error('The application socket module is not connected');
        const emit = socket.emit;
        socket.emit = function (name, ...args) {
            if (name === event && typeof args.at(-1) === 'function') {
                const acknowledge = args.at(-1);
                args[args.length - 1] = (...reply) => { window.__releaseChatAck = () => acknowledge(...reply); };
            }
            return emit.call(this, name, ...args);
        };
        window.__restoreChatEmit = () => { socket.emit = emit; };
    }, CLIENT_EVENTS.CHAT_MESSAGE);
    const input = page.getByRole('textbox', { name: '聊天消息' });
    await input.fill('联机发送验证');
    await page.getByRole('button', { name: '发送消息', exact: true }).click();
    await page.locator('[data-chat-message="self"]').filter({ hasText: '联机发送验证' }).waitFor();
    await page.waitForFunction(() => window.__releaseChatAck);
    await page.locator('.cp-root:visible [data-chat-filter="system"]').click();
    await page.setViewportSize({ width: 1440, height: 900 });
    await openHub();
    assert.equal(await page.locator('.cp-root:visible [data-chat-filter="system"]').getAttribute('aria-pressed'), 'true');
    await page.evaluate(() => { window.__releaseChatAck(); window.__restoreChatEmit(); });
    await page.waitForFunction(() => document.querySelector('.cp-root [data-chat-filter="all"][aria-pressed="true"]') && !document.querySelector('.cp-input').value);
    assert.equal(await page.locator('[data-chat-jump]:visible').count(), 0);
    results.push({ scenario: 'for-sale/opening-bid', mode: 'live-send-filter-remount', status: 'PASS' });
    // Hold a second real send: remount in the same filter, then read old records before its ack.
    await page.evaluate(() => { delete window.__releaseChatAck; });
    await page.evaluate(async event => {
        const moduleUrl = performance.getEntriesByType('resource').find(entry => entry.name.includes('/core/services/socket.js'))?.name;
        const { socket } = await import(moduleUrl);
        const emit = socket.emit;
        socket.emit = function (name, ...args) {
            if (name === event && typeof args.at(-1) === 'function') {
                const acknowledge = args.at(-1);
                args[args.length - 1] = (...reply) => { window.__releaseChatAck = () => acknowledge(...reply); };
            }
            return emit.call(this, name, ...args);
        };
        window.__restoreChatEmit = () => { socket.emit = emit; };
    }, CLIENT_EVENTS.CHAT_MESSAGE);
    await input.fill('同一筛选的回执验证');
    await page.getByRole('button', { name: '发送消息', exact: true }).click();
    await page.waitForFunction(() => window.__releaseChatAck);
    // Display-only inbound fixtures; live mode intentionally has no frozen-preview hook.
    await page.evaluate(async event => {
        const moduleUrl = performance.getEntriesByType('resource').find(entry => entry.name.includes('/core/services/socket.js'))?.name;
        const { socket } = await import(moduleUrl);
        for (let index = 0; index < 12; index++) socket.emitEvent([event, {
            isSystem: true, text: `回执阅读位置检查 ${index + 1}`, time: Date.now() + index,
        }]);
    }, SERVER_EVENTS.NEW_CHAT_MESSAGE);
    // Disable this page's observer while remounting so its resize cannot mask an ack effect bug.
    await page.evaluate(() => { window.__restoreResizeObserver = window.ResizeObserver; window.ResizeObserver = undefined; });
    await page.getByRole('button', { name: '切换到规则', exact: true }).click();
    await page.getByRole('button', { name: '切换到聊天', exact: true }).click();
    const ackLog = page.locator('[data-chat-scroll]:visible');
    await ackLog.evaluate(node => { node.scrollTop = 0; node.dispatchEvent(new Event('scroll')); });
    assert.ok(await ackLog.evaluate(node => node.scrollHeight > node.clientHeight));
    await page.evaluate(() => { window.__releaseChatAck(); window.__restoreChatEmit(); });
    await page.waitForFunction(() => !document.querySelector('.cp-input').value);
    assert.ok(await ackLog.evaluate(node => node.scrollHeight - node.clientHeight - node.scrollTop <= 1), 'same-filter remount follows latest on acknowledgement');
    await page.evaluate(() => { window.ResizeObserver = window.__restoreResizeObserver; });
    results.push({ scenario: 'for-sale/opening-bid', mode: 'live-send-same-filter-scroll', status: 'PASS' });
    await page.setViewportSize({ width: 390, height: 844 });
    await openHub();
    assert.equal(await input.inputValue(), '');
    await page.getByRole('button', { name: '关闭聊天和规则', exact: true }).click();
    await page.getByRole('button', { name: '更多操作', exact: true }).click();
    await page.getByRole('button', { name: '重开一局', exact: true }).click();
    await page.getByRole('button', { name: '确定', exact: true }).click();
    await openHub();
    await page.locator('[data-chat-message="restart"]').waitFor();
    assert.equal(await page.locator('[data-chat-message="self"]').filter({ hasText: '联机发送验证' }).count(), 1);
    results.push({ scenario: 'for-sale/opening-bid', mode: 'live', status: 'PASS' });
    await page.getByRole('button', { name: '关闭聊天和规则', exact: true }).click();
    const roomLabel = await page.locator('#game-more-menu button[aria-label^="复制房间号 "]').getAttribute('aria-label');
    const liveRoomId = roomLabel.split(' ').at(-1);
    // Full navigation reloads the client and returns through the production room route.
    await page.goto(`${base}/for-sale/${liveRoomId}/play`);
    // Other fixture seats disconnect on reload, so the offline notice can cover the opener.
    await page.locator('[data-game-hub-trigger]:visible').press('Enter');
    await page.locator('[data-chat-scroll]:visible').waitFor();
    await page.locator('[data-chat-message="self"]').filter({ hasText: '联机发送验证' }).waitFor();
    assert.equal(await page.locator('[data-chat-message="self"]').filter({ hasText: '联机发送验证' }).count(), 1);
    assert.equal(await page.locator('[data-chat-message="restart"]').count(), 1);
    assert.equal(await page.locator('[data-chat-jump]:visible').count(), 0);
    results.push({ scenario: 'for-sale/opening-bid', mode: 'live-refresh-history', status: 'PASS' });
    await page.evaluate(async ({ event, roomId }) => {
        const moduleUrl = performance.getEntriesByType('resource').find(entry => entry.name.includes('/core/services/socket.js'))?.name;
        const { socket } = await import(moduleUrl);
        await new Promise((resolve, reject) => socket.timeout(5000).emit(event, { gameType: 'for-sale', roomId }, (error, reply) => error ? reject(error) : resolve(reply)));
    }, { event: CLIENT_EVENTS.DEV_DESTROY_ROOM, roomId: liveRoomId });
    await page.goto(`${base}/dev/for-sale/opening-bid?mode=view&seat=0`);
    await page.waitForFunction(() => window.__dev?.getState());
    await page.setViewportSize({ width: 390, height: 650 });
    await openHub();
    assert.ok(await page.evaluate(() => document.documentElement.scrollHeight > innerHeight), 'fixture page overflows');
    const originalScroll = await page.evaluate(() => scrollY);
    await page.mouse.move(180, 600);
    await page.mouse.wheel(0, 450);
    await page.waitForTimeout(200); // Browser wheel scrolling settles asynchronously.
    assert.equal(await page.evaluate(() => scrollY), originalScroll, 'backdrop wheel cannot scroll background');
    await inject(Array.from({ length: 20 }, (_, index) => ({ isSystem: true, text: `滚动检查 ${index + 1}`, time: Date.now() + index })));
    const scrollLog = page.locator('[data-chat-scroll]:visible');
    await scrollLog.evaluate(node => { node.scrollTop = 0; node.dispatchEvent(new Event('scroll')); });
    await scrollLog.hover();
    await page.mouse.wheel(0, 450);
    await page.waitForFunction(() => document.querySelector('[data-chat-scroll]').scrollTop > 0);
    await scrollLog.evaluate(node => { node.scrollTop = node.scrollHeight; });
    await page.mouse.wheel(0, 450);
    await page.waitForTimeout(200);
    assert.equal(await page.evaluate(() => scrollY), originalScroll, 'log boundary cannot scroll background');
    await page.getByRole('button', { name: '规则', exact: true }).click();
    const ruleLog = page.getByLabel('游戏规则正文', { exact: true });
    await ruleLog.evaluate(node => { node.scrollTop = 0; });
    await ruleLog.hover();
    await page.mouse.wheel(0, 450);
    await page.waitForFunction(() => document.querySelector('.gamehub-modal .rp-root').scrollTop > 0);
    await ruleLog.evaluate(node => { node.scrollTop = node.scrollHeight; });
    await page.mouse.wheel(0, 450);
    await page.waitForTimeout(200);
    assert.equal(await page.evaluate(() => scrollY), originalScroll, 'rules boundary cannot scroll background');
    await mobileChatTab.click();
    await page.getByRole('textbox', { name: '聊天消息' }).focus();
    await page.setViewportSize({ width: 390, height: 350 });
    assert.equal(await page.getByRole('button', { name: '收起聊天和规则', exact: true }).count(), 0);
    await page.locator('[data-gamehub-backdrop]').click({ position: { x: 2, y: 2 } });
    await page.locator('.gamehub-modal').waitFor({ state: 'detached' });
    await page.setViewportSize({ width: 390, height: 650 });
    await page.mouse.move(180, 600);
    await page.mouse.wheel(0, 450);
    await page.waitForFunction(start => scrollY > start, originalScroll);
    results.push({ scenario: 'for-sale/opening-bid', mode: 'mobile-background-scroll-lock', status: 'PASS' });
    assert.deepEqual(errors, []);
    console.log(JSON.stringify({ results, errors, output }));
} catch (error) {
    console.error(error);
    console.error(await page.evaluate(() => ({ url: location.href,
        logs: [...document.querySelectorAll('[data-chat-scroll]')].map(node => ({ top: node.scrollTop, height: node.clientHeight, scrollHeight: node.scrollHeight })),
        jump: [...document.querySelectorAll('[data-chat-jump]')].map(node => node.textContent),
    })).catch(() => ({ url: page.url(), diagnostic: 'page was navigating' })));
    await page.screenshot({ path: join(output, 'gamehub-chat-failure.jpg'), type: 'jpeg' });
    throw error;
} finally {
    await writeFile(join(output, 'results.json'), JSON.stringify({ results, errors }, null, 2));
    await browser.close();
}
