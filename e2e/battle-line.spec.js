import { expect, test } from '@playwright/test';

// Real two-player Battle Line over the production server. Assertions read the
// Socket.IO traffic each browser actually receives, so they do not depend on UI copy.

const isHidden = card => card && card.hidden === true && Object.keys(card).length === 1;

// Engine.io packet "4" (message) carrying Socket.IO "2" (event) or "3" (ack).
function parsePacket(text) {
    const match = /^4[23](?:\/[^,]*,)?\d*(\[.*)$/s.exec(text);
    if (!match) return null;
    try { return JSON.parse(match[1]); } catch { return null; }
}

function findBattleLineStates(value, out = []) {
    if (!value || typeof value !== 'object') return out;
    if (value.players && typeof value.players === 'object' && Array.isArray(value.troopDeck)) out.push(value);
    else for (const child of Object.values(value)) findBattleLineStates(child, out);
    return out;
}

/** Records every Battle Line state the page receives, over WebSocket or HTTP polling. */
function captureStates(page) {
    const states = [];
    const take = text => {
        for (const packet of String(text).split('\x1e')) {
            // Scan every event and ack: hidden data must not appear in any of them.
            const args = parsePacket(packet);
            if (Array.isArray(args)) states.push(...findBattleLineStates(args));
        }
    };
    page.on('websocket', ws => ws.on('framereceived', frame => take(frame.payload)));
    page.on('response', async response => {
        if (!response.url().includes('/socket.io/') || response.request().method() !== 'GET') return;
        try { take(await response.text()); } catch { /* page closed */ }
    });
    return states;
}

/** Ids of players whose hand is visible (not masked) in a received state. */
function visibleHands(state) {
    return Object.entries(state.players)
        .filter(([, player]) => Array.isArray(player.hand) && player.hand.some(card => !isHidden(card)))
        .map(([id]) => id);
}

// Contexts from the worker-scoped `browser` outlive the test unless closed: each keeps a page
// and a live Socket.IO connection, which slowed later tests until they timed out.
const openContexts = [];
test.afterEach(async () => { await Promise.all(openContexts.splice(0).map(context => context.close())); });

async function newPlayer(browser, viewport) {
    const context = await browser.newContext({ viewport });
    openContexts.push(context);
    await context.addInitScript(() => window.localStorage.setItem('boardgames.locale', 'en'));
    const page = await context.newPage();
    const consoleErrors = [];
    page.on('console', msg => { if (msg.type() === 'error') consoleErrors.push(msg.text()); });
    return { context, page, states: captureStates(page), consoleErrors };
}

async function noHorizontalOverflow(page) {
    const { scrollWidth, clientWidth } = await page.evaluate(() => ({
        scrollWidth: document.documentElement.scrollWidth,
        clientWidth: document.documentElement.clientWidth,
    }));
    expect(scrollWidth, `${page.url()} scrolls sideways`).toBeLessThanOrEqual(clientWidth);
}

/** Creates a room as Alice, joins as Bob, seats both and starts. `check` runs on each screen. */
async function startTwoPlayerGame(browser, { viewport = { width: 1280, height: 800 }, check = async () => {} } = {}) {
    const alice = await newPlayer(browser, viewport);
    const bob = await newPlayer(browser, viewport);

    await alice.page.goto('/battle-line');
    await check(alice.page);
    await alice.page.getByRole('textbox', { name: 'Nickname' }).fill('Alice');
    await alice.page.getByRole('button', { name: 'Create room' }).click();
    await alice.page.waitForURL(/\/battle-line\/[A-Z0-9]{4}$/);
    const roomId = alice.page.url().split('/').pop();

    await bob.page.goto('/battle-line');
    await bob.page.getByRole('textbox', { name: 'Nickname' }).fill('Bob');
    await bob.page.getByRole('textbox', { name: 'Room code' }).fill(roomId);
    await bob.page.getByRole('button', { name: 'Enter room' }).click();
    await bob.page.waitForURL(`**/battle-line/${roomId}`);

    await alice.page.getByRole('button', { name: 'Empty seat' }).first().click();
    await expect(bob.page.getByRole('button', { name: 'Empty seat' })).toHaveCount(1);
    await bob.page.getByRole('button', { name: 'Empty seat' }).click();
    await check(alice.page);
    await alice.page.getByRole('button', { name: 'Start game' }).click();

    for (const player of [alice, bob]) {
        await expect.poll(() => player.states.some(state => visibleHands(state).length >= 1),
            { message: 'player receives a game state with their own hand' }).toBe(true);
    }
    return { alice, bob, roomId };
}

test('each player receives only their own hand; decks stay hidden', async ({ browser }) => {
    const { alice, bob } = await startTwoPlayerGame(browser);
    await alice.page.waitForTimeout(500); // let any trailing broadcasts arrive

    const owners = {};
    for (const [name, player] of Object.entries({ alice, bob })) {
        expect(player.states.length).toBeGreaterThan(0);
        for (const state of player.states) {
            const visible = visibleHands(state);
            expect(visible.length, `${name} sees at most one hand`).toBeLessThanOrEqual(1);
            expect(state.troopDeck.every(isHidden), `${name} troop deck masked`).toBe(true);
            expect((state.tacticsDeck ?? []).every(isHidden), `${name} tactics deck masked`).toBe(true);
            if (visible.length) owners[name] = new Set([...(owners[name] ?? []), ...visible]);
        }
        expect(owners[name]?.size, `${name} only ever sees one player's hand`).toBe(1);
    }
    expect([...owners.alice][0]).not.toBe([...owners.bob][0]);
});

test('the game page loads no resources the production CSP blocks', async ({ browser }) => {
    const { alice, bob } = await startTwoPlayerGame(browser);
    await alice.page.waitForTimeout(500); // let the board mount and request its styles
    for (const player of [alice, bob]) {
        expect(player.consoleErrors.filter(text => text.includes('Content Security Policy'))).toEqual([]);
    }
});

test('refreshing restores the same seat and hand', async ({ browser }) => {
    const { bob } = await startTwoPlayerGame(browser);
    const lastOwnHand = () => {
        const state = bob.states.findLast(s => visibleHands(s).length === 1);
        const [id] = visibleHands(state);
        return { id, hand: JSON.stringify(state.players[id].hand) };
    };
    const before = lastOwnHand();

    const url = bob.page.url();
    bob.states.length = 0;
    await bob.page.reload();
    await expect(bob.page).toHaveURL(url);
    await expect.poll(() => bob.states.some(s => visibleHands(s).length === 1)).toBe(true);
    expect(lastOwnHand()).toEqual(before);
});

test('frontend routes fall back to the app page; other methods do not', async ({ request }) => {
    const page = await request.get('/battle-line/ABCD/play');
    expect(page.status()).toBe(200);
    expect(page.headers()['content-type']).toContain('text/html');
    expect(await page.text()).toContain('<div id="root"');
    expect((await request.post('/battle-line/ABCD/play')).status()).toBe(404);
});

test('lobby, game menu, room and game fit a 320px phone without sideways scrolling', async ({ browser }) => {
    const viewport = { width: 320, height: 568 };
    const { alice, bob } = await startTwoPlayerGame(browser, { viewport, check: noHorizontalOverflow });
    await bob.page.waitForTimeout(500); // let the game board settle
    await noHorizontalOverflow(alice.page);
    await noHorizontalOverflow(bob.page);
    await alice.page.goto('/');
    await noHorizontalOverflow(alice.page);
    // consoleErrors spans every page visited: lobby, game menu, room, game, then lobby again.
    for (const player of [alice, bob]) {
        expect(player.consoleErrors.filter(text => text.includes('Content Security Policy'))).toEqual([]);
    }
});
