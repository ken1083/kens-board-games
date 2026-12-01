import assert from 'node:assert/strict';
import { mkdir, writeFile } from 'node:fs/promises';
import { chromium } from 'playwright';
import { CLIENT_EVENTS, SERVER_EVENTS } from '../../../../shared/events.js';
import { translate } from '../../src/i18n/runtime.js';

const base = process.env.FOR_SALE_DEV_URL || 'http://127.0.0.1:5194';
const output = '.browser-check/for-sale-feedback-applied';
const results = [], errors = [];
await mkdir(output, { recursive: true });
const browser = await chromium.launch({ channel: 'chrome', headless: true });
try {
    for (const locale of ['zh-CN', 'zh-TW', 'en']) {
        const context = await browser.newContext({ viewport: { width: 390, height: 844 }, reducedMotion: 'reduce' });
        const page = await context.newPage();
        page.on('pageerror', error => errors.push({ locale, message: error.message }));
        await page.goto(`${base}/dev/for-sale/opening-bid?mode=live&seat=0&locale=${locale}`);
        await page.locator('[data-fs-action="bid"]:enabled').waitFor();
        await page.locator('[data-game-hub-trigger]:visible').click();
        await page.locator('.cp-root:visible').waitFor();
        await page.getByText(translate('for-sale:records.gameStarted', locale), { exact: true }).waitFor();
        await page.evaluate(async ({ CLIENT_EVENTS, SERVER_EVENTS }) => {
            const { socket } = await import('/src/core/services/socket.js');
            window.feedbackLive = { socket, records: [], states: [], errors: [] };
            socket.on(SERVER_EVENTS.NEW_CHAT_MESSAGE, record => window.feedbackLive.records.push(record));
            socket.on(SERVER_EVENTS.GAME_STATE_UPDATED, state => window.feedbackLive.states.push(state));
            socket.on(SERVER_EVENTS.GAME_ERROR, (text, code) => window.feedbackLive.errors.push({ text, code }));
            socket.emit(CLIENT_EVENTS.GAME_ACTION, { type: 'BID', payload: { amount: 0 } });
        }, { CLIENT_EVENTS, SERVER_EVENTS });
        await page.waitForFunction(() => window.feedbackLive.errors.length > 0);
        assert.equal((await page.evaluate(() => window.feedbackLive.errors[0])).code, 'for_sale_invalid_bid');
        await page.locator('[data-toast-type="error"]').filter({ hasText: translate('for-sale:errors.invalidBid', locale) }).waitFor();
        await page.locator('[data-toast-type="error"] button').click();
        // The chat overlay blocks the board. Close it using its actual accessible control.
        await page.getByRole('button', { name: translate('common:gameHub.close', locale), exact: true }).click();
        await page.locator('[data-fs-action="bid"]').click();
        await page.waitForFunction(() => window.feedbackLive.records.some(record => record.message?.code === 'forSaleBidPlaced'));
        await page.locator('[data-game-hub-trigger]:visible').click();
        const bid = await page.evaluate(() => window.feedbackLive.records.find(record => record.message?.code === 'forSaleBidPlaced'));
        await page.locator(`[data-chat-entry="${bid.id}"]`).waitFor();
        const ids = await page.locator('[data-chat-entry]').evaluateAll(nodes => nodes.map(node => node.dataset.chatEntry));
        await page.evaluate(async ({ CLIENT_EVENTS, SERVER_EVENTS }) => {
            const { socket } = window.feedbackLive;
            const room = window.feedbackLive.states.at(-1).roomId;
            await new Promise(resolve => {
                socket.once(SERVER_EVENTS.CHAT_HISTORY, resolve);
                socket.emit(CLIENT_EVENTS.REJOIN_ROOM, { roomId: room, gameId: 'for-sale' }, () => {});
            });
        }, { CLIENT_EVENTS, SERVER_EVENTS });
        assert.deepEqual(await page.locator('[data-chat-entry]').evaluateAll(nodes => nodes.map(node => node.dataset.chatEntry)), ids);
        await page.screenshot({ path: `${output}/live-bid-${locale}.png` });
        results.push({ locale, engineError: true, initialRecords: true, realBidRecord: true, rejoinWithoutDuplicates: true });
        await page.evaluate(async event => {
            const { socket, states } = window.feedbackLive;
            await new Promise(resolve => socket.emit(event, { gameType: 'for-sale', roomId: states.at(-1).roomId }, resolve));
        }, CLIENT_EVENTS.DEV_DESTROY_ROOM);
        await context.close();

        const saleContext = await browser.newContext({ viewport: { width: 390, height: 844 }, reducedMotion: 'reduce' });
        const salePage = await saleContext.newPage();
        salePage.on('pageerror', error => errors.push({ locale, message: error.message }));
        await salePage.goto(`${base}/dev/for-sale/full-hand?mode=live&seat=0&locale=${locale}`);
        await salePage.locator('.fs-hand .fs-property-button').first().waitFor();
        await salePage.evaluate(async ({ SERVER_EVENTS }) => {
            const { socket } = await import('/src/core/services/socket.js');
            window.feedbackSale = { records: [], states: [] };
            socket.on(SERVER_EVENTS.NEW_CHAT_MESSAGE, record => window.feedbackSale.records.push(record));
            socket.on(SERVER_EVENTS.GAME_STATE_UPDATED, state => window.feedbackSale.states.push(state));
        }, { CLIENT_EVENTS, SERVER_EVENTS });
        // Participant submission alone must not produce a public sale-value record.
        await salePage.locator('.fs-hand .fs-property-button').first().click();
        await salePage.locator('[data-fs-action="play"]').click();
        await salePage.waitForFunction(() => window.feedbackSale.states.length > 0);
        assert.ok(!(await salePage.evaluate(() => window.feedbackSale.records)).some(record => record.message?.code === 'forSaleSaleResults'));
        await salePage.evaluate(async ({ CLIENT_EVENTS, SERVER_EVENTS }) => {
            const { socket } = await import('/src/core/services/socket.js');
            const { default: engine } = await import('/@fs/D:/OnlineGames/.worktrees/bilingual-i18n/games/for-sale/backend/engine.js');
            const previous = window.feedbackSale.states.at(-1);
            const state = engine.initializeGame(previous.players.map(player => ({ playerId: player.id, name: player.name })), {}, { rng: () => .5 });
            state.phase = 'SELLING'; state.currentPlayerIndex = null;
            state.propertiesInPlay = []; state.checksInPlay = [2, 8, 15]; state.checkDeck = [];
            state.players.forEach((player, index) => { player.properties = index === 0 ? [18] : []; player.playedProperty = [null, 3, 30][index]; });
            await new Promise(resolve => {
                socket.once(SERVER_EVENTS.GAME_STATE_UPDATED, resolve);
                socket.emit(CLIENT_EVENTS.DEV_SEED_STATE, { roomId: previous.roomId, gameType: 'for-sale', gameState: state });
            });
        }, { CLIENT_EVENTS, SERVER_EVENTS });
        await salePage.locator('.fs-hand .fs-property-button').first().click();
        await salePage.locator('[data-fs-action="play"]').click();
        await salePage.waitForFunction(() => window.feedbackSale.records.some(record => record.message?.code === 'forSaleSaleResults'));
        const records = await salePage.evaluate(() => window.feedbackSale.records);
        assert.equal(records.filter(record => record.message?.code === 'forSaleSaleResults').length, 1);
        assert.ok(records.some(record => ['forSaleWinner', 'forSaleTiedWinners'].includes(record.message?.code)));
        await salePage.getByRole('button', { name: translate('for-sale:rankings.closeRankings', locale), exact: true }).click();
        await salePage.locator('[data-game-hub-trigger]:visible').click();
        await salePage.getByText(translate('for-sale:records.saleResults', locale, { rows: '' }).trim(), { exact: false }).first().waitFor();
        await salePage.screenshot({ path: `${output}/live-sale-${locale}.png` });
        results.push({ locale, partialSubmissionPrivate: true, finalSubmissionNetworkResolution: true, publicSaleAndWinner: true, devSeedUsed: true });
        await salePage.evaluate(async event => {
            const { socket } = await import('/src/core/services/socket.js');
            await new Promise(resolve => socket.emit(event, { gameType: 'for-sale', roomId: window.feedbackSale.states.at(-1).roomId }, resolve));
        }, CLIENT_EVENTS.DEV_DESTROY_ROOM);
        await saleContext.close();
    }
} finally { await browser.close(); }
assert.deepEqual(errors, []);
await writeFile(`${output}/live-results.json`, JSON.stringify({ results, errors }, null, 2));
console.log(JSON.stringify({ liveChecks: results.length, errors }));
