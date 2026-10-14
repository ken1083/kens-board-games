import { afterAll, beforeAll, expect, it, vi } from 'vitest';
import { io as connectSocket } from 'socket.io-client';
import { CLIENT_EVENTS, SERVER_EVENTS } from '../../../shared/events.js';
import { GAME_REGISTRY } from '../../../shared/game-registry.js';
import rejectedEngine from '../../../games/treasure-hunt/backend/engine.js';
import { getSessionSecret, signSession, SESSION_COOKIE } from './middlewares/auth.js';
import logger from './utils/logger.js';
import { start, stop, server, gameDispatcher, roomManager } from './index.js';

const originalProjection = rejectedEngine.getStateForPlayer;
const rejectedId = GAME_REGISTRY.find(game => game.backend.enginePath.includes('treasure-hunt')).id;
const healthyId = GAME_REGISTRY.find(game => game.backend.enginePath.includes('battle-line')).id;
const records = [];
const clients = [];
let spies;
let port;

beforeAll(async () => {
    spies = ['info', 'error'].map(level => vi.spyOn(logger, level)
        .mockImplementation(record => records.push({ level, ...record })));
    rejectedEngine.getStateForPlayer = undefined;
    await start(0);
    port = server.address().port;
});

afterAll(async () => {
    for (const client of clients) client.disconnect();
    await stop();
    rejectedEngine.getStateForPlayer = originalProjection;
    for (const spy of spies || []) spy.mockRestore();
});

function ack(client, event, payload) {
    return new Promise((resolve, reject) => client.timeout(3000).emit(event, payload,
        (error, response) => error ? reject(error) : resolve(response)));
}

async function clientFor(playerId) {
    const client = connectSocket(`http://localhost:${port}`, {
        autoConnect: false, forceNew: true, reconnection: false,
        transports: ['websocket'],
        extraHeaders: { Cookie: `${SESSION_COOKIE}=${signSession(playerId, getSessionSecret())}` },
    });
    clients.push(client);
    const rooms = new Promise(resolve => client.once(SERVER_EVENTS.ACTIVE_ROOMS_INFO, resolve));
    const available = new Promise((resolve, reject) => {
        const timeout = setTimeout(() => reject(new Error('availability timeout')), 3000);
        client.once(SERVER_EVENTS.GAMES_AVAILABLE, ids => { clearTimeout(timeout); resolve(ids); });
        client.once('connect_error', error => { clearTimeout(timeout); reject(error); });
    });
    client.connect();
    return { client, available: await available, rooms: await rooms };
}

function playingRoom(alice, bob) {
    const room = roomManager.createRoom(alice, null, 'Alice', healthyId);
    roomManager.joinRoom(room.id, bob, null, 'Bob', healthyId);
    room.players.forEach((player, index) => { player.seated = true; player.seatIndex = index; });
    room.status = 'playing';
    room.gameState = gameDispatcher.getGameEngine(healthyId).initializeGame(room.players, room);
    return room;
}

it('starts healthy games, logs the rejected engine once, and reports authoritative availability', async () => {
    expect(server.listening).toBe(true);
    expect(gameDispatcher.getGameEngine(rejectedId)).toBeNull();
    expect(roomManager.gameRegistry.some(game => game.id === rejectedId)).toBe(false);
    expect(records.filter(record => record.event === 'game_engine.rejected')).toEqual([
        expect.objectContaining({ gameType: rejectedId, reason: 'missing_state_projection' }),
    ]);
    const { available } = await clientFor('availability');
    expect(available).toEqual(Object.keys(gameDispatcher.engines));
    expect(available).not.toContain(rejectedId);
    expect(available).toContain(healthyId);
});

it('rejects creating and restoring the unavailable game while another game can start', async () => {
    const { client: alice } = await clientFor('alice');
    const { client: bob } = await clientFor('bob');
    const { client: observer } = await clientFor('observer');
    expect(await ack(alice, CLIENT_EVENTS.JOIN_OR_CREATE_ROOM, {
        gameType: rejectedId, playerName: 'Alice',
    })).toMatchObject({ success: false, error: expect.stringContaining('暂不可用') });
    expect(await ack(alice, CLIENT_EVENTS.REJOIN_ROOM, {
        gameId: rejectedId, roomId: 'TEST',
    })).toMatchObject({ success: false, error: expect.stringContaining('暂不可用') });
    const created = await ack(alice, CLIENT_EVENTS.JOIN_OR_CREATE_ROOM, { gameType: healthyId, playerName: 'Alice' });
    expect(created.success).toBe(true);
    for (const [client, name] of [[bob, 'Bob'], [observer, 'Observer']]) {
        expect((await ack(client, CLIENT_EVENTS.JOIN_OR_CREATE_ROOM, {
            gameType: healthyId, roomId: created.room.id, playerName: name,
        })).success).toBe(true);
    }
    await ack(alice, CLIENT_EVENTS.TAKE_SEAT, { seatIndex: 0 });
    await ack(bob, CLIENT_EVENTS.TAKE_SEAT, { seatIndex: 1 });
    const views = [alice, bob, observer].map(client => new Promise(resolve => client.once(SERVER_EVENTS.GAME_STARTED, resolve)));
    expect((await ack(alice, CLIENT_EVENTS.START_GAME)).success).toBe(true);
    const [a, b, spectator] = await Promise.all(views);
    expect(a.gameState.players.alice.hand.every(card => !card.hidden)).toBe(true);
    expect(a.gameState.players.bob.hand.every(card => card.hidden)).toBe(true);
    expect(b.gameState.players.alice.hand.every(card => card.hidden)).toBe(true);
    expect(spectator.gameState.players.alice.hand.every(card => card.hidden)).toBe(true);
    expect(spectator.gameState.players.bob.hand.every(card => card.hidden)).toBe(true);
});

it('withholds a failed reconnect projection without crashing or exposing the engine exception', async () => {
    const engine = gameDispatcher.getGameEngine(healthyId);
    const project = engine.getStateForPlayer;
    const room = playingRoom('reconnect-alice', 'reconnect-bob');
    try {
        engine.getStateForPlayer = () => { throw new Error('RECONNECT_PRIVATE_DETAIL'); };
        const { client, rooms } = await clientFor('reconnect-alice');
        expect(rooms).toEqual([]);
        const result = await ack(client, CLIENT_EVENTS.REJOIN_ROOM, { gameId: healthyId, roomId: room.id });
        expect(result.success).toBe(false);
        expect(JSON.stringify(result)).not.toContain('RECONNECT_PRIVATE_DETAIL');
        expect(JSON.stringify(records)).not.toContain('RECONNECT_PRIVATE_DETAIL');
        expect(server.listening).toBe(true);
    } finally { engine.getStateForPlayer = project; }
});

it('can create and enter a new lobby even when an older retained room cannot be projected', async () => {
    const oldRoom = playingRoom('eviction-alice', 'eviction-bob');
    const { client } = await clientFor('eviction-alice');
    const engine = gameDispatcher.getGameEngine(healthyId);
    const project = engine.getStateForPlayer;
    try {
        engine.getStateForPlayer = function (state, viewer) {
            if (state === oldRoom.gameState) throw new Error('OLD_ROOM_PRIVATE');
            return project.call(this, state, viewer);
        };
        const created = await ack(client, CLIENT_EVENTS.JOIN_OR_CREATE_ROOM, { gameType: healthyId, playerName: 'Alice' });
        expect(created.success).toBe(true);
        expect(created.room.status).toBe('lobby');
        const seated = await ack(client, CLIENT_EVENTS.TAKE_SEAT, { seatIndex: 0 });
        expect(seated.success).toBe(true);
        expect(roomManager.getRoom(healthyId, created.room.id).players[0].seated).toBe(true);
        const destroyed = await ack(client, CLIENT_EVENTS.DEV_DESTROY_ROOM, { gameType: healthyId, roomId: created.room.id });
        expect(destroyed.success).toBe(true);
    } finally { engine.getStateForPlayer = project; }
});
