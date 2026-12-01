import assert from 'node:assert/strict';
import { mkdir, readFile, writeFile } from 'node:fs/promises';
import { createRequire } from 'node:module';
import { resolve } from 'node:path';
import { chromium } from 'playwright';
import { LOCALE_STORAGE_KEY } from '../../src/core/contexts/locale.js';
import { translate } from '../../src/i18n/runtime.js';

const { parseExpression } = createRequire(import.meta.url)('@babel/parser');
const base = process.env.GAMEHUB_DEV_URL || 'http://127.0.0.1:5190';
const output = '.browser-check/game-room-panel-applied';
const locales = ['zh-CN', 'zh-TW', 'en'];
const sections = [
    ['more', '更多菜单'], ['members', '成员、房主和离线观战者'], ['loading', '加载成员 · 模拟'],
    ['empty', '没有玩家或观战者 · 模拟'], ['copy', '复制房号失败 · 模拟'],
    ['catan', 'Catan 池塘地图和帮助'], ['no-thanks', '不了，谢谢！的房间设置'],
    ['classic', '战线经典模式'], ['tactics', '战线战术模式'], ['keys', '共用快捷键暂停说明'],
    ['restart', '重开一局确认'], ['end', '终止游戏确认'], ['lobby', '返回大厅确认'],
];
const scenarios = [
    'battle-line/fresh-tactics', 'catan/pond-map', 'for-sale/members', 'high-society/opening',
    'marrakech/opening', 'no-thanks/fresh', 'treasure-hunt/opening',
];
const escape = value => String(value).replaceAll('&', '&amp;').replaceAll('<', '&lt;').replaceAll('>', '&gt;');
const plain = value => value.replaceAll('**', '');
const errors = [];

await mkdir(output, { recursive: true });
const browser = await chromium.launch({ channel: 'chrome', headless: true });
try {
    for (const locale of locales) {
        const t = (key, params) => translate(key, locale, params);
        const page = await browser.newPage({ viewport: { width: 390, height: 844 } });
        page.setDefaultTimeout(8000);
        page.on('pageerror', error => errors.push(error.message));
        await page.addInitScript(() => {
            Object.defineProperty(navigator, 'clipboard', { value: { writeText: async () => { throw new Error('Fixture denied clipboard'); } } });
            document.execCommand = () => false;
        });
        let forcedMembers;
        await page.route(/\/components\/game\/GameTopNav\.jsx(?:\?|$)/, async route => {
            if (forcedMembers === undefined) return route.continue();
            const response = await route.fetch();
            const source = await response.text();
            const fixture = source.replace('const members = session?.members;', 'const members = ' + forcedMembers + ';');
            assert.notEqual(source, fixture);
            await route.fulfill({ response, body: fixture });
        });
        const go = (scenario, seat = '0') => page.goto(`${base}/dev/${scenario}?mode=view&seat=${seat}&locale=${locale}&capture=1`);
        const more = async () => {
            await page.getByRole('button', { name: t('common:navigation.more'), exact: true }).click();
            return page.locator('#game-more-menu:popover-open');
        };
        const panel = page.locator('.game-members-dialog[open]');
        const show = async (menu, label) => {
            await menu.getByRole('button', { name: label, exact: true }).click();
            await panel.waitFor();
            const icon = await panel.locator('#room-tab-settings > svg').boundingBox();
            assert.equal(icon?.width, 16);
            assert.equal(await panel.getByRole('tablist').getAttribute('aria-label'), t('roomPanel.tabs'));
        };
        const snap = id => page.screenshot({ path: `${output}/${id}-${locale}.png`, style: 'body > small { visibility: hidden !important; }' });

        for (const scenario of scenarios) {
            await go(scenario);
            const game = scenario.split('/')[0];
            assert.equal(await page.locator('.gl-bar-title:visible').innerText(), t(`games:${game}.name`));
            await show(await more(), t('room:settings'));
            assert.equal(await panel.getByRole('heading', { level: 2 }).innerText(), t(`games:${game}.name`));
            assert.equal(await panel.locator('[data-setting="players"] summary').innerText(), t('room:configuration.playerCount'));
            await panel.getByRole('tab', { name: t('help.keyboard'), exact: true }).click();
            assert.equal(await panel.locator('.game-keybindings-help h3').innerText(), t('roomPanel.shortcutPause'));
        }

        const members = 'for-sale/members';
        await go(members, 'spectator');
        const menu = await more();
        const left = await menu.locator('button.grid > span').evaluateAll(labels =>
            labels.map(label => [label.getBoundingClientRect().left, getComputedStyle(label).textAlign]));
        assert.ok(left.length > 4);
        assert.ok(left.every(([x, alignment]) => Math.abs(x - left[0][0]) <= 1 && alignment === 'left'));
        await snap('more');
        await show(menu, t('gameNav.memberCount', { count: 6 }));
        assert.equal(await panel.locator('.game-room-context').innerText(),
            [t('room:spectator'), t('roomPanel.onlineCount', { online: 5, total: 6 })].join(' · '));
        await panel.getByText(t('room:connection.offline'), { exact: true }).waitFor();
        await panel.getByText(t('room:identity.host'), { exact: true }).waitFor();
        await snap('members');
        await panel.locator('.game-room-code').click();
        await panel.getByText(t('room:copyFailedNamed', { roomCode: 'DEV' }), { exact: true }).waitFor();
        await snap('copy');

        for (const [value, id, text] of [
            ['null', 'loading', t('roomPanel.loading')], ['[]', 'empty', t('roomPanel.noPlayers')],
        ]) {
            forcedMembers = value;
            await go(members);
            await show(await more(), value === 'null' ? t('room:members') : t('gameNav.memberCount', { count: 0 }));
            await panel.getByText(text, { exact: true }).waitFor();
            if (id === 'empty') await panel.getByText(t('roomPanel.noSpectators'), { exact: true }).waitFor();
            await snap(id);
        }
        forcedMembers = undefined;

        for (const [scenario, id, setting, value] of [
            ['catan/pond-map', 'catan', 'map', t('games:catan.roomSettings.map.options.POND')],
            ['no-thanks/fresh', 'no-thanks', 'cardScoreVisibility'],
            ['battle-line/keyboard-classic', 'classic', 'mode', t('games:battle-line.roomModes.CLASSIC')],
            ['battle-line/fresh-tactics', 'tactics', 'mode', t('games:battle-line.roomModes.TACTICS')],
        ]) {
            await go(scenario);
            await show(await more(), t('room:settings'));
            const row = panel.locator(`[data-setting="${setting}"]`);
            await row.locator('summary').click();
            if (value) assert.equal(await row.locator('dd').innerText(), value);
            if (id === 'catan') {
                const copy = t('games:catan.roomSettings.map.description.list', { returnObjects: true });
                assert.deepEqual(await row.locator('.variant-description li').allTextContents(), copy.map(plain));
            } else if (id === 'no-thanks') {
                assert.equal(await row.locator('summary').innerText(), t('games:no-thanks.roomSettings.cardScoreVisibility.label'));
                assert.ok(Object.values(t('games:no-thanks.roomSettings.cardScoreVisibility.options', { returnObjects: true }))
                    .includes(await row.locator('dd').innerText()));
            } else {
                const mode = id === 'classic' ? 'CLASSIC' : 'TACTICS';
                assert.equal(await row.locator('.variant-description p').innerText(), t(`games:battle-line.modeDescriptions.${mode}`));
                await panel.locator('[data-setting="players"] summary').click();
            }
            await snap(id);
        }
        await go(members);
        await show(await more(), t('help.keyboard'));
        await panel.getByRole('heading', { name: t('roomPanel.shortcutPause') }).scrollIntoViewIfNeeded();
        await snap('keys');

        for (const [id, action, prompt] of [
            ['restart', t('gameNav.restart'), 'gameNav.confirmRestart'],
            ['end', t('gameNav.end'), 'gameNav.confirmEnd'],
            ['lobby', t('common:navigation.backToLobby'), 'gameNav.confirmLobby'],
        ]) {
            await go(members, 'spectator');
            await (await more()).getByRole('button', { name: action, exact: true }).click();
            const dialog = page.getByRole('dialog', { name: t(prompt), exact: true });
            await dialog.waitFor();
            await snap(id);
            if (id === 'restart' && locale === 'en') {
                await page.evaluate(key => window.dispatchEvent(new StorageEvent('storage', { key, newValue: 'zh-TW' })), LOCALE_STORAGE_KEY);
                const switched = page.getByRole('dialog', { name: translate(prompt, 'zh-TW'), exact: true });
                await switched.getByRole('button', { name: translate('common:cancel', 'zh-TW'), exact: true }).click();
            } else {
                await dialog.getByRole('button', { name: t('common:cancel'), exact: true }).click();
            }
        }

        await page.setViewportSize({ width: 320, height: 640 });
        await go(members);
        await show(await more(), t('help.keyboard'));
        const width = await panel.evaluate(element => [element.scrollWidth, element.clientWidth]);
        assert.ok(width[0] <= width[1] + 1, 'panel fits at 320px');
        await page.close();
        console.log(locale + ': seven games verified and thirteen production scenes captured.');
    }
    assert.deepEqual(errors, []);

    const files = ['common', 'room', 'games', 'settings'];
    const rows = [];
    function collect(locale, file, node, keys, path = []) {
        if (node.type === 'ObjectExpression') {
            for (const property of node.properties) {
                const key = String(property.key.value);
                const next = [...path, key];
                if (keys.some(prefix => prefix.startsWith(next.join('.')) || next.join('.').startsWith(prefix + '.') || next.join('.') === prefix)) {
                    collect(locale, file, property.value, keys, next);
                }
            }
        } else if (node.type === 'ArrayExpression') {
            node.elements.forEach((item, index) => collect(locale, file, item, keys, [...path, String(index + 1)]));
        } else if (node.type === 'StringLiteral') {
            rows.push([locale, path.join('.'), node.value, resolve(file).replaceAll('\\', '/') + ':' + node.loc.start.line]);
        }
    }
    const roomKeys = ['settings', 'members', 'player', 'spectator', 'connection.offline', 'identity.host',
        'configuration.playerCount', 'configuration.mode', 'configuration.playerCountOption',
        'configuration.playerCountOption_one', 'configuration.playerCountOption_other',
        'copyCode', 'copyCodeNamed', 'codeCopied', 'copyFailedNamed', 'openPanelShortcut'];
    const gameKeys = [...scenarios.map(scenario => scenario.split('/')[0] + '.name'), 'battle-line.roomModes', 'battle-line.modeDescriptions'];
    for (const [game, settings] of [
        ['catan', ['map', 'redTokensNotAdjacent', 'friendlyRobber', 'balancedDice', 'hiddenBank', 'discardLimit', 'goalVp', 'turnLimitSec']],
        ['no-thanks', ['hiddenTokens', 'cardScoreVisibility']],
    ]) {
        for (const setting of settings) {
            for (const field of ['label', 'description', 'options']) gameKeys.push(game + '.roomSettings.' + setting + '.' + field);
        }
    }
    const indexes = {
        common: ['gameNav', 'roomPanel', 'help.keyboard', 'navigation', 'you', 'copied', 'copyFailed', 'confirm', 'cancel'],
        room: roomKeys, games: gameKeys, settings: ['panel.title'],
    };
    for (const locale of locales) {
        for (const name of files) {
            const file = `platform/web/src/i18n/locales/${locale}/${name}.json`;
            collect(locale, file, parseExpression(await readFile(file, 'utf8')), indexes[name]);
        }
    }
    await writeFile(output + '/index.html', `<!doctype html><html lang="zh-CN"><meta charset="utf-8"><meta name="viewport" content="width=device-width, initial-scale=1"><title>对局房间面板 · 三语实页</title>
<style>body{font:15px/1.5 system-ui;margin:24px auto;max-width:1200px;padding:0 12px;background:#f4f6f8;color:#202830}nav a{margin-right:12px}.shots{display:grid;grid-template-columns:repeat(3,minmax(0,1fr));gap:12px}figure{margin:0}img{width:100%;display:block}table{border-collapse:collapse;background:white}td,th{border:1px solid #ccd3db;padding:8px;overflow-wrap:anywhere}@media(max-width:740px){.shots{grid-template-columns:1fr}}</style>
<h1>对局房间面板 · 正式三语文案</h1><p>截图使用正式组件和词典。加载、空状态及复制失败使用本地浏览器夹具。</p>
<nav><a href="#copy">逐项文案和文件行号</a>${sections.map(([id, name]) => `<a href="#${id}">${name}</a>`).join('')}</nav>
${sections.map(([id, name]) => `<section id="${id}"><h2>${name}</h2><div class="shots">${locales.map(locale => `<figure><figcaption>${locale}</figcaption><a href="${id}-${locale}.png"><img loading="lazy" src="${id}-${locale}.png" alt="${name} ${locale}"></a></figure>`).join('')}</div></section>`).join('')}
<section id="copy"><h2>逐项文案和文件行号</h2><table><thead><tr><th>语言</th><th>词条</th><th>文案</th><th>源码</th></tr></thead><tbody>${rows.map(row => `<tr>${row.map(value => `<td>${escape(value)}</td>`).join('')}</tr>`).join('')}</tbody></table></section></html>`);
    console.log(`Captured 39 screenshots and indexed ${rows.length} catalog entries.`);
} catch (error) {
    console.error('Browser page errors:', errors);
    throw error;
} finally {
    await browser.close();
}
