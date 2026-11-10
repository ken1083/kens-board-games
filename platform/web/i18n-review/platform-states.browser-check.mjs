// Real-page evidence for copy review. Never replace DOM text with proposed translations.
import assert from 'node:assert/strict';
import { mkdir, writeFile } from 'node:fs/promises';
import { chromium } from 'playwright';
import { CLIENT_EVENTS, SERVER_EVENTS } from '../../../shared/events.js';
import { translate } from '../src/i18n/runtime.js';
import { collectCopySources, renderSourceTable } from './copy-sources.mjs';

const base = process.env.COPY_DEV_URL || 'http://127.0.0.1:5180';
const output = '.browser-check/platform-states';
const sources = await collectCopySources();
const socketModule = '/src/core/services/socket.js';
const locales = ['zh-CN', 'zh-TW', 'en'];
const scenes = [
    ['lobby', '01 大厅', '真实首页；检查当前已批准的名称、介绍和字幕。'],
    ['settings', '02 Settings Panel', '真实设置面板，含 S 提示；在当前系统已完成三语。'],
    ['menu-empty', '03 菜单空表单', '核对已批准的两个 placeholder。'],
    ['menu-partial', '04 房间号不足四位', 'AB；按当前语言检查四位提示及禁用入口。'],
    ['menu-valid', '05 完整房间号', 'AB12；格式正确及房间不存在时的创建说明。'],
    ['menu-pending', '06 菜单提交等待', '拦截本地 JOIN_OR_CREATE_ROOM ack；创建中及输入禁用。'],
    ['menu-timeout', '07 菜单提交超时', '本地 ack 返回 timeout Error，执行真实已翻译超时回调。'],
    ['menu-rejected', '08 菜单服务端拒绝', '本地 ack 注入当前服务器容量错误；尚未翻译。'],
    ['menu-checking', '09 获取游戏清单', '本地 GAMES_AVAILABLE=null 模拟等待；当前语言提示。'],
    ['menu-unavailable', '10 游戏不可用', '本地 GAMES_AVAILABLE=[]；禁用入口及当前语言提示。'],
    ['room', '11 等待房间', '相同真实房间、身份、数据；可见当前已翻译和未翻译部分。'],
    ['copy-error', '12 复制失败', 'Clipboard API 拒绝且 execCommand 返回 false；同一通知在三语切换后更新并保持原到期时间。'],
    ['room-disconnected', '13 房间断线', '断开测试 socket，持续显示断线提醒；尚未翻译。'],
    ['room-loading', '14 房间恢复等待', '拦截测试 socket 的 REJOIN_ROOM，不返回 ack；实际 loading 分支。'],
    ['room-error', '15 房间恢复失败', '同一真实恢复回调收到 timeout Error；重试及错误尚未全译。'],
    ['game-loading', '16 游戏模块加载', '延迟 No Thanks index 模块，请求恢复后确认棋盘能加载。'],
    ['game-unavailable', '17 游戏无法加载页面', '未知游戏 play 路由的真实错误界面，尚未翻译。'],
    ['capacity', '18 服务器容量提示', '注入实际 connect_error 响应格式，执行 RoomContext 的容量分支。'],
    ['inactive-tab', '19 标签页被替代', '注入 SESSION_TAKEOVER 执行实际停用覆盖层；尚未翻译。'],
    ['startup-error', '20 启动失败', '/api/session 返回503；provider尚未挂载，三种偏好下都显示固定英文。'],
    ['module-rejected', '21 模块请求失败', '中止 No Thanks 模块请求，记录实际错误处理结果；不伪造加载失败界面。'],
];
await mkdir(output, { recursive: true });
const browser = await chromium.launch({ channel: 'chrome', headless: true });
const result = { captures: [], expectedModuleErrors: [], gaps: [], roomPath: null, copyLanguageChecks: [], cleanup: 'not-needed' };
const unexpected = [];
let seedContext;
async function selectLocale(page, locale) {
    await page.locator('button.settings-trigger:visible').waitFor();
    await page.evaluate(() => document.activeElement?.blur());
    await page.keyboard.press('s');
    await page.locator('dialog.settings-panel select').selectOption(locale);
    await page.keyboard.press('Escape');
    await page.waitForFunction(value => document.documentElement.lang === value, locale);
}
async function shot(page, name, locale) {
    if (name === 'copy-error') await page.waitForFunction(() => {
        const toast = document.querySelector('[data-toast-type="error"]');
        return toast && Number(getComputedStyle(toast).opacity) >= 0.999;
    });
    await page.screenshot({ path: `${output}/${name}-${locale}.png`, fullPage: !['lobby', 'settings'].includes(name) });
    result.captures.push({ scene: name, locale });
}
async function injectEvent(page, event, payload) {
    await page.evaluate(async ({ path, event, payload }) => {
        const { socket } = await import(path); socket.emitEvent([event, payload]);
    }, { path: socketModule, event, payload });
}
async function blockAck(page, event) {
    await page.evaluate(async ({ path, event }) => {
        const { socket } = await import(path);
        const emit = socket.emit;
        window.__copyReviewRestore = () => { socket.emit = emit; socket.flags = {}; };
        socket.emit = function (...args) {
            if (args[0] !== event) return emit.apply(this, args);
            socket.flags = {};
            window.__copyReviewAck = kind => {
                const callback = args.at(-1);
                if (typeof callback === 'function') callback(kind === 'timeout' ? new Error('Simulated acknowledgement timeout') : null,
                    { success: false, error: '该游戏的房间数量已达到服务器上限，请稍后再试' });
            };
            return socket;
        };
    }, { path: socketModule, event });
}
try {
    seedContext = await browser.newContext({ locale: 'zh-CN', viewport: { width: 390, height: 844 } });
    const seed = await seedContext.newPage();
    await seed.goto(base + '/for-sale?locale=zh-CN');
    await seed.locator('form:visible input').first().fill('ReviewPlayer');
    await seed.getByRole('button', { name: translate('room:create', 'zh-CN'), exact: true }).click();
    await seed.waitForURL(/\/for-sale\/[A-Z0-9]{4}$/);
    const roomPath = new URL(seed.url()).pathname;
    result.roomPath = roomPath;
    const storage = await seedContext.storageState();
    await seed.close();
    for (const locale of locales) {
        const context = await browser.newContext({ storageState: storage, locale, viewport: { width: 390, height: 844 } });
        await context.addInitScript(locale => { localStorage.setItem('boardgames.locale', locale); localStorage.setItem('onlinegames.theme', 'light'); }, locale);
        const page = await context.newPage();
        page.on('pageerror', error => unexpected.push(`${locale}: ${error.message}`));
        await page.goto(base + '/?locale=' + locale);
        await page.getByRole('heading', { name: translate('lobby:title', locale), exact: true }).waitFor();
        await shot(page, 'lobby', locale);
        await page.keyboard.press('s');
        const panel = page.locator('dialog.settings-panel');
        await panel.waitFor();
        assert.equal(await panel.getByRole('combobox').inputValue(), locale);
        await shot(page, 'settings', locale);
        await page.keyboard.press('Escape');
        await page.goto(base + '/for-sale');
        const inputs = page.locator('form:visible input');
        await inputs.first().waitFor();
        await shot(page, 'menu-empty', locale);
        await inputs.nth(1).fill('AB');
        await page.getByText('⚠ ' + translate('menu:roomCode.incomplete', locale), { exact: true }).filter({ visible: true }).waitFor();
        assert(await page.getByRole('button', { name: translate('room:enter', locale), exact: true }).isDisabled());
        await shot(page, 'menu-partial', locale);
        await inputs.nth(1).fill('AB12');
        await page.getByText(translate('room:codeFormatValid', locale), { exact: true }).filter({ visible: true }).waitFor();
        await shot(page, 'menu-valid', locale);
        await inputs.nth(1).fill('');
        await blockAck(page, CLIENT_EVENTS.JOIN_OR_CREATE_ROOM);
        const create = page.locator('form:visible button[type="submit"]');
        await create.click();
        assert(await create.isDisabled());
        assert.equal(await create.innerText(), translate('menu:request.creating', locale));
        assert.equal(await inputs.first().isDisabled(), true);
        await shot(page, 'menu-pending', locale);
        await page.evaluate(() => window.__copyReviewAck('timeout'));
        await page.getByText(translate('menu:request.timeout', locale), { exact: true }).filter({ visible: true }).waitFor();
        await shot(page, 'menu-timeout', locale);
        await create.click();
        await page.evaluate(() => window.__copyReviewAck('rejected'));
        await page.getByText('该游戏的房间数量已达到服务器上限，请稍后再试', { exact: true }).filter({ visible: true }).waitFor();
        await shot(page, 'menu-rejected', locale);
        await page.goto(base + '/for-sale');
        await page.locator('form:visible input').first().waitFor();
        await injectEvent(page, SERVER_EVENTS.GAMES_AVAILABLE, null);
        await page.getByText(translate('menu:availability.checking', locale), { exact: true }).filter({ visible: true }).waitFor();
        await shot(page, 'menu-checking', locale);
        await injectEvent(page, SERVER_EVENTS.GAMES_AVAILABLE, []);
        await page.getByText(translate('menu:availability.unavailable', locale), { exact: true }).filter({ visible: true }).waitFor();
        await shot(page, 'menu-unavailable', locale);
        await page.goto(base + roomPath);
        await page.locator('.room-nav-code-text').waitFor();
        await shot(page, 'room', locale);
        await page.evaluate(() => {
            Object.defineProperty(navigator, 'clipboard', { configurable: true, value: { writeText: () => Promise.reject(new Error('Simulated clipboard denial')) } });
            document.execCommand = () => false;
        });
        await page.locator('.room-nav-code').click();
        const toast = page.locator('[data-toast-type="error"]');
        await toast.getByText(translate('common:copyFailed', locale), { exact: true }).waitFor();
        const started = Date.now();
        const originalToast = await toast.elementHandle();
        for (const next of [...locales.filter(value => value !== locale), locale]) {
            await selectLocale(page, next);
            await toast.getByText(translate('common:copyFailed', next), { exact: true }).waitFor();
            assert(await originalToast.evaluate(node => node.isConnected), 'language switch keeps the error toast node');
        }
        await shot(page, 'copy-error', locale);
        await toast.waitFor({ state: 'detached', timeout: 6000 });
        const elapsedMs = Date.now() - started;
        assert(elapsedMs < 6500, 'language switches must not renew the five-second toast lifetime');
        result.copyLanguageChecks.push({ locale, sameNode: true, elapsedMs });
        await page.reload();
        await page.locator('.room-nav-code-text').waitFor();
        await page.evaluate(async path => { const { socket } = await import(path); socket.disconnect(); }, socketModule);
        await page.locator('[data-room-connection-status]').waitFor();
        await shot(page, 'room-disconnected', locale);
        await page.evaluate(async path => { const { socket } = await import(path); socket.connect(); }, socketModule);
        await page.locator('[data-room-connection-status]').waitFor({ state: 'detached' });
        await page.goto(base);
        await page.getByRole('heading', { name: translate('lobby:title', locale), exact: true }).waitFor();
        await blockAck(page, CLIENT_EVENTS.REJOIN_ROOM);
        await page.evaluate(path => { history.pushState({}, '', path); window.dispatchEvent(new PopStateEvent('popstate')); }, roomPath);
        await page.getByText('正在进入房间...', { exact: true }).waitFor();
        await shot(page, 'room-loading', locale);
        await page.evaluate(() => window.__copyReviewAck('timeout'));
        await page.getByText('连接服务器超时，请检查网络后重试', { exact: true }).waitFor();
        await shot(page, 'room-error', locale);
        await page.goto(base + '/unknown-game/ABCD/play');
        await page.getByRole('heading', { name: '⚠️ 游戏加载失败', exact: true }).waitFor();
        await shot(page, 'game-unavailable', locale);
        await page.goto(base);
        await page.getByRole('heading', { name: translate('lobby:title', locale), exact: true }).waitFor();
        await injectEvent(page, 'connect_error', { context: { responseText: JSON.stringify({ message: 'server capacity reached' }) } });
        await page.getByText(translate('common:connection.capacityReached', locale), { exact: true }).waitFor();
        await shot(page, 'capacity', locale);
        await page.reload();
        await page.getByRole('heading', { name: translate('lobby:title', locale), exact: true }).waitFor();
        await injectEvent(page, SERVER_EVENTS.SESSION_TAKEOVER, {});
        await page.getByRole('heading', { name: '此标签页已停用', exact: true }).waitFor();
        await shot(page, 'inactive-tab', locale);
        await context.close();

        const loadingContext = await browser.newContext({ storageState: storage, viewport: { width: 390, height: 844 } });
        await loadingContext.addInitScript(locale => localStorage.setItem('boardgames.locale', locale), locale);
        const loading = await loadingContext.newPage();
        let release;
        const gate = new Promise(resolve => { release = resolve; });
        await loading.route('**/games/no-thanks/frontend/index.js*', async route => { await gate; await route.continue().catch(() => {}); });
        await loading.goto(base + '/dev/no-thanks/fresh?mode=view&seat=0', { waitUntil: 'domcontentloaded' });
        await loading.getByText('游戏加载中...', { exact: true }).waitFor();
        await shot(loading, 'game-loading', locale);
        release();
        await loading.getByText('游戏加载中...', { exact: true }).waitFor({ state: 'detached' });
        await loadingContext.close();

        const badContext = await browser.newContext({ viewport: { width: 390, height: 844 } });
        await badContext.addInitScript(locale => localStorage.setItem('boardgames.locale', locale), locale);
        const bad = await badContext.newPage();
        await bad.route('**/api/session', route => route.fulfill({ status: 503, body: '{}' }));
        await bad.goto(base);
        await bad.getByText('Unable to start the game. Please refresh.', { exact: true }).waitFor();
        await shot(bad, 'startup-error', locale);
        await badContext.close();

        const failedContext = await browser.newContext({ viewport: { width: 390, height: 844 } });
        await failedContext.addInitScript(locale => localStorage.setItem('boardgames.locale', locale), locale);
        const failed = await failedContext.newPage();
        const expected = [];
        failed.on('pageerror', error => expected.push(error.message));
        const rejected = failed.waitForEvent('pageerror');
        await failed.route('**/games/no-thanks/frontend/index.js*', route => route.abort('failed'));
        await failed.goto(base + '/dev/no-thanks/fresh?mode=view&seat=0', { waitUntil: 'domcontentloaded' });
        await rejected;
        await failed.waitForFunction(() => !document.querySelector('#root')?.textContent?.trim());
        assert(expected.length > 0, 'module rejection is captured as runtime error');
        await shot(failed, 'module-rejected', locale);
        result.expectedModuleErrors.push({ locale, errors: expected });
        await failedContext.close();
    }
    result.gaps.push('Dynamic board import rejection empties the React root instead of showing the game failure UI; no error boundary observed.');
    assert.deepEqual(unexpected, []);
    await writeFile(`${output}/results.json`, JSON.stringify(result, null, 2));
    const gallery = `<!doctype html><html lang="zh-CN"><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1"><title>平台状态 · 三语实际截图</title>
<style>body{margin:0;padding:24px;background:#eff2f5;color:#25313c;font:15px/1.6 system-ui}header,section{max-width:1280px;margin:0 auto 32px}nav{display:flex;gap:8px;flex-wrap:wrap}a{color:#135e80}section{background:white;padding:20px;border-radius:12px}h2{margin-top:0}.shots{display:grid;grid-template-columns:repeat(3,minmax(0,1fr));gap:16px}figure{margin:0;min-width:0}figcaption{font-weight:600;margin-bottom:8px}img{width:100%;border:1px solid #dce2e8;border-radius:8px}@media(max-width:760px){.shots{grid-template-columns:1fr}}</style>
<header><h1>平台状态 · 三语实际截图</h1><p>本次运行的实际组件、相同房间和身份、390×844浅色；稀有状态用浏览器本地网络和Socket模拟，不替换DOM文字。已迁移文案使用当前JSON；Room剩余正文、后台原始错误、启动和模块失败仍按后续范围显示。</p><p><a href="#copy-sources">文案文件与行号</a> · <a href="results.json">本次结果与已知缺口</a></p><nav>${scenes.map(([id,title]) => `<a href="#${id}">${title}</a>`).join(' · ')}</nav></header>
${scenes.map(([id,title,note]) => `<section id="${id}"><h2>${title}</h2><p>${note}</p><div class="shots">${locales.map(locale => `<figure><figcaption>${locale}</figcaption><a href="${id}-${locale}.png" target="_blank"><img loading="lazy" src="${id}-${locale}.png" alt="${title} ${locale} 实际截图"></a></figure>`).join('')}</div></section>`).join('')}
<section id="copy-sources"><h2>已迁移文案文件与行号</h2><p>实际编辑来源和组件调用处；未迁移的反馈保留原文，不宣称全部状态已完成三语。</p>${renderSourceTable(sources)}</section></html>`;
    await writeFile(`${output}/index.html`, gallery);
    console.log(JSON.stringify({ screenshots: result.captures.length, scenes: scenes.length, unexpectedPageErrors: unexpected, confirmedGaps: result.gaps }));
} finally {
    // Close probe contexts first, then leave only this run's room using its own session.
    try {
        await Promise.allSettled(browser.contexts().filter(context => context !== seedContext).map(context => context.close()));
        if (seedContext && result.roomPath) {
            const clean = await seedContext.newPage();
            await clean.goto(base + result.roomPath);
            await clean.getByRole('button', { name: translate('room:leave', 'zh-CN'), exact: true }).click();
            await clean.waitForURL(base + '/for-sale');
            result.cleanup = 'left-own-room';
        }
    } catch (error) {
        result.cleanup = 'failed';
        result.cleanupError = error.message;
        await seedContext?.storageState({ path: `${output}/cleanup-session.json` });
        process.exitCode = 1;
    } finally {
        await writeFile(`${output}/results.json`, JSON.stringify(result, null, 2));
        await browser.close();
    }
}
