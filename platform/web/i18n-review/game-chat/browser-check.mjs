import assert from 'node:assert/strict';
import { mkdir, readFile, writeFile } from 'node:fs/promises';
import { resolve } from 'node:path';
import { chromium } from 'playwright';
import { SERVER_EVENTS } from '../../../../shared/events.js';
import { CHAT_MAX_CHARACTERS } from '../../../../shared/constants.js';
import { panel, failures } from './copy-draft.mjs';
import { translate } from '../../src/i18n/runtime.js';

const base = process.env.GAMEHUB_DEV_URL || 'http://127.0.0.1:5190';
const output = '.browser-check/game-chat-applied';
const locales = ['zh-CN', 'zh-TW', 'en'];
const scenes = [
    ['empty', '无消息'], ['mixed', '聊天、观战者和私密记录'], ['grouped', '折叠系统记录'],
    ['expanded', '展开系统记录'], ['filtered', '筛选后无结果'], ['unread', '阅读旧消息时收到多条新消息'],
    ['unread-system', '查看系统记录时收到一条新聊天'], ['truncated', '历史记录截断'],
    ['limit', '接近字符上限'], ['over-limit', '超出字符上限'], ['paste-cap', '超长粘贴的输入上限'], ['sending', '等待发送确认'],
    ['retry', '发送确认超时后重试'], ['recovered', '重试成功后保留一条消息'],
    ...Object.keys(failures).filter(key => key !== 'timeout').map(key => [key, '发送错误 · ' + key]),
];
const games = ['for-sale/opening-bid', 'no-thanks/fresh', 'catan/mid-game', 'battle-line/dense-battlefield',
    'marrakech/opening', 'treasure-hunt/opening', 'high-society/opening'];
const html = value => String(value).replaceAll('&', '&amp;').replaceAll('<', '&lt;').replaceAll('>', '&gt;');
const path = file => resolve(file).replaceAll('\\', '/');
const failureCodes = {
    generic: 'generic', preview: 'preview', offline: 'offline', timeout: 'timeout',
    invalid: 'invalid_request', empty: 'empty_message', tooLong: 'message_too_long',
    missingRoom: 'not_connected_to_room', staleSession: 'not_connected_to_room',
    duplicate: 'request_id_reused', rateLimit: 'rate_limited',
};
const sharedKeys = { you: 'common:you', chat: 'common:gameHub.chat', systemFilter: 'chat:system' };

async function revise(page, module, transform) {
    await page.route(new RegExp('/components/game/' + module + '\\.jsx(?:\\?|$)'), async route => {
        const response = await route.fetch();
        const source = await response.text();
        const body = transform(source);
        await route.fulfill({ response, body });
    });
}

await mkdir(output, { recursive: true });
const browser = await chromium.launch({ channel: 'chrome', headless: true });
try {
    for (const [index, locale] of locales.entries()) {
        const page = await browser.newPage({ viewport: { width: 390, height: 844 }, reducedMotion: 'reduce',
            permissions: ['clipboard-read', 'clipboard-write'] });
        const errors = [];
        page.setDefaultTimeout(8000);
        page.on('pageerror', error => errors.push(error.message));
        // Use the real sender state machine with a controlled acknowledgement instead of a live room.
        await revise(page, 'GameHub', source => {
            const original = 'result = await onSendChat(text, attempt.requestId);';
            assert.ok(source.includes(original));
            return source.replace(original, 'result = await window.__chatDraftSend(text, attempt.requestId);');
        });
        await page.addInitScript(() => {
            window.__chatAttempts = [];
            window.__chatDraftSend = (text, id) => {
                window.__chatAttempts.push({ text, id });
                return new Promise(resolve => { window.__chatReply = resolve; });
            };
        });
        const label = key => panel[key][index + 1];
        const root = page.locator('.cp-root:visible');
        const log = root.locator('[data-chat-scroll]');
        const box = root.getByRole('textbox', { name: label('composer'), exact: true });
        const filter = name => root.locator(`[data-chat-filter="${name}"]`);
        const send = key => root.getByRole('button', { name: label(key), exact: true });
        async function open(scenario) {
            await page.goto(`${base}/dev/${scenario}?mode=view&seat=0&locale=${locale}&capture=1`);
            await page.waitForFunction(() => !!window.__dev?.getState());
            if (!await root.count()) await page.locator('[data-game-hub-trigger]:visible').click();
            await box.waitFor();
            assert.equal(await box.getAttribute('placeholder'), label('placeholder'));
            assert.equal(await root.locator('.cp-filters').getAttribute('aria-label'), label('filterLabel'));
            assert.equal(await log.getAttribute('aria-label'), label('history'));
        }
        const snap = async id => {
            assert.ok(await root.evaluate(node => node.scrollWidth <= node.clientWidth + 1), id + ' chat fits');
            await page.screenshot({ path: `${output}/${id}-${locale}.png`, animations: 'disabled' });
        };
        const now = new Date(2026, 10, 14, 15, 40).getTime();
        const historyId = 'chat-review';
        const history = async (messages, firstSeq = 1) => page.evaluate(({ messages, event, historyId, firstSeq }) => {
            window.__dev.inject(event, { gameId: 'for-sale', roomId: 'DEV', messages, historyId, firstSeq });
        }, { messages: messages.map((message, i) => ({
            ...message, id: historyId + ':' + (firstSeq + i), seq: firstSeq + i, historyId, time: now + i * 1500,
        })), event: SERVER_EVENTS.CHAT_HISTORY, historyId, firstSeq });
        const incoming = messages => page.evaluate(({ messages, event }) => {
            messages.forEach(message => window.__dev.inject(event, message));
        }, { messages, event: SERVER_EVENTS.NEW_CHAT_MESSAGE });
        const sys = text => ({ isSystem: true, text });
        const reply = result => page.evaluate(value => window.__chatReply(value), result);
        const waitAttempt = count => page.waitForFunction(value => window.__chatAttempts.length === value, count);
        await open(games[0]);
        const playerId = await page.evaluate(() => Object.values(window.__dev.getState().players)[0].id);
        const own = { senderId: playerId, sender: 'Jamie', senderSeat: 0, text: 'I’ll start.' };
        const peer = { senderId: 'review-peer', sender: 'Alex 陳', senderSeat: 1, text: '好，輪到你。' };
        const observer = { senderId: 'review-observer', sender: 'Sam', senderSeat: null, text: '👋 <b>hi</b> {{wood}}' };
        const system = [sys('Deal the next cards.'), sys('The auction has started.')];
        await history([]);
        await log.getByText(label('empty'), { exact: true }).waitFor();
        await snap('empty');
        await history([own, ...system, { ...sys('Your private result.'), isPrivate: true }, peer, observer]);
        await log.getByText(label('private'), { exact: true }).waitFor();
        assert.equal(await log.getByText(observer.text, { exact: true }).count(), 1);
        assert.equal(await log.getByText(peer.text, { exact: true }).count(), 1);
        await snap('mixed');
        await root.locator('[data-chat-fold-toggle]').click();
        const grouped = log.locator('[data-chat-fold]').first();
        await grouped.waitFor();
        assert.equal(await root.locator('[data-chat-fold-toggle]').getAttribute('title'), label('unfoldLabel'));
        await snap('grouped');
        await grouped.locator('summary').click();
        await grouped.getByText(label('collapse'), { exact: true }).waitFor();
        await snap('expanded');

        // Reload before independent states so filter/scroll preferences and sequence cursors are fresh.
        await open(games[0]);
        await history(system);
        await log.getByText('Deal the next cards.', { exact: true }).waitFor();
        await filter('chat').click();
        await log.getByText(label('filteredEmpty'), { exact: true }).waitFor();
        await snap('filtered');
        await filter('system').click();
        await incoming([{ ...peer, id: historyId + ':3', seq: 3, historyId, time: now + 3000 }]);
        const jump = root.locator('[data-chat-jump]');
        await jump.waitFor();
        assert.equal(await jump.getAttribute('aria-label'), label('unreadChat_one').replace('{{count}}', '1'));
        await snap('unread-system');
        await jump.click();
        await log.getByText(peer.text, { exact: true }).waitFor();
        assert.equal(await filter('chat').getAttribute('aria-pressed'), 'true');

        await open(games[0]);
        await history(Array.from({ length: 18 }, (_, i) => ({ ...peer, text: 'Earlier message ' + (i + 1) })), 4);
        await log.getByText('Earlier message 18', { exact: true }).waitFor();
        await log.evaluate(node => { node.scrollTop = 0; node.dispatchEvent(new Event('scroll')); });
        await log.getByText(label('truncated'), { exact: true }).waitFor();
        await snap('truncated');
        await incoming([22, 23].map(seq => ({ ...peer, text: 'New message ' + seq, id: historyId + ':' + seq, seq, historyId, time: now + seq * 1500 })));
        await jump.waitFor();
        assert.equal(await jump.getAttribute('aria-label'), label('unreadMessages_other').replace('{{count}}', '2'));
        await snap('unread');

        await box.fill('a'.repeat(CHAT_MAX_CHARACTERS * 0.8));
        await root.getByRole('status').waitFor();
        assert.ok(await send('send').isEnabled());
        await snap('limit');
        await box.fill('a'.repeat(CHAT_MAX_CHARACTERS + 2));
        assert.equal(await box.getAttribute('aria-invalid'), 'true');
        assert.ok(await send('send').isDisabled());
        await snap('over-limit');
        await box.fill('');
        await page.evaluate(() => navigator.clipboard.writeText('中'.repeat(10_000)));
        await box.press('Control+v');
        await page.waitForFunction(() => document.querySelector('.cp-root:has(textarea:focus) textarea')?.value.length === 1000);
        assert.ok(await send('send').isDisabled());
        await root.getByText(translate('chat:characterCount', locale, { count: 1000, limit: CHAT_MAX_CHARACTERS }), { exact: false }).waitFor();
        await snap('paste-cap');
        await box.fill('😀'.repeat(CHAT_MAX_CHARACTERS));
        assert.ok(await send('send').isEnabled(), '100 emoji can be sent');
        const draft = 'I’ll bid next. 🃏';
        await box.fill(draft);
        await send('send').click();
        await waitAttempt(1);
        assert.equal(await box.getAttribute('readonly'), '');
        await root.getByText(label('sending'), { exact: true }).waitFor();
        await snap('sending');
        await reply({ success: false, code: 'timeout' });
        await send('retry').waitFor();
        assert.equal(await box.inputValue(), draft);
        await root.getByText(failures.timeout[index + 2], { exact: true }).waitFor();
        await snap('retry');
        await send('retry').click();
        await waitAttempt(2);
        const [first, second] = await page.evaluate(() => window.__chatAttempts);
        assert.deepEqual(second, first, 'retry reuses the same request ID and message');
        await incoming([{ ...own, text: draft, id: historyId + ':24', seq: 24, historyId, time: now + 36000 }]);
        await reply({ success: true });
        await page.waitForFunction(() => document.querySelector('.cp-root textarea').value === '');
        assert.equal(await log.getByText(draft, { exact: true }).count(), 1);
        await snap('recovered');
        for (const [ordinal, [key, row]] of Object.entries(failures).filter(([key]) => key !== 'timeout').entries()) {
            await box.fill('Test message ' + (ordinal + 1));
            await send('send').click();
            await waitAttempt(ordinal + 3);
            await reply({ success: false, code: failureCodes[key], error: 'Legacy fallback' });
            await root.getByText(row[index + 2].replace('{{limit}}', CHAT_MAX_CHARACTERS), { exact: true }).waitFor();
            assert.equal(await box.inputValue(), 'Test message ' + (ordinal + 1));
            await snap(key);
        }
        await page.setViewportSize({ width: 320, height: 640 });
        for (const game of games) {
            await open(game);
            assert.ok(await root.evaluate(node => node.scrollWidth <= node.clientWidth + 1), game + ' fits at 320px');
        }
        await page.setViewportSize({ width: 1440, height: 900 });
        await page.reload();
        const expand = page.locator('.gl-hub button').filter({ visible: true }).first();
        if (!await root.count()) await expand.click();
        await box.waitFor();
        await snap('desktop');
        assert.deepEqual(errors, []);
        await page.close();
        console.log(locale + ': applied chat states, bounded paste and seven game scenarios verified.');
    }
} finally {
    await browser.close();
}

const rows = [
    ...Object.entries(panel).map(([key, [, ...copy]]) => [sharedKeys[key] ?? 'chat:' + key, copy]),
    ...Object.entries(failures).map(([key, [, , ...copy]]) => ['chat:errors.' + failureCodes[key], copy]),
];
const catalogLines = new Map();
for (const locale of locales) for (const namespace of ['chat', 'common']) {
    const file = `platform/web/src/i18n/locales/${locale}/${namespace}.json`;
    catalogLines.set(locale + ':' + namespace, { file, lines: (await readFile(file, 'utf8')).split(/\r?\n/) });
}
function cell(key, locale, expected) {
    const [namespace, field] = key.split(':');
    const localField = locale === 'en' ? field : field.replace(/_(one|other)$/, '');
    const { file, lines } = catalogLines.get(locale + ':' + namespace);
    const actual = translate(namespace + ':' + localField, locale, { skipInterpolation: true });
    assert.equal(actual, expected, key + ' in ' + locale + ' matches the approved draft');
    const leaf = localField.split('.').at(-1);
    const line = lines.findIndex(text => text.trim().startsWith(JSON.stringify(leaf) + ':')
        && JSON.parse(text.trim().split(': ').slice(1).join(': ').replace(/,$/, '')) === actual) + 1;
    assert.ok(line, key + ' catalog source');
    return `<td>${html(actual)}<br><code>${html(path(file) + ':' + line)}</code></td>`;
}
const pictures = [...scenes, ['desktop', '桌面侧栏']].map(([id, title]) =>
    `<section id="${id}"><h2>${html(title)}</h2><div class="shots">${locales.map(locale =>
        `<figure><figcaption>${locale}</figcaption><a href="${id}-${locale}.png"><img loading="lazy" src="${id}-${locale}.png" alt="${html(title)} ${locale}"></a></figure>`
    ).join('')}</div></section>`).join('');
await writeFile(output + '/index.html', `<!doctype html><html lang="zh-CN"><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1"><title>聊天面板 · 三语实装</title>
<style>body{font:15px/1.6 system-ui;max-width:1180px;margin:24px auto;padding:0 16px;background:#f4f6f8;color:#202830}nav{display:flex;gap:10px;flex-wrap:wrap}section{margin:26px 0}.shots{display:grid;grid-template-columns:repeat(3,minmax(0,1fr));gap:10px}figure{margin:0}img{width:100%;display:block}table{border-collapse:collapse;background:#fff;width:100%}td,th{border:1px solid #ccd3db;padding:8px;vertical-align:top;overflow-wrap:anywhere}td code{word-break:break-all}@media(max-width:640px){.shots{grid-template-columns:1fr}}</style>
<h1>聊天面板 · 三语实装</h1><p>发送回执与历史记录使用本地模拟。点击图片查看原尺寸。</p>
<nav><a href="#copy">逐条文案和编辑行号</a>${[...scenes, ['desktop', '桌面侧栏']].map(([id, title]) => `<a href="#${id}">${html(title)}</a>`).join('')}</nav>
${pictures}
<section id="copy"><h2>逐条文案和编辑行号</h2><table><thead><tr><th>词条</th><th>简中</th><th>繁中</th><th>English</th></tr></thead><tbody>${rows.map(([key, copy]) =>
    `<tr><th scope="row">${html(key)}</th>${locales.map((locale, index) => cell(key, locale, copy[index])).join('')}</tr>`
).join('')}</tbody></table></section></html>`);
console.log(`Captured ${(scenes.length + 1) * locales.length} screenshots and indexed ${rows.length} copy rows.`);
