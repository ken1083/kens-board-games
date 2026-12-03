// ─────────────────────────────────────────────────────────────────────────
// Catan · over-the-wire integration tests (Phase 12)
// ─────────────────────────────────────────────────────────────────────────
// Covers the GAME_ACTION → engine → per-player broadcast path for every
// non-trivial action that wasn't exercised by the existing Phase-3 setup
// test in index.integration.test.mjs. Each test:
//   1. Connects N socket clients and starts a real game.
//   2. Mutates the live server-side gameState (via roomManager) to set up
//      a scenario without replaying setup turn-by-turn.
//   3. Sends the action under test from one client.
//   4. Asserts on the broadcast received by the other client (verifying
//      payload shape, hidden-info redaction, and state mutation).
//
// Mutating the live gameState is OK here because the engine reads state
// fresh on every action; we never bypass the validator.
import { describe, it, expect, beforeAll, afterAll, beforeEach, afterEach, vi } from 'vitest';
import { io as ioc } from 'socket.io-client';
import { SESSION_COOKIE, getSessionSecret, signSession } from './middlewares/auth.js';
import logger from './utils/logger.js';
import { CLIENT_EVENTS, SERVER_EVENTS } from '../../../shared/events.js';
import { addTimerTime, expireTimer } from '../../../shared/gameTimer.js';

const { start, stop, server, roomManager } = await import('./index.js');

let port;
beforeAll(async () => { await start(0); port = server.address().port; });
afterAll(async () => { await stop(); });
beforeEach(() => { roomManager.rooms.clear(); });

const liveClients = new Set();
afterEach(() => {
    for (const c of liveClients) {
        try { c.removeAllListeners(); c.disconnect(); } catch { /* noop */ }
    }
    liveClients.clear();
});

function captureLogs() {
    const records = [];
    const methods = ['debug', 'info', 'warn', 'error', 'fatal'];
    const child = vi.spyOn(logger, 'child').mockImplementation(bindings => Object.fromEntries(
        methods.map(level => [level, fields => records.push({ level, ...bindings, ...fields })]),
    ));
    return { records, restore: () => child.mockRestore() };
}

// ─── socket helpers ──────────────────────────────────────────────────────

function connect(playerId) {
    const client = ioc(`http://localhost:${port}`, {
        extraHeaders: {
            Cookie: `${SESSION_COOKIE}=${signSession(playerId, getSessionSecret(process.env))}`,
        },
        transports: ['websocket'],
        forceNew: true,
        reconnection: false,
    });
    liveClients.add(client);
    return new Promise((resolve, reject) => {
        const t = setTimeout(() => reject(new Error(`Connect timeout for ${playerId}`)), 2000);
        client.once('connect', () => { clearTimeout(t); resolve(client); });
        client.once('connect_error', (e) => { clearTimeout(t); reject(e); });
    });
}
function waitFor(socket, event, timeoutMs = 2000) {
    return new Promise((resolve, reject) => {
        const t = setTimeout(() => reject(new Error(`Timeout: ${event}`)), timeoutMs);
        socket.once(event, (d) => { clearTimeout(t); resolve(d); });
    });
}
function emitAck(socket, event, payload) {
    return new Promise((resolve, reject) => {
        const t = setTimeout(() => reject(new Error(`Ack timeout: ${event}`)), 2000);
        socket.emit(event, payload, (resp) => { clearTimeout(t); resolve(resp); });
    });
}

// ─── game-bootstrap helper ───────────────────────────────────────────────

/**
 * Connect N clients, create a catan room, take seats, START_GAME.
 * Returns { clients: [...], roomId, gameState: serverState }.
 * The game is left at SETUP_ROUND_1 — caller is expected to mutate state
 * directly for the scenario they need.
 */
async function startCatan(playerIds, names) {
    const clients = await Promise.all(playerIds.map(connect));
    const host = clients[0];
    const created = await emitAck(host, 'JOIN_OR_CREATE_ROOM', {
        roomId: null, playerName: names[0], gameType: 'catan',
    });
    const roomId = created.room.id;

    // Bring maxPlayers down to N if N < default 4.
    if (playerIds.length < 4) {
        await new Promise(res => {
            host.once('ROOM_UPDATED', () => res());
            host.emit('CHANGE_SETTINGS', { maxPlayers: playerIds.length });
        });
    }
    for (let i = 1; i < clients.length; i++) {
        await emitAck(clients[i], 'JOIN_OR_CREATE_ROOM', {
            roomId, playerName: names[i], gameType: 'catan',
        });
    }
    for (let i = 0; i < clients.length; i++) {
        await emitAck(clients[i], 'TAKE_SEAT', { seatIndex: i });
    }
    const started = waitFor(host, 'GAME_STARTED', 3000);
    await emitAck(host, 'START_GAME', {});
    await started;

    // Existing scenarios assert classic robber mechanics; friendly robber now
    // defaults ON, so disable it for the shared bootstrap. Friendly robber has
    // dedicated coverage in games/catan/backend/engine.friendlyRobber.test.js.
    stateOf(roomId).settings.friendlyRobber = false;

    return { clients, roomId, gameState: stateOf(roomId) };
}

/** Direct handle to the server-side gameState (mutable). */
function stateOf(roomId) {
    return roomManager.rooms.get(`catan:${roomId}`).gameState;
}

/** Verify the real socket exposes time and broadcasts canonical extension without a client deadline. */
it('Catan timer wire: read-only clock ACK and authorized server-side extension', async () => {
    const { clients: [host, other], roomId, gameState } = await startCatan(['timer-a', 'timer-b'], ['Timer A', 'Timer B']);
    const sample = await emitAck(host, CLIENT_EVENTS.SYNC_TIME, {});
    expect(sample.serverNow).toBeGreaterThan(Date.now() - 1000);
    jumpToMainPhase(gameState, 0);
    gameState.settings.turnLimitSec = 30;
    const engine = (await import('../../../games/catan/backend/engine.js')).default;
    engine.refreshTurnDeadline(gameState);
    const deadline = gameState.turnTimer.deadlineAt;
    addTimerTime(gameState.turnTimer, 30000);
    gameState.players[0].resources.WHEAT = 8;
    const updated = waitFor(other, SERVER_EVENTS.GAME_STATE_UPDATED);
    // A normal server-authorized action follows the same refresh/broadcast/rearm path.
    host.emit(CLIENT_EVENTS.GAME_ACTION, { type: 'TRADE_WITH_BANK', payload: { give: 'WHEAT', want: 'WOOD' } });
    const result = await updated;
    expect(result.turnTimer.deadlineAt).toBe(deadline + 30000);
    expect(result.turnDeadline).toBe(deadline + 30000);
    expect(result.turnTimerStack).toBeUndefined();
    expect(result.players[0].resources.WHEAT).toBe(0);
    expect(expireTimer(gameState.turnTimer, deadline)).toBe(false);
});

/** Drop the player at `seatIdx` into MAIN_PHASE with hasRolled=true. */
function jumpToMainPhase(state, seatIdx = state.currentPlayerIndex) {
    state.phase = 'MAIN_PHASE';
    state.currentPlayerIndex = seatIdx;
    state.turnFlags = { hasRolled: true, devCardPlayed: false };
    state.pendingSetupRoad = null;
}

/** Stuff a player's hand with the given resources (no bank accounting). */
function giveResources(state, seatIdx, bag) {
    for (const [res, n] of Object.entries(bag)) {
        state.players[seatIdx].resources[res] = (state.players[seatIdx].resources[res] || 0) + n;
    }
}

/** Drop a settlement + connecting road for `seatIdx` at a known land vertex. */
async function seedFootprint(state, seatIdx) {
    const { allLandVertices, allLandEdges } = await import(
        '../../../games/catan/shared/hexGeometry.js'
    );
    const { canPlaceSettlement, canPlaceSetupRoad } = await import(
        '../../../games/catan/shared/placementRules.js'
    );
    const color = state.players[seatIdx].color;
    const v = allLandVertices(state.map).find(vv =>
        canPlaceSettlement(state, color, vv.q, vv.r, vv.vertex, { ignoreRoadRule: true })
    );
    state.settlements.push({ q: v.q, r: v.r, vertex: v.vertex, color });
    state.players[seatIdx].piecesLeft.SETTLEMENT -= 1;
    state.players[seatIdx].score += 1;
    const e = allLandEdges(state.map).find(ee =>
        canPlaceSetupRoad(state, color, ee.q, ee.r, ee.edge,
            { q: v.q, r: v.r, vertex: v.vertex })
    );
    state.roads.push({ q: e.q, r: e.r, edge: e.edge, color });
    state.players[seatIdx].piecesLeft.ROAD -= 1;
    return { settlement: v, road: e };
}

/** Send GAME_ACTION and await this client's own GAME_STATE_UPDATED. */
async function actAndWait(client, action) {
    const updated = waitFor(client, 'GAME_STATE_UPDATED', 3000);
    client.emit('GAME_ACTION', action);
    return updated;
}

// ═════════════════════════════════════════════════════════════════════════
// Phase 5 — build chain
// ═════════════════════════════════════════════════════════════════════════
describe('Catan wire · BUILD_ROAD / BUILD_SETTLEMENT / BUILD_CITY', () => {
    it('builds road + settlement + city, score updates, broadcast reflects mutations', async () => {
        const { clients, roomId } = await startCatan(['p0', 'p1'], ['Alice', 'Bob']);
        const state = stateOf(roomId);
        jumpToMainPhase(state, 0);
        const { settlement } = await seedFootprint(state, 0);
        giveResources(state, 0, { WOOD: 5, BRICK: 5, SHEEP: 2, WHEAT: 5, ORE: 3 });

        // BUILD_ROAD onto a free edge touching our settlement.
        const { allLandEdges } = await import('../../../games/catan/shared/hexGeometry.js');
        const { canPlaceRoad } = await import('../../../games/catan/shared/placementRules.js');
        const roadEdge = allLandEdges(state.map).find(e =>
            !state.roads.some(r => r.q === e.q && r.r === e.r && r.edge === e.edge) &&
            canPlaceRoad(state, 'red', e.q, e.r, e.edge)
        );
        let s = await actAndWait(clients[0], {
            type: 'BUILD_ROAD',
            payload: { q: roadEdge.q, r: roadEdge.r, edge: roadEdge.edge },
        });
        expect(s.players.find(p => p.id === 'p0').piecesLeft.ROAD).toBe(13);  // -1 from seed -1 from build

        // BUILD_CITY on the seeded settlement (cheap path; same color).
        s = await actAndWait(clients[0], {
            type: 'BUILD_CITY',
            payload: { q: settlement.q, r: settlement.r, vertex: settlement.vertex },
        });
        const me = s.players.find(p => p.id === 'p0');
        expect(me.piecesLeft.CITY).toBe(3);              // 4 → 3
        expect(me.piecesLeft.SETTLEMENT).toBe(5);        // 4 → 5 (refunded)
        expect(me.score).toBe(2);                        // 1 settlement → 1 city = 2 VP
    });
});

// ═════════════════════════════════════════════════════════════════════════
// Phase 7 — dev card BUY + PLAY (each non-VP type)
// ═════════════════════════════════════════════════════════════════════════
describe('Catan wire · BUY_DEV_CARD + PLAY_DEV_CARD', () => {
    it('BUY_DEV_CARD adds one card; not playable same turn', async () => {
        const { clients, roomId } = await startCatan(['p0', 'p1'], ['Alice', 'Bob']);
        const state = stateOf(roomId);
        jumpToMainPhase(state, 0);
        giveResources(state, 0, { SHEEP: 1, WHEAT: 1, ORE: 1 });
        // Stack the deck so we know what we get.
        state.devDeck = ['KNIGHT', 'ROAD_BUILDING', 'YEAR_OF_PLENTY', 'MONOPOLY'];

        const s = await actAndWait(clients[0], { type: 'BUY_DEV_CARD', payload: {} });
        const me = s.players.find(p => p.id === 'p0');
        expect(me.devCards).toHaveLength(1);
        expect(me.devCards[0]).toEqual({ type: 'KNIGHT', boughtThisTurn: true });

        // PLAY same turn → CANT_PLAY_DEV_CARD
        const err = waitFor(clients[0], 'GAME_ERROR', 2000);
        clients[0].emit('GAME_ACTION', { type: 'PLAY_DEV_CARD', payload: { cardType: 'KNIGHT' } });
        expect(await err).toBe('CANT_PLAY_DEV_CARD');
    });

    it('PLAY_DEV_CARD KNIGHT in TURN_START moves robber + steals + bumps knightsPlayed', async () => {
        const { clients, roomId } = await startCatan(['p0', 'p1'], ['Alice', 'Bob']);
        const state = stateOf(roomId);
        jumpToMainPhase(state, 0);
        state.phase = 'TURN_START';
        state.turnFlags = { hasRolled: false, devCardPlayed: false };
        state.players[0].devCards = [{ type: 'KNIGHT', boughtThisTurn: false }];
        // Drop a Bob settlement next to a non-desert hex so we can steal.
        const targetHex = state.map.find(h => h.terrain !== 'DESERT' && (h.q !== state.robberHex.q || h.r !== state.robberHex.r));
        state.settlements.push({ q: targetHex.q, r: targetHex.r, vertex: 0, color: 'blue' });
        state.players[1].resources.WOOD = 1;

        let s = await actAndWait(clients[0], {
            type: 'PLAY_DEV_CARD', payload: { cardType: 'KNIGHT' },
        });
        expect(s.phase).toBe('MOVE_ROBBER');
        // After playing knight engine puts you in MOVE_ROBBER. Move it to Bob's hex.
        s = await actAndWait(clients[0], {
            type: 'MOVE_ROBBER', payload: { q: targetHex.q, r: targetHex.r },
        });
        const me = s.players.find(p => p.id === 'p0');
        expect(me.knightsPlayed).toBe(1);
        // Only one candidate (Bob), so steal is auto: we should have WOOD now and Bob shouldn't.
        expect(me.resources.WOOD).toBe(1);
        // Bob's resources are redacted on Alice's view, so check via raw server state.
        expect(stateOf(roomId).players[1].resources.WOOD).toBe(0);
    });

    it('PLAY_DEV_CARD YEAR_OF_PLENTY pulls 2 from bank', async () => {
        const { clients, roomId } = await startCatan(['p0', 'p1'], ['Alice', 'Bob']);
        const state = stateOf(roomId);
        jumpToMainPhase(state, 0);
        state.players[0].devCards = [{ type: 'YEAR_OF_PLENTY', boughtThisTurn: false }];

        const s = await actAndWait(clients[0], {
            type: 'PLAY_DEV_CARD',
            payload: { cardType: 'YEAR_OF_PLENTY', resources: ['WOOD', 'BRICK'] },
        });
        const me = s.players.find(p => p.id === 'p0');
        expect(me.resources.WOOD).toBe(1);
        expect(me.resources.BRICK).toBe(1);
        expect(me.devCards).toHaveLength(0);
    });

    it('PLAY_DEV_CARD MONOPOLY drains all of one resource from opponents', async () => {
        const { clients, roomId } = await startCatan(['p0', 'p1'], ['Alice', 'Bob']);
        const state = stateOf(roomId);
        jumpToMainPhase(state, 0);
        state.players[0].devCards = [{ type: 'MONOPOLY', boughtThisTurn: false }];
        state.players[1].resources.WHEAT = 4;

        const s = await actAndWait(clients[0], {
            type: 'PLAY_DEV_CARD', payload: { cardType: 'MONOPOLY', resource: 'WHEAT' },
        });
        expect(s.players.find(p => p.id === 'p0').resources.WHEAT).toBe(4);
        expect(stateOf(roomId).players[1].resources.WHEAT).toBe(0);
    });
});

// ═════════════════════════════════════════════════════════════════════════
// Phase 8 — trade
// ═════════════════════════════════════════════════════════════════════════
describe('Catan wire · TRADE_WITH_BANK + PROPOSE/RESPOND/CANCEL', () => {
    it('TRADE_WITH_BANK at default 4:1 ratio', async () => {
        const { clients, roomId } = await startCatan(['p0', 'p1'], ['Alice', 'Bob']);
        const state = stateOf(roomId);
        jumpToMainPhase(state, 0);
        giveResources(state, 0, { WOOD: 4 });

        const s = await actAndWait(clients[0], {
            type: 'TRADE_WITH_BANK', payload: { give: 'WOOD', want: 'BRICK' },
        });
        const me = s.players.find(p => p.id === 'p0');
        expect(me.resources.WOOD).toBe(0);
        expect(me.resources.BRICK).toBe(1);
    });

    it('TRADE_WITH_BANK uses 2:1 ratio when player owns matching port', async () => {
        const { clients, roomId } = await startCatan(['p0', 'p1'], ['Alice', 'Bob']);
        const state = stateOf(roomId);
        jumpToMainPhase(state, 0);
        // Plant a wood-port adjacent to player 0's settlement.
        const port = state.ports[0];
        port.ratio = '2:1';
        port.resource = 'WOOD';
        // Drop p0 settlement at one endpoint of this port edge.
        state.settlements.push({ q: port.q, r: port.r, vertex: port.edge, color: 'red' });
        state.players[0].piecesLeft.SETTLEMENT -= 1;
        giveResources(state, 0, { WOOD: 2 });

        const s = await actAndWait(clients[0], {
            type: 'TRADE_WITH_BANK', payload: { give: 'WOOD', want: 'BRICK' },
        });
        const me = s.players.find(p => p.id === 'p0');
        expect(me.resources.WOOD).toBe(0);
        expect(me.resources.BRICK).toBe(1);
        // Bank rates should reflect the port (self-view only).
        expect(me.bankRates.WOOD).toBe(2);
    });

    it('PROPOSE_TRADE → RESPOND accept (records) → CONFIRM_TRADE swaps both sides; pendingTrade clears', async () => {
        const { clients, roomId } = await startCatan(['p0', 'p1'], ['Alice', 'Bob']);
        const state = stateOf(roomId);
        jumpToMainPhase(state, 0);
        giveResources(state, 0, { WOOD: 2 });
        giveResources(state, 1, { BRICK: 1 });

        // p0 proposes wood-for-brick.
        let s = await actAndWait(clients[0], {
            type: 'PROPOSE_TRADE',
            payload: { give: { WOOD: 2 }, want: { BRICK: 1 }, targetIds: ['p1'] },
        });
        expect(s.pendingTrade).toBeDefined();
        expect(s.pendingTrade.proposerId).toBe('p0');

        // p1 accepts → status is recorded but NO swap yet. Watch p0's view.
        const p0AfterAccept = waitFor(clients[0], 'GAME_STATE_UPDATED', 3000);
        clients[1].emit('GAME_ACTION', { type: 'RESPOND_TRADE', payload: { response: 'accept' } });
        s = await p0AfterAccept;
        expect(s.pendingTrade.responses.p1).toBe('accept');
        let p0 = s.players.find(p => p.id === 'p0');
        expect(p0.resources.WOOD).toBe(2);   // unchanged — not sealed yet

        // p0 confirms with p1 → swap happens, offer clears.
        s = await actAndWait(clients[0], { type: 'CONFIRM_TRADE', payload: { partnerId: 'p1' } });
        p0 = s.players.find(p => p.id === 'p0');
        expect(p0.resources.WOOD).toBe(0);
        expect(p0.resources.BRICK).toBe(1);
        expect(s.pendingTrade).toBeUndefined();
    });

    it('PROPOSE_TRADE → CANCEL_TRADE removes the open offer', async () => {
        const { clients, roomId } = await startCatan(['p0', 'p1'], ['Alice', 'Bob']);
        const state = stateOf(roomId);
        jumpToMainPhase(state, 0);
        giveResources(state, 0, { WOOD: 1 });

        await actAndWait(clients[0], {
            type: 'PROPOSE_TRADE',
            payload: { give: { WOOD: 1 }, want: { BRICK: 1 }, targetIds: null },
        });
        const s = await actAndWait(clients[0], { type: 'CANCEL_TRADE', payload: {} });
        expect(s.pendingTrade).toBeUndefined();
    });
});

// ═════════════════════════════════════════════════════════════════════════
// Phase 4 — robber chain (roll 7 → discard → move → steal)
// ═════════════════════════════════════════════════════════════════════════
describe('Catan wire · roll-7 robber chain', () => {
    it('DISCARD_CARDS payload uses `discards` key, advances WAIT_DISCARD → MOVE_ROBBER', async () => {
        const { clients, roomId } = await startCatan(['p0', 'p1'], ['Alice', 'Bob']);
        const state = stateOf(roomId);
        state.phase = 'WAIT_DISCARD';
        state.currentPlayerIndex = 0;
        // p0 has 8 cards, owes 4.
        giveResources(state, 0, { WOOD: 4, BRICK: 4 });
        state.pendingDiscards = { p0: 4 };

        const s = await actAndWait(clients[0], {
            type: 'DISCARD_CARDS', payload: { discards: { WOOD: 2, BRICK: 2 } },
        });
        const me = s.players.find(p => p.id === 'p0');
        expect(me.resources.WOOD).toBe(2);
        expect(me.resources.BRICK).toBe(2);
        expect(s.phase).toBe('MOVE_ROBBER');
        expect(s.pendingDiscards).toBeUndefined();
    });

    it('STEAL_FROM payload uses `targetId`, transfers a card', async () => {
        const { clients, roomId } = await startCatan(['p0', 'p1'], ['Alice', 'Bob']);
        const state = stateOf(roomId);
        // Synthesize a pendingSteal: robber has been moved, p1 is a candidate.
        state.phase = 'MOVE_ROBBER';
        state.currentPlayerIndex = 0;
        state.pendingSteal = { candidates: ['p1'] };
        state.players[1].resources.ORE = 1;

        const s = await actAndWait(clients[0], {
            type: 'STEAL_FROM', payload: { targetId: 'p1' },
        });
        expect(s.players.find(p => p.id === 'p0').resources.ORE).toBe(1);
        expect(stateOf(roomId).players[1].resources.ORE).toBe(0);
        expect(s.phase).toBe('MAIN_PHASE');
    });

    it('steal reveal is private — only thief and victim get the {{ore}} line, not a 3rd player', async () => {
        const { clients, roomId } = await startCatan(['p0', 'p1', 'p2'], ['Alice', 'Bob', 'Carol']);
        const state = stateOf(roomId);
        state.phase = 'MOVE_ROBBER';
        state.currentPlayerIndex = 0;
        state.pendingSteal = { candidates: ['p1'] };   // Alice steals from Bob
        state.players[1].resources.ORE = 1;

        const chats = [[], [], []];
        clients.forEach((c, i) => c.on('NEW_CHAT_MESSAGE', m => chats[i].push(m)));
        const updates = clients.map(c => waitFor(c, 'GAME_STATE_UPDATED', 3000));
        clients[0].emit('GAME_ACTION', { type: 'STEAL_FROM', payload: { targetId: 'p1' } });
        await Promise.all(updates);   // FIFO: any private chat arrived before the state update

        const priv = arr => arr.filter(m => m.isPrivate);
        expect(priv(chats[0]).length).toBe(1);   // Alice (thief)
        expect(priv(chats[1]).length).toBe(1);   // Bob (victim)
        expect(priv(chats[2]).length).toBe(0);   // Carol sees nothing private
        expect(priv(chats[0])[0].text).toContain('{{ore}}×1');
        expect(priv(chats[1])[0].text).toContain('{{ore}}×1');
        expect(priv(chats[0])[0].message).toEqual({ code: 'catan.youStole', params: { victim: 'Bob', resource: 'ORE' } });
        expect(priv(chats[1])[0].message).toEqual({ code: 'catan.stolenFromYou', params: { name: 'Alice', resource: 'ORE' } });
        // Carol still gets the vague public line, and no record anywhere tells her which card moved.
        expect(chats[2].some(m => m.text.includes('偷取 1 张资源'))).toBe(true);
        expect(chats[2].find(m => m.message?.code === 'catan.stole')?.message.params).toEqual({ name: 'Alice', victim: 'Bob' });
        expect(JSON.stringify(chats[2])).not.toContain('ORE');
    });
});

// ═════════════════════════════════════════════════════════════════════════
// Phase 9 — hidden info redaction (every broadcast filtered per-viewer)
// ═════════════════════════════════════════════════════════════════════════
describe('Catan wire · hidden-info redaction', () => {
    it("opponents' resources are zero + cardCount; devCards hidden + devCardCount", async () => {
        const { clients, roomId } = await startCatan(['p0', 'p1'], ['Alice', 'Bob']);
        const state = stateOf(roomId);
        jumpToMainPhase(state, 0);
        giveResources(state, 1, { WOOD: 3, ORE: 2 });
        state.players[1].devCards = [
            { type: 'KNIGHT', boughtThisTurn: false },
            { type: 'VP',     boughtThisTurn: false },
        ];

        // Send any no-op-ish action to trigger broadcast; END_TURN works.
        const bobUpdate = waitFor(clients[1], 'GAME_STATE_UPDATED', 3000);
        clients[0].emit('GAME_ACTION', { type: 'END_TURN', payload: {} });
        const bobView = await bobUpdate;
        const alice = bobView.players.find(p => p.id === 'p0');
        // Alice (opponent of Bob) has redacted resources but no specific cards.
        for (const r of ['WOOD', 'BRICK', 'SHEEP', 'WHEAT', 'ORE']) {
            expect(alice.resources[r]).toBe(0);
        }
        expect(alice.devCards).toEqual([]);
        expect(typeof alice.cardCount).toBe('number');
        expect(typeof alice.devCardCount).toBe('number');
    });

    it('devDeck contents replaced with devDeckRemaining count', async () => {
        const { clients, roomId } = await startCatan(['p0', 'p1'], ['Alice', 'Bob']);
        const state = stateOf(roomId);
        jumpToMainPhase(state, 0);

        const update = waitFor(clients[0], 'GAME_STATE_UPDATED', 3000);
        clients[0].emit('GAME_ACTION', { type: 'END_TURN', payload: {} });
        const view = await update;
        expect(view.devDeck).toBeUndefined();
        expect(typeof view.devDeckRemaining).toBe('number');
        expect(view.devDeckRemaining).toBe(25);
    });

    it('pendingTrade is hidden from non-target opponents but visible to participants', async () => {
        const { clients, roomId } = await startCatan(
            ['p0', 'p1', 'p2'], ['Alice', 'Bob', 'Carol']
        );
        const state = stateOf(roomId);
        jumpToMainPhase(state, 0);
        giveResources(state, 0, { WOOD: 1 });

        // Alice (p0) proposes a trade targeted at Bob (p1) only.
        const carolUpdate = waitFor(clients[2], 'GAME_STATE_UPDATED', 3000);
        const bobUpdate = waitFor(clients[1], 'GAME_STATE_UPDATED', 3000);
        clients[0].emit('GAME_ACTION', {
            type: 'PROPOSE_TRADE',
            payload: { give: { WOOD: 1 }, want: { BRICK: 1 }, targetIds: ['p1'] },
        });
        const carolView = await carolUpdate;
        const bobView = await bobUpdate;
        // Carol is not in the target list → no pendingTrade in her view.
        expect(carolView.pendingTrade).toBeUndefined();
        // Bob is the target → pendingTrade visible.
        expect(bobView.pendingTrade).toBeDefined();
        expect(bobView.pendingTrade.proposerId).toBe('p0');
    });
});

// ═════════════════════════════════════════════════════════════════════════
// DEV_SEED_STATE — dev-only state injection for the debug-game tool
// ═════════════════════════════════════════════════════════════════════════
describe('DEV_SEED_STATE · server-side state seeding', () => {
    it('host can replace room.gameState; broadcast reaches all players', async () => {
        const capture = captureLogs();
        try {
            const { clients, roomId } = await startCatan(['p0', 'p1'], ['Alice', 'Bob']);
            const seeded = {
                ...stateOf(roomId),
                phase: 'MAIN_PHASE',
                currentPlayerIndex: 0,
                turnFlags: { hasRolled: true, devCardPlayed: false },
                pendingSetupRoad: null,
                privateLogSentinel: 'DEV_SEED_STATE_SECRET',
            };
            seeded.players[0].resources.ORE = 99;   // visible marker

            const bobUpdate = waitFor(clients[1], 'GAME_STATE_UPDATED', 3000);
            clients[0].emit('DEV_SEED_STATE', { roomId, gameType: 'catan', gameState: seeded });
            const view = await bobUpdate;
            expect(view.phase).toBe('MAIN_PHASE');
            expect(view.currentPlayerIndex).toBe(0);
            expect(stateOf(roomId).players[0].resources.ORE).toBe(99);
            expect(capture.records).toContainEqual(expect.objectContaining({
                event: 'dev.state_seeded', result: 'success', gameType: 'catan', roomId,
            }));
            expect(JSON.stringify(capture.records)).not.toContain('DEV_SEED_STATE_SECRET');
        } finally {
            capture.restore();
        }
    });

    it('non-host attempts are rejected (state unchanged)', async () => {
        const { clients, roomId } = await startCatan(['p0', 'p1'], ['Alice', 'Bob']);
        const before = stateOf(roomId).phase;
        clients[1].emit('DEV_SEED_STATE', {
            roomId, gameType: 'catan',
            gameState: { ...stateOf(roomId), phase: 'END_GAME' },
        });
        // No broadcast / no mutation expected. Brief drain.
        await new Promise(r => setTimeout(r, 80));
        expect(stateOf(roomId).phase).toBe(before);
    });

    it('rejects when payload is missing required fields', async () => {
        const { clients, roomId } = await startCatan(['p0', 'p1'], ['Alice', 'Bob']);
        const before = stateOf(roomId).phase;
        clients[0].emit('DEV_SEED_STATE', { roomId });   // no gameType / gameState
        await new Promise(r => setTimeout(r, 80));
        expect(stateOf(roomId).phase).toBe(before);
    });
});
