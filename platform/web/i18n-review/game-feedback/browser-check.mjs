import assert from 'node:assert/strict';
import { mkdir, readFile, writeFile } from 'node:fs/promises';
import { resolve } from 'node:path';
import { chromium } from 'playwright';
import { CLIENT_EVENTS, SERVER_EVENTS } from '../../../../shared/events.js';
import { GAME_ERROR_CODES } from '../../../../shared/game-error-codes.js';
import { translate } from '../../src/i18n/runtime.js';

const base = process.env.GAME_FEEDBACK_DEV_URL || 'http://127.0.0.1:5192';
const output = '.browser-check/game-feedback-applied';
const locales = ['zh-CN', 'zh-TW', 'en'];
const scenario = '/dev/for-sale/opening-bid?mode=view&seat=0&capture=1';
const playRoute = '/for-sale/Q46X/play';
const socketModule = '/src/core/services/socket.js';
const prefix = 'common:gameFeedback.';
const nav = 'common:navigation.backToLobby';
const unavailable = 'common:gameFeedback.unavailableBody';
const reconnecting = 'room:connection.reconnecting';
const restoredRejected = 'room:feedback.roomOrMemberMissing';
const dismiss = 'common:notifications.dismiss';
const errors = [
    [GAME_ERROR_CODES.INVALID_ACTION, '无效操作请求'],
    [GAME_ERROR_CODES.SPECTATOR_ACTION, '观战者发出对局操作'],
    [GAME_ERROR_CODES.ACTION_EXPIRED, '操作计时结束'],
    [GAME_ERROR_CODES.ACTION_FAILED, '处理操作时发生内部错误'],
    [GAME_ERROR_CODES.STATE_SYNC_FAILED, '无法同步对局状态'],
    [GAME_ERROR_CODES.AUTOMATIC_ACTION_FAILED, '计时结束后自动操作失败'],
];
const scenes = [
    ['bootstrap', '首次启动失败', [prefix + 'bootstrapFailed']],
    ['loading', '游戏模块仍在下载', [prefix + 'loading']],
    ['load-failed', '游戏模块下载失败', [prefix + 'loadFailed', prefix + 'loadBody', nav]],
    ['unknown', '游戏路由不存在', [prefix + 'unknown', prefix + 'unknownBody', nav]],
    ['unavailable', '游戏暂不可用', [prefix + 'unavailable', unavailable, nav]],
    ['self', '自己断线，等待自动重连', [reconnecting]],
    ['peer-single', '一名其他玩家掉线', [prefix + 'offlinePlayers_one', prefix + 'dismissOffline']],
    ['peer-plural', '两名其他玩家掉线', [prefix + 'offlinePlayers_other', prefix + 'dismissOffline']],
    ['restore-timeout', '恢复对局请求超时', [prefix + 'restoreTimeout', dismiss]],
    ['restore-rejected', '恢复对局请求被拒绝', [restoredRejected, dismiss]],
    ...errors.map(([code, title]) => [code, title, [prefix + 'errors.' + code, dismiss]]),
    ['restore-ack-rejected', '仅回执拒绝恢复请求', ['room:feedback.serverRequestFailed', dismiss]],
    ['early-disconnect', '首次恢复确认前断线', [reconnecting]],
];

const escape = value => String(value).replaceAll('&', '&amp;').replaceAll('<', '&lt;')
    .replaceAll('>', '&gt;').replaceAll('"', '&quot;');

await mkdir(output, { recursive: true });
const browser = await chromium.launch({ channel: 'chrome', headless: true });
const captures = [];
const failures = [];

try {
    await Promise.all(locales.map(async locale => {
        const t = (key, params) => translate(key, locale, params);
        const context = await browser.newContext({ viewport: { width: 390, height: 844 }, reducedMotion: 'reduce' });
        const session = await context.request.get(base + '/api/session');
        assert.ok(session.ok(), 'local session endpoint');
        let initialState;
        async function pageFor({ rejoin, width = 390 } = {}) {
            const page = await context.newPage();
            await page.setViewportSize({ width, height: width === 320 ? 700 : 844 });
            page.setDefaultTimeout(12_000);
            page.on('pageerror', error => failures.push([locale, page.url(), error.message]));
            if (rejoin) {
                await page.addInitScript(state => {
                    if (location.pathname === '/for-sale/Q46X/play') history.replaceState({
                        usr: { gameState: state }, key: 'feedback-check', idx: 0,
                    }, '');
                }, initialState);
                // Drive only the outbound fixture. All status text and components come from the app.
                await page.route('**/src/core/services/socket.js*', async route => {
                    const response = await route.fetch();
                    const source = await response.text();
                    const anchor = 'if (_previewMode) {';
                    assert.ok(source.includes(anchor));
                    const fixture = 'if (args[0] === ' + JSON.stringify(CLIENT_EVENTS.REJOIN_ROOM) + ') {' +
                        'window.__feedbackRejoins = (window.__feedbackRejoins || 0) + 1; const afterDrop = !!window.__feedbackDropped;' +
                        'socket.flags = {}; const path = location.pathname; const ack = args[2];' +
                        'setTimeout(() => { if (location.pathname !== path) return;' + rejoin + '}, 120); return socket; } ';
                    await route.fulfill({ response, body: source.replace(anchor, fixture + anchor) });
                });
            }
            return page;
        }
        const open = (page, path) => page.goto(base + path + (path.includes('?') ? '&' : '?') + 'locale=' + locale,
            { waitUntil: 'domcontentloaded' });
        const board = page => page.locator('[data-game-hub-trigger]:visible').first();
        const toast = page => page.locator('[data-toast-type="error"]');
        const notice = page => page.locator('[data-offline-notice]');
        async function shot(page, id, text, scope = page) {
            try {
                await scope.getByText(text, { exact: true }).waitFor();
            } catch (error) {
                const visible = await page.locator('body').innerText();
                throw new Error(locale + ' ' + id + ' at ' + page.url() + ': ' + visible.slice(0, 300), { cause: error });
            }
            assert.ok(await page.evaluate(() => document.documentElement.scrollWidth <= innerWidth + 1), id + ' overflows');
            await page.screenshot({ path: output + '/' + id + '-' + locale + '.png', animations: 'disabled' });
            captures.push({ locale, id });
        }
        const inbound = (page, event, ...args) => page.evaluate(async ({ path, event, args }) => {
            const { socket } = await import(path);
            socket.emitEvent([event, ...args]);
        }, { path: socketModule, event, args });

        {
            const page = await pageFor();
            await page.route('**/api/session', route => route.fulfill({ status: 503, json: {} }));
            await open(page, '/');
            await shot(page, 'bootstrap', t(prefix + 'bootstrapFailed'), page.getByRole('alert'));
            assert.equal(await page.locator('html').getAttribute('lang'), locale);
            await page.close();
        }
        {
            const page = await pageFor();
            let release;
            const gate = new Promise(resolve => { release = resolve; });
            await page.route('**/games/for-sale/frontend/index.js*', async route => { await gate; await route.continue(); });
            await open(page, scenario);
            await shot(page, 'loading', t(prefix + 'loading'), page.getByRole('status'));
            release();
            await board(page).waitFor();
            assert.equal(await page.getByText(t(prefix + 'loading'), { exact: true }).count(), 0);
            initialState = await page.evaluate(() => ({ ...window.__dev.getState(), roomId: 'Q46X' }));
            await page.close();
        }
        const success = 'if (typeof ack === "function") ack(null, { success: true });';
        {
            const page = await pageFor({ rejoin: success });
            const moduleRequest = '**/games/for-sale/frontend/index.js*';
            await page.route(moduleRequest, route => route.abort('failed'));
            await open(page, playRoute);
            await shot(page, 'load-failed', t(prefix + 'loadFailed'), page.getByRole('alert'));
            await page.getByText(t(prefix + 'loadBody'), { exact: true }).waitFor();
            await page.getByRole('button', { name: t(nav), exact: true }).click();
            await page.waitForURL(url => url.pathname === '/');
            await page.unroute(moduleRequest);
            await open(page, playRoute);
            await board(page).waitFor();
            await page.close();
        }
        for (const id of ['unknown', 'unavailable']) {
            const page = id === 'unknown' ? await pageFor() : await pageFor({ rejoin: success });
            await open(page, id === 'unknown' ? '/no-such-game/Q46X/play' : playRoute);
            if (id === 'unavailable') {
                await board(page).waitFor();
                await inbound(page, SERVER_EVENTS.GAMES_AVAILABLE, []);
            }
            await shot(page, id, t(prefix + id), page.getByRole('alert'));
            if (id === 'unavailable') await page.getByRole('alert').getByText(t(unavailable), { exact: true }).waitFor();
            await page.getByRole('button', { name: t(nav), exact: true }).click();
            await page.waitForURL(url => url.pathname === '/');
            await page.close();
        }
        for (const [id, fixture, key] of [
            ['restore-timeout', 'ack(new Error("fixture timeout"));', prefix + 'restoreTimeout'],
            ['restore-rejected', 'socket.emitEvent([' + JSON.stringify(SERVER_EVENTS.REJOIN_FAILED) + ']);', restoredRejected],
            ['restore-ack-rejected', 'ack(null, { success: false, code: "server_request_failed" });', 'room:feedback.serverRequestFailed'],
        ]) {
            const page = await pageFor({ rejoin: fixture });
            await open(page, playRoute);
            await shot(page, id, t(key), toast(page));
            if (id === 'restore-rejected') await page.waitForURL(url => url.pathname === '/for-sale');
            await page.close();
        }
        for (const [id, fixture] of [
            ['self', success],
            ['early-disconnect', 'if (afterDrop) ack(null, { success: true }); else window.__feedbackFirstAck = ack;'],
        ]) {
            const page = await pageFor({ rejoin: fixture, width: 320 });
            await open(page, playRoute);
            await board(page).waitFor();
            await page.evaluate(async path => {
                const { socket } = await import(path);
                socket.io.reconnectionDelay(3800);
                socket.io.reconnectionDelayMax(3800);
                socket.io.randomizationFactor(0);
                window.__feedbackSocket = socket;
            }, socketModule);
            await page.waitForFunction(() => window.__feedbackSocket.connected);
            if (id === 'early-disconnect') await page.waitForFunction(() => typeof window.__feedbackFirstAck === 'function');
            const requestsBeforeDrop = await page.evaluate(() => window.__feedbackRejoins);
            await page.evaluate(() => {
                window.__feedbackDropped = true;
                window.__feedbackSocket.io.engine.close();
            });
            await shot(page, id, t(reconnecting), notice(page));
            await page.waitForFunction(() => window.__feedbackSocket.connected);
            await page.waitForFunction(previous => window.__feedbackRejoins > previous, requestsBeforeDrop);
            await notice(page).waitFor({ state: 'detached' });
            if (id === 'early-disconnect') {
                await page.waitForFunction(() => typeof window.__feedbackFirstAck === 'function');
                await page.evaluate(() => window.__feedbackFirstAck(new Error('obsolete timeout')));
                assert.equal(await toast(page).count(), 0);
            }
            await page.close();
        }
        {
            const page = await pageFor({ width: 320 });
            await open(page, scenario);
            await board(page).waitFor();
            const players = [
                { playerId: 'peer1', name: 'Lee、Jr', seated: true, online: false },
                { playerId: 'peer2', name: 'June', seated: true, online: false },
                { playerId: 'spectator', name: 'Watch', seated: false, online: false },
            ];
            const names = locale === 'en' ? 'Lee、Jr and June' : 'Lee、Jr 和 June';
            const roster = (gameType, members) => inbound(page, SERVER_EVENTS.ROOM_UPDATED, {
                id: 'DEV', gameType, players: members,
            });
            await roster('catan', players);
            assert.equal(await notice(page).count(), 0);
            await roster('for-sale', players.slice(0, 1));
            await shot(page, 'peer-single', t(prefix + 'offlinePlayers', { names: 'Lee、Jr', count: 1 }), notice(page));
            await roster('for-sale', players);
            await shot(page, 'peer-plural', t(prefix + 'offlinePlayers', { names, count: 2 }), notice(page));
            await notice(page).getByRole('button', { name: t(prefix + 'dismissOffline') }).click();
            await notice(page).waitFor({ state: 'detached' });
            await roster('for-sale', [...players].reverse());
            assert.equal(await notice(page).count(), 0);
            await board(page).click();
            await page.close();
        }
        {
            const page = await pageFor();
            await open(page, scenario);
            await board(page).waitFor();
            for (const [code] of errors) {
                await inbound(page, SERVER_EVENTS.GAME_ERROR, '旧版客户端的错误文字', code);
                await shot(page, code, t(prefix + 'errors.' + code), toast(page));
                await toast(page).getByRole('button').click();
                await toast(page).waitFor({ state: 'detached' });
            }
            const code = GAME_ERROR_CODES.ACTION_EXPIRED;
            await inbound(page, SERVER_EVENTS.GAME_ERROR, '旧版客户端的错误文字', code);
            const errorKey = prefix + 'errors.' + code;
            await toast(page).getByText(t(errorKey), { exact: true }).waitFor();
            const element = await toast(page).elementHandle();
            const nextLocale = locales[(locales.indexOf(locale) + 1) % locales.length];
            await page.evaluate(value => window.dispatchEvent(new StorageEvent('storage', {
                key: 'boardgames.locale', newValue: value,
            })), nextLocale);
            await toast(page).getByText(translate(errorKey, nextLocale), { exact: true }).waitFor();
            assert.ok(await element.evaluate(node => node.isConnected));
            await toast(page).getByRole('button').click();
            await toast(page).waitFor({ state: 'detached' });
            await inbound(page, SERVER_EVENTS.GAME_ERROR, 'Legacy engine error');
            await toast(page).getByText('Legacy engine error', { exact: true }).waitFor();
            await page.close();
        }
        await context.close();
    }));
} finally {
    await browser.close();
    await writeFile(output + '/results.json', JSON.stringify({ captures, failures }, null, 2));
}

assert.deepEqual(failures, []);
assert.equal(captures.length, scenes.length * locales.length);
async function source(locale, key) {
    const [namespace, setting] = key.split(':');
    const field = setting.split('.').at(-1).replace(/_(one|other)$/, locale === 'en' ? '$&' : '');
    const file = 'platform/web/src/i18n/locales/' + locale + '/' + namespace + '.json';
    const contents = (await readFile(file, 'utf8')).split(/\r?\n/);
    const line = contents.findIndex(row => row.trimStart().startsWith('"' + field + '":')) + 1;
    assert.ok(line, locale + ': ' + key);
    const absolute = resolve(file).replaceAll('\\', '/');
    return '<a href="vscode://file/' + encodeURI(absolute) + ':' + line + '">' + file + ':' + line + '</a>';
}
const sections = [];
for (const [index, [id, title, keys]] of scenes.entries()) {
    const columns = [];
    for (const locale of locales) {
        const links = await Promise.all(keys.map(key => source(locale, key)));
        const png = id + '-' + locale + '.png';
        columns.push('<article><h3>' + locale + '</h3><a href="' + png + '"><img loading="lazy" src="' + png +
            '" alt="' + escape(title + ' ' + locale) + '"></a><ul><li>' + links.join('</li><li>') + '</li></ul></article>');
    }
    sections.push('<section id="' + id + '"><h2>' + (index + 1) + '. ' + escape(title) +
        '</h2><div class="shots">' + columns.join('') + '</div></section>');
}
const index = scenes.map(([id, title], i) => '<li><a href="#' + id + '">' + (i + 1) + '. ' + escape(title) + '</a></li>').join('');
await writeFile(output + '/index.html', '<!doctype html><html lang="zh-CN"><meta charset="utf-8">' +
    '<meta name="viewport" content="width=device-width,initial-scale=1"><title>局内异常提示三语验收</title><style>' +
    'body{max-width:1160px;padding:24px;margin:auto;color:#172033;background:#f6f8fc;font:16px/1.55 system-ui,sans-serif}' +
    'section{background:#fff;border:1px solid #dce3ed;border-radius:12px;padding:20px;margin:24px 0}' +
    'nav ul{display:flex;gap:8px 24px;flex-wrap:wrap}.shots{display:grid;grid-template-columns:repeat(3,minmax(0,1fr));gap:16px}' +
    '.shots img{width:100%;height:auto;border:1px solid #dce3ed}li a{overflow-wrap:anywhere}' +
    '@media(max-width:740px){.shots{grid-template-columns:1fr}}</style>' +
    '<h1>局内异常提示三语验收</h1><p>实际页面与正式词典，网络和服务端事件按场景模拟。' +
    '点文件行号可以打开编辑位置。</p><nav><ul>' + index + '</ul></nav>' + sections.join('\n') + '</html>');
console.log('Captured ' + captures.length + ' applied game feedback screenshots.');
