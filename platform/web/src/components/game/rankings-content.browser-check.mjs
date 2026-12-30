import assert from 'node:assert/strict';
import { mkdirSync } from 'node:fs';
import { resolve } from 'node:path';
import { fileURLToPath } from 'node:url';
import { chromium } from 'playwright';

const base = process.env.RANKINGS_DEV_URL || 'http://localhost:5173';
const root = '/@fs/' + fileURLToPath(new URL('../../../../../', import.meta.url)).replaceAll('\\', '/');
const output = resolve(process.env.RANKINGS_OUTPUT || '.browser-check/rankings');
mkdirSync(output, { recursive: true });
const browser = await chromium.launch({ channel: 'msedge', headless: true });
try {
    for (const [width, height] of [[300, 650], [390, 844], [568, 320], [1440, 900]]) {
        for (const game of ['treasure-hunt', 'no-thanks']) {
            const page = await browser.newPage({ viewport: { width, height }, locale: 'zh-CN' });
            const errors = [];
            page.on('pageerror', error => errors.push(error.message));
            await page.goto(`${base}/dev/${game}/game-over?mode=view&seat=0`);
            const dialog = page.locator('dialog[open][aria-labelledby$="ranking-title"]');
            await dialog.waitFor();
            await page.evaluate(async ({ root, game }) => {
                const { default: engine } = await import(`${root}games/${game}/backend/engine.js`);
                const { scenarios } = await import(`${root}games/${game}/frontend/devScenarios.js`);
                const { replayScenario } = await import('/src/lib/dev/engineRunner.js');
                const { socket } = await import('/src/core/services/socket.js');
                const { SERVER_EVENTS } = await import(`${root}shared/events.js`);
                const source = scenarios.find(s => s.id === 'game-over');
                const scenario = game === 'treasure-hunt'
                    ? { ...source, seats: source.seats.map((seat, i) => ({ ...seat, name: 'W'.repeat(14) + i })) }
                    : source;
                const state = replayScenario(engine, scenario, { ids: ['A', 'B', 'C'], viewerId: 'A', redact: false }).finalState;
                if (game === 'no-thanks') {
                    state.players.forEach((player, i) => {
                        player.name = ['Alice', 'Bob', 'Cara'][i];
                        player.cards = Array.from({ length: 8 }, (_, n) => 3 + i * 8 + n);
                        player.chips = [15, 5, 13][i];
                    });
                    state.deck = [];
                    state.removedCards = Array.from({ length: 9 }, (_, i) => 27 + i);
                    engine.finishGame(state, state.players[0], 10, 0);
                }
                socket.emitEvent([SERVER_EVENTS.GAME_STATE_UPDATED, engine.getStateForPlayer(state, 'A')]);
            }, { root, game });
            if (game === 'treasure-hunt') {
                await dialog.getByText('W'.repeat(14) + '0', { exact: true }).waitFor();
                const cells = dialog.locator('tbody tr');
                assert.ok(await cells.evaluateAll(rows => rows.every(row => {
                    const cell = row.lastElementChild.getBoundingClientRect();
                    const frame = row.closest('table').parentElement.getBoundingClientRect();
                    return cell.left >= frame.left && cell.right <= frame.right + 1;
                })), `Treasure Hunt distance cells stay visible with legal long names at ${width}px`);
                const name = dialog.getByText('W'.repeat(14) + '0', { exact: true });
                if (width === 300) {
                    assert.ok(await name.evaluate(node => node.scrollWidth > node.clientWidth), 'the regression name actually overflows');
                    await name.focus(); await page.keyboard.press('ArrowRight');
                    await page.waitForFunction(node => node.scrollLeft > 0, await name.elementHandle(), { timeout: 2000 });
                    assert.equal(await name.evaluate(node => getComputedStyle(node).overflowX), 'auto');
                }
            } else {
                await dialog.getByText('2. Bob', { exact: true }).waitFor();
                await dialog.getByText('2. Cara', { exact: true }).waitFor({ timeout: 2000 });
                assert.deepEqual(await dialog.locator('.nt-gorow .pts').allTextContents(), ['-12 分', '6 分', '6 分']);
                assert.equal(await dialog.locator('.nt-gorow.win').count(), 1);
            }
            assert.deepEqual(errors, []);
            await page.screenshot({ path: resolve(output, `${game}-content-${width}.png`) });
            console.log(`PASS ${game} ranking content at ${width}×${height}`);
            await page.close();
        }
    }
} finally { await browser.close(); }
