import assert from 'node:assert/strict';
import { mkdir, writeFile } from 'node:fs/promises';
import { chromium } from 'playwright';
import { translate } from '../i18n/runtime.js';

const base = process.env.SETTINGS_DEV_URL || 'http://127.0.0.1:5180';
const browser = await chromium.launch({ channel: 'chrome', headless: true });
const context = await browser.newContext({ locale: 'zh-TW' });
const page = await context.newPage();
const errors = [];
context.on('page', tab => tab.on('pageerror', error => errors.push(error.message)));
page.on('pageerror', error => errors.push(error.message));
const panel = page.locator('dialog.settings-panel');
let locale = 'zh-TW';
const results = { lobbyCases: 0, games: 0, gameViewportCases: 0 };

async function chooseLanguage(value) {
    await panel.getByRole('combobox').selectOption(value);
    await page.waitForFunction(value => document.documentElement.lang === value && localStorage.getItem('boardgames.locale') === value, value);
    locale = value;
    await panel.getByRole('heading', { name: translate('settings:panel.title', value), exact: true }).waitFor();
    assert.equal(await panel.locator('.settings-panel__footer').innerText(), translate('settings:panel.shortcut', value));
    assert.deepEqual(await panel.locator('option').allTextContents(), ['English', '繁體中文', '简体中文']);
    assert.equal(await panel.getByRole('combobox').evaluate(element => getComputedStyle(element).textAlignLast), 'center');
    assert(await panel.locator('option').evaluateAll(options => options.every(option => getComputedStyle(option).textAlign === 'center')));
    assert.equal(await panel.locator('.settings-panel__badge .lucide-settings').count(), 1);
}
async function escape() {
    await page.keyboard.press('Escape');
    await panel.waitFor({ state: 'detached' });
}
async function openSettings() {
    await page.getByRole('button', { name: translate('settings:panel.title', locale), exact: true }).filter({ visible: true }).click();
    await panel.waitFor();
    assert.equal(await panel.locator('.settings-panel__footer').innerText(), translate('settings:panel.shortcut', locale));
    assert.equal(await panel.locator('.settings-panel__footer kbd').count(), 0);
    assert(await panel.locator('.settings-panel__footer').evaluate(element => !element.closest('.settings-panel__group')));
}
async function checkLanguagePicker(theme) {
    const select = panel.getByRole('combobox');
    if (!await select.evaluate(element => getComputedStyle(element).appearance === 'base-select')) return;
    await select.click();
    const picker = await select.evaluate(element => {
        const style = getComputedStyle(element, '::picker(select)');
        const flag = getComputedStyle(element, '::before');
        const options = [...element.options];
        return {
            selectBottom: element.getBoundingClientRect().bottom,
            top: options[0].getBoundingClientRect().top - 5,
            bottom: options.at(-1).getBoundingClientRect().bottom + 5,
            left: options[0].getBoundingClientRect().left - 5,
            right: options[0].getBoundingClientRect().right + 5,
            viewportWidth: innerWidth, viewportHeight: innerHeight,
            radius: style.borderRadius, background: style.backgroundColor, color: style.color,
            flagWidth: flag.width, flagHeight: flag.height,
            selectedFlag: element.style.getPropertyValue('--language-flag'),
            optionFlag: element.selectedOptions[0].style.getPropertyValue('--language-flag'),
            optionHeights: options.map(option => option.getBoundingClientRect().height),
            optionFlagSizes: options.map(option => {
                const icon = getComputedStyle(option, '::before');
                return [icon.width, icon.height];
            }),
        };
    });
    // A 20x12 decoration slot contains the 4:3 flag artwork at 16x12.
    assert.deepEqual([picker.flagWidth, picker.flagHeight], ['20px', '12px']);
    assert(picker.optionFlagSizes.every(size => size[0] === '20px' && size[1] === '12px'));
    assert.equal(picker.selectedFlag, picker.optionFlag, 'closed control shows the selected flag');
    assert.equal(picker.radius, '8px');
    assert.equal(picker.background, theme === 'dark' ? 'rgb(39, 50, 65)' : 'rgb(248, 250, 252)');
    assert.equal(picker.color, theme === 'dark' ? 'rgb(224, 233, 245)' : 'rgb(52, 66, 86)');
    assert(picker.optionHeights.every(height => height >= 44), 'language choices retain touch targets');
    assert(picker.left >= -1 && picker.right <= picker.viewportWidth + 1, 'picker fits horizontally');
    assert(picker.top >= -1 && picker.bottom <= picker.viewportHeight + 1, 'picker fits vertically');
    if (picker.viewportHeight - picker.selectBottom >= picker.bottom - picker.top + 6) {
        assert(picker.top >= picker.selectBottom, 'picker prefers below when it fits');
    }
    if (locale === 'en' && [390, 1440].includes(picker.viewportWidth)) {
        await mkdir('.browser-check/flags-fix', { recursive: true });
        await page.screenshot({ path: `.browser-check/flags-fix/${picker.viewportWidth}-${theme}.png` });
    }
    await page.keyboard.press('Escape');
    assert(await panel.isVisible(), 'Escape closes the picker before the settings dialog');
    await page.keyboard.press('Space');
    await page.waitForFunction(() => document.querySelector('dialog.settings-panel select')?.matches(':open'));
    await page.keyboard.press('Tab');
    assert(await select.evaluate(element => !element.matches(':open') && document.activeElement === element),
        'Tab closes the native picker before the modal wraps focus');
    await page.keyboard.press('Tab');
    assert(await panel.locator('.settings-panel__close').evaluate(element => document.activeElement === element));
}
try {
    await page.goto(base);
    await page.getByRole('heading', { name: '遊戲大廳', exact: true }).waitFor();
    assert.equal(await page.locator('.settings-trigger:visible').count(), 1);
    await page.keyboard.press('s');
    await panel.waitFor();
    await page.keyboard.press('s');
    assert.equal(await page.locator('dialog.settings-panel[open]').count(), 1);
    await escape();
    for (const [width, height] of [[300, 568], [320, 568], [390, 844], [568, 320], [820, 1180], [1440, 900]]) {
        await page.setViewportSize({ width, height });
        await openSettings();
        for (const value of ['zh-CN', 'zh-TW', 'en']) {
            await chooseLanguage(value);
            const selectSize = await panel.getByRole('combobox').evaluate(element => {
                const style = getComputedStyle(element);
                const canvas = document.createElement('canvas');
                const ctx = canvas.getContext('2d');
                ctx.font = `${style.fontWeight} ${style.fontSize} ${style.fontFamily}`;
                const longest = Math.max(...[...element.options].map(option => ctx.measureText(option.textContent).width));
                const padding = parseFloat(style.paddingLeft) + parseFloat(style.paddingRight);
                const border = parseFloat(style.borderLeftWidth) + parseFloat(style.borderRightWidth);
                const flagAllowance = getComputedStyle(element).appearance === 'base-select' ? 26 : 0;
                return { width: element.getBoundingClientRect().width, longest, padding, border, flagAllowance };
            });
            assert(selectSize.width >= selectSize.longest + selectSize.padding + selectSize.border + selectSize.flagAllowance, 'longest option and flag fit');
            assert(selectSize.width <= selectSize.longest + selectSize.padding + selectSize.border + selectSize.flagAllowance + 32, 'dropdown uses intrinsic text and flag width plus native arrow allowance');
            for (const theme of ['light', 'dark']) {
                const themeSwitch = panel.getByRole('switch', { name: translate('settings:panel.appearance', locale), exact: true });
                if ((await themeSwitch.getAttribute('aria-checked')) !== String(theme === 'dark')) await themeSwitch.click();
                await page.waitForFunction(theme => document.documentElement.classList.contains('dark') === (theme === 'dark') && localStorage.getItem('onlinegames.theme') === theme, theme);
                const box = await panel.boundingBox();
                assert(box.x >= 0 && box.y >= 0 && box.x + box.width <= width + 1 && box.y + box.height <= height + 1);
                assert(await page.evaluate(() => document.documentElement.scrollWidth <= innerWidth));
                await checkLanguagePicker(theme);
                for (let index = 0; index < 9; index++) {
                    await page.keyboard.press('Tab');
                    assert(await panel.evaluate(element => element.contains(document.activeElement)), 'Tab stays in native modal');
                }
                results.lobbyCases++;
            }
        }
        await escape();
        await page.waitForFunction(() => document.activeElement?.classList.contains('settings-trigger'));
    }
    await page.reload();
    await page.getByRole('heading', { name: 'Game lobby', exact: true }).waitFor();
    assert(await page.evaluate(() => document.documentElement.classList.contains('dark')));
    const second = await context.newPage();
    await second.goto(base);
    await second.getByRole('heading', { name: 'Game lobby', exact: true }).waitFor();
    await openSettings();
    await chooseLanguage('zh-TW');
    await second.getByRole('heading', { name: '遊戲大廳', exact: true }).waitFor();
    await escape();
    await second.close();
    await page.goto(base + '/for-sale');
    const nickname = page.locator('form:visible input').first();
    await nickname.fill('Settings draft');
    await page.keyboard.press('s');
    assert.equal(await page.locator('dialog.settings-panel').count(), 0);
    await nickname.fill('Settings draft');
    await openSettings();
    await chooseLanguage('zh-CN');
    await escape();
    assert.equal(await nickname.inputValue(), 'Settings draft');
    await page.getByRole('button', { name: '创建房间', exact: true }).click();
    await page.waitForURL(/\/for-sale\/[A-Z0-9]{4}$/);
    const roomPath = new URL(page.url()).pathname;
    const code = await page.locator('.room-nav-code-text').innerText();
    await openSettings();
    await chooseLanguage('en');
    await escape();
    assert.equal(await page.locator('.room-nav-code-text').innerText(), code);
    await page.reload();
    await page.getByRole('button', { name: 'Back to game menu', exact: true }).waitFor();
    assert.equal(new URL(page.url()).pathname, roomPath);
    await page.getByRole('button', { name: 'Leave room', exact: true }).click();
    const games = [['catan', 'mid-game'], ['battle-line', 'dense-battlefield'], ['marrakech', 'opening'], ['treasure-hunt', 'opening'], ['no-thanks', 'fresh'], ['for-sale', 'buying-turn'], ['high-society', 'opening']];
    for (const [game, scenario] of games) {
        for (const [width, height] of [[300, 650], [568, 320], [1440, 900]]) {
            await page.setViewportSize({ width, height });
            await page.goto(`${base}/dev/${game}/${scenario}?mode=view&seat=0`);
            const more = page.locator('button[popovertarget="game-more-menu"]:visible');
            await more.waitFor();
            assert.equal(await page.locator('.gl-bar .settings-trigger').count(), 0);
            assert.equal(await page.locator('.gl-bar button[title^="Switch to"]').count(), 0);
            await more.click();
            const menu = page.locator('#game-more-menu');
            assert.equal(await menu.locator('[data-open-settings]').getAttribute('aria-keyshortcuts'), 'S');
            await page.keyboard.press('s');
            assert.equal(await page.locator('dialog.settings-panel').count(), 0, 'open menu blocks S');
            await page.keyboard.press('Escape');
            await page.keyboard.press('s');
            await panel.waitFor();
            assert.equal(await menu.isVisible(), false);
            await chooseLanguage('zh-TW');
            await page.keyboard.press('o');
            assert.equal(await page.locator('.game-members-dialog[open]').count(), 0);
            await chooseLanguage('en');
            await escape();
            await page.waitForFunction(() => document.activeElement?.getAttribute('popovertarget') === 'game-more-menu');
            await more.click();
            assert(await menu.getByRole('button', { name: 'Room settings', exact: true }).isVisible());
            await page.keyboard.press('Escape');
            results.gameViewportCases++;
        }
        results.games++;
    }
    await page.setViewportSize({ width: 390, height: 844 });
    await page.goto(base);
    await openSettings();
    await chooseLanguage('en');
    const themeSwitch = panel.getByRole('switch', { name: 'Theme', exact: true });
    if ((await themeSwitch.getAttribute('aria-checked')) === 'true') await themeSwitch.click();
    await mkdir('.browser-check', { recursive: true });
    await page.screenshot({ path: '.browser-check/settings-phone.png', fullPage: true });
    await page.setViewportSize({ width: 1440, height: 900 });
    await page.screenshot({ path: '.browser-check/settings-desktop.png', fullPage: true });
    assert.deepEqual(errors, []);
    await writeFile('.browser-check/settings-browser-results.json', JSON.stringify({ ...results, pageErrors: errors }, null, 2));
    console.log(JSON.stringify(results));
} finally {
    await browser.close();
}
