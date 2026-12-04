import assert from 'node:assert/strict';
import { chromium } from 'playwright';
import { join } from 'node:path';
import { tmpdir } from 'node:os';
import { getEnabledGames } from '../../../../../shared/game-registry.js';

const base = process.env.CATAN_DEV_URL || 'http://localhost:5173';
const browser = await chromium.launch({ channel: 'msedge', headless: true });
const page = await browser.newPage();
const errors = [];
page.on('pageerror', error => errors.push(error.message));
const menu = page.locator('#game-more-menu');
const more = page.locator('button[aria-label="更多操作"]:visible');
async function aligned() {
    const button = await more.boundingBox(), box = await menu.boundingBox();
    assert.ok(Math.abs(box.x + box.width - button.x - button.width) <= 1, 'right edges align');
    assert.ok(Math.abs(box.y - button.y - button.height - 8) <= 1, 'menu opens 8px below invoker');
    assert.ok(box.x >= 8 && box.y + box.height <= page.viewportSize().height - 7, 'menu stays within viewport');
}
try {
    for (const [game, scenario] of [['catan','mid-game'],['battle-line','dense-battlefield'],['marrakech','opening'],['treasure-hunt','opening'],['no-thanks','fresh'],['for-sale','buying-turn'],['high-society','opening']]) {
        for (const [width,height] of [[300,650],[568,320],[1440,900]]) {
            await page.setViewportSize({width,height});
            await page.goto(base + '/dev/' + game + '/' + scenario + '?mode=view&seat=0&locale=zh-CN');
            await more.waitFor();
            if (game === 'catan') {
                assert.ok((await page.locator('.catan-player-role').allTextContents()).every(role => role.trim() === '你'),
                    'Catan game-page identity shows YOU only');
            }
            assert.equal(await more.count(), 1);
            await more.click(); await menu.waitFor(); await aligned();
            assert.equal(await menu.getByRole('button',{name:'复制房间号 DEV',exact:true}).count(),1);
            assert.equal(await menu.getByRole('button',{name:'返回大厅',exact:true}).count(),1);
            assert.equal(await menu.getByText('模式',{exact:true}).count(),0);
            if (game === 'battle-line') assert.equal(await menu.getByText('TACTICS',{exact:true}).count(),0);
            assert.ok(await more.evaluate(button => {
                const nav = button.closest('.gl-bar');
                return !nav.textContent.includes('// Room') && !nav.textContent.includes('TACTICS');
            }), 'room and mode are absent from nav identity');
            const labels = ['成员', '房间设置', '快捷键'];
            let playerCount;
            for (const label of labels) {
                if (!(await menu.isVisible())) await more.click();
                await menu.getByRole('button', { name: label === '成员' ? /^成员/ : label, exact: label !== '成员' }).click();
                const panel = page.locator('.game-members-panel');
                await panel.waitFor();
                const roomTheme = {
                    'battle-line': ['#f5e6d0', '#3d0f0f', '#5d4a3a', '#c6ab87', '#8a6238'],
                    'treasure-hunt': ['#f4ebd8', '#5d4037', '#6e5d4b', '#e3d7c1', '#8f6b43'],
                    marrakech: ['#fff8e7', '#4f3021', '#765d48', '#d6ae7b', '#a84a32'],
                }[game];
                if (roomTheme) {
                    assert.deepEqual(await panel.evaluate(el => ['bg', 'ink', 'muted', 'line', 'focus']
                        .map(key => getComputedStyle(el).getPropertyValue(`--members-${key}`).trim())), roomTheme,
                    game + ': every room tab follows the game palette');
                }
                const gameDef = getEnabledGames().find(def => def.id === game);
                assert.equal(await panel.locator('h2').textContent(), gameDef.name_ch);
                assert.ok((await panel.locator('.game-room-context').textContent()).includes('玩家 · '));
                assert.equal(await panel.getByRole('button', { name: '复制房间号 DEV', exact: true }).count(), 1);
                const shell = await panel.boundingBox();
                const availableWidth = await panel.evaluate(element => {
                    const dialog = element.closest('dialog');
                    const style = getComputedStyle(dialog);
                    return dialog.clientWidth - parseFloat(style.paddingLeft) - parseFloat(style.paddingRight);
                });
                assert.equal(Math.round(shell.width), Math.min(560, availableWidth));
                assert.equal(Math.round(shell.height), Math.min(640, height - 32));
                if (label === '成员') {
                    playerCount = Number(await panel.getByRole('heading', { name: /^玩家/ }).locator('span').textContent());
                    if (game === 'catan') assert.equal(await panel.getByText('房主', { exact: true }).count(), 1,
                        'host identity remains in RoomPanel');
                }
                assert.deepEqual(await panel.getByRole('tab').allTextContents(), labels);
                assert.equal(await panel.getByRole('tab', { name: label, exact: true }).getAttribute('aria-selected'), 'true');
                assert.equal(await page.locator('dialog[open]').count(), 1);
                assert.ok(await panel.evaluate(el => {
                    const r = el.getBoundingClientRect();
                    return r.left >= 8 && r.right <= innerWidth - 8 && r.top >= 8 && r.bottom <= innerHeight - 8 && el.scrollWidth <= el.clientWidth + 1;
                }), game + ': room panel fits');
                if (label === '房间设置') {
                    const rows = panel.locator('.game-room-settings > div');
                    assert.equal(await rows.locator('details').count(), await rows.count(), 'every setting row is collapsible');
                    assert.equal(await rows.locator('details[open]').count(), 0, 'setting descriptions start closed');
                    for (const value of await rows.locator('dd').all()) assert.ok(await value.isVisible(), 'values remain visible');
                    assert.equal(await panel.locator('[data-setting="players"] dd').textContent(), `${playerCount} 人`);
                    if (game === 'battle-line') assert.equal(await panel.locator('[data-setting="mode"] dd').textContent(), '战术');
                    assert.ok(await panel.locator('.game-room-settings dd').count());
                    assert.equal(await panel.locator('input, select').count(), 0);
                    const disclosure = panel.locator('.game-room-settings details').first();
                    await disclosure.locator('summary').click();
                    await panel.getByRole('tab', { name: '成员', exact: true }).click();
                    await panel.getByRole('tab', { name: '房间设置', exact: true }).click();
                    assert.equal(await disclosure.evaluate(el => el.open), true);
                }
                if (label === '快捷键') {
                    let keyColumn;
                    for (const row of await panel.locator('.game-keybindings-row').all()) {
                        const box = await row.boundingBox();
                        const title = await row.locator('dt').boundingBox();
                        const keys = await row.locator('.game-keybindings-keys').boundingBox();
                        const condition = await row.locator('.game-keybindings-condition').boundingBox();
                        assert.ok(Math.abs(condition.x - title.x) <= 1 && Math.abs(condition.width - title.width) <= 1,
                            game + ': title and explanation share the left column');
                        assert.ok(condition.x + condition.width <= keys.x - 11,
                            game + ': explanations stay left of the key column');
                        assert.ok(keys.width >= 111 && keys.width <= 193,
                            game + ': key column stays within its width range');
                        if (keyColumn) {
                            assert.ok(Math.abs(keys.x - keyColumn.x) <= 1 && Math.abs(keys.width - keyColumn.width) <= 1,
                                game + ': every shortcut uses the same key column');
                        }
                        keyColumn = keys;
                        assert.ok(keys.x >= box.x - 1 && keys.x + keys.width <= box.x + box.width + 1,
                            game + ': key groups stay inside the row');
                        for (const chord of await row.locator('.game-keycaps-binding').all()) {
                            assert.ok(await chord.evaluate(el => el.scrollWidth <= el.clientWidth + 1), 'chords fit inside the key column');
                        }
                        for (const separator of await row.locator('.game-keycaps-join').all()) {
                            assert.ok(await separator.evaluate(el => el.parentElement.matches('.game-keycaps-binding')),
                                'key separators wrap with their binding');
                        }
                    }
                    const notes = panel.locator('.game-room-keybindings > .game-keybindings-help');
                    assert.equal(await notes.count(), 1, game + ': one closing-note block');
                    assert.equal(await notes.getByRole('heading', { name: '快捷键何时暂停', exact: true }).count(), 1);
                    assert.equal(await notes.evaluate(el => getComputedStyle(el).backgroundColor), 'rgba(0, 0, 0, 0)',
                        game + ': shared pause notes use the panel surface');
                    assert.equal(await notes.evaluate(el => getComputedStyle(el).borderTopWidth), '1px',
                        game + ': closing notes have a separator above them');
                    const bullets = panel.locator('.game-keybindings-notes > li');
                    assert.ok(await bullets.count() >= 2, game + ': closing notes use bullets');
                    // Notes follow the typography system's caption size (typography.css), not a fixed pixel value.
                    const [noteSize, captionSize] = await bullets.first().evaluate(el => [
                        getComputedStyle(el).fontSize,
                        getComputedStyle(document.documentElement).getPropertyValue('--font-size-caption').trim(),
                    ]);
                    assert.equal(noteSize, captionSize, game + ': bullets use the caption font size');
                    assert.equal(await notes.locator('.game-keybindings-notes').evaluate(el => getComputedStyle(el).listStyleType), 'disc');
                    if (game === 'catan') {
                        const rules = panel.locator('section[aria-label="Esc 的关闭方式"]');
                        assert.equal(await rules.evaluate(el => getComputedStyle(el).backgroundColor), 'rgba(0, 0, 0, 0)');
                        assert.equal(await rules.locator('h3 kbd').count(), 0, 'closing-rule title has no binding');
                        const rows = rules.locator('.game-keybindings-row');
                        assert.equal(await rows.count(), 4);
                        for (let index = 0; index < await rows.count(); index++) {
                            assert.deepEqual(await rows.nth(index).locator('kbd').allTextContents(), ['Esc'], 'each closing rule owns its Esc key');
                            assert.deepEqual(await rows.nth(index).evaluate(el => [getComputedStyle(el).borderTopWidth, getComputedStyle(el).borderBottomWidth]),
                                ['0px', index < 3 ? '1px' : '0px'], 'one divider between closing rules');
                        }
                        const mapNotes = panel.locator('section[aria-label="地图操作"] ul');
                        assert.equal(await mapNotes.locator('li').count(), 6);
                        assert.equal(await mapNotes.evaluate(el => getComputedStyle(el).listStyleType), 'disc');
                    }
                    for (const list of await panel.locator('.game-keybindings-list').all()) {
                        assert.equal(await list.locator('.game-keybindings-row').last().evaluate(el => getComputedStyle(el).borderBottomWidth),
                            '0px', game + ': the last shortcut row does not duplicate the section divider');
                    }
                    const descriptions = panel.locator('.game-room-keybindings .game-keybindings-condition, .game-room-keybindings .game-keybindings-notes li');
                    assert.ok(await descriptions.count());
                    for (const description of await descriptions.all()) {
                        // Since the three-language guides (2073529) descriptions align to the reading start; justify spread English words.
                        assert.equal(await description.evaluate(el => getComputedStyle(el).textAlign), 'start',
                            game + ': shortcut descriptions align to the reading start');
                    }
                }
                const tab = panel.getByRole('tab', { name: label, exact: true });
                await tab.focus();
                await page.keyboard.press('ArrowRight');
                const selected = panel.locator('[role="tab"][aria-selected="true"]');
                assert.equal(await selected.textContent(), labels[(labels.indexOf(label) + 1) % labels.length]);
                assert.equal(await selected.evaluate(el => el === document.activeElement), true);
                await page.keyboard.press('Home');
                assert.equal(await panel.getByRole('tab', { name: '成员', exact: true }).getAttribute('aria-selected'), 'true');
                if (game === 'catan' && width === 1440) {
                    const handle = await panel.locator('.game-members-drag-handle').boundingBox();
                    await page.mouse.move(handle.x + 20, handle.y + 15);
                    await page.mouse.down();
                    await page.mouse.move(handle.x + 20, handle.y - 185, { steps: 5 });
                    await page.mouse.up();
                }
                await panel.getByRole('tab', { name: '成员', exact: true }).focus();
                await page.keyboard.press('End');
                assert.equal(await selected.textContent(), labels.at(-1));
                assert.ok(await panel.evaluate(el => el.getBoundingClientRect().top >= 8), 'switching to taller content preserves reachable header');
                await page.keyboard.press('Escape');
                await panel.waitFor({ state: 'hidden' });
                await page.waitForFunction(() => document.activeElement?.matches('button[popovertarget="game-more-menu"]'));
            }
            await more.evaluate(button => button.blur());
            await page.keyboard.press('o');
            const keyboardPanel = page.locator('.game-members-panel');
            await keyboardPanel.waitFor();
            assert.equal(await keyboardPanel.getByRole('tab', { name: '成员', exact: true }).getAttribute('aria-selected'), 'true');
            await page.keyboard.press('o');
            assert.equal(await page.locator('dialog[open]').count(), 1, 'O does not reopen an existing panel');
            await page.keyboard.press('Escape');
            await keyboardPanel.waitFor({ state: 'hidden' });
            await page.waitForFunction(() => document.activeElement?.matches('button[popovertarget="game-more-menu"]'));
            await more.click();
            await page.keyboard.press('o');
            assert.ok(await menu.isVisible(), 'O leaves an open menu intact');
            assert.equal(await page.locator('.game-members-panel').count(), 0);
            await page.keyboard.press('Escape');
            const input = page.locator('textarea:visible').first();
            if (await input.count()) {
                await input.focus();
                await page.keyboard.press('o');
                assert.equal(await page.locator('.game-members-panel').count(), 0, 'typing O leaves chat alone');
                assert.ok((await input.inputValue()).includes('o'));
            }
        }
        await more.click(); await menu.waitFor();
        await page.setViewportSize({width:1360,height:850}); await aligned();
        await page.keyboard.press('Escape'); await menu.waitFor({state:'hidden'});
        if (game === 'catan') {
            for (const label of ['收起游戏中心','展开游戏中心']) {
                await page.getByRole('button',{name:label,exact:true}).click();
                await more.click(); await menu.waitFor(); await aligned();
                await page.screenshot({path:join(tmpdir(),'catan-more-'+label+'.png')});
                await page.keyboard.press('Escape');
            }
        }
        console.log(game + ': shared phone, landscape and desktop More passed');
    }
    await page.goto(base + '/dev/battle-line/endgame-winner?mode=view&seat=0&locale=zh-CN');
    // The result dialog opens by itself at game end (since 0b43694); close it before using More.
    const result = page.locator('.bl-result-dialog[open]');
    await result.waitFor();
    await page.keyboard.press('Escape');
    await result.waitFor({ state: 'detached' });
    await more.click(); await menu.waitFor();
    assert.equal(await menu.getByText('CLASSIC',{exact:true}).count(),0);
    await menu.getByRole('button', { name: '房间设置', exact: true }).click();
    const classicSettings = page.locator('.game-members-panel');
    await classicSettings.waitFor();
    assert.equal(await classicSettings.locator('[data-setting="mode"] dd').textContent(), '经典');
    await page.keyboard.press('Escape');
    for (const [width,height] of [[320,568],[568,320],[1280,900]]) {
        await page.setViewportSize({width,height});
        await page.goto(base + '/dev/catan/mid-game?mode=view&seat=0&locale=zh-CN');
        await more.click(); await menu.waitFor(); await aligned();
        await menu.getByRole('button',{name:'快捷键',exact:true}).click();
        const help=page.locator('.game-members-panel'); await help.waitFor();
        assert.ok(await help.evaluate(el => {
            const r=el.getBoundingClientRect();
            return r.left >= 7 && r.right <= innerWidth-7 && r.top >= 7 && r.bottom <= innerHeight-7 && el.scrollWidth <= el.clientWidth+1;
        }), 'responsive help bounds');
        await page.screenshot({path:join(tmpdir(),'catan-keybindings-redesign-'+width+'.png')});
        for (const label of ['回合操作','面板操作','Esc 的关闭方式']) assert.ok(await help.getByRole('heading',{name:label}).count());
        const content=help.locator('.game-members-body');
        // A mouse/programmatic scroll does not prove keyboard access to help text.
        await page.keyboard.press('Tab');
        assert.ok(await help.getByRole('button', { name: '复制房间号 DEV' }).evaluate(el => el === document.activeElement));
        await page.keyboard.press('Tab');
        assert.ok(await help.getByRole('button', { name: '关闭房间面板' }).evaluate(el => el === document.activeElement));
        await page.keyboard.press('Tab');
        assert.ok(await help.getByRole('tab', { name: '快捷键', exact: true }).evaluate(el => el === document.activeElement));
        await page.keyboard.press('Tab');
        assert.ok(await content.evaluate(el=>el===document.activeElement), 'Tab reaches the help scroll region');
        const before = await content.evaluate(el=>el.scrollTop);
        await page.keyboard.press('ArrowDown');
        await page.keyboard.press('PageDown');
        await page.waitForFunction(()=>document.querySelector('.game-members-body').scrollTop>0);
        assert.ok(await content.evaluate(el=>el.scrollTop)>before, 'native keyboard scroll reveals lower help');
        await page.keyboard.press('Home');
        await page.waitForFunction(()=>document.querySelector('.game-members-body').scrollTop===0);
        await page.keyboard.press('Shift+Tab');
        assert.ok(await help.getByRole('tab',{name:'快捷键',exact:true}).evaluate(el=>el===document.activeElement));
        await page.keyboard.press('Tab');
        assert.ok(await content.evaluate(el=>el===document.activeElement));
        await page.keyboard.press('Enter');
        assert.ok(await help.isVisible(), 'Enter on help text does not close or submit');
        await content.evaluate(el=>{el.scrollTop=el.scrollHeight;});
        assert.ok(await help.getByRole('heading', { name: '地图操作', exact: true }).isVisible());
        await page.screenshot({path:join(tmpdir(),'catan-keybindings-redesign-bottom-'+width+'.png')});
        await page.keyboard.press('Escape');
    }
    for (const [width, height] of [[320,568],[568,320]]) {
        await page.setViewportSize({ width, height });
        await page.goto(base + '/dev/for-sale/members-many?mode=view&seat=spectator&locale=zh-CN');
        await more.click();
        await menu.getByRole('button', { name: /^成员/ }).click();
        const panel = page.locator('.game-members-panel');
        const content = panel.getByRole('tabpanel');
        await panel.waitFor();
        assert.equal(await panel.locator('.game-member-row').count(), 20);
        assert.ok((await panel.locator('.game-room-context').textContent()).includes('观战者 · '));
        await panel.getByRole('tab', { name: '房间设置', exact: true }).click();
        assert.equal(await panel.locator('[data-setting="players"] dd').textContent(), '6 人');
        await panel.getByRole('tab', { name: '成员', exact: true }).click();
        await content.focus();
        await page.keyboard.press('PageDown');
        await page.waitForFunction(() => document.querySelector('.game-members-body').scrollTop > 0);
        await content.evaluate(el => { el.scrollTop = el.scrollHeight; });
        const last = await panel.locator('.game-member-row').last().boundingBox();
        const body = await content.boundingBox();
        assert.ok(last.y + last.height <= body.y + body.height, 'last member is reachable');
        await page.keyboard.press('Tab');
        assert.equal(await panel.getByRole('button', { name: '复制房间号 DEV' }).evaluate(el => el === document.activeElement), true);
        await page.keyboard.press('Shift+Tab');
        assert.equal(await content.evaluate(el => el === document.activeElement), true);
        await page.screenshot({ path: join(tmpdir(), 'room-panel-members-' + width + '.png') });
        await panel.getByRole('button', { name: '关闭房间面板' }).click();
        await more.click();
        await menu.getByRole('button', { name: /^成员/ }).click();
        await panel.waitFor();
        await page.locator('.game-members-dialog').click({ position: { x: 1, y: 1 } });
        await panel.waitFor({ state: 'hidden' });
    }
    await page.setViewportSize({ width: 390, height: 844 });
    await page.goto(base + '/dev/no-thanks/layout-7?mode=view&seat=0&locale=zh-CN');
    await more.click();
    await menu.getByRole('button', { name: '房间设置', exact: true }).click();
    await page.locator('.game-members-panel').waitFor();
    await page.screenshot({ path: join(tmpdir(), 'room-panel-no-thanks-settings-390.png') });
    await page.keyboard.press('Escape');
    await page.keyboard.press('s');
    const settings = page.locator('.settings-panel[open]');
    const theme = settings.getByRole('switch', { name: '主题', exact: true });
    if (await theme.getAttribute('aria-checked') === 'false') await theme.click();
    await settings.getByRole('button', { name: '关闭', exact: true }).click();
    await more.click();
    await menu.getByRole('button', { name: '房间设置', exact: true }).click();
    assert.equal(await page.locator('.game-members-dialog').evaluate(el => getComputedStyle(el).color), 'rgb(238, 244, 242)');
    await page.screenshot({ path: join(tmpdir(), 'room-panel-no-thanks-settings-dark-390.png') });
    await page.keyboard.press('Escape');
    assert.deepEqual(errors,[]);
    console.log('All-game phone/landscape/desktop More; both Battle Line modes; Catan Hub; resize; supplied help layouts passed.');
} finally { await browser.close(); }
