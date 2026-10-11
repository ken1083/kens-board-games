import assert from 'node:assert/strict';
import { chromium } from 'playwright';
import { fileURLToPath } from 'node:url';
import { SERVER_EVENTS } from '../../../shared/events.js';

const base = process.env.NO_THANKS_DEV_URL || 'http://localhost:5173';
const browser = await chromium.launch({ channel: 'msedge', headless: true });
const errors = [];
const viteFile = relative => '/@fs/' + fileURLToPath(new URL(relative, import.meta.url)).replaceAll('\\', '/');
let page;
async function open(scenario, width, height, seat = 0) {
    await page?.close();
    page = await browser.newPage({ viewport: { width, height } });
    page.on('pageerror', error => errors.push(error.message));
    await page.goto(`${base}/dev/no-thanks/${scenario}?mode=view&seat=${seat}`);
    await page.locator('.nt-shell, .nt-root').waitFor();
}
async function checkThemeCenter() {
    const button = page.getByRole('button', { name: 'Toggle theme', exact: true }).filter({ visible: true });
    const box = await button.boundingBox();
    const icon = await button.locator('svg').boundingBox();
    assert.ok(Math.abs(box.x + box.width / 2 - icon.x - icon.width / 2) < 0.6, 'theme icon horizontally centered');
    assert.ok(Math.abs(box.y + box.height / 2 - icon.y - icon.height / 2) < 0.6, 'theme icon vertically centered');
}
async function checkPhoneLayout(width, height, spectator = false) {
    const table = await page.locator('.nt-stage').boundingBox();
    assert.ok(table.height <= 185, `portrait public table stays compact at ${width}×${height}: ${table.height}`);
    assert.equal(await page.locator('.nt-turn, .nt-section-label').count(), 0, 'no redundant turn/intel headings');
    assert.ok((await page.locator('#nt-center-card svg').boundingBox()).width <= 88, 'smaller central card');
    assert.equal(await page.locator('#nt-deck svg').evaluate(element => parseFloat(getComputedStyle(element).width)), 88, 'deck matches the 88px current card');
    assert.equal(await page.locator('#nt-deck').evaluate(element => getComputedStyle(element).transform), 'none', 'deck is straight');
    const deckCard = await page.locator('#nt-deck svg').boundingBox();
    const currentCard = await page.locator('#nt-center-card svg').boundingBox();
    assert.ok(Math.abs(deckCard.width - currentCard.width) < 1 && Math.abs(deckCard.height - currentCard.height) < 1, 'deck and current card have the same visible size');
    assert.equal(await page.locator('.nt-avatar').count(), await page.locator('[id^="nt-hand-"]').count(), 'avatar ring for every player including self');
    assert.equal(await page.locator('.nt-personal').evaluate(element => getComputedStyle(element).display), 'contents', 'only the action strip has a positioning wrapper on portrait');
    assert.equal(await page.locator('.nt-seats').evaluate(element => getComputedStyle(element).gridTemplateColumns.split(' ').length), 1, 'one portrait player column');
    const count = Number(await page.locator('.nt-shell').getAttribute('data-player-count'));
    assert.deepEqual(await page.locator('.nt-rail [id^="nt-hand-"]').evaluateAll(elements => elements.map(element => element.id)), Array.from({ length: count }, (_, index) => `nt-hand-${index}`), 'same fixed seat order, including self and spectator');
    assert.equal(await page.locator('.nt-own-hand').count(), 0, 'no separate portrait own collection');
    const nameSize = await page.locator('.nt-who').first().evaluate(element => parseFloat(getComputedStyle(element).fontSize));
    const statSize = await page.locator('.nt-stat').first().evaluate(element => parseFloat(getComputedStyle(element).fontSize));
    assert.equal(nameSize, 14, 'portrait names keep the same size at every player count');
    assert.ok(statSize >= 12, 'intel stats remain readable at every player count');
    assert.equal(await page.locator('.nt-seat').first().evaluate(element => getComputedStyle(element).padding), '10px 8px', 'portrait seats keep consistent spacing across player counts');
    if (!spectator) {
        assert.match(await page.locator('.nt-btn.primary > span').first().textContent(), /^拿走 \d+$/, 'take label displays the card value as text');
        assert.equal(await page.locator('.nt-btn-card').count(), 0, 'no miniature card in the button');
    }
    for (const header of await page.locator('.nt-playerhead').all()) {
        const name = await header.locator('.nt-who').boundingBox();
        assert.equal(await header.locator('.nt-who').evaluate(element => getComputedStyle(element).textAlign), 'left', 'name text is left-aligned');
        assert.ok(name.width >= 40, 'name column cannot collapse behind public totals');
        const numbers = await header.locator('.nt-numbers').boundingBox();
        const identity = await header.locator('.nt-identity').boundingBox();
        const avatar = await header.locator('.nt-avatar').boundingBox();
        const chips = await header.locator('.nt-chipline').boundingBox();
        const stats = await header.locator('.nt-stats').boundingBox();
        const roles = header.locator('.nt-roles');
        if (await roles.count()) {
            assert.equal(await header.locator('.nt-identity .nt-roles').textContent(), 'YOU');
            const roleBox = await roles.boundingBox();
            assert.ok(roleBox.y >= name.y + name.height - 1, 'YOU is the second identity row');
            assert.ok(Math.abs(roleBox.x + roleBox.width / 2 - name.x - name.width / 2) < 1, 'YOU aligns with the name');
        } else {
            assert.ok(Math.abs(name.y + name.height / 2 - avatar.y - avatar.height / 2) < 1, 'other names vertically center beside the avatar');
        }
        assert.ok(numbers.y >= Math.max(identity.y + identity.height, avatar.y + avatar.height), 'metrics are below both avatar and identity');
        assert.ok(Math.abs(stats.y + stats.height / 2 - chips.y - chips.height / 2) < 1 && stats.x >= chips.x + chips.width, 'chips and both scores share one horizontal row');
        assert.ok(await header.locator('.nt-numbers').evaluate(element => element.scrollWidth <= element.clientWidth), 'metric values fit without clipping');
    }
    if (spectator) return;
    const selfSeat = page.locator('.nt-seat').filter({ has: page.locator('.nt-roles') });
    assert.equal(await selfSeat.locator('.nt-roles').textContent(), 'YOU');
    assert.equal(await page.locator('.nt-dock').count(), 0, 'portrait controls do not duplicate the self seat');
    assert.equal(await selfSeat.getAttribute('aria-current'), await page.locator('.nt-controls .nt-btn.primary').isEnabled() ? 'true' : null);
    assert.match(await page.locator('.nt-hint').textContent(), /的回合/);
    const actions = await page.locator('.nt-controls').boundingBox();
    assert.ok(actions.height <= 110, 'compact actions and turn feedback stay at the bottom');
    assert.ok(actions.y >= 0 && actions.y + actions.height <= height + 1, 'actions are accessible on the initial screen');
    assert.ok(actions.y + actions.height >= height - 1, 'short tables still place actions at the viewport bottom');
    for (const button of await page.locator('.nt-controls .nt-btn').all()) {
        assert.ok((await button.boundingBox()).height >= 48, '48px touch targets');
    }
    const ownHand = selfSeat.locator('[id^="nt-hand-"]');
    await ownHand.scrollIntoViewIfNeeded();
    const hand = await ownHand.boundingBox();
    const scrolledActions = await page.locator('.nt-controls').boundingBox();
    assert.ok(hand.y >= 0 && hand.y + hand.height <= scrolledActions.y + 1, 'own cards at any seat can be viewed above the action strip');
    await page.evaluate(() => window.scrollTo(0, 0));
}
try {
    await open('mid-runs', 390, 844);
    assert.equal(await page.locator('.nt-settings').count(), 0, 'no persistent settings/count strip');
    await page.getByRole('button', { name: '更多操作', exact: true }).filter({ visible: true }).click();
    assert.equal(await page.locator('#game-more-menu').getByRole('button', { name: '房间设置', exact: true }).locator('svg path').getAttribute('d'), 'M4 7h16M4 17h16', 'same settings icon as Catan');
    await page.locator('#game-more-menu').getByRole('button', { name: '房间设置', exact: true }).click();
    assert.equal(await page.locator('#game-more-menu').evaluate(element => element.matches(':popover-open')), false, 'room settings close More and open a panel');
    assert.equal(await page.getByRole('tab', { name: '设置', exact: true }).getAttribute('aria-selected'), 'true');
    assert.deepEqual(await page.locator('.nt-room-settings dd').allTextContents(), ['开', '隐藏']);
    assert.equal(await page.locator('.nt-room-settings input, .nt-room-settings select').count(), 0, 'in-game settings are read-only');
    await page.getByRole('tab', { name: '成员', exact: true }).click();
    assert.ok(await page.locator('.game-member-row').count() >= 3, 'members and settings share one panel');
    assert.equal(await page.getByRole('tab', { name: '快捷键', exact: true }).count(), 0, 'no empty keyboard tab');
    await page.keyboard.press('Escape');
    await checkThemeCenter();
    await checkPhoneLayout(390, 844);
    await page.getByRole('button', { name: 'Toggle theme' }).filter({ visible: true }).click();
    await checkThemeCenter();
    assert.equal(await page.locator('.nt-dock #nt-hand-0').count(), 0, 'own cards leave the portrait dock');
    assert.equal(await page.locator('.nt-rail #nt-hand-0').count(), 1, 'own cards use the fixed portrait seat');

    await open('layout-7', 390, 844, 'spectator');
    await page.evaluate(async event => {
        const { socket } = await import('/src/core/services/socket.js');
        socket.emitEvent([event, '观战连接测试错误']);
    }, SERVER_EVENTS.GAME_ERROR);
    await page.getByRole('alert').waitFor();
    assert.equal(await page.getByRole('alert').count(), 1, 'spectators retain connection/host error feedback without action buttons');
    assert.equal(await page.getByRole('alert').textContent(), '观战连接测试错误');

    for (const count of [3, 4, 5, 6, 7]) {
        for (const [width, height] of [[390, 844], [1440, 900]]) {
            for (const seat of [0, 'spectator']) {
                await open(`layout-${count}`, width, height, seat);
                await page.locator('.nt-seats').waitFor();
                assert.equal(await page.evaluate(() => document.documentElement.scrollWidth), width);
                assert.equal(await page.locator('.nt-rail .nt-seat').count(), count - (seat === 0 && width !== 390 ? 1 : 0));
                assert.equal(await page.locator('[id^="nt-hand-"]').count(), count, 'one animation target per player');
                assert.equal(await page.locator('#nt-hand-1 svg').count(), 7, 'three-run dense hand is present at each player count');
                if (seat === 'spectator') {
                    assert.equal(await page.getByText('You are spectating', { exact: true }).count(), 1);
                    assert.equal(await page.locator('.nt-btn, .nt-speak, .nt-own-hand').count(), 0);
                } else {
                    assert.equal(await page.locator(`${width === 390 ? '.nt-rail' : '.nt-dock'} #nt-hand-0`).count(), 1);
                    assert.equal(await page.locator('.nt-controls .nt-btn').count(), 2);
                }
                if (width === 390 && count === 7) {
                    await page.evaluate(() => window.scrollTo(0, document.documentElement.scrollHeight));
                    const lastSeat = await page.locator('.nt-rail .nt-seat').last().boundingBox();
                    const footer = await page.locator(seat === 'spectator' ? '.nt-dock' : '.nt-controls').boundingBox();
                    assert.ok(lastSeat.y >= 0 && lastSeat.y + lastSeat.height <= footer.y + 1, 'last player is reachable above the footer');
                }
                if (width === 390) await checkPhoneLayout(width, height, seat === 'spectator');
                await checkThemeCenter();
                if (width === 1440) {
                    const dock = await page.locator('.nt-dock').boundingBox();
                    const lastSeat = await page.locator('.nt-rail .nt-seat').last().boundingBox();
                    assert.ok(dock.y + dock.height <= height + 1, 'desktop dock fits the viewport');
                    assert.ok(lastSeat.y + lastSeat.height <= height + 1, 'desktop shows every player');
                }
            }
        }
    }
    for (const [count, seat] of [[3, 2], [5, 2], [7, 2], [7, 6]]) {
        await open(`layout-${count}`, 390, 844, seat);
        await checkPhoneLayout(390, 844);
        assert.equal(await page.locator('.nt-seat:has(.nt-roles) [id^="nt-hand-"]').getAttribute('id'), `nt-hand-${seat}`, 'self stays at its actual seat');
    }
    for (const [width, height] of [[300, 650], [320, 568], [390, 844]]) {
        await open('layout-7', width, height, 1);
        await checkPhoneLayout(width, height);
        assert.equal(await page.locator('.nt-seat:has(.nt-roles) [id^="nt-hand-"] svg').count(), 7, 'dense hand also works in the own seat');
        assert.equal(await page.locator('.nt-seat .nt-roles').textContent(), 'YOU', 'non-host self does not inherit HOST');
        assert.equal(await page.locator('.nt-seat[aria-current="true"]').count(), 1, 'waiting player sees the current opponent border');
        assert.equal(await page.locator('.nt-playerhead').filter({ hasText: 'HOST' }).count(), 0, 'HOST is absent from all player headers');
    }
    for (const [width, height] of [[300, 650], [320, 568], [430, 932], [599, 900], [600, 900], [768, 1024], [959, 900], [960, 900], [961, 900], [1279, 900], [1280, 900], [1281, 900], [844, 390]]) {
        await open('layout-7-long', width, height);
        await page.getByRole('button', { name: '更多操作', exact: true }).filter({ visible: true }).click();
        await page.locator('#game-more-menu').getByRole('button', { name: '房间设置', exact: true }).click();
        assert.deepEqual(await page.locator('.nt-room-settings dd').allTextContents(), ['关', '公开']);
        assert.equal(await page.evaluate(() => document.documentElement.scrollWidth), width);
        await page.keyboard.press('Escape');
        assert.equal(await page.evaluate(() => document.documentElement.scrollWidth), width, `long names overflow at ${width}`);
        assert.equal(await page.locator('.nt-controls .nt-btn:disabled').count(), 2);
        assert.equal(await page.locator('.nt-speak').count(), 0, 'taunt button is removed');
        assert.equal(await page.locator('.nt-rail #nt-hand-0').count(), width < 600 && height > width ? 1 : 0);
        if (width < 600 && height > width) await checkPhoneLayout(width, height);
        if (width === 300) {
            const header = page.locator('.nt-rail .nt-playerhead').first();
            // Layout-only stress: valid three-digit public totals must not hide a name.
            await header.locator('.nt-stat b').evaluateAll(values => { values[0].textContent = '128'; values[1].textContent = '117'; });
            await checkPhoneLayout(width, height);
            const name = header.locator('.nt-who');
            // The wider identity row fits this fixture; force overflow for the scroll check.
            await name.evaluate(element => { element.textContent = element.textContent.repeat(3); });
            await name.focus();
            assert.equal(await name.evaluate(element => getComputedStyle(element).whiteSpace), 'nowrap');
            assert.equal(await name.evaluate(element => getComputedStyle(element).overflowX), 'auto');
            assert.ok(await name.evaluate(element => { element.scrollLeft = element.scrollWidth; return element.scrollLeft > 0; }), 'long names remain horizontally scrollable');
            assert.equal(await page.evaluate(() => document.documentElement.scrollWidth), width);
            await page.getByRole('button', { name: '更多操作', exact: true }).filter({ visible: true }).focus();
        }
        if (width < 1280) {
            await page.getByRole('button', { name: '打开聊天和规则', exact: true }).click();
            await page.getByRole('button', { name: '规则', exact: true }).click();
            await page.getByRole('link', { name: /AMIGO 2024/ }).waitFor({ state: 'visible' });
            await page.keyboard.press('Escape');
        } else {
            await page.getByRole('button', { name: '收起游戏中心', exact: true }).click();
            assert.equal(await page.evaluate(() => document.documentElement.scrollWidth), width);
            await page.getByRole('button', { name: '展开游戏中心', exact: true }).click();
        }
    }
    for (const [width, height] of [[300, 650], [320, 568], [390, 844], [430, 932]]) {
        await open('layout-long-hand', width, height);
        await checkPhoneLayout(width, height);
        const hand = page.locator('.nt-seat:has(.nt-roles) [id^="nt-hand-"]');
        assert.equal(await hand.evaluate(element => element.scrollWidth > element.clientWidth), true, 'long run scrolls without shrinking cards');
        await hand.evaluate(element => { element.scrollLeft = element.scrollWidth; });
        assert.ok(await hand.evaluate(element => element.scrollLeft > 0), 'last collected card is reachable');
        assert.equal(await page.evaluate(() => document.documentElement.scrollWidth), width, 'long run does not overflow the page');
        await open('no-chips', width, height);
        await checkPhoneLayout(width, height);
        assert.equal(await page.locator('.nt-controls .nt-btn').first().isDisabled(), true);
        assert.equal(await page.locator('.nt-controls .nt-btn').last().isEnabled(), true);
    }
    for (const seat of [0, 'spectator']) {
        await open('tied-game-over', 390, 844, seat);
        await page.getByRole('dialog', { name: '本局排名', exact: true }).waitFor();
        await page.keyboard.press('Tab');
        assert.equal(await page.getByRole('button', { name: '关闭排名' }).evaluate(button => button === document.activeElement), true);
        assert.equal(await page.locator('.nt-gorow.win').count(), 2);
        await page.getByRole('button', { name: '关闭排名', exact: true }).click();
        await page.getByRole('button', { name: '查看本局排名', exact: true }).click();
        await page.getByRole('dialog', { name: '本局排名', exact: true }).waitFor();
        await page.keyboard.press('Escape');
        assert.equal(await page.getByRole('dialog', { name: '本局排名', exact: true }).count(), 0);
        if (seat === 'spectator') assert.equal(await page.getByText('You are spectating', { exact: true }).count(), 1);
    }
    await open('tie-last-card', 390, 844, 'spectator');
    await page.getByRole('button', { name: '打开聊天和规则', exact: true }).click();
    await page.getByRole('button', { name: '关闭聊天和规则', exact: true }).waitFor({ state: 'visible' });
    await page.evaluate(async ({ engineUrl, scenariosUrl, event }) => {
        const { default: engine } = await import(engineUrl);
        const { scenarios } = await import(scenariosUrl);
        const { socket } = await import('/src/core/services/socket.js');
        const state = scenarios.find(s => s.id === 'tied-game-over').seed.state({ ids: ['A', 'B', 'C'] });
        socket.emitEvent([event, engine.getStateForPlayer(state, 'observer')]);
    }, { engineUrl: viteFile('../backend/engine.js'), scenariosUrl: viteFile('./devScenarios.js'), event: SERVER_EVENTS.GAME_STATE_UPDATED });
    await page.getByRole('dialog', { name: '本局排名', exact: true }).waitFor();
    assert.equal(await page.getByRole('button', { name: '关闭聊天和规则', exact: true }).count(), 0, 'ranking replaces the mobile Hub');
    await page.keyboard.press('Tab');
    assert.equal(await page.getByRole('button', { name: '关闭排名' }).evaluate(button => button === document.activeElement), true);
    await page.keyboard.press('Escape');
    assert.equal(await page.getByRole('dialog', { name: '本局排名', exact: true }).count(), 0);
    assert.equal(await page.evaluate(() => document.activeElement.matches('button')
        && document.activeElement.getClientRects().length > 0 && !document.activeElement.closest('[inert]')), true, 'focus returns to a visible control');

    await open('replay-motion', 1440, 900);
    await page.evaluate(() => {
        window.__dev.pause();
        window.__dev.seek(6);
    });
    await page.waitForFunction(() => window.__dev.index === 6);
    await page.evaluate(() => {
        window.ntFlights = [];
        const animate = Element.prototype.animate;
        Element.prototype.animate = function (frames, options) {
            if (this.style.position === 'fixed') window.ntFlights.push(frames.at(-1));
            return animate.call(this, frames, options);
        };
        window.__dev.seek(7);
    });
    await page.waitForFunction(() => window.ntFlights.some(frame => frame.transform.includes('rotate(360deg)')));
    await page.evaluate(() => { window.ntFlights = []; window.__dev.seek(8); });
    await page.waitForFunction(() => window.ntFlights.some(frame => frame.transform.includes('scale(0.36)')));
    const flightTo = await page.evaluate(() => window.ntFlights.find(frame => frame.transform.includes('scale(0.36)')).transform);
    const ownHand = await page.locator('.nt-dock #nt-hand-0').boundingBox();
    assert.ok(flightTo.startsWith(`translate(${ownHand.x + ownHand.width / 2}px,${ownHand.y + ownHand.height / 2}px)`), 'take animation targets the own dock');
    await page.waitForFunction(() => getComputedStyle(document.querySelector('#nt-center-card svg')).visibility === 'visible');
    assert.deepEqual(errors, []);
    console.log('No Thanks production A layout: 3–7 players, spectator, responsive boundaries, centered themes, Hub and reopenable tied ranking passed.');
} finally {
    await browser.close();
}
