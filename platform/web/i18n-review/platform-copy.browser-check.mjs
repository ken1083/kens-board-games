import assert from 'node:assert/strict';
import { mkdir, readFile, writeFile } from 'node:fs/promises';
import { chromium } from 'playwright';
import { CLIENT_EVENTS, SERVER_EVENTS } from '../../../shared/events.js';
import { readApprovedCopy, formatApprovedCopy } from './approved-copy.mjs';
import { GAME_REGISTRY } from '../../../shared/game-registry.js';
import { collectCopySources, renderSourceTable } from './copy-sources.mjs';
import { getGlyphLabels } from '../src/i18n/gameCopy.js';

const base = 'http://127.0.0.1:5180';
const output = '.browser-check/p04-applied';
const data = readApprovedCopy(await readFile('docs/i18n-reviews/004-lobby-menu-draft.md', 'utf8'));
const sources = await collectCopySources();
const locales = ['zh-CN', 'zh-TW', 'en'];
const scenes = [
    ['lobby', '01 大厅卡片', '七款名称和简介；英文隐藏重复名字副标题，简体/繁体保留英文副标题。'],
    ['lobby-connecting', '02 大厅连接中', '本地 availability 事件模拟，不改服务器。'],
    ['lobby-unavailable', '03 大厅不可用', '本地 availability 空清单。'],
    ['lobby-coming-soon', '04 待开放分支', '测试浏览器中的注册表 fixture 将一款标记为未开放，不写源文件。'],
    ['empty', '05 空表单', '两个 placeholder、页签和简介。'],
    ['partial', '06 房间号不足四位', '输入 AB；确认入口禁用。'],
    ['invalid', '07 校验错误', '直接派发 submit 模拟绕过禁用按钮，执行原组件的校验处理器。'],
    ['valid', '08 完整房间号', 'AB12；格式正确、按该代码创建的说明。'],
    ['creating', '09 正在创建', '本地暂存 ack，输入与按钮禁用。'],
    ['timeout', '10 请求超时', '向真实组件回调注入 timeout Error。'],
    ['entering', '11 正在进入', '输入 AB12 后暂存 ack。'],
    ['checking', '12 获取清单', '本地 availability=null 事件。'],
    ['unavailable', '13 游戏不可用', '本地 availability=[] 事件。'],
    ['saved-one', '14 已加入一个房间', '本地成员列表 fixture；玩家 ReviewPlayer，不含真实对局状态。'],
    ['saved-two', '15 已加入两个房间', 'fixture 的等待/进行中、英文复数、整行入口 ARIA。'],
    ['saved-collapsed', '16 房间列表收起', '真实折叠按钮，检查 aria-expanded。'],
    ['created', '17 不存在的房间已新建', '正常本地创建返回；已接入批准文案，Room 其他文案仍属后续批次。'],
    ...GAME_REGISTRY.map(g => ['game-' + g.id, g.name_en + ' · 入口简介', '真实 GameMenu；只翻译菜单顶部 brief，完整规则正文未纳入此草稿。']),
    ['desktop', '25 桌面菜单', '桌面双栏真实组件，完整规则正文保持当前原文。'],
    ['dark', '26 深色菜单', '通过真实 Settings 主题开关切换，仍保留当前草稿语言。'],
    ['rejected', '27 服务端拒绝（后续反馈批次）', '本地 ack 返回服务端既有的请求频率错误。原始文案尚未迁移；确认错误仍如实显示，提交状态已恢复。'],
];
const browser = await chromium.launch({ channel: 'chrome', headless: true });
const pageErrors = [];
const captures = [];
const glyphEvidence = {};
const codes = ['PV41', 'PV42', 'PV43'];
await mkdir(output, { recursive: true });
const text = (key, locale, params) => formatApprovedCopy(data, key, locale, params);
function sceneSourceIds(scene) {
    const shared = [scene.startsWith('lobby') ? 'game.englishSubtitle' : 'game.menuTitle',
        ...sources.filter(item => item.id.startsWith('P02:')).map(item => item.id)];
    if (scene.startsWith('lobby')) return [...shared, 'L01', 'L02', 'L03', 'P01:platform:lobby.title', 'P01:platform:lobby.subtitle', ...sources.filter(item => item.id.startsWith('game-')).map(item => item.id)];
    const gameId = scene.startsWith('game-') ? scene.slice(5) : 'for-sale';
    if (gameId === 'catan') shared.push(...locales.map(locale => 'glyphLabels.' + locale));
    const extra = {
        partial: ['M03'], invalid: ['M03', 'M04', 'M04.layout'], valid: ['M08', 'P01:platform:room.codeFormatValid'],
        creating: ['M09'], entering: ['M08', 'M10'], timeout: ['M07', 'M04.layout'], checking: ['M05'], unavailable: ['M06'],
        'saved-one': ['M12', 'M12.one', 'M13', 'M15', 'M16'], 'saved-two': ['M12', 'M12.other', 'M13', 'M14', 'M15', 'M16'],
        'saved-collapsed': ['M12', 'M12.other'], created: ['M11'], desktop: ['M19'],
        rejected: ['deferred.serverRejection', 'M04.layout'],
    };
    return [...shared, 'M01', 'M02', 'M17', 'M18', 'game-' + gameId, 'brief-' + gameId, 'brief-cn-' + gameId,
        'P01:platform:room.nickname', 'P01:platform:room.code', 'P01:platform:room.create', 'P01:platform:room.enter',
        'P01:common:back', 'P01:platform:navigation.backToLobby', ...(extra[scene] || [])];
}
async function shot(page, scene, locale) {
    await page.screenshot({ path: `${output}/${scene}-${locale}.png`, fullPage: scene !== 'desktop', animations: 'disabled' });
    captures.push({ scene, locale });
}
async function event(page, name, value) {
    await page.evaluate(async ({ name, value }) => { const { socket } = await import('/src/core/services/socket.js'); socket.emitEvent([name, value]); }, { name, value });
}
async function availability(page, value) { await event(page, SERVER_EVENTS.GAMES_AVAILABLE, value); }
async function openMenu(page) {
    await page.goto(base + '/for-sale');
    await page.locator('form:visible button[type="submit"]:enabled').waitFor();
}
async function selectLocale(page, locale) {
    await page.evaluate(() => document.activeElement?.blur());
    await page.keyboard.press('s');
    await page.locator('dialog.settings-panel').getByRole('combobox').selectOption(locale);
    await page.keyboard.press('Escape');
}
async function holdAck(page) {
    await page.evaluate(async name => {
        const { socket } = await import('/src/core/services/socket.js');
        const original = socket.emit;
        socket.emit = function (...args) {
            if (args[0] !== name) return original.apply(this, args);
            socket.flags = {};
            window.__p04Ack = () => args.at(-1)(new Error('Simulated timeout'));
            window.__p04Reject = () => args.at(-1)(null, { success: false, error: '请求过于频繁，请稍后再试' });
            return socket;
        };
    }, CLIENT_EVENTS.JOIN_OR_CREATE_ROOM);
}
try {
    for (const locale of locales) {
        const context = await browser.newContext({ locale, viewport: { width: 390, height: 844 } });
        await context.addInitScript(locale => { localStorage.setItem('boardgames.locale', locale); localStorage.setItem('onlinegames.theme', 'light'); }, locale);
        const page = await context.newPage();
        page.on('pageerror', error => pageErrors.push(locale + ': ' + error.message));
        await page.goto(base);
        await page.locator('button:not(:disabled) h3').first().waitFor();
        assert.equal(await page.locator('#p04-draft-banner').count(), 0);
        for (const game of GAME_REGISTRY) {
            assert(await page.getByRole('heading', { name: data.games[game.id][locale].name, exact: true }).isVisible());
            assert.equal((await page.locator('button p').allTextContents()).includes(game.name_en), locale !== 'en');
        }
        await shot(page, 'lobby', locale);
        await availability(page, null);
        await page.getByText(text('L02', locale), { exact: true }).first().waitFor();
        await shot(page, 'lobby-connecting', locale);
        await availability(page, []);
        await page.getByText(text('L03', locale), { exact: true }).first().waitFor();
        await shot(page, 'lobby-unavailable', locale);
        await page.evaluate(async () => {
            const registryUrl = performance.getEntriesByType('resource').find(entry => entry.name.includes('/shared/game-registry.js'))?.name;
            if (!registryUrl) throw new Error('No loaded registry module for coming-soon fixture');
            const { GAME_REGISTRY } = await import(registryUrl);
            GAME_REGISTRY[0].enabled = false;
        });
        await availability(page, GAME_REGISTRY.map(g => g.id));
        await page.getByText(text('L01', locale), { exact: true }).waitFor();
        await shot(page, 'lobby-coming-soon', locale);
        await openMenu(page);
        const inputs = page.locator('form:visible input');
        assert.equal(await inputs.first().getAttribute('placeholder'), text('M01', locale));
        assert.equal(await inputs.nth(1).getAttribute('placeholder'), text('M02', locale));
        await shot(page, 'empty', locale);
        await inputs.nth(1).fill('AB');
        await page.getByText('⚠ ' + text('M03', locale), { exact: true }).filter({ visible: true }).waitFor();
        assert(await page.locator('form:visible button[type="submit"]').isDisabled());
        await shot(page, 'partial', locale);
        await page.locator('form:visible').evaluate(form => form.dispatchEvent(new Event('submit', { bubbles: true, cancelable: true })));
        await page.getByRole('alert').filter({ visible: true }).waitFor();
        assert.equal(await page.getByRole('alert').filter({ visible: true }).innerText(), text('M04', locale));
        assert.equal(await page.getByRole('alert').filter({ visible: true }).evaluate(element => getComputedStyle(element).textAlign), 'left');
        await shot(page, 'invalid', locale);
        const alternate = locale === 'en' ? 'zh-TW' : 'en';
        await inputs.first().fill('Alice');
        await selectLocale(page, alternate);
        assert.equal(await inputs.first().inputValue(), 'Alice');
        assert.equal(await inputs.nth(1).inputValue(), 'AB');
        assert.equal(await page.getByRole('alert').filter({ visible: true }).innerText(), text('M04', alternate));
        await selectLocale(page, locale);
        await openMenu(page);
        await inputs.nth(1).fill('AB12');
        await page.getByText(text('M08', locale), { exact: true }).filter({ visible: true }).waitFor();
        await shot(page, 'valid', locale);
        await inputs.nth(1).fill('');
        await holdAck(page);
        const submit = page.locator('form:visible button[type="submit"]');
        await submit.click();
        await submit.getByText(text('M09', locale), { exact: true }).waitFor();
        assert(await inputs.first().isDisabled());
        await shot(page, 'creating', locale);
        await selectLocale(page, alternate);
        assert.equal(await submit.innerText(), text('M09', alternate));
        await page.evaluate(() => window.__p04Ack());
        await page.getByRole('alert').filter({ visible: true }).waitFor();
        assert.equal(await page.getByRole('alert').filter({ visible: true }).innerText(), text('M07', alternate));
        await selectLocale(page, locale);
        assert.equal(await page.getByRole('alert').filter({ visible: true }).innerText(), text('M07', locale));
        await shot(page, 'timeout', locale);
        await inputs.nth(1).fill('AB12');
        await submit.click();
        await submit.getByText(text('M10', locale), { exact: true }).waitFor();
        await shot(page, 'entering', locale);
        await openMenu(page);
        await holdAck(page);
        await page.locator('form:visible button[type="submit"]').click();
        await page.evaluate(() => window.__p04Reject());
        await page.getByRole('alert').filter({ visible: true }).waitFor();
        assert.equal(await page.getByRole('alert').filter({ visible: true }).innerText(), '请求过于频繁，请稍后再试');
        assert(await page.locator('form:visible button[type="submit"]').isEnabled());
        await shot(page, 'rejected', locale);
        await openMenu(page);
        await availability(page, null);
        await page.getByRole('status').filter({ visible: true }).waitFor();
        assert.equal(await page.getByRole('status').filter({ visible: true }).innerText(), text('M05', locale));
        await shot(page, 'checking', locale);
        await availability(page, []);
        await page.getByText(text('M06', locale), { exact: true }).filter({ visible: true }).waitFor();
        await shot(page, 'unavailable', locale);
        await openMenu(page);
        const rooms = await page.evaluate(async () => {
            const { getPlayerId } = await import('/src/hooks/useIdentity.js');
            return ['P401', 'P402'].map((id, index) => ({ id, gameType: 'for-sale', status: index ? 'playing' : 'lobby', players: [{ playerId: getPlayerId(), name: 'ReviewPlayer', lastJoinedAt: index + 1 }] }));
        });
        await event(page, SERVER_EVENTS.ACTIVE_ROOMS_INFO, rooms.slice(0, 1));
        await page.getByText(text('M12', locale, { count: 1 }), { exact: true }).filter({ visible: true }).waitFor();
        await shot(page, 'saved-one', locale);
        await event(page, SERVER_EVENTS.ACTIVE_ROOMS_INFO, rooms);
        const disclosure = page.getByRole('button', { name: text('M12', locale, { count: 2 }), exact: true });
        await disclosure.waitFor();
        for (const room of rooms) assert(await page.getByRole('button', { name: text('M16', locale, { roomCode: room.id }), exact: true }).isVisible());
        await shot(page, 'saved-two', locale);
        await disclosure.click();
        assert.equal(await disclosure.getAttribute('aria-expanded'), 'false');
        await shot(page, 'saved-collapsed', locale);
        await openMenu(page);
        await inputs.first().fill('ReviewPlayer');
        const code = codes[locales.indexOf(locale)];
        await inputs.nth(1).fill(code);
        await page.locator('form:visible button[type="submit"]').click();
        await page.waitForURL(new RegExp('/for-sale/' + code + '$'));
        const toast = page.locator('[data-toast-type="info"]');
        await toast.waitFor();
        await page.waitForFunction(() => Number(getComputedStyle(document.querySelector('[data-toast-type="info"]')).opacity) >= 0.999);
        assert.equal(await toast.locator('p').innerText(), text('M11', locale, { roomCode: code }));
        await shot(page, 'created', locale);
        const toastNode = await toast.elementHandle();
        await selectLocale(page, alternate);
        assert.equal(await toast.locator('p').innerText(), text('M11', alternate, { roomCode: code }));
        assert(await toastNode.evaluate(node => node.isConnected), 'language change preserves toast node');
        await selectLocale(page, locale);
        await page.getByRole('button', { name: { 'zh-CN': '离开房间', 'zh-TW': '離開房間', en: 'Leave room' }[locale], exact: true }).click();
        for (const game of GAME_REGISTRY) {
            await page.goto(base + '/' + game.id);
            await page.locator('form:visible button[type="submit"]:enabled').waitFor();
            assert.equal(await page.locator('h1:visible').innerText(), data.games[game.id][locale].name);
            assert.equal((await page.locator('p:visible').allTextContents()).includes(game.name_en), false);
            if (locale === 'zh-CN' && !game.rules.brief.includes('{{')) assert((await page.locator('p:visible').allTextContents()).includes(game.rules.brief), 'current simplified brief is used');
            if (game.id === 'catan') {
                const glyphs = page.locator('p:visible').filter({ has: page.locator('svg[role="img"]') }).first().locator('svg[role="img"]');
                const labels = await glyphs.evaluateAll(nodes => nodes.map(node => ({ aria: node.getAttribute('aria-label'), title: node.querySelector('title')?.textContent })));
                assert.deepEqual(labels.map(label => label.aria), Object.values(getGlyphLabels(locale)));
                assert.deepEqual(labels.map(label => label.title), Object.values(getGlyphLabels(locale)));
                glyphEvidence[locale] = labels;
                await selectLocale(page, alternate);
                assert.deepEqual(await glyphs.evaluateAll(nodes => nodes.map(node => node.getAttribute('aria-label'))), Object.values(getGlyphLabels(alternate)));
                await selectLocale(page, locale);
            }
            await shot(page, 'game-' + game.id, locale);
        }
        for (const [width, height] of [[300, 650], [844, 390], [1440, 900]]) {
            await page.setViewportSize({ width, height });
            await openMenu(page);
            assert(await page.evaluate(() => document.documentElement.scrollWidth <= innerWidth), 'menu has no page overflow ' + width + ' ' + locale);
            assert.equal((await page.locator('p:visible').allTextContents()).includes('For Sale'), locale !== 'en');
            if (width === 1440) await shot(page, 'desktop', locale);
        }
        await page.setViewportSize({ width: 390, height: 844 });
        await openMenu(page);
        await page.keyboard.press('s');
        const panel = page.locator('dialog.settings-panel');
        const themeSwitch = panel.getByRole('switch');
        if ((await themeSwitch.getAttribute('aria-checked')) !== 'true') await themeSwitch.click();
        await page.keyboard.press('Escape');
        await shot(page, 'dark', locale);
        // Settings-driven language change uses the existing provider on the draft pages.
        await page.keyboard.press('s');
        await panel.getByRole('combobox').selectOption('en');
        await page.keyboard.press('Escape');
        assert.equal(await inputs.first().getAttribute('placeholder'), text('M01', 'en'));
        assert(!(await page.locator('p:visible').allTextContents()).includes('For Sale'));
        await context.close();
    }
    assert.deepEqual(pageErrors, []);
    // Verify the ordinary application serves approved copy without the old transform.
    const ordinary = await browser.newPage();
    await ordinary.goto('http://127.0.0.1:5180/for-sale?locale=en');
    assert.equal(await ordinary.locator('form:visible input').first().getAttribute('placeholder'), text('M01', 'en'));
    assert.equal(await ordinary.locator('#p04-draft-banner').count(), 0);
    await ordinary.close();
    const html = `<!doctype html><html lang="zh-CN"><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1"><title>P04 已应用三语页面验收</title><style>body{padding:24px;margin:0;background:#eff2f5;color:#25313c;font:15px/1.6 system-ui}header,section{max-width:1280px;margin:0 auto 32px}nav{display:flex;flex-wrap:wrap;gap:8px}a{color:#135e80}section{background:white;border-radius:12px;padding:20px}h2{margin-top:0}.shots{display:grid;grid-template-columns:repeat(3,minmax(0,1fr));gap:16px}figure{margin:0;min-width:0}img{width:100%;border:1px solid #dce2e8;border-radius:8px}figcaption{font-weight:600;margin-bottom:8px}@media(max-width:760px){.shots{grid-template-columns:1fr}}</style><header><h1>P04 · 已应用三语页面验收</h1><p><a href="#copy-sources">所有文案文件与行号</a>：编辑正式词典后，实际页面自动刷新；截图请重新运行 platform-copy.browser-check.mjs 生成。</p><p><strong>P04 v3 文案已获确认并应用，等待实际页面验收。</strong>截图来自普通 5180 服务中的正式 Lobby/GameMenu 组件与真实 React 状态，已移除草稿编译转换。</p><p><a href="/for-sale?locale=en">打开实际菜单</a> · <a href="/?locale=zh-TW">打开实际大厅</a> · 批准版本见 docs/i18n-reviews/004-lobby-menu-draft.md</p><p>默认 390×844 浅色；桌面组 1440×900。后端错误、Room 及完整规则正文属于其他批次，残留原文会如实显示。编号17为实际创建，三个本地测试房号略有不同；均已通过离开按钮清理。</p><nav>${scenes.map(([id,title])=>`<a href="#${id}">${title}</a>`).join(' · ')}</nav></header>${scenes.map(([id,title,note])=>`<section id="${id}"><h2>${title}</h2><p>${note}</p><details><summary>本场景文案的文件与行号（展开查看；含实际编辑来源和组件使用处）</summary>${renderSourceTable(sources.filter(item => sceneSourceIds(id).includes(item.id)))}</details><div class="shots">${locales.map(locale=>`<figure><figcaption>${locale}</figcaption><a href="${id}-${locale}.png" target="_blank"><img loading="lazy" src="${id}-${locale}.png" alt="${title} ${locale} 实际截图"></a>${id === 'game-catan' ? '<p>实测 hover / ARIA：' + glyphEvidence[locale].map(label => label.title).join(' / ') + '</p>' : ''}</figure>`).join('')}</div></section>`).join('')}<section id="copy-sources"><h2>所有文案文件与行号</h2><p>编辑这里为实际运行来源；组件位置为当前调用处。复制完整路径和行号到编辑器。词典统一在 platform/web/src/i18n/locales 各语言目录的 JSON 文件编辑；简体 brief 仍在各游戏 rules.js。P01/P04 编号只作历史审阅索引，实际调用使用语义 key。</p>${renderSourceTable(sources)}</section></html>`;
    await writeFile(output + '/index.html', html);
    await writeFile(output + '/results.json', JSON.stringify({ captures, pageErrors, glyphEvidence, sourceReferences: sources.length, previewOnly: false, productionSourceApplied: true }, null, 2));
    console.log(JSON.stringify({ scenes: scenes.length, screenshots: captures.length, pageErrors, productionSourceApplied: true }));
} finally { await browser.close(); }
