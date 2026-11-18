import assert from 'node:assert/strict';
import { mkdir, readFile, writeFile } from 'node:fs/promises';
import { resolve } from 'node:path';
import { chromium } from 'playwright';
import { appendChatMessage, getChatHistory } from '../../../../platform/server/src/core/ChatHistory.js';
import { SERVER_EVENTS } from '../../../../shared/events.js';
import { SYSTEM_CHAT_CODES } from '../../../../shared/system-chat-message.js';
import { translate } from '../../src/i18n/runtime.js';

const base = process.env.GAME_FEEDBACK_DEV_URL || 'http://127.0.0.1:5192';
const output = '.browser-check/system-messages-applied';
const locales = ['zh-CN', 'zh-TW', 'en'];
const scenario = '/dev/for-sale/opening-bid?mode=view&seat=0&capture=1';
const scenes = [
    ['restart', '房主重开后的分界', '房主重开后，在原房间聊天记录中加入分界，之前的消息仍看得到。', 'restart'],
    ['return', '玩家回到游戏', '模拟服务端旧协议中的玩家重返事件，保留原昵称。', 'playerReentered'],
    ['history', '刷新后的混合历史', '新消息按当前语言显示，旧字符串原样回补。相同记录的推送和历史包共用 ID。', 'restart', 'playerReentered'],
    ['literal', '昵称含特殊字符', '这名玩家的昵称包含 {{wood}} 和尖括号，聊天中按昵称原样显示。', 'playerReentered'],
    ['private-owner', '原接收者查看历史', '使用服务端历史过滤函数，为原接收者回补之前的私密记录。', 'restart'],
    ['private-other', '另一名成员查看历史', '同一份历史由相同函数按另一名成员身份过滤。两人均收到公共重开记录。', 'restart'],
];
const source = {
    restart: ['platform/server/src/handlers/gameHandlers.js:264', 'platform/web/src/components/game/ChatPanel.jsx:176'],
    playerReentered: ['platform/server/src/handlers/gameHandlers.js:317', 'platform/server/src/handlers/gameHandlers.js:323', 'platform/web/src/components/game/ChatPanel.jsx:180'],
};
const escape = value => String(value).replaceAll('&', '&amp;').replaceAll('<', '&lt;')
    .replaceAll('>', '&gt;').replaceAll('"', '&quot;');
const expected = (kind, locale, playerName) =>
    translate('chat:systemMessages.' + kind, locale, { playerName });

const room = { gameType: 'for-sale', id: 'DEV' };
const player = { senderId: 'review-peer', sender: 'Alex', senderSeat: 1 };
const store = payload => appendChatMessage(room, payload);
const before = store({ ...player, text: 'Ready for another round?' });
const privateMessage = appendChatMessage(room, {
    isSystem: true, isPrivate: true, text: 'Only you received this result.',
}, ['owner']);
const restart = store({ isSystem: true, systemType: 'restart', text: '房主重开了游戏', message: { code: SYSTEM_CHAT_CODES.RESTART } });
const returned = store({ isSystem: true, text: 'Alex 已重新进入游戏', message: { code: SYSTEM_CHAT_CODES.PLAYER_REENTERED, params: { playerName: 'Alex' } } });
const legacy = store({ isSystem: true, text: 'Mira 已重新进入游戏' });
// Simulate newer or malformed wire records for the client fallback.
const unknown = { ...store({ isSystem: true, text: 'Legacy fallback for an unknown code.' }), message: { code: 'futureCode' } };
const missing = { ...store({ isSystem: true, text: 'Legacy fallback for a missing name.' }), message: { code: SYSTEM_CHAT_CODES.PLAYER_REENTERED } };
const literalName = 'Lee {{wood}} <Alex>';
const literal = store({
    isSystem: true, text: literalName + ' 已重新进入游戏',
    message: { code: SYSTEM_CHAT_CODES.PLAYER_REENTERED, params: { playerName: literalName } },
});

await mkdir(output, { recursive: true });
const browser = await chromium.launch({ channel: 'chrome', headless: true });
const captures = [];
const failures = [];
try {
    await Promise.all(locales.map(async locale => {
        const context = await browser.newContext({ viewport: { width: 390, height: 844 }, reducedMotion: 'reduce' });
        const page = await context.newPage();
        page.setDefaultTimeout(9000);
        page.on('pageerror', error => failures.push([locale, error.message]));
        const chat = page.locator('.cp-root:visible');
        const log = chat.locator('[data-chat-scroll]');
        const row = msg => log.locator('[data-chat-entry="' + msg.id + '"]');
        const inject = (event, payload) => page.evaluate(({ event, payload }) => window.__dev.inject(event, payload), { event, payload });
        const snapshot = (viewer, messages) => ({
            ...getChatHistory(room, viewer), ...(messages ? { messages } : {}),
        });
        const history = (viewer, messages) => inject(SERVER_EVENTS.CHAT_HISTORY, snapshot(viewer, messages));
        async function open() {
            await page.goto(base + scenario + '&locale=' + locale, { waitUntil: 'domcontentloaded' });
            await page.waitForFunction(() => !!window.__dev?.getState());
            if (!await chat.count()) await page.locator('[data-game-hub-trigger]:visible').click();
            await log.waitFor();
        }
        async function assertRow(record, text, presentation) {
            const locator = row(record);
            await locator.waitFor();
            await locator.filter({ hasText: text }).waitFor().catch(async error => {
                throw new Error(locale + ' expected ' + text + ', saw ' + await locator.innerText() +
                    ' at ' + page.url(), { cause: error });
            });
            assert.equal(await locator.count(), 1);
            assert.ok((await locator.innerText()).includes(text), text);
            if (presentation) assert.equal(await locator.locator('[data-chat-message]').getAttribute('data-chat-message'), presentation);
        }
        async function shot(id, focus) {
            await row(focus).scrollIntoViewIfNeeded();
            assert.ok(await chat.evaluate(node => node.scrollWidth <= node.clientWidth + 1), 'chat overflow');
            await page.screenshot({ path: output + '/' + id + '-' + locale + '.png', animations: 'disabled' });
            captures.push([locale, id]);
        }
        await open();
        await history('other', [before]);
        await inject(SERVER_EVENTS.NEW_CHAT_MESSAGE, restart);
        await assertRow(before, before.text, 'peer');
        await assertRow(restart, expected('restart', locale), 'restart');
        await shot('restart', restart);
        await inject(SERVER_EVENTS.NEW_CHAT_MESSAGE, returned);
        await assertRow(returned, expected('playerReentered', locale, 'Alex'), 'system');
        await shot('return', returned);

        const newLocale = locales[(locales.indexOf(locale) + 1) % locales.length];
        const oldNode = await row(returned).elementHandle();
        await page.evaluate(value => window.dispatchEvent(new StorageEvent('storage', {
            key: 'boardgames.locale', newValue: value,
        })), newLocale);
        await page.waitForFunction(value => document.documentElement.lang === value, newLocale);
        await assertRow(returned, expected('playerReentered', newLocale, 'Alex'));
        await assertRow(restart, expected('restart', newLocale));
        assert.ok(await oldNode.evaluate(node => node.isConnected));

        await open();
        const archived = [before, restart, returned, legacy, unknown, missing];
        await history('other', archived);
        await inject(SERVER_EVENTS.NEW_CHAT_MESSAGE, returned);
        await history('other', archived);
        await assertRow(restart, expected('restart', locale));
        await assertRow(returned, expected('playerReentered', locale, 'Alex'));
        await assertRow(legacy, legacy.text);
        await assertRow(unknown, unknown.text);
        await assertRow(missing, missing.text);
        assert.equal(await row(privateMessage).count(), 0);
        await shot('history', returned);

        await history('other', [literal]);
        await assertRow(literal, expected('playerReentered', locale, literalName), 'system');
        assert.equal(await row(literal).locator('svg').count(), 0);
        await shot('literal', literal);

        await open();
        const visible = (viewer) => snapshot(viewer).messages.filter(record => [before.id, privateMessage.id, restart.id].includes(record.id));
        await history('owner', visible('owner'));
        await assertRow(privateMessage, privateMessage.text, 'private');
        await shot('private-owner', privateMessage);
        await open();
        await history('other', visible('other'));
        await assertRow(restart, expected('restart', locale));
        assert.equal(await row(privateMessage).count(), 0);
        await shot('private-other', restart);
        await context.close();
    }));
} finally {
    await browser.close();
    await writeFile(output + '/results.json', JSON.stringify({ captures, failures }, null, 2));
}
assert.deepEqual(failures, []);
assert.equal(captures.length, scenes.length * locales.length);

const link = (file, line, label) => '<a href="vscode://file/' + encodeURI(resolve(file).replaceAll('\\', '/')) +
    ':' + line + '">' + escape(label || file + ':' + line) + '</a>';
const splitRef = ref => {
    const point = ref.lastIndexOf(':');
    return link(ref.slice(0, point), ref.slice(point + 1));
};
const catalogs = Object.fromEntries(await Promise.all(locales.map(async locale => {
    const file = 'platform/web/src/i18n/locales/' + locale + '/chat.json';
    const text = await readFile(file, 'utf8');
    return [locale, { file, json: JSON.parse(text), lines: text.split(/\r?\n/) }];
})));
const sections = scenes.map(([id, title, desc, ...keys], index) => {
    const slides = locales.map(locale => {
        const png = id + '-' + locale + '.png';
        const edits = keys.map(key => {
            const { file, json, lines } = catalogs[locale];
            const line = lines.findIndex(text => text.trimStart().startsWith('"' + key + '":')) + 1;
            assert.ok(line, 'catalog line');
            return '<li>' + escape(json.systemMessages[key]) + '<br>' + link(file, line) + '</li>';
        });
        return '<article><h3>' + locale + '</h3><a href="' + png + '"><img src="' + png +
            '" loading="lazy" alt="' + escape(title + ' ' + locale) + '"></a><ul>' + edits.join('') + '</ul></article>';
    });
    return '<section id="' + id + '"><h2>' + (index + 1) + '. ' + escape(title) + '</h2><p>' + escape(desc) +
        '</p><p>正式代码位置 · ' + keys.flatMap(key => source[key].map(splitRef)).join(' · ') +
        '</p><div class="shots">' + slides.join('') + '</div></section>';
});
const nav = scenes.map(([id, title], i) => '<li><a href="#' + id + '">' + (i + 1) + '. ' + escape(title) + '</a></li>').join('');
await writeFile(output + '/index.html', '<!doctype html><html lang="zh-CN"><meta charset="utf-8">' +
    '<meta name="viewport" content="width=device-width,initial-scale=1"><title>共用系统消息三语验收</title><style>' +
    'body{max-width:1160px;padding:24px;margin:auto;color:#172033;background:#f6f8fc;font:16px/1.55 system-ui,sans-serif}' +
    'section{background:#fff;border:1px solid #dce3ed;border-radius:12px;padding:20px;margin:24px 0}' +
    'nav ul{display:flex;gap:8px 24px;flex-wrap:wrap}.shots{display:grid;grid-template-columns:repeat(3,minmax(0,1fr));gap:16px}' +
    '.shots img{width:100%;height:auto;border:1px solid #dce3ed}a{overflow-wrap:anywhere}' +
    '@media(max-width:740px){.shots{grid-template-columns:1fr}}</style>' +
    '<h1>共用系统消息三语验收</h1><p>在 For Sale 的实际聊天面板模拟共用系统消息和历史。' +
    '点击图片可查看原图，每句下方附正式词典行号。' +
    '</p><nav><ul>' + nav + '</ul></nav>' + sections.join('\n') + '</html>');
console.log('Captured ' + captures.length + ' system message screenshots.');
