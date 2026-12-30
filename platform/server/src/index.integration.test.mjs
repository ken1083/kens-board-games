import { describe, it, expect, beforeAll, afterAll, beforeEach, afterEach, vi } from 'vitest';
import { io as ioc } from 'socket.io-client';
import { SESSION_COOKIE, getSessionSecret, signSession } from './middlewares/auth.js';
import { RoomPersistence } from './core/RoomPersistence.js';
import logger from './utils/logger.js';
import { GAME_REGISTRY } from '../../../shared/game-registry.js';
import { getGameViewer } from '../../../shared/game-viewer.js';
import { CLIENT_EVENTS, SERVER_EVENTS } from '../../../shared/events.js';
import { appendChatMessage } from './core/ChatHistory.js';
import { NO_THANKS_ERROR_CODES, NO_THANKS_RECORD_CODES } from '../../../games/no-thanks/shared/feedback.js';

vi.mock('./resourceLimits.js', async (importOriginal) => ({
    ...await importOriginal(),
    MAX_LIVE_SOCKETS: 8,
}));

// Bring up the real server on an ephemeral port. index.js exports `start` and
// only auto-listens when run directly (require.main === module), so importing
// it here does not start a second listener.
// Import roomManager from index.js (not directly) so we get the SAME singleton
// instance the server uses. Importing './core/RoomManager.js' separately would
// give Vitest a different module record than the CJS `require` the server uses.
process.argv.push('--enable-development-sessions');
const {
    start, stop, stopOnSignal, handleRequestError,
    server, io: serverIo, roomManager, gameDispatcher, counters,
} = await import('./index.js');
process.argv.pop();

let port;
const startupInfoRecords = [];

function captureLogs() {
    const records = [];
    const methods = ['debug', 'info', 'warn', 'error', 'fatal'];
    const spies = methods.map(level => vi.spyOn(logger, level)
        .mockImplementation(fields => records.push(
            fields && typeof fields === 'object' ? { level, ...fields } : { level, msg: fields },
        )));
    const child = vi.spyOn(logger, 'child').mockImplementation(bindings => Object.fromEntries(
        methods.map(level => [level, fields => records.push({ level, ...bindings, ...fields })]),
    ));
    return { records, restore: () => { child.mockRestore(); spies.forEach(spy => spy.mockRestore()); } };
}

beforeAll(async () => {
    roomManager.rooms.set('battle-line:REST', { status: 'lobby' });
    const load = vi.spyOn(RoomPersistence.prototype, 'load').mockReturnValue(1);
    const info = vi.spyOn(logger, 'info').mockImplementation(fields => startupInfoRecords.push(fields));
    try {
        await start(0); // 0 = OS-assigned free port
        port = server.address().port;
    } finally {
        info.mockRestore();
        load.mockRestore();
    }
});

afterAll(async () => {
    // stop() clears the H5 sweep interval and closes io + server.
    await stop();
});

beforeEach(() => {
    roomManager.rooms.clear();
});

it('issues a signed anonymous session', async () => {
    const response = await fetch(`http://localhost:${port}/api/session`);
    expect(response.status).toBe(200);
    expect(response.headers.get('set-cookie')).toMatch(/kb_session=.*HttpOnly.*SameSite=Lax/);
    expect(response.headers.get('content-security-policy')).toContain("default-src 'self'");
    expect(response.headers.get('x-content-type-options')).toBe('nosniff');
    expect(response.headers.get('referrer-policy')).toBe('no-referrer');
    expect(response.headers.get('permissions-policy')).toBe('camera=(), microphone=(), geolocation=()');
    expect(await response.json()).toEqual({ playerId: expect.any(String) });
});

it('reports process health without exposing state', async () => {
    const response = await fetch(`http://localhost:${port}/healthz`);

    expect(response.status).toBe(200);
    expect(await response.json()).toEqual({ ok: true });
});

it('logs the completed server lifecycle', async () => {
    const capture = captureLogs();
    const persistenceStop = vi.spyOn(RoomPersistence.prototype, 'stop');
    try {
        await Promise.all([
            stopOnSignal('SIGTERM'),
            stopOnSignal('SIGINT'),
        ]);
        expect(persistenceStop).toHaveBeenCalledOnce();
        expect(capture.records.filter(record =>
            record.event === 'server.stop_requested')).toEqual([expect.objectContaining({
                event: 'server.stop_requested', result: 'success', signal: 'SIGTERM',
            })]);
        expect(capture.records.filter(record =>
            record.event === 'server.stopped')).toEqual([expect.objectContaining({
                event: 'server.stopped', result: 'success', signal: 'SIGTERM',
                durationMs: expect.any(Number),
            })]);

        await start(0);
        port = server.address().port;
        expect(capture.records).toContainEqual(expect.objectContaining({
            event: 'server.started', result: 'success', port, durationMs: expect.any(Number),
        }));
    } finally {
        persistenceStop.mockRestore();
        capture.restore();
        if (!server.listening) {
            await start(0);
            port = server.address().port;
        }
    }
});

it('logs terminal HTTP failures without request metadata', () => {
    const capture = captureLogs();
    const res = {
        headersSent: false,
        status: vi.fn().mockReturnThis(),
        json: vi.fn(),
    };
    try {
        handleRequestError(
            new Error('synthetic response failure'),
            {
                method: 'POST', path: '/api/fail', startedAt: performance.now(),
                originalUrl: '/api/fail?token=HTTP_QUERY_SECRET',
                headers: { cookie: 'HTTP_COOKIE_SECRET' },
            },
            res,
        );

        expect(capture.records).toContainEqual(expect.objectContaining({
            event: 'http.request_failed', result: 'failed', method: 'POST',
            path: '/api/fail', statusCode: 500, durationMs: expect.any(Number),
            err: expect.any(Error),
        }));
        expect(res.status).toHaveBeenCalledWith(500);
        expect(res.json).toHaveBeenCalledWith({ error: 'internal server error' });
        expect(JSON.stringify(capture.records)).not.toMatch(/HTTP_(QUERY|COOKIE)_SECRET/);
    } finally {
        capture.restore();
    }
});

it('logs each inactivity-swept room without an aggregate summary', async () => {
    const previousTimeout = process.env.ROOM_OFFLINE_TIMEOUT_MS;
    const previousInterval = process.env.ROOM_SWEEP_INTERVAL_MS;
    const capture = captureLogs();
    try {
        await stop();
        process.env.ROOM_OFFLINE_TIMEOUT_MS = '1';
        process.env.ROOM_SWEEP_INTERVAL_MS = '10';
        await start(0);
        port = server.address().port;

        for (const roomId of ['SWP1', 'SWP2']) {
            roomManager.createRoom(`host-${roomId}`, null, 'Sweep Host', 'battle-line', roomId);
            roomManager.markPlayerOffline('battle-line', roomId, `host-${roomId}`);
        }
        await waitForRecord(capture.records, () =>
            capture.records.filter(record =>
                record.event === 'room.destroyed' && record.reason === 'all_members_offline').length === 2);

        expect(capture.records).toEqual(expect.arrayContaining([
            expect.objectContaining({
                event: 'room.destroyed', result: 'success', gameType: 'battle-line',
                roomId: 'SWP1', reason: 'all_members_offline', offlineThresholdMs: 1,
            }),
            expect.objectContaining({
                event: 'room.destroyed', result: 'success', gameType: 'battle-line',
                roomId: 'SWP2', reason: 'all_members_offline', offlineThresholdMs: 1,
            }),
        ]));
        expect(capture.records.some(record => record.msg?.startsWith('Swept '))).toBe(false);
    } finally {
        capture.restore();
        if (server.listening) await stop();
        if (previousTimeout === undefined) delete process.env.ROOM_OFFLINE_TIMEOUT_MS;
        else process.env.ROOM_OFFLINE_TIMEOUT_MS = previousTimeout;
        if (previousInterval === undefined) delete process.env.ROOM_SWEEP_INTERVAL_MS;
        else process.env.ROOM_SWEEP_INTERVAL_MS = previousInterval;
        await start(0);
        port = server.address().port;
    }
});

it('emits only object-first startup success records after restoring rooms', () => {
    expect(startupInfoRecords).toContainEqual(expect.objectContaining({
        event: 'server.started', result: 'success',
    }));
    expect(startupInfoRecords.every(fields => fields && typeof fields === 'object')).toBe(true);
});

it('logs an authenticated socket connection', async () => {
    const capture = captureLogs();
    const acceptedBefore = counters.connectionsAccepted;
    try {
        await connect('pA');
        expect(capture.records).toContainEqual(expect.objectContaining({
            event: 'socket.connected', result: 'success', playerId: 'pA',
            socketId: expect.any(String),
        }));
        expect(counters.connectionsAccepted).toBe(acceptedBefore + 1);
    } finally {
        capture.restore();
    }
});

it('rejects a new socket when the server already has eight live sockets', async () => {
    const capture = captureLogs();
    const rejectedBefore = counters.connectionsRejected.capacity;
    try {
        for (let i = 0; i < 8; i++) await connect(`capacity-${i}`);

        expect(serverIo.engine.clientsCount).toBe(8);
        await expect(connect('capacity-overflow')).rejects.toThrow();
        expect(serverIo.engine.clientsCount).toBe(8);
        expect(capture.records).toContainEqual(expect.objectContaining({
            event: 'socket.connection_rejected', result: 'rejected', reason: 'capacity',
            current: 8, limit: 8,
        }));
        expect(counters.connectionsRejected.capacity).toBe(rejectedBefore + 1);
    } finally {
        capture.restore();
    }
});

it('disconnects and logs a socket that exceeds the event limit', async () => {
    const capture = captureLogs();
    const droppedBefore = counters.rateLimitDrops.socketEvent;
    try {
        const client = await connect('event-spammer');
        const disconnected = new Promise(resolve => client.once('disconnect', resolve));
        for (let i = 0; i < 121; i++) client.emit('UNHANDLED_EVENT');
        await disconnected;

        expect(capture.records).toContainEqual(expect.objectContaining({
            event: 'security.rate_limited', result: 'rejected', scope: 'socket_event',
            effect: 'disconnected',
        }));
        expect(counters.rateLimitDrops.socketEvent).toBe(droppedBefore + 1);
    } finally {
        capture.restore();
    }
});

it('closes one of two concurrent handshakes that race past socket capacity', async () => {
    for (let i = 0; i < 7; i++) await connect(`race-existing-${i}`);

    const originalGenerateId = serverIo.engine.generateId;
    let entered = 0;
    let releaseGate;
    let resolveBothEntered;
    const gate = new Promise(resolve => { releaseGate = resolve; });
    const bothEntered = new Promise(resolve => { resolveBothEntered = resolve; });
    let attempts;
    serverIo.engine.generateId = async function delayedGenerateId(request) {
        entered++;
        if (entered === 2) resolveBothEntered();
        await gate;
        return originalGenerateId.call(this, request);
    };

    try {
        attempts = [connect('race-a'), connect('race-b')];
        await Promise.race([
            bothEntered,
            new Promise((_, reject) => setTimeout(() => reject(new Error('Concurrent handshakes did not arrive')), 2000)),
        ]);
        releaseGate();
        const results = await Promise.allSettled(attempts);

        expect(results.filter(result => result.status === 'fulfilled')).toHaveLength(1);
        await waitForClientCount(8);
    } finally {
        releaseGate();
        serverIo.engine.generateId = originalGenerateId;
        if (attempts) await Promise.allSettled(attempts);
    }
});

it('throttles the twenty-first join/create request from one session', async () => {
    const capture = captureLogs();
    const droppedBefore = counters.rateLimitDrops.join;
    try {
        const client = await connect('join-spammer');
        let response;
        for (let i = 0; i < 21; i++) {
            response = await emitAck(client, 'JOIN_OR_CREATE_ROOM', {
                roomId: null, playerName: 'Spam', gameType: 'battle-line',
            });
        }
        expect(response).toEqual({
            success: false,
            code: 'rate_limited',
            error: '请求过于频繁，请稍后再试',
        });
        expect(capture.records).toContainEqual(expect.objectContaining({
            event: 'security.rate_limited', result: 'rejected', scope: 'join_session',
            limit: 20, windowMs: 60_000,
        }));
        expect(counters.rateLimitDrops.join).toBe(droppedBefore + 1);
    } finally {
        capture.restore();
    }
});

it('returns a capacity error instead of creating room 51 for one game', async () => {
    for (let i = 0; i < 50; i++) {
        roomManager.createRoom(
            `existing-${i}`, null, `Existing ${i}`, 'battle-line', String(i).padStart(4, '0'),
        );
    }
    const client = await connect('room-capacity');
    const rejected = await emitAck(client, 'JOIN_OR_CREATE_ROOM', {
        roomId: null, playerName: 'Blocked', gameType: 'battle-line',
    });
    expect(rejected).toEqual({
        success: false,
        code: 'room_capacity',
        error: '该游戏的房间数量已达到服务器上限，请稍后再试',
    });
    expect([...roomManager.rooms.values()].filter(room => room.gameType === 'battle-line')).toHaveLength(50);
});

it('logs successful room lifecycle outcomes without display names', async () => {
    const capture = captureLogs();
    const succeededBefore = counters.roomActions.success;
    try {
        const [alice, bob] = await Promise.all([
            connect('room-log-alice'), connect('room-log-bob'),
        ]);
        const created = await joinRoom(alice, {
            roomId: null, playerName: 'Alice', gameType: 'battle-line',
        });
        const roomId = created.room.id;
        await joinRoom(bob, { roomId, playerName: 'Bob', gameType: 'battle-line' });
        await emitAck(bob, 'REJOIN_ROOM', { roomId, gameId: 'battle-line' });

        const renamed = waitFor(alice, 'ROOM_UPDATED');
        bob.emit('RENAME', 'Bobby');
        await renamed;
        await setMaxPlayers(alice, 2);
        expect(await emitAck(alice, 'TAKE_SEAT', { seatIndex: 0 })).toEqual({ success: true });
        expect(await emitAck(alice, 'LEAVE_SEAT', {})).toEqual({ success: true });

        const aliceRooms = waitFor(alice, 'ACTIVE_ROOMS_INFO');
        alice.emit('LEAVE_ROOM', {});
        await aliceRooms;
        const bobRooms = waitFor(bob, 'ACTIVE_ROOMS_INFO');
        bob.emit('LEAVE_ROOM', {});
        await bobRooms;

        const events = capture.records.filter(record => record.event?.startsWith('room.'));
        expect(events).toEqual(expect.arrayContaining([
            expect.objectContaining({ event: 'room.created', result: 'success', creation: 'explicit' }),
            expect.objectContaining({ event: 'room.joined', result: 'success', joinType: 'new_member' }),
            expect.objectContaining({ event: 'room.rejoined', result: 'success' }),
            expect.objectContaining({ event: 'room.renamed', result: 'success' }),
            expect.objectContaining({
                event: 'room.settings_changed', result: 'success',
                changedKeys: ['maxPlayers'], settings: { maxPlayers: 2 },
            }),
            expect.objectContaining({ event: 'room.seat_changed', result: 'success', action: 'take' }),
            expect.objectContaining({ event: 'room.seat_changed', result: 'success', action: 'leave' }),
            expect.objectContaining({ event: 'room.host_transferred', result: 'success' }),
            expect.objectContaining({ event: 'room.left', result: 'success' }),
            expect.objectContaining({ event: 'room.destroyed', result: 'success', reason: 'empty' }),
        ]));
        expect(JSON.stringify(events)).not.toContain('Alice');
        expect(JSON.stringify(events)).not.toContain('Bob');
        expect(Object.fromEntries([
            'room.created', 'room.joined', 'room.rejoined', 'room.renamed',
            'room.settings_changed', 'room.host_transferred', 'room.left', 'room.destroyed',
        ].map(event => [event, events.filter(record => record.event === event).length])))
            .toEqual({
                'room.created': 1,
                'room.joined': 1,
                'room.rejoined': 1,
                'room.renamed': 1,
                'room.settings_changed': 1,
                'room.host_transferred': 1,
                'room.left': 1,
                'room.destroyed': 1,
            });
        expect(events.filter(record => record.event === 'room.seat_changed')).toHaveLength(2);
        expect(counters.roomActions.success).toBe(succeededBefore + 9);
    } finally {
        capture.restore();
    }
});

it('logs a room switch as offline without removing the player', async () => {
    const capture = captureLogs();
    try {
        const client = await connect('active-room-eviction');
        const created = await joinRoom(client, {
            roomId: null, playerName: 'Evicted', gameType: 'battle-line',
        });
        await emitAck(client, 'TAKE_SEAT', { seatIndex: 0 });
        roomManager.getRoom('battle-line', created.room.id).status = 'playing';

        await joinRoom(client, {
            roomId: null, playerName: 'Evicted', gameType: 'battle-line',
        });

        expect(capture.records).toContainEqual(expect.objectContaining({
            event: 'room.player_offline', result: 'success', roomId: created.room.id,
            reason: 'room_switch',
        }));
        expect(roomManager.getRoom('battle-line', created.room.id).players[0]).toMatchObject({
            playerId: 'active-room-eviction', seated: true, online: false, socketId: null,
        });
    } finally {
        capture.restore();
    }
});

it('logs stable reasons for rejected room operations', async () => {
    const capture = captureLogs();
    const rejectedBefore = counters.roomActions.rejected;
    try {
        const client = await connect('room-rejector');
        await joinRoom(client, { roomId: 'ABC', playerName: 'Rejected', gameType: 'battle-line' });

        const full = roomManager.createRoom('full-host', null, 'Full Host', 'battle-line', 'FULL');
        full.players.push(...Array.from({ length: 19 }, (_, i) => ({
            playerId: `full-${i}`, socketId: null, name: `Full ${i}`, online: false,
            seated: false, seatIndex: null,
        })));
        await joinRoom(client, { roomId: 'FULL', playerName: 'Rejected', gameType: 'battle-line' });

        const playing = roomManager.createRoom('playing-host', null, 'Playing Host', 'battle-line', 'PLAY');
        playing.status = 'playing';
        await joinRoom(client, { roomId: 'PLAY', playerName: 'Rejected', gameType: 'battle-line' });
        await emitAck(client, 'REJOIN_ROOM', { roomId: 'NONE', gameId: 'battle-line' });
        await emitAck(client, 'REJOIN_ROOM', {
            roomId: 'BAD\nSECRET', gameId: 'battle-line',
        });
        const malformedGameResponse = await emitAck(client, 'REJOIN_ROOM', {
            roomId: 'NONE', gameId: 'BAD\nGAME_ID_SENTINEL',
        });
        expect(malformedGameResponse).toEqual({
            success: false,
            code: 'invalid_rejoin',
            error: '❌ 无效的重连请求',
        });

        for (let i = 0; [...roomManager.rooms.values()].filter(room => room.gameType === 'battle-line').length < 50; i++) {
            roomManager.createRoom(`capacity-${i}`, null, `Capacity ${i}`, 'battle-line', i.toString(36).padStart(4, '0'));
        }
        await joinRoom(client, { roomId: null, playerName: 'Rejected', gameType: 'battle-line' });

        roomManager.rooms.clear();
        const host = await connect('room-rejection-host');
        const created = await joinRoom(host, {
            roomId: null, playerName: 'Host', gameType: 'battle-line',
        });
        await joinRoom(client, {
            roomId: created.room.id, playerName: 'Rejected', gameType: 'battle-line',
        });
        client.emit('CHANGE_SETTINGS', { maxPlayers: 2 });
        await waitForRecord(capture.records, record =>
            record.event === 'room.settings_changed' && record.result === 'rejected');
        await emitAck(host, 'TAKE_SEAT', { seatIndex: 0 });
        await emitAck(client, 'TAKE_SEAT', { seatIndex: 0 });

        expect(capture.records).toEqual(expect.arrayContaining([
            expect.objectContaining({ event: 'room.created', result: 'rejected', reason: 'room_capacity', current: 50, limit: 50 }),
            expect.objectContaining({ event: 'room.joined', result: 'rejected', reason: 'member_capacity', current: 20, limit: 20 }),
            expect.objectContaining({ event: 'room.joined', result: 'rejected', reason: 'invalid_room_id' }),
            expect.objectContaining({ event: 'room.joined', result: 'rejected', reason: 'game_in_progress' }),
            expect.objectContaining({ event: 'room.rejoined', result: 'rejected', reason: 'room_or_member_not_found' }),
            expect.objectContaining({ event: 'room.rejoined', result: 'rejected', reason: 'invalid_payload' }),
            expect.objectContaining({ event: 'room.settings_changed', result: 'rejected', reason: 'not_applied' }),
            expect.objectContaining({ event: 'room.seat_changed', result: 'rejected', reason: 'seat_occupied', action: 'take' }),
        ]));
        const rejoinEvents = capture.records.filter(record => record.event === 'room.rejoined');
        expect(rejoinEvents.filter(record => record.reason === 'invalid_payload')).toHaveLength(2);
        expect(JSON.stringify(rejoinEvents)).not.toContain('SECRET');
        expect(JSON.stringify(rejoinEvents)).not.toContain('GAME_ID_SENTINEL');
        expect(counters.roomActions.rejected).toBe(rejectedBefore + 9);
    } finally {
        capture.restore();
    }
});

it('logs current and stale disconnect effects once', async () => {
    const capture = captureLogs();
    try {
        const oldSocket = await connect('disconnect-player');
        const created = await joinRoom(oldSocket, {
            roomId: null, playerName: 'Disconnect Player', gameType: 'battle-line',
        });
        const newSocket = await connect('disconnect-player');
        const oldSocketId = oldSocket.id;
        const newSocketId = newSocket.id;
        const takeover = waitFor(oldSocket, 'SESSION_TAKEOVER');
        await emitAck(newSocket, 'REJOIN_ROOM', {
            roomId: created.room.id, gameId: 'battle-line',
        });
        await takeover;

        oldSocket.disconnect();
        await waitForRecord(capture.records, record =>
            record.event === 'socket.disconnected' && record.socketId === oldSocketId);
        newSocket.disconnect();
        await waitForRecord(capture.records, record => record.event === 'room.player_offline');

        expect(capture.records).toEqual(expect.arrayContaining([
            expect.objectContaining({
                event: 'socket.disconnected', result: 'success',
                socketId: oldSocketId, sessionState: 'stale', roomEffect: 'none',
            }),
            expect.objectContaining({
                event: 'socket.disconnected', result: 'success',
                socketId: newSocketId, sessionState: 'current', roomEffect: 'marked_offline',
            }),
            expect.objectContaining({
                event: 'room.player_offline', result: 'success', reason: 'socket_disconnect',
                socketId: newSocketId,
            }),
        ]));
        expect(capture.records.filter(record => record.event === 'room.player_offline')).toHaveLength(1);
    } finally {
        capture.restore();
    }
});

it('shares one join/create budget across sockets with the same session', async () => {
    const [a, b, other] = await Promise.all([
        connect('shared-join-player'),
        connect('shared-join-player'),
        connect('independent-join-player'),
    ]);

    for (const client of [a, b]) {
        for (let i = 0; i < 10; i++) {
            const response = await emitAck(client, 'JOIN_OR_CREATE_ROOM', {});
            expect(response.success).toBe(false);
        }
    }

    const blocked = await emitAck(a, 'JOIN_OR_CREATE_ROOM', {
        roomId: null, playerName: 'Blocked', gameType: 'battle-line',
    });
    expect(blocked).toEqual({
        success: false,
        code: 'rate_limited',
        error: '请求过于频繁，请稍后再试',
    });

    const allowed = await emitAck(other, 'JOIN_OR_CREATE_ROOM', {
        roomId: null, playerName: 'Allowed', gameType: 'battle-line',
    });
    expect(allowed.success).toBe(true);
});

it('rejects a socket without a signed session cookie', async () => {
    const client = ioc(`http://localhost:${port}`, {
        transports: ['websocket'], forceNew: true, reconnection: false,
    });
    await expect(new Promise((resolve, reject) => {
        client.once('connect', resolve);
        client.once('connect_error', reject);
    })).rejects.toThrow(/unauthorized/);
    client.close();
});

it('streams its log lines to the development page and still stops at once', async () => {
    const page = await fetch(`http://localhost:${port}/api/dev/logs`);
    expect(page.headers.get('content-type')).toContain('text/event-stream');
    const stopping = performance.now();
    await stop();
    expect(performance.now() - stopping).toBeLessThan(2000);
    expect(await page.text()).toMatch(/^id: .+-1\ndata: \{"level":/);
    await start(0);
    port = server.address().port;
});

it('issues a signed development bot session', async () => {
    const response = await fetch(`http://localhost:${port}/api/dev/session`);
    expect(response.status).toBe(200);
    const { playerId, session } = await response.json();
    expect(playerId).toEqual(expect.any(String));
    expect(session).toEqual(expect.any(String));

    const client = ioc(`http://localhost:${port}`, {
        auth: { developmentSession: session }, transports: ['websocket'], forceNew: true, reconnection: false,
    });
    liveClients.add(client);
    await new Promise((resolve, reject) => {
        client.once('connect', resolve);
        client.once('connect_error', reject);
    });
    const joined = await emitAck(client, 'JOIN_OR_CREATE_ROOM', {
        roomId: null, playerName: 'Dev Bot', gameType: 'battle-line',
    });
    expect(joined.room.hostId).toBe(playerId);
});

it('uses the signed cookie identity instead of forged socket auth', async () => {
    const client = await connect('pA', { playerId: 'pB' });
    const joined = await emitAck(client, 'JOIN_OR_CREATE_ROOM', {
        roomId: null, playerName: 'Alice', gameType: 'battle-line',
    });

    expect(joined.room.hostId).toBe('pA');
    expect(roomManager.findRoomsByPlayerId('pB')).toHaveLength(0);
});

// Track clients made during a test so afterEach can clean up even on failure.
const liveClients = new Set();
it('recovers bounded room chat across refresh/restart while filtering private records and rejecting nonmember recovery', async () => {
    const host = await connect('history-host');
    const guest = await connect('history-guest');
    const observer = await connect('history-observer');
    const { room: created } = await joinRoom(host, { roomId: null, playerName: 'Host', gameType: 'battle-line' });
    const roomId = created.id;
    await joinRoom(guest, { roomId, playerName: 'Guest', gameType: 'battle-line' });
    await joinRoom(observer, { roomId, playerName: 'Observer', gameType: 'battle-line' });
    await seatAll([host, guest]);
    await emitAck(host, CLIENT_EVENTS.START_GAME, {});
    const room = roomManager.getRoom('battle-line', roomId);
    await emitAck(host, CLIENT_EVENTS.CHAT_MESSAGE, { text: 'before refresh', requestId: 'history-1' });
    host.disconnect();
    await waitForClientCount(2);
    await emitAck(guest, CLIENT_EVENTS.CHAT_MESSAGE, { text: 'while offline', requestId: 'history-2' });
    appendChatMessage(room, { text: 'private\nsecond line', isSystem: true, isPrivate: true }, ['history-host']);
    const refreshed = await connect('history-host');
    const snapshot = waitFor(refreshed, SERVER_EVENTS.CHAT_HISTORY);
    const roomView = waitFor(refreshed, SERVER_EVENTS.ROOM_UPDATED);
    expect(await emitAck(refreshed, CLIENT_EVENTS.REJOIN_ROOM, { roomId, gameId: 'battle-line' })).toEqual({ success: true });
    const history = await snapshot;
    expect(history.messages.map(message => message.text)).toEqual(expect.arrayContaining(['before refresh', 'while offline', 'private\nsecond line']));
    expect(JSON.stringify(await roomView)).not.toContain('private');
    const publicSnapshot = waitFor(observer, SERVER_EVENTS.CHAT_HISTORY);
    await emitAck(observer, CLIENT_EVENTS.REJOIN_ROOM, { roomId, gameId: 'battle-line' });
    expect((await publicSnapshot).messages.some(message => message.isPrivate)).toBe(false);
    const restarted = waitFor(refreshed, SERVER_EVENTS.GAME_STARTED);
    const restartRecord = waitFor(observer, SERVER_EVENTS.NEW_CHAT_MESSAGE);
    refreshed.emit(CLIENT_EVENTS.RESTART_GAME);
    await restarted;
    const restartMessage = await restartRecord;
    expect(restartMessage).toMatchObject({
        isSystem: true, systemType: 'restart', text: '房主重开了游戏。', message: { code: 'restart' },
    });
    const returnRecord = waitFor(observer, SERVER_EVENTS.NEW_CHAT_MESSAGE);
    guest.emit(CLIENT_EVENTS.PLAYER_REJOINED);
    const returnMessage = await returnRecord;
    expect(returnMessage).toMatchObject({
        isSystem: true, text: 'Guest 已重新进入游戏。',
        message: { code: 'playerReentered', params: { playerName: 'Guest' } },
    });
    const afterRestart = waitFor(refreshed, SERVER_EVENTS.CHAT_HISTORY);
    await emitAck(refreshed, CLIENT_EVENTS.REJOIN_ROOM, { roomId, gameId: 'battle-line' });
    const replay = await afterRestart;
    expect(replay.historyId).toBe(history.historyId);
    expect(replay.messages).toEqual(expect.arrayContaining(history.messages));
    expect(replay.messages).toEqual(expect.arrayContaining([restartMessage, returnMessage]));
    for (let i = 0; i < 501; i++) appendChatMessage(room, { text: `system ${i}`, isSystem: true });
    const boundedSnapshot = waitFor(refreshed, SERVER_EVENTS.CHAT_HISTORY);
    await emitAck(refreshed, CLIENT_EVENTS.REJOIN_ROOM, { roomId, gameId: 'battle-line' });
    const bounded = await boundedSnapshot;
    expect(bounded.messages).toHaveLength(500);
    expect(bounded.firstSeq).toBe(bounded.latestSeq - 499);
    expect(bounded.messages[0].text).toBe('system 1');
    const outsider = await connect('history-outsider');
    const spy = vi.fn(); outsider.on(SERVER_EVENTS.CHAT_HISTORY, spy);
    expect(await emitAck(outsider, CLIENT_EVENTS.REJOIN_ROOM, { roomId, gameId: 'battle-line' })).toMatchObject({ success: false });
    expect(spy).not.toHaveBeenCalled();
    outsider.off(SERVER_EVENTS.CHAT_HISTORY, spy);
});
afterEach(async () => {
    for (const c of liveClients) {
        try { c.removeAllListeners(); c.disconnect(); } catch { /* noop */ }
    }
    liveClients.clear();
    await waitForClientCount(0);
});

// ─── helpers ─────────────────────────────────────────────────────────────
function connect(playerId, auth) {
    const client = ioc(`http://localhost:${port}`, {
        extraHeaders: {
            Cookie: `${SESSION_COOKIE}=${signSession(playerId, getSessionSecret(process.env))}`,
        },
        auth,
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

async function waitForClientCount(expected, timeoutMs = 2000) {
    const deadline = Date.now() + timeoutMs;
    while (serverIo.engine.clientsCount !== expected) {
        if (Date.now() >= deadline) throw new Error(`Timed out waiting for ${expected} live sockets`);
        await new Promise(resolve => setTimeout(resolve, 10));
    }
}

async function waitForRecord(records, predicate, timeoutMs = 2000) {
    const deadline = Date.now() + timeoutMs;
    while (!records.some(predicate)) {
        if (Date.now() >= deadline) throw new Error('Timed out waiting for log record');
        await new Promise(resolve => setTimeout(resolve, 10));
    }
}

function waitFor(socket, eventName, timeoutMs = 2000) {
    return new Promise((resolve, reject) => {
        const t = setTimeout(
            () => reject(new Error(`Timeout waiting for ${eventName}`)),
            timeoutMs
        );
        socket.once(eventName, (data) => { clearTimeout(t); resolve(data); });
    });
}

function waitForCount(socket, eventName, count, timeoutMs = 2000) {
    return new Promise((resolve, reject) => {
        const values = [];
        const cleanup = () => {
            clearTimeout(timer);
            socket.off(eventName, handler);
        };
        const handler = (value) => {
            values.push(value);
            if (values.length === count) {
                cleanup();
                resolve(values);
            }
        };
        const timer = setTimeout(() => {
            cleanup();
            reject(new Error(`Timeout waiting for ${count} ${eventName} events`));
        }, timeoutMs);
        socket.on(eventName, handler);
    });
}

function emitAck(socket, event, payload) {
    return new Promise((resolve, reject) => {
        const t = setTimeout(() => reject(new Error(`Ack timeout for ${event}`)), 2000);
        socket.emit(event, payload, (resp) => { clearTimeout(t); resolve(resp); });
    });
}

async function joinRoom(client, { roomId, playerName, gameType }) {
    return emitAck(client, 'JOIN_OR_CREATE_ROOM', { roomId, playerName, gameType });
}

// Helper: have a list of clients each take their assigned seat (0-indexed in
// `clients` order). Current server model requires every seat to be taken
// before START_GAME accepts. Use this in tests that want to drive a started game.
async function seatAll(clients) {
    for (let i = 0; i < clients.length; i++) {
        const ack = await emitAck(clients[i], 'TAKE_SEAT', { seatIndex: i });
        if (!ack.success) throw new Error(`TAKE_SEAT failed for client ${i}: ${ack.error}`);
    }
}

// Helper: host emits CHANGE_SETTINGS with maxPlayers. Fire-and-forget since
// CHANGE_SETTINGS has no ack — wait briefly via a ROOM_UPDATED round-trip.
function setMaxPlayers(hostClient, maxPlayers) {
    return new Promise((resolve) => {
        hostClient.once('ROOM_UPDATED', () => resolve());
        hostClient.emit('CHANGE_SETTINGS', { maxPlayers });
    });
}

it('keeps a room in the lobby when engine initialization throws', async () => {
    const capture = captureLogs();
    const originalEngine = gameDispatcher.engines['battle-line'];
    try {
        const [host, guest] = await Promise.all([
            connect('start-failure-host'),
            connect('start-failure-guest'),
        ]);
        const created = await joinRoom(host, {
            roomId: null, playerName: 'Host', gameType: 'battle-line',
        });
        await joinRoom(guest, {
            roomId: created.room.id,
            playerName: 'Guest', gameType: 'battle-line',
        });
        await seatAll([host, guest]);

        const room = roomManager.getRoom('battle-line', created.room.id);
        const previousState = room.gameState;
        gameDispatcher.engines['battle-line'] = {
            ...originalEngine,
            initializeGame() {
                throw new Error('synthetic initialization failure');
            },
        };

        const response = await emitAck(host, 'START_GAME', {});
        expect(response.success).toBe(false);
        expect(room.status).toBe('lobby');
        expect(room.gameState).toBe(previousState);
        expect(capture.records).toContainEqual(expect.objectContaining({
            event: 'game.started', result: 'failed', reason: 'engine_exception',
            gameType: 'battle-line', roomId: created.room.id,
            err: expect.any(Error), durationMs: expect.any(Number),
        }));
        expect(capture.records.some(record => record.event === 'socket.handler_failed')).toBe(false);
    } finally {
        gameDispatcher.engines['battle-line'] = originalEngine;
        capture.restore();
    }
});

it('logs game, chat, completion, and reaction outcomes without submitted data', async () => {
    const capture = captureLogs();
    const reactionBefore = structuredClone(counters.reactions);
    const reactionDropsBefore = counters.rateLimitDrops.reaction;
    const engine = gameDispatcher.engines['battle-line'];
    const originalProcessAction = engine.processAction;
    try {
        const [host, guest] = await Promise.all([
            connect('logging-host'), connect('logging-guest'),
        ]);
        const created = await joinRoom(host, {
            roomId: null, playerName: 'Host', gameType: 'battle-line',
        });
        await joinRoom(guest, {
            roomId: created.room.id, playerName: 'Guest', gameType: 'battle-line',
        });
        expect(await emitAck(guest, 'START_GAME', {})).toMatchObject({ success: false, code: 'host_only_start' });
        expect(await emitAck(host, 'START_GAME', {})).toMatchObject({
            success: false, code: 'seats_required', params: { required: 2, count: 0 },
        });
        await seatAll([host, guest]);
        await Promise.all([
            waitFor(host, 'GAME_STARTED', 3000),
            waitFor(guest, 'GAME_STARTED', 3000),
            emitAck(host, 'START_GAME', {}),
        ]);
        await emitAck(host, 'START_GAME', {});
        guest.emit('RESTART_GAME');
        await waitForRecord(capture.records, record =>
            record.event === 'game.restarted' && record.result === 'rejected');
        guest.emit('END_GAME');
        await waitForRecord(capture.records, record =>
            record.event === 'game.ended' && record.result === 'rejected');

        const room = roomManager.getRoom('battle-line', created.room.id);
        const actor = room.gameState.turn === 'logging-host' ? host : guest;
        engine.processAction = function (...args) {
            const codeCase = args[2]?.payload?.codeCase;
            if (codeCase === 'object') {
                return { error: 'invalid', code: { hiddenCards: ['ENGINE_CODE_OBJECT_SENTINEL'] } };
            }
            if (codeCase === 'long') {
                return { error: 'invalid', code: `${'X'.repeat(64)}ENGINE_CODE_TAIL_SENTINEL` };
            }
            return originalProcessAction.apply(this, args);
        };
        actor.emit('GAME_ACTION', ['MALFORMED_ACTION_SENTINEL']);
        await waitForRecord(capture.records, record =>
            record.event === 'game.action' && record.reason === 'invalid_payload');
        const accepted = waitFor(actor, 'GAME_STATE_UPDATED');
        actor.emit('GAME_ACTION', {
            type: 'PLAY_CARD',
            payload: {
                cardIndex: 0, flagIndex: 0,
                resources: 'FORGED_RESOURCES_SENTINEL',
                token: 'ACTION_TOKEN_SENTINEL',
                state: { private: 'FORGED_STATE_SENTINEL' },
            },
        });
        await accepted;

        const rejected = waitFor(actor, 'GAME_ERROR');
        actor.emit('GAME_ACTION', {
            type: 'PLAY_CARD',
            payload: {
                codeCase: 'object', token: 'REJECTED_TOKEN_SENTINEL',
                state: 'REJECTED_STATE_SENTINEL',
            },
        });
        await rejected;
        const longCodeRejected = waitFor(actor, 'GAME_ERROR');
        actor.emit('GAME_ACTION', {
            type: 'PLAY_CARD', payload: { codeCase: 'long' },
        });
        await longCodeRejected;

        engine.processAction = function (...args) {
            const result = originalProcessAction.apply(this, args);
            if (!result?.error) args[0].winner = { secret: 'WINNER_OBJECT_SENTINEL' };
            return result;
        };
        const completed = waitFor(actor, 'GAME_STATE_UPDATED');
        actor.emit('GAME_ACTION', { type: 'END_TURN', payload: {} });
        await completed;

        const chat = waitFor(guest, 'NEW_CHAT_MESSAGE');
        host.emit('CHAT_MESSAGE', 'private chat words');
        await chat;
        host.emit('CHAT_MESSAGE', '   ');
        await waitForRecord(capture.records, record =>
            record.event === 'chat.message' && record.reason === 'invalid_or_empty');

        const reaction = waitFor(guest, 'PLAYER_REACTION');
        host.emit('SEND_REACTION', { key: 'REACTION_KEY_SENTINEL' });
        await reaction;
        host.emit('SEND_REACTION', { key: 'DROPPED_REACTION_SENTINEL' });
        guest.emit('SEND_REACTION', { key: '   ' });

        const restarted = waitFor(guest, 'GAME_STARTED');
        host.emit('RESTART_GAME');
        await restarted;
        const ended = waitFor(guest, 'FORCE_BACK_TO_ROOM');
        host.emit('END_GAME');
        await ended;
        await waitForRecord(capture.records, record => record.event === 'game.ended');
        actor.emit('GAME_ACTION', { type: 'PLAY_CARD', payload: {} });
        await waitForRecord(capture.records, record =>
            record.event === 'game.action' && record.reason === 'game_not_playing');

        expect(capture.records).toEqual(expect.arrayContaining([
            expect.objectContaining({
                event: 'game.started', result: 'rejected', reason: 'not_host',
            }),
            expect.objectContaining({
                event: 'game.started', result: 'rejected',
                reason: 'incorrect_seated_player_count',
            }),
            expect.objectContaining({
                event: 'game.started', result: 'rejected', reason: 'already_playing',
            }),
            expect.objectContaining({
                event: 'game.started', result: 'success', gameType: 'battle-line',
                roomId: created.room.id, playerCount: 2, durationMs: expect.any(Number),
            }),
            expect.objectContaining({
                event: 'game.restarted', result: 'rejected',
                reason: 'not_host_or_not_playing',
            }),
            expect.objectContaining({
                event: 'game.ended', result: 'rejected', reason: 'not_host',
            }),
            expect.objectContaining({
                event: 'game.action', result: 'rejected', level: 'debug',
                actionType: 'unknown', reason: 'invalid_payload',
            }),
            expect.objectContaining({
                event: 'game.action', result: 'success', actionType: 'PLAY_CARD',
                durationMs: expect.any(Number),
            }),
            expect.objectContaining({
                event: 'game.action', result: 'rejected', actionType: 'PLAY_CARD',
                reason: 'rule_rejected', durationMs: expect.any(Number),
            }),
            expect.objectContaining({
                event: 'game.completed', result: 'success', reason: 'winner_declared',
                completionSource: 'game_action',
            }),
            expect.objectContaining({
                event: 'game.restarted', result: 'success', playerCount: 2,
            }),
            expect.objectContaining({
                event: 'game.ended', result: 'success', reason: 'host_request',
            }),
            expect.objectContaining({
                event: 'chat.message', result: 'success', characterCount: 18,
            }),
            expect.objectContaining({
                event: 'game.action', result: 'rejected', level: 'debug',
                reason: 'game_not_playing',
            }),
        ]));
        const rejectedRecords = capture.records.filter(record =>
            record.event === 'game.action' && record.reason === 'rule_rejected');
        const rejectedRecord = rejectedRecords[0];
        expect(rejectedRecord).toEqual({
            level: 'info', playerId: expect.any(String), socketId: expect.any(String),
            event: 'game.action', result: 'rejected', gameType: 'battle-line',
            roomId: created.room.id, actionType: 'PLAY_CARD', reason: 'rule_rejected',
            durationMs: expect.any(Number),
        });
        expect(rejectedRecords[1].errorCode).toBe('X'.repeat(64));
        expect(counters.reactions).toEqual({
            accepted: reactionBefore.accepted + 1,
            dropped: reactionBefore.dropped + 1,
            invalid: reactionBefore.invalid + 1,
        });
        expect(counters.rateLimitDrops.reaction).toBe(reactionDropsBefore + 1);
        expect(capture.records.some(record => record.event === 'reaction.sent')).toBe(false);
        const serialized = JSON.stringify(capture.records);
        for (const sentinel of [
            'FORGED_RESOURCES_SENTINEL', 'ACTION_TOKEN_SENTINEL', 'FORGED_STATE_SENTINEL',
            'REJECTED_TOKEN_SENTINEL', 'REJECTED_STATE_SENTINEL', 'WINNER_OBJECT_SENTINEL',
            'ENGINE_CODE_OBJECT_SENTINEL', 'ENGINE_CODE_TAIL_SENTINEL',
            'private chat words', 'REACTION_KEY_SENTINEL', 'DROPPED_REACTION_SENTINEL',
            'MALFORMED_ACTION_SENTINEL',
        ]) expect(serialized).not.toContain(sentinel);
    } finally {
        engine.processAction = originalProcessAction;
        capture.restore();
    }
});

// ═════════════════════════════════════════════════════════════════════════
// C1 regression — hidden-info redaction at the wire
// ═════════════════════════════════════════════════════════════════════════
describe('C1: GAME_STARTED redacts opponent hand and deck contents', () => {
    it("client A's GAME_STARTED payload hides B's hand and the decks", async () => {
        const [a, b] = await Promise.all([connect('pA'), connect('pB')]);

        // A creates room
        const createResp = await joinRoom(a, { roomId: null, playerName: 'Alice', gameType: 'battle-line' });
        expect(createResp.success).toBe(true);
        const roomId = createResp.room.id;

        // B joins; wait for A's broadcast (proves the room is shared)
        const aRoomUpdated = waitFor(a, 'ROOM_UPDATED');
        const joinResp = await joinRoom(b, { roomId, playerName: 'Bob', gameType: 'battle-line' });
        expect(joinResp.success).toBe(true);
        await aRoomUpdated;

        // Take seats before starting — current server requires all maxPlayers seats occupied.
        await seatAll([a, b]);

        // A is host — start the game. Both must receive GAME_STARTED.
        const aStarted = waitFor(a, 'GAME_STARTED', 3000);
        const bStarted = waitFor(b, 'GAME_STARTED', 3000);
        const startAck = await emitAck(a, 'START_GAME', {});
        expect(startAck.success).toBe(true);

        const aPayload = await aStarted;
        const bPayload = await bStarted;

        // A sees own hand intact, B's hand redacted
        expect(aPayload.gameState.players.pA.hand.length).toBe(7);
        expect(aPayload.gameState.players.pA.hand.every(c => typeof c.suit === 'string')).toBe(true);
        expect(aPayload.gameState.players.pB.hand.length).toBe(7);
        expect(aPayload.gameState.players.pB.hand.every(c => c.hidden === true)).toBe(true);
        expect(aPayload.gameState.players.pB.hand.every(c => c.suit === undefined)).toBe(true);

        // Symmetric for B
        expect(bPayload.gameState.players.pB.hand.every(c => typeof c.suit === 'string')).toBe(true);
        expect(bPayload.gameState.players.pA.hand.every(c => c.hidden === true)).toBe(true);

        // Decks are masked but lengths preserved (60 - 14 dealt = 46)
        expect(aPayload.gameState.troopDeck.length).toBe(46);
        expect(aPayload.gameState.troopDeck.every(c => c.hidden === true)).toBe(true);
        expect(bPayload.gameState.troopDeck.length).toBe(46);
        expect(bPayload.gameState.troopDeck.every(c => c.hidden === true)).toBe(true);
    });
});

// ═════════════════════════════════════════════════════════════════════════
// H4 regression — engine exceptions don't kill the socket
// ═════════════════════════════════════════════════════════════════════════
describe('spectator lifecycle', () => {
    it('sends High Society public record descriptors and only reports an action rejection to its actor', async () => {
        const observer = await connect('hs-copy-observer');
        const created = await joinRoom(observer, { roomId: null, playerName: 'Observer', gameType: 'high-society' });
        const roomId = created.room.id;
        await setMaxPlayers(observer, 3);
        const players = [];
        for (let seat = 0; seat < 3; seat++) {
            const player = await connect(`hs-copy-${seat}`);
            await joinRoom(player, { roomId, playerName: `Player ${seat}`, gameType: 'high-society' });
            players.push(player);
        }
        await seatAll(players);
        const started = waitFor(observer, SERVER_EVENTS.GAME_STARTED);
        const initialRecord = waitFor(observer, SERVER_EVENTS.NEW_CHAT_MESSAGE);
        expect(await emitAck(observer, CLIENT_EVENTS.START_GAME, {})).toEqual({ success: true });
        const { gameState } = await started;
        expect(await initialRecord).toMatchObject({ message: { code: 'highSociety.started', params: {} } });

        const actor = players[gameState.active];
        const rejection = vi.fn();
        const observerError = vi.fn();
        actor.on(SERVER_EVENTS.GAME_ERROR, rejection);
        observer.on(SERVER_EVENTS.GAME_ERROR, observerError);
        try {
            actor.emit(CLIENT_EVENTS.GAME_ACTION, { type: 'BID', payload: { cards: [1, 2], actionSeq: 99 } });
            await vi.waitFor(() => expect(rejection).toHaveBeenCalledWith(expect.any(String), 'high_society_stale_action'));
            const bid = waitFor(observer, SERVER_EVENTS.NEW_CHAT_MESSAGE);
            actor.emit(CLIENT_EVENTS.GAME_ACTION, { type: 'BID', payload: { cards: [1, 2], actionSeq: gameState.actionSeq } });
            expect((await bid).message).toEqual({
                code: 'highSociety.bid', params: { name: `Player ${gameState.active}`, amount: 3 },
            });
            expect(observerError).not.toHaveBeenCalled();
        } finally {
            actor.off(SERVER_EVENTS.GAME_ERROR, rejection);
            observer.off(SERVER_EVENTS.GAME_ERROR, observerError);
        }
    });

    it('For Sale sends no secret submissions in spectator packets, reconnect payloads or system chat', async () => {
        const host = await connect('fs-privacy-observer');
        const created = await joinRoom(host, { roomId: null, playerName: 'Observer', gameType: 'for-sale' });
        const roomId = created.room.id;
        await setMaxPlayers(host, 3);
        const players = [];
        for (let index = 0; index < 3; index++) {
            const client = await connect(`fs-privacy-p${index}`);
            await joinRoom(client, { roomId, playerName: `Player ${index}`, gameType: 'for-sale' });
            players.push(client);
        }
        await seatAll(players);
        const started = waitFor(host, SERVER_EVENTS.GAME_STARTED);
        await emitAck(host, CLIENT_EVENTS.START_GAME, {});
        await started;
        const room = roomManager.getRoom('for-sale', roomId);
        const properties = [8, 10, 28];
        room.gameState.phase = 'SELLING';
        room.gameState.propertiesInPlay = [];
        room.gameState.checksInPlay = [2, 12, 15];
        room.gameState.checkDeck = [4, 5, 6];
        room.gameState.players.forEach((player, index) => { player.properties = [properties[index]]; });
        const logBefore = [...room.gameState.log];
        const chats = [];
        const collectChat = message => chats.push(message.text);
        host.on(SERVER_EVENTS.NEW_CHAT_MESSAGE, collectChat);
        const assertPrivateFieldsAbsent = state => {
            expect(state).not.toHaveProperty('propertyDeck');
            expect(state).not.toHaveProperty('checkDeck');
            for (const player of state.players) {
                for (const key of ['bills', 'properties', 'checks', 'playedProperty']) expect(player).not.toHaveProperty(key);
            }
        };
        try {
            for (let index = 0; index < 2; index++) {
                const updated = waitFor(host, SERVER_EVENTS.GAME_STATE_UPDATED);
                players[index].emit(CLIENT_EVENTS.GAME_ACTION, { type: 'PLAY_PROPERTY', payload: { property: properties[index] } });
                const packet = await updated;
                assertPrivateFieldsAbsent(packet);
                expect(packet.log).toEqual(logBefore);
                expect(packet.lastSale).toBeNull();
                expect(packet.lastResolution).toBeNull();
                expect(chats).toEqual([]);
            }
            const rejoined = waitFor(host, SERVER_EVENTS.GAME_STARTED);
            await emitAck(host, CLIENT_EVENTS.REJOIN_ROOM, { roomId, gameId: 'for-sale' });
            const packet = await rejoined;
            assertPrivateFieldsAbsent(packet.gameState);
            assertPrivateFieldsAbsent(packet.room.gameState);
            const updated = waitFor(host, SERVER_EVENTS.GAME_STATE_UPDATED);
            players[2].emit(CLIENT_EVENTS.GAME_ACTION, { type: 'PLAY_PROPERTY', payload: { property: properties[2] } });
            const revealed = await updated;
            assertPrivateFieldsAbsent(revealed);
            expect(revealed.lastSale.map(sale => sale.property)).toEqual(properties);
            expect(chats.some(text => text.includes('Selling round results'))).toBe(true);
        } finally {
            host.off(SERVER_EVENTS.NEW_CHAT_MESSAGE, collectChat);
        }
    });

    it.each(GAME_REGISTRY.filter(game => game.enabled))('$id preserves spectator views through start and refresh, with host controls independent', async def => {
        const prefix = `spectate-${def.id}`;
        const hostId = `${prefix}-host`;
        const host = await connect(hostId);
        const created = await joinRoom(host, { roomId: null, playerName: 'Observer host', gameType: def.id });
        const roomId = created.room.id;
        const count = def.gamePlay.minPlayers;
        await setMaxPlayers(host, count);
        const observerId = `${prefix}-observer`;
        const observer = await connect(observerId);
        await joinRoom(observer, { roomId, playerName: 'Observer', gameType: def.id });
        const players = [];
        for (let index = 0; index < count; index++) {
            const client = await connect(`${prefix}-p${index}`);
            await joinRoom(client, { roomId, playerName: `Player ${index}`, gameType: def.id });
            players.push(client);
        }
        await seatAll(players);
        const started = waitFor(host, 'GAME_STARTED');
        const observerStarted = waitFor(observer, 'GAME_STARTED');
        expect(await emitAck(host, 'START_GAME', {})).toEqual({ success: true });
        const room = roomManager.getRoom(def.id, roomId);
        const startView = (await started).gameState;
        expect(getGameViewer(startView, hostId).role).toBe('spectator');
        expect(startView).toEqual(gameDispatcher.getStateForPlayer(def.id, room.gameState, hostId));
        const observerView = (await observerStarted).gameState;
        expect(observerView).toEqual(gameDispatcher.getStateForPlayer(def.id, room.gameState, observerId));
        if (def.id === 'high-society') for (const view of [startView, observerView]) {
            for (const player of view.players) {
                expect(player).not.toHaveProperty('money');
                expect(player).not.toHaveProperty('moneyCount');
            }
        }

        // Shared More consumes these same public room snapshots in every game.
        const hostOffline = waitFor(host, SERVER_EVENTS.ROOM_UPDATED);
        const playerOffline = waitFor(players[0], SERVER_EVENTS.ROOM_UPDATED);
        observer.disconnect();
        for (const [snapshot, viewerId] of [[await hostOffline, hostId], [await playerOffline, `${prefix}-p0`]]) {
            expect(snapshot.players).toHaveLength(count + 2);
            expect(snapshot.players.find(member => member.playerId === observerId).online).toBe(false);
            expect(snapshot.hostId).toBe(hostId);
            expect(snapshot.gameState).toEqual(gameDispatcher.getStateForPlayer(def.id, room.gameState, viewerId));
            if (def.id === 'high-society') for (const player of snapshot.gameState.players) {
                if (player.id === viewerId) expect(player.money).toHaveLength(11);
                else {
                    expect(player).not.toHaveProperty('money');
                    expect(player).not.toHaveProperty('moneyCount');
                }
            }
        }
        const observerOnline = waitFor(host, SERVER_EVENTS.ROOM_UPDATED);
        observer.connect();
        await waitFor(observer, 'connect');
        expect(await emitAck(observer, CLIENT_EVENTS.REJOIN_ROOM, { roomId, gameId: def.id })).toEqual({ success: true });
        const onlineRoom = await observerOnline;
        expect(onlineRoom.players).toHaveLength(count + 2);
        expect(onlineRoom.players.find(member => member.playerId === observerId).online).toBe(true);

        const lateId = `${prefix}-late`;
        const late = await connect(lateId);
        const joined = await joinRoom(late, { roomId, playerName: 'Late observer', gameType: def.id });
        expect(joined).toMatchObject({ success: false, error: expect.any(String) });
        expect(room.players.some(player => player.playerId === lateId)).toBe(false);

        const refresh = await connect(hostId);
        const refreshed = waitFor(refresh, 'GAME_STARTED');
        expect(await emitAck(refresh, 'REJOIN_ROOM', { roomId, gameId: def.id })).toEqual({ success: true });
        expect((await refreshed).gameState).toEqual(gameDispatcher.getStateForPlayer(def.id, room.gameState, hostId));
        const observerRejoined = waitFor(observer, 'GAME_STARTED');
        expect(await emitAck(observer, 'REJOIN_ROOM', { roomId, gameId: def.id })).toEqual({ success: true });
        expect((await observerRejoined).gameState).toEqual(gameDispatcher.getStateForPlayer(def.id, room.gameState, observerId));
        const before = structuredClone(room.gameState);
        const rejected = waitFor(refresh, 'GAME_ERROR');
        refresh.emit('GAME_ACTION', { type: 'BID', payload: { amount: 1 }, playerId: `${prefix}-p0` });
        expect(await rejected).toBe('❌ 观战者不能执行游戏操作');
        expect(room.gameState).toEqual(before);

        const chat = waitFor(players[0], 'NEW_CHAT_MESSAGE');
        refresh.emit('CHAT_MESSAGE', 'spectator chat remains available');
        expect((await chat).text).toBe('spectator chat remains available');
        const restarted = waitFor(refresh, 'GAME_STARTED');
        refresh.emit('RESTART_GAME');
        expect(getGameViewer((await restarted).gameState, hostId).role).toBe('spectator');
        const back = waitFor(observer, 'FORCE_BACK_TO_ROOM');
        refresh.emit('END_GAME');
        expect((await back).status).toBe('lobby');
        expect(room.players.every(player => !player.seated)).toBe(true);
    });
});

it.each([false, true])('No Thanks logs completion once per round through real sockets, initial pass=%s', async initialPass => {
    const capture = captureLogs();
    try {
        const host = await connect('nt-completion-host');
        const created = await joinRoom(host, { playerName: 'Observer host', gameType: 'no-thanks' });
        const roomId = created.room.id;
        await setMaxPlayers(host, 3);
        const clients = [];
        for (let i = 0; i < 3; i++) {
            const client = await connect(`nt-completion-${i}`);
            await joinRoom(client, { roomId, playerName: `Player ${i}`, gameType: 'no-thanks' });
            clients.push(client);
        }
        await seatAll(clients);
        const completedLogs = () => capture.records.filter(record =>
            record.event === 'game.completed' && record.gameType === 'no-thanks' && record.roomId === roomId);

        for (let round = 0; round < 2; round++) {
            const started = waitFor(host, SERVER_EVENTS.GAME_STARTED);
            if (round === 0) {
                expect(await emitAck(host, CLIENT_EVENTS.START_GAME, {})).toEqual({ success: true });
            } else {
                host.emit(CLIENT_EVENTS.RESTART_GAME);
            }
            let view = (await started).gameState;
            const startingSeat = view.currentPlayerIndex;
            const expectedWinners = initialPass
                ? [view.players[(startingSeat + 2) % 3].id]
                : view.players.filter((_, index) => index !== startingSeat).map(player => player.id);
            let takes = 0;
            const play = async type => {
                const updated = waitFor(host, SERVER_EVENTS.GAME_STATE_UPDATED);
                clients[view.currentPlayerIndex].emit(CLIENT_EVENTS.GAME_ACTION, {
                    type, payload: { roundId: view.roundId, actionSeq: view.actionSeq },
                });
                view = await updated;
            };
            expect(completedLogs()).toHaveLength(round);
            if (initialPass) await play('PASS_CARD');
            while (view.phase !== 'GAME_OVER' && takes < 24) {
                expect(completedLogs()).toHaveLength(round);
                await play('TAKE_CARD');
                takes++;
            }

            expect(takes).toBe(24);
            expect(view.phase).toBe('GAME_OVER');
            expect([...view.winnerIds].sort()).toEqual([...expectedWinners].sort());
            expect(view.deck).toBeUndefined();
            expect(view.removedCards).toBeUndefined();
            expect(completedLogs()).toHaveLength(round + 1);
            const completion = completedLogs()[round];
            expect(completion).toMatchObject({
                result: 'success', reason: 'winner_declared', completionSource: 'game_action',
            });
            for (const field of ['gameState', 'players', 'winner', 'winnerIds', 'deck', 'removedCards']) {
                expect(completion).not.toHaveProperty(field);
            }
            const rejected = waitFor(clients[view.currentPlayerIndex], SERVER_EVENTS.GAME_ERROR);
            clients[view.currentPlayerIndex].emit(CLIENT_EVENTS.GAME_ACTION, {
                type: 'TAKE_CARD', payload: { roundId: view.roundId, actionSeq: view.actionSeq },
            });
            await rejected;
            expect(completedLogs()).toHaveLength(round + 1);
        }
    } finally {
        capture.restore();
    }
});

it('No Thanks rejects duplicate takes and old-round requests through real sockets', async () => {
    const host = await connect('nt-observer-host');
    const records = [];
    host.on(SERVER_EVENTS.NEW_CHAT_MESSAGE, entry => records.push(entry.message?.code));
    const created = await joinRoom(host, { roomId: null, playerName: 'Observer host', gameType: 'no-thanks' });
    const roomId = created.room.id;
    await setMaxPlayers(host, 3);
    const clients = [];
    for (let i = 0; i < 3; i++) {
        const client = await connect(`nt-p${i}`);
        await joinRoom(client, { roomId, playerName: `Player ${i}`, gameType: 'no-thanks' });
        clients.push(client);
    }
    await seatAll(clients);
    const started = waitFor(host, SERVER_EVENTS.GAME_STARTED);
    expect(await emitAck(host, CLIENT_EVENTS.START_GAME, {})).toEqual({ success: true });
    const initial = (await started).gameState;
    const room = roomManager.getRoom('no-thanks', roomId);
    const actorIndex = initial.currentPlayerIndex;
    const actor = clients[actorIndex];
    const request = { type: 'TAKE_CARD', payload: { roundId: initial.roundId, actionSeq: initial.actionSeq } };
    const updated = waitFor(host, SERVER_EVENTS.GAME_STATE_UPDATED);
    const rejected = waitFor(actor, SERVER_EVENTS.GAME_ERROR);
    actor.emit(CLIENT_EVENTS.GAME_ACTION, request);
    actor.emit(CLIENT_EVENTS.GAME_ACTION, request);
    const afterTake = await updated;
    expect(await rejected).toContain('牌桌已更新');
    expect(records).toEqual([
        NO_THANKS_RECORD_CODES.started, NO_THANKS_RECORD_CODES.took, NO_THANKS_RECORD_CODES.revealed,
    ]);
    expect(room.gameState.players[actorIndex].cards).toEqual([initial.currentCard]);
    expect(room.gameState.deck).toHaveLength(22);
    expect(afterTake.players.every(p => p.chips === '?')).toBe(true);
    expect(afterTake.deck).toBeUndefined();

    const nextTake = waitFor(host, SERVER_EVENTS.GAME_STATE_UPDATED);
    actor.emit(CLIENT_EVENTS.GAME_ACTION, {
        type: 'TAKE_CARD', payload: { roundId: afterTake.roundId, actionSeq: afterTake.actionSeq },
    });
    await nextTake;
    expect(room.gameState.players[actorIndex].cards).toEqual([initial.currentCard, afterTake.currentCard]);

    const restart = waitFor(host, SERVER_EVENTS.GAME_STARTED);
    host.emit(CLIENT_EVENTS.RESTART_GAME);
    const newRound = (await restart).gameState;
    const current = clients[newRound.currentPlayerIndex];
    const before = structuredClone(room.gameState);
    const oldRoundError = waitFor(current, SERVER_EVENTS.GAME_ERROR);
    const oldRoundCode = vi.fn();
    current.once(SERVER_EVENTS.GAME_ERROR, oldRoundCode);
    current.emit(CLIENT_EVENTS.GAME_ACTION, request);
    expect(await oldRoundError).toContain('牌桌已更新');
    expect(oldRoundCode).toHaveBeenCalledWith(expect.any(String), NO_THANKS_ERROR_CODES.STALE_ACTION);
    expect(room.gameState).toEqual(before);
});

describe('H4: malformed GAME_ACTION yields GAME_ERROR without disconnect', () => {
    it('sends GAME_ERROR for a bogus action type and the socket stays connected', async () => {
        const [a, b] = await Promise.all([connect('pA'), connect('pB')]);

        const createResp = await joinRoom(a, { roomId: null, playerName: 'Alice', gameType: 'battle-line' });
        const roomId = createResp.room.id;
        await joinRoom(b, { roomId, playerName: 'Bob', gameType: 'battle-line' });
        await seatAll([a, b]);

        await Promise.all([
            waitFor(a, 'GAME_STARTED', 3000),
            waitFor(b, 'GAME_STARTED', 3000),
            emitAck(a, 'START_GAME', {}),
        ]);

        // Unknown action type → engine returns { error: '未知操作' }, server forwards as GAME_ERROR
        const errorPromise = waitFor(a, 'GAME_ERROR', 2000);
        a.emit('GAME_ACTION', { type: 'NOT_A_REAL_ACTION', payload: {} });
        const errorMsg = await errorPromise;
        expect(typeof errorMsg).toBe('string');
        expect(a.connected).toBe(true);
    });

    it('rejects a non-object action before the engine and keeps the socket usable', async () => {
        const [a, b] = await Promise.all([connect('pA'), connect('pB')]);
        const createResp = await joinRoom(a, { roomId: null, playerName: 'Alice', gameType: 'battle-line' });
        const roomId = createResp.room.id;
        await joinRoom(b, { roomId, playerName: 'Bob', gameType: 'battle-line' });
        await seatAll([a, b]);
        await Promise.all([
            waitFor(a, 'GAME_STARTED', 3000),
            waitFor(b, 'GAME_STARTED', 3000),
            emitAck(a, 'START_GAME', {}),
        ]);

        // Structurally unusable input is rejected before the engine boundary.
        const errPromise = waitFor(a, 'GAME_ERROR', 2000);
        a.emit('GAME_ACTION', null);
        const err = await errPromise;
        expect(typeof err).toBe('string');
        expect(a.connected).toBe(true);

        // Socket is still usable for further events
        const chatPromise = waitFor(b, 'NEW_CHAT_MESSAGE', 2000);
        a.emit('CHAT_MESSAGE', 'still here');
        const msg = await chatPromise;
        expect(msg.text).toBe('still here');
    });
});

// ═════════════════════════════════════════════════════════════════════════
// Malformed platform payloads must never crash the process (safeOn backstop
// + type guards). Each junk emit is followed by a normal op to prove the
// server is still alive and the socket still works.
// ═════════════════════════════════════════════════════════════════════════
describe('Malformed payloads on platform events do not crash the server', () => {
    it('non-string CHAT_MESSAGE / numeric roomIds are ignored, server stays up', async () => {
        const [a, b] = await Promise.all([connect('pA'), connect('pB')]);
        const createResp = await joinRoom(a, { roomId: null, playerName: 'Alice', gameType: 'battle-line' });
        const roomId = createResp.room.id;
        await joinRoom(b, { roomId, playerName: 'Bob', gameType: 'battle-line' });

        // Junk that used to throw inside handlers (.trim()/.toUpperCase() on
        // non-strings, destructuring null payloads):
        a.emit('CHAT_MESSAGE', 12345);
        a.emit('CHAT_MESSAGE', { text: 'object' });
        a.emit('REJOIN_ROOM', { roomId: 9999, gameId: 'battle-line' });
        a.emit('REJOIN_ROOM', null);
        a.emit('JOIN_OR_CREATE_ROOM', null);

        const badRoomId = await emitAck(a, 'JOIN_OR_CREATE_ROOM', {
            roomId: 1234, playerName: 'Alice', gameType: 'battle-line',
        });
        expect(badRoomId.success).toBe(false);

        // Server is still alive and the original room still works.
        const chatPromise = waitFor(b, 'NEW_CHAT_MESSAGE', 2000);
        a.emit('CHAT_MESSAGE', 'still alive');
        const msg = await chatPromise;
        expect(msg.text).toBe('still alive');
        expect(a.connected).toBe(true);
    });
});

// ═════════════════════════════════════════════════════════════════════════
// Mid-game LEAVE_ROOM marks the seated player offline (not removed) so the
// running gameState never references a vanished player.
// ═════════════════════════════════════════════════════════════════════════
describe('LEAVE_ROOM during a running game marks the player offline', () => {
    it('the leaver stays in room.players as offline and can rejoin', async () => {
        const [a, b] = await Promise.all([connect('pA'), connect('pB')]);
        const createResp = await joinRoom(a, { roomId: null, playerName: 'Alice', gameType: 'battle-line' });
        const roomId = createResp.room.id;
        await joinRoom(b, { roomId, playerName: 'Bob', gameType: 'battle-line' });
        await seatAll([a, b]);
        await Promise.all([
            waitFor(a, 'GAME_STARTED', 3000),
            waitFor(b, 'GAME_STARTED', 3000),
            emitAck(a, 'START_GAME', {}),
        ]);

        const updatePromise = waitFor(b, 'ROOM_UPDATED', 2000);
        a.emit('LEAVE_ROOM');
        const updated = await updatePromise;

        const leaver = updated.players.find(p => p.name === 'Alice');
        expect(leaver).toBeDefined();
        expect(leaver.online).toBe(false);
        expect(updated.status).toBe('playing');

        // The leaver can come back into the running game.
        const rejoinPromise = waitFor(a, 'GAME_STARTED', 2000);
        a.emit('REJOIN_ROOM', { roomId, gameId: 'battle-line' });
        const rejoined = await rejoinPromise;
        expect(rejoined.roomId).toBe(roomId);
    });
});

// ═════════════════════════════════════════════════════════════════════════
// H5 regression — JOIN_OR_CREATE_ROOM validates gameType against registry
// ═════════════════════════════════════════════════════════════════════════
describe('H5: JOIN_OR_CREATE_ROOM rejects unknown gameType', () => {
    it('rejects a bogus gameType string', async () => {
        const a = await connect('pA');
        const ack = await emitAck(a, 'JOIN_OR_CREATE_ROOM', {
            roomId: null,
            playerName: 'Alice',
            gameType: 'definitely_not_a_game',
        });
        expect(ack.success).toBe(false);
        expect(typeof ack.error).toBe('string');
        // No room was created server-side
        expect(roomManager.findRoomsByPlayerId('pA')).toEqual([]);
    });

    it('rejects a missing gameType', async () => {
        const a = await connect('pA');
        const ack = await emitAck(a, 'JOIN_OR_CREATE_ROOM', { roomId: null, playerName: 'Alice' });
        expect(ack.success).toBe(false);
        expect(roomManager.findRoomsByPlayerId('pA')).toEqual([]);
    });

    it('rejects a non-string gameType (e.g. number)', async () => {
        const a = await connect('pA');
        const ack = await emitAck(a, 'JOIN_OR_CREATE_ROOM', {
            roomId: null, playerName: 'Alice', gameType: 42,
        });
        expect(ack.success).toBe(false);
        expect(roomManager.findRoomsByPlayerId('pA')).toEqual([]);
    });

    it('accepts a known gameType (sanity check)', async () => {
        const a = await connect('pA');
        const ack = await emitAck(a, 'JOIN_OR_CREATE_ROOM', {
            roomId: null, playerName: 'Alice', gameType: 'battle-line',
        });
        expect(ack.success).toBe(true);
        expect(ack.room.gameType).toBe('battle-line');
    });
});

// ═════════════════════════════════════════════════════════════════════════
// Switching rooms preserves membership and notifies the previous occupants.
// ═════════════════════════════════════════════════════════════════════════
describe('room switching presence', () => {
    it('keeps A in room1 offline when A switches to room2', async () => {
        const [a, b] = await Promise.all([connect('pA'), connect('pB')]);

        // A creates AAAA, B joins
        const create1 = await joinRoom(a, { roomId: null, playerName: 'Alice', gameType: 'battle-line' });
        const room1Id = create1.room.id;
        // Drain A's join-related event
        const aGotJoin = waitFor(a, 'ROOM_UPDATED', 2000);
        await joinRoom(b, { roomId: room1Id, playerName: 'Bob', gameType: 'battle-line' });
        await aGotJoin;

        // Bob sees Alice go offline, while her host identity stays in room1.
        const bSeesAleave = waitFor(b, 'ROOM_UPDATED', 2000);

        const create2 = await joinRoom(a, { roomId: null, playerName: 'Alice', gameType: 'battle-line' });
        expect(create2.success).toBe(true);
        expect(create2.room.id).not.toBe(room1Id);

        const updatedRoom1 = await bSeesAleave;
        expect(updatedRoom1.id).toBe(room1Id);
        expect(updatedRoom1.players).toHaveLength(2);
        expect(updatedRoom1.players.find(player => player.playerId === 'pA')).toMatchObject({
            online: false, socketId: null, offlineSince: expect.any(Number),
        });
        expect(updatedRoom1.hostId).toBe('pA');

        const room1OnServer = roomManager.getRoom('battle-line', room1Id);
        expect(room1OnServer).toBeDefined();
        expect(room1OnServer.players.map(p => p.playerId)).toEqual(['pA', 'pB']);
    });
});

// ═════════════════════════════════════════════════════════════════════════
// E2E smoke — happy path: create, join, start, play one card, state syncs
// ═════════════════════════════════════════════════════════════════════════
describe('E2E happy path', () => {
    it('two clients can create, join, start a game and receive synced state', async () => {
        const [a, b] = await Promise.all([connect('pA'), connect('pB')]);

        const createResp = await joinRoom(a, { roomId: null, playerName: 'Alice', gameType: 'battle-line' });
        const roomId = createResp.room.id;
        await joinRoom(b, { roomId, playerName: 'Bob', gameType: 'battle-line' });
        await seatAll([a, b]);

        const [aStart, bStart] = await Promise.all([
            waitFor(a, 'GAME_STARTED', 3000),
            waitFor(b, 'GAME_STARTED', 3000),
            emitAck(a, 'START_GAME', {}),
        ]);

        // Identify the active player from either payload — turn is randomized
        expect(['pA', 'pB']).toContain(aStart.gameState.turn);
        expect(aStart.gameState.turn).toBe(bStart.gameState.turn);

        const activeId = aStart.gameState.turn;
        const activeClient = activeId === 'pA' ? a : b;
        const otherClient = activeId === 'pA' ? b : a;

        // Play card 0 onto flag 0
        const [updA, updB] = await Promise.all([
            waitFor(activeClient, 'GAME_STATE_UPDATED', 2000),
            waitFor(otherClient, 'GAME_STATE_UPDATED', 2000),
            (async () => activeClient.emit('GAME_ACTION', {
                type: 'PLAY_CARD',
                payload: { cardIndex: 0, flagIndex: 0 },
            }))(),
        ]);

        // Both clients receive an update for the same room
        expect(updA.roomId).toBe(roomId);
        expect(updB.roomId).toBe(roomId);
        // The flag now has exactly one card from the active player
        expect(updA.flags[0].cards[activeId].length).toBe(1);
        expect(updB.flags[0].cards[activeId].length).toBe(1);
        // And — locked in once more — opponent hand is redacted in each view
        const opponentId = activeId === 'pA' ? 'pB' : 'pA';
        expect(updA.players[opponentId].hand.every(c => c.hidden === true)).toBe(true);
        expect(updB.players[activeId === 'pA' ? 'pB' : 'pA']).toBeDefined();
    });
});

// ═════════════════════════════════════════════════════════════════════════
// C6 regression — Treasure Hunt target redaction at the wire
// ═════════════════════════════════════════════════════════════════════════
describe('C6: Treasure Hunt targetPos / setupTempSelection redaction at the wire', () => {
    it('sends a coded setup rejection and a public confirmation with no secret location', async () => {
        const [alice, bob, observer] = await Promise.all([
            connect('treasure-alice'), connect('treasure-bob'), connect('treasure-observer'),
        ]);
        const { room: created } = await joinRoom(alice, { roomId: null, playerName: 'Alice', gameType: 'treasure-hunt' });
        const roomId = created.id;
        await joinRoom(bob, { roomId, playerName: 'Bob', gameType: 'treasure-hunt' });
        await joinRoom(observer, { roomId, playerName: 'Observer', gameType: 'treasure-hunt' });
        await setMaxPlayers(alice, 2);
        await seatAll([alice, bob]);
        expect(await emitAck(alice, CLIENT_EVENTS.START_GAME, {})).toMatchObject({ success: true });

        const observedErrors = vi.fn();
        alice.on(SERVER_EVENTS.GAME_ERROR, observedErrors);
        const rejection = waitFor(alice, SERVER_EVENTS.GAME_ERROR);
        alice.emit(CLIENT_EVENTS.GAME_ACTION, { type: 'CONFIRM_SETUP_SELECTION', payload: {} });
        await rejection;
        expect(observedErrors).toHaveBeenCalledWith(expect.any(String), 'treasure_hunt_no_selection');
        alice.off(SERVER_EVENTS.GAME_ERROR, observedErrors);

        const preview = waitFor(observer, SERVER_EVENTS.GAME_STATE_UPDATED);
        alice.emit(CLIENT_EVENTS.GAME_ACTION, { type: 'SETUP_TARGET', payload: { r: 1, c: 1 } });
        await preview;
        const publicRecord = waitFor(observer, SERVER_EVENTS.NEW_CHAT_MESSAGE);
        const publicState = waitFor(observer, SERVER_EVENTS.GAME_STATE_UPDATED);
        alice.emit(CLIENT_EVENTS.GAME_ACTION, { type: 'CONFIRM_SETUP_SELECTION', payload: {} });

        const expected = { code: 'treasureHuntTreasureConfirmed', params: { name: 'Alice', target: 'Bob' } };
        expect((await publicRecord).message).toEqual(expected);
        const state = await publicState;
        expect(state.messageDescriptor).toEqual(expected);
        expect(state.players.find(player => player.name === 'Bob')).toMatchObject({ targetName: '?', targetPos: null });
    });

    it('GAME_STARTED for TH: setupTempSelection only contains the viewer\'s own key', async () => {
        const [a, b] = await Promise.all([connect('pA'), connect('pB')]);

        const createResp = await joinRoom(a, { roomId: null, playerName: 'Alice', gameType: 'treasure-hunt' });
        const roomId = createResp.room.id;

        const aRoomUpdated = waitFor(a, 'ROOM_UPDATED');
        await joinRoom(b, { roomId, playerName: 'Bob', gameType: 'treasure-hunt' });
        await aRoomUpdated;
        await setMaxPlayers(a, 2); // TH default is 3; bring it down to match our 2 clients
        await seatAll([a, b]);

        const aStarted = waitFor(a, 'GAME_STARTED', 3000);
        const bStarted = waitFor(b, 'GAME_STARTED', 3000);
        const startAck = await emitAck(a, 'START_GAME', {});
        expect(startAck.success).toBe(true);

        const aPayload = await aStarted;
        const bPayload = await bStarted;

        // setupTempSelection on the wire contains only the viewer's own key
        // (it's an empty object at init, but the redaction layer guarantees no other
        // playerId keys would leak).
        expect(aPayload.gameState.setupTempSelection).toEqual({});
        expect(bPayload.gameState.setupTempSelection).toEqual({});

        // Pre-configure (init): all targets are still null, so this is mostly a sanity
        // check that the structure is intact and per-player views are produced.
        for (const payload of [aPayload, bPayload]) {
            expect(Array.isArray(payload.gameState.players)).toBe(true);
            for (const p of payload.gameState.players) {
                // targetPos is null pre-setup; targetName is '?'
                expect(p.targetPos).toBeNull();
                expect(p.targetName).toBe('?');
            }
        }
    });
});

// ═════════════════════════════════════════════════════════════════════════
// C5 regression — Marrakech rugInventory redaction at the wire
// ═════════════════════════════════════════════════════════════════════════
describe('C5: Marrakech rugInventory redaction at the wire', () => {
    it('GAME_STARTED payload has no rugInventory on any player, and rugCountsRemaining is present', async () => {
        const [a, b] = await Promise.all([connect('pA'), connect('pB')]);

        const createResp = await joinRoom(a, { roomId: null, playerName: 'Alice', gameType: 'marrakech' });
        expect(createResp.success).toBe(true);
        const roomId = createResp.room.id;

        const aRoomUpdated = waitFor(a, 'ROOM_UPDATED');
        const joinResp = await joinRoom(b, { roomId, playerName: 'Bob', gameType: 'marrakech' });
        expect(joinResp.success).toBe(true);
        await aRoomUpdated;
        await setMaxPlayers(a, 2); // Marrakech default is 4; bring it down to match our 2 clients
        await seatAll([a, b]);

        const aStarted = waitFor(a, 'GAME_STARTED', 3000);
        const bStarted = waitFor(b, 'GAME_STARTED', 3000);
        const startAck = await emitAck(a, 'START_GAME', {});
        expect(startAck.success).toBe(true);

        const aPayload = await aStarted;
        const bPayload = await bStarted;

        for (const payload of [aPayload, bPayload]) {
            expect(Array.isArray(payload.gameState.players)).toBe(true);
            for (const p of payload.gameState.players) {
                // The whole point of C5: rugInventory must not be on the wire.
                expect(p.rugInventory).toBeUndefined();
                // Public counter must be present so the UI can render counts.
                expect(typeof p.rugCountsRemaining).toBe('object');
                expect(p.rugCountsRemaining).not.toBeNull();
                // Counter values sum to rugsRemaining - 1 (currentRugColor accounts for the +1)
                const counterSum = Object.values(p.rugCountsRemaining).reduce((s, v) => s + v, 0);
                expect(counterSum).toBe(p.rugsRemaining - 1);
                // Sanity: currentRugColor still on the wire (intentional public info)
                expect(typeof p.currentRugColor).toBe('string');
            }
        }
    });
});

// ═════════════════════════════════════════════════════════════════════════
// Room session resilience — refresh + late-disconnect
// ═════════════════════════════════════════════════════════════════════════
describe('Session resilience: refresh keeps player connected', () => {
    it('after disconnect+reconnect with REJOIN_ROOM, TAKE_SEAT still works', async () => {
        // socketA: initial connection — host creates a room and is in it.
        const a = await connect('pX');
        const createResp = await joinRoom(a, {
            roomId: null, playerName: 'X', gameType: 'battle-line'
        });
        expect(createResp.success).toBe(true);
        const roomId = createResp.room.id;

        // Simulate browser refresh: socketA dies, socketB takes over with same playerId.
        a.disconnect();
        liveClients.delete(a);

        const b = await connect('pX');
        const roomUpdated = waitFor(b, 'ROOM_UPDATED');
        const rejoined = await emitAck(b, 'REJOIN_ROOM', {
            roomId,
            gameId: 'battle-line',
        });
        expect(rejoined).toEqual({ success: true });
        await roomUpdated;

        // The whole point: an action from socketB must succeed (no 未连接到房间).
        const seatAck = await emitAck(b, 'TAKE_SEAT', { seatIndex: 0 });
        expect(seatAck.success).toBe(true);

        const room = roomManager.getRoom('battle-line', roomId);
        const player = room.players.find(p => p.playerId === 'pX');
        expect(player.online).toBe(true);
        expect(player.seated).toBe(true);
    });

    it('a late disconnect from a superseded socket does NOT flip the live player offline', async () => {
        // socketA: first connection, joins a room.
        const a = await connect('pY');
        const createResp = await joinRoom(a, {
            roomId: null, playerName: 'Y', gameType: 'battle-line'
        });
        expect(createResp.success).toBe(true);
        const roomId = createResp.room.id;

        // socketB: same playerId connects (auto-reconnect race scenario) BEFORE
        // socketA's disconnect arrives. Wait for the rejoin to be processed.
        const b = await connect('pY');
        b.emit('REJOIN_ROOM', { roomId, gameId: 'battle-line' });
        await waitFor(b, 'ROOM_UPDATED');

        // NOW socketA's disconnect lands (late). Under today's code this flips
        // the live player offline. Under the fix it must be a no-op.
        a.disconnect();
        liveClients.delete(a);

        // Allow event loop to drain the disconnect handler.
        await new Promise(r => setTimeout(r, 50));

        const room = roomManager.getRoom('battle-line', roomId);
        const player = room.players.find(p => p.playerId === 'pY');
        expect(player.online).toBe(true); // still online — guard kicked in
    });

    it('a second socket with the same playerId triggers SESSION_TAKEOVER on the first', async () => {
        // socketA: first connection joins a room.
        const a = await connect('pZ');
        const createResp = await joinRoom(a, {
            roomId: null, playerName: 'Z', gameType: 'battle-line'
        });
        expect(createResp.success).toBe(true);
        const roomId = createResp.room.id;

        // Listen for SESSION_TAKEOVER on socketA BEFORE socketB rejoins so
        // we don't miss the event.
        const takeoverOnA = waitFor(a, 'SESSION_TAKEOVER', 2000);

        // socketB: open a "second tab" — same playerId, NOT disconnecting A.
        const b = await connect('pZ');
        b.emit('REJOIN_ROOM', { roomId, gameId: 'battle-line' });

        // socketA must receive SESSION_TAKEOVER.
        await takeoverOnA;
    });

    it('a superseded socket cannot mutate the current player session', async () => {
        const a = await connect('stale-auth-player');
        const created = await joinRoom(a, {
            roomId: null, playerName: 'Original', gameType: 'battle-line',
        });
        const roomId = created.room.id;

        const b = await connect('stale-auth-player');
        b.emit('REJOIN_ROOM', { roomId, gameId: 'battle-line' });
        await waitFor(b, 'ROOM_UPDATED');

        a.emit('RENAME', 'Attacker');
        const staleSeat = await emitAck(a, 'TAKE_SEAT', { seatIndex: 0 });
        expect(staleSeat.success).toBe(false);

        let player = roomManager.getRoom('battle-line', roomId)
            .players.find(p => p.playerId === 'stale-auth-player');
        expect(player.name).toBe('Original');

        const renamed = waitFor(b, 'ROOM_UPDATED');
        b.emit('RENAME', 'Current');
        await renamed;

        player = roomManager.getRoom('battle-line', roomId)
            .players.find(p => p.playerId === 'stale-auth-player');
        expect(player.name).toBe('Current');
    });

    it('confirms chat length and retry delivery across a replacement socket', async () => {
        const host = await connect('chat-ack-player');
        const created = await joinRoom(host, { roomId: null, playerName: 'Host', gameType: 'battle-line' });
        const roomId = created.room.id;
        const observer = await connect('chat-ack-observer');
        await joinRoom(observer, { roomId, playerName: 'Observer', gameType: 'battle-line' });
        const messages = [];
        const record = message => messages.push(message);
        observer.on(SERVER_EVENTS.NEW_CHAT_MESSAGE, record);
        try {
            const payload = { text: '😀'.repeat(100), requestId: 'chat-ack-1' };
            const delivered = waitFor(observer, SERVER_EVENTS.NEW_CHAT_MESSAGE);
            expect(await emitAck(host, CLIENT_EVENTS.CHAT_MESSAGE, payload)).toEqual({ success: true });
            expect(await delivered).toMatchObject({ text: payload.text, senderId: 'chat-ack-player', sender: 'Host' });
            const rejected = await emitAck(host, CLIENT_EVENTS.CHAT_MESSAGE, { text: '中'.repeat(101), requestId: 'chat-ack-2' });
            expect(rejected).toMatchObject({ success: false, error: expect.stringContaining('100') });
            const replacement = await connect('chat-ack-player');
            await emitAck(replacement, CLIENT_EVENTS.REJOIN_ROOM, { roomId, gameId: 'battle-line' });
            expect(await emitAck(replacement, CLIENT_EVENTS.CHAT_MESSAGE, payload)).toEqual({ success: true });
            const marker = waitFor(observer, SERVER_EVENTS.NEW_CHAT_MESSAGE);
            await emitAck(replacement, CLIENT_EVENTS.CHAT_MESSAGE, { text: 'after retry', requestId: 'chat-ack-3' });
            await marker;
            expect(messages.map(message => message.text)).toEqual([payload.text, 'after retry']);
            expect(await emitAck(host, CLIENT_EVENTS.CHAT_MESSAGE, payload)).toMatchObject({ success: false });
        } finally { observer.off(SERVER_EVENTS.NEW_CHAT_MESSAGE, record); }
    });

    it('keeps the chat budget across session takeover', async () => {
        const a = await connect('shared-chat-player');
        const created = await joinRoom(a, {
            roomId: null, playerName: 'Shared', gameType: 'battle-line',
        });
        const roomId = created.room.id;

        const observer = await connect('independent-chat-player');
        const joined = await joinRoom(observer, {
            roomId, playerName: 'Observer', gameType: 'battle-line',
        });
        expect(joined.success).toBe(true);

        const tenMessages = waitForCount(observer, 'NEW_CHAT_MESSAGE', 10);
        for (let i = 0; i < 10; i++) {
            a.emit('CHAT_MESSAGE', `message-${i}`);
        }
        await tenMessages;

        const b = await connect('shared-chat-player');
        b.emit('REJOIN_ROOM', { roomId, gameId: 'battle-line' });
        await waitFor(b, 'ROOM_UPDATED');

        const blockedMessage = waitFor(observer, 'NEW_CHAT_MESSAGE', 150);
        b.emit('CHAT_MESSAGE', 'blocked-eleventh-message');
        await expect(blockedMessage).rejects.toThrow(/Timeout waiting for NEW_CHAT_MESSAGE/);

        const validMessage = waitFor(b, 'NEW_CHAT_MESSAGE');
        observer.emit('CHAT_MESSAGE', 'independent-player-message');
        expect(await validMessage).toMatchObject({
            sender: 'Observer',
            text: 'independent-player-message',
        });
    });

    it('the normal refresh path does NOT emit SESSION_TAKEOVER', async () => {
        const a = await connect('pW');
        const createResp = await joinRoom(a, {
            roomId: null, playerName: 'W', gameType: 'battle-line'
        });
        expect(createResp.success).toBe(true);
        const roomId = createResp.room.id;

        // Simulate refresh: socketA disconnects FIRST, then socketB connects.
        a.disconnect();
        liveClients.delete(a);
        // Let the server process the disconnect handler.
        await new Promise(r => setTimeout(r, 50));

        const b = await connect('pW');

        // Listen for SESSION_TAKEOVER on socketB; the bug would manifest as
        // ANY socket receiving this event during the refresh path. We expect
        // a timeout (no event) which we treat as the success case.
        let takeoverFired = false;
        b.once('SESSION_TAKEOVER', () => { takeoverFired = true; });

        b.emit('REJOIN_ROOM', { roomId, gameId: 'battle-line' });
        await waitFor(b, 'ROOM_UPDATED');
        // Brief drain — TAKEOVER, if emitted, would have arrived by now.
        await new Promise(r => setTimeout(r, 50));

        expect(takeoverFired).toBe(false);
    });
});

// ═════════════════════════════════════════════════════════════════════════
// Catan Phase 3 — full 3-player setup happy path
// ═════════════════════════════════════════════════════════════════════════
describe('Catan: untrusted resource and placement inputs', () => {
    it('rejects forged actions without mutation or broadcast, then accepts a legal action', async () => {
        const { ACTIONS, PHASES, ERRORS } = await import('../../../games/catan/shared/constants.js');
        const { allLandVertices } = await import('../../../games/catan/shared/hexGeometry.js');
        const { canPlaceSettlement } = await import('../../../games/catan/shared/placementRules.js');
        const clients = await Promise.all(['validation-a', 'validation-b', 'validation-c'].map(id => connect(id)));
        const created = await joinRoom(clients[0], { playerName: 'Alice', gameType: 'catan' });
        await setMaxPlayers(clients[0], 3);
        for (let i = 1; i < clients.length; i++) {
            await joinRoom(clients[i], { roomId: created.room.id, playerName: `Player ${i}`, gameType: 'catan' });
        }
        await seatAll(clients);
        const started = Promise.all(clients.map(client => waitFor(client, SERVER_EVENTS.GAME_STARTED)));
        await emitAck(clients[0], CLIENT_EVENTS.START_GAME, {});
        await started;
        const state = roomManager.getRoom('catan', created.room.id).gameState;
        const actor = clients[state.currentPlayerIndex];
        const player = state.players[state.currentPlayerIndex];
        const updates = [];
        const chats = [];
        const onUpdate = data => updates.push(data);
        const onChat = data => chats.push(data);
        actor.on(SERVER_EVENTS.GAME_STATE_UPDATED, onUpdate);
        actor.on(SERVER_EVENTS.NEW_CHAT_MESSAGE, onChat);
        const reject = async (type, payload, expected) => {
            const before = structuredClone(state);
            const rejected = waitFor(actor, SERVER_EVENTS.GAME_ERROR);
            actor.emit(CLIENT_EVENTS.GAME_ACTION, { type, payload });
            expect(await rejected).toBe(expected);
            expect(state).toEqual(before);
            expect(updates).toHaveLength(0);
            expect(chats).toHaveLength(0);
            expect(actor.connected).toBe(true);
        };
        try {
            await reject(ACTIONS.PLACE_SETTLEMENT, { q: 1000, r: 1000, vertex: 0 }, ERRORS.INVALID_SETTLEMENT_SPOT);
            await reject(ACTIONS.PLACE_SETTLEMENT, { q: 0, r: 0, vertex: 6 }, ERRORS.INVALID_SETTLEMENT_SPOT);
            state.phase = PHASES.MAIN_PHASE;
            await reject(ACTIONS.TRADE_WITH_BANK, { give: 'constructor', want: 'WOOD' }, ERRORS.INVALID_BANK_TRADE);
            state.phase = PHASES.WAIT_DISCARD;
            player.resources.WOOD = 8;
            state.bank.WOOD -= 8;
            state.pendingDiscards = { [player.id]: 4 };
            await reject(ACTIONS.DISCARD_CARDS, { discards: { constructor: 4 } }, ERRORS.INVALID_DISCARD);

            delete state.pendingDiscards;
            state.phase = PHASES.SETUP_ROUND_1;
            const spot = allLandVertices(state.map).find(v =>
                canPlaceSettlement(state, player.color, v.q, v.r, v.vertex, { ignoreRoadRule: true }));
            expect(spot).toBeDefined();
            const received = clients.map(client => waitFor(client, SERVER_EVENTS.GAME_STATE_UPDATED));
            actor.emit(CLIENT_EVENTS.GAME_ACTION, { type: ACTIONS.PLACE_SETTLEMENT, payload: spot });
            const views = await Promise.all(received);
            expect(updates).toHaveLength(1);
            expect(state.settlements).toHaveLength(1);
            expect(player.score).toBe(1);
            for (let i = 0; i < clients.length; i++) {
                const visiblePlayer = views[i].players[state.currentPlayerIndex];
                if (clients[i] === actor) expect(visiblePlayer.resources.WOOD).toBe(8);
                else {
                    expect(visiblePlayer.resources.WOOD).toBe(0);
                    expect(visiblePlayer.cardCount).toBe(8);
                }
            }
        } finally {
            actor.off(SERVER_EVENTS.GAME_STATE_UPDATED, onUpdate);
            actor.off(SERVER_EVENTS.NEW_CHAT_MESSAGE, onChat);
        }
    });
});

describe('Catan: rejected trade and incoming victory', () => {
    it('keeps an unaffordable accepted offer cancellable, then broadcasts turn-entry victory', async () => {
        const { ACTIONS, PHASES, ERRORS } = await import('../../../games/catan/shared/constants.js');
        const clients = await Promise.all(['transition-a', 'transition-b', 'transition-c'].map(id => connect(id)));
        const created = await joinRoom(clients[0], { playerName: 'Alice', gameType: 'catan' });
        await setMaxPlayers(clients[0], 3);
        for (let i = 1; i < 3; i++) {
            await joinRoom(clients[i], { roomId: created.room.id, playerName: `Player ${i}`, gameType: 'catan' });
        }
        await seatAll(clients);
        const started = Promise.all(clients.map(client => waitFor(client, SERVER_EVENTS.GAME_STARTED)));
        await emitAck(clients[0], CLIENT_EVENTS.START_GAME, {});
        await started;
        const state = roomManager.getRoom('catan', created.room.id).gameState;
        state.currentPlayerIndex = 0;
        state.phase = PHASES.MAIN_PHASE;
        state.turnFlags.hasRolled = true;
        state.players[0].resources.WOOD = 1;
        state.players[0].resources.BRICK = 1;
        state.players[1].resources.ORE = 1;
        state.settlements = [{ q: 0, r: 0, vertex: 0, color: state.players[0].color }];
        const send = async (client, type, payload) => {
            const changed = Promise.all(clients.map(viewer => waitFor(viewer, SERVER_EVENTS.GAME_STATE_UPDATED)));
            client.emit(CLIENT_EVENTS.GAME_ACTION, { type, payload });
            return (await changed)[0];
        };
        await send(clients[0], ACTIONS.PROPOSE_TRADE, { give: { WOOD: 1 }, want: { ORE: 1 } });
        await send(clients[1], ACTIONS.RESPOND_TRADE, { response: 'accept' });
        const accepted = await send(clients[0], ACTIONS.BUILD_ROAD, { q: 0, r: 0, edge: 0 });
        const before = structuredClone(state);
        const rejected = waitFor(clients[0], SERVER_EVENTS.GAME_ERROR);
        clients[0].emit(CLIENT_EVENTS.GAME_ACTION, { type: ACTIONS.CONFIRM_TRADE, payload: { partnerId: state.players[1].id } });
        expect(await rejected).toBe(ERRORS.INSUFFICIENT_RESOURCES);
        expect(state).toEqual(before);
        expect(state.pendingTrade).toEqual(accepted.pendingTrade);
        expect((await send(clients[0], ACTIONS.CANCEL_TRADE)).pendingTrade).toBeUndefined();

        state.players[1].score = 10;
        const views = clients.map(client => waitFor(client, SERVER_EVENTS.GAME_STATE_UPDATED));
        clients[0].emit(CLIENT_EVENTS.GAME_ACTION, { type: ACTIONS.END_TURN });
        for (const view of await Promise.all(views)) {
            expect(view.phase).toBe(PHASES.END_GAME);
            expect(view.winnerId).toBe(state.players[1].id);
            expect(view.endGameStats).toBeTruthy();
            expect(view.turnDeadline).toBeNull();
        }
    });
});

describe('Catan: immediate off-turn and shared victory broadcast', () => {
    it.each([false, true])('broadcasts all winners to players and spectator (co-win %s)', async coWin => {
        const { scenarios } = await import('../../../games/catan/frontend/devScenarios.js');
        const clients = await Promise.all(['victory-a', 'victory-b', 'victory-c', 'victory-viewer'].map(id => connect(id)));
        const created = await joinRoom(clients[0], { playerName: 'Alice', gameType: 'catan' });
        await setMaxPlayers(clients[0], 3);
        for (let i = 1; i < 4; i++) {
            await joinRoom(clients[i], { roomId: created.room.id, playerName: `Player ${i}`, gameType: 'catan' });
        }
        await seatAll(clients.slice(0, 3));
        const started = Promise.all(clients.map(client => waitFor(client, SERVER_EVENTS.GAME_STARTED)));
        await emitAck(clients[0], CLIENT_EVENTS.START_GAME, {});
        await started;
        const room = roomManager.getRoom('catan', created.room.id);
        const ids = room.gameState.players.map(player => player.id);
        room.gameState = scenarios.find(sc => sc.id === (coWin ? 'simultaneous-victory' : 'turn-entry-victory')).seed.state({ ids });
        const state = room.gameState;
        const chats = [];
        const onChat = message => chats.push(message);
        clients[3].on(SERVER_EVENTS.NEW_CHAT_MESSAGE, onChat);
        try {
            const views = clients.map(client => waitFor(client, SERVER_EVENTS.GAME_STATE_UPDATED));
            clients[0].emit(CLIENT_EVENTS.GAME_ACTION, { type: 'BUILD_SETTLEMENT', payload: { q: 0, r: 0, vertex: 2 } });
            for (const view of await Promise.all(views)) {
                expect(view.phase).toBe('END_GAME');
                expect(view.currentPlayerIndex).toBe(0);
                expect(view.winnerIds).toEqual(coWin ? [ids[0], ids[1]] : [ids[1]]);
                expect(view.winnerId).toBe(coWin ? null : ids[1]);
                expect(view.isDraw).not.toBe(true);
                expect(view.endGameStats.vpBreakdown[ids[1]].total).toBe(10);
                expect(view.turnDeadline).toBeNull();
            }
            await waitForRecord(chats, message => message.text?.includes(coWin ? '共同获胜' : '赢得游戏'));
            expect(chats.filter(message => message.text?.includes(coWin ? '共同获胜' : '赢得游戏'))).toHaveLength(1);
        } finally {
            clients[3].off(SERVER_EVENTS.NEW_CHAT_MESSAGE, onChat);
        }
    });
});

describe('Catan: 3-player setup happy path', () => {
    it('walks 3 players through setup and lands in TURN_START with chat per action', async () => {
        const { allLandVertices, allLandEdges } = await import(
            '../../../games/catan/shared/hexGeometry.js'
        );
        const { canPlaceSettlement, canPlaceSetupRoad } = await import(
            '../../../games/catan/shared/placementRules.js'
        );

        const [a, b, c] = await Promise.all([
            connect('pA'), connect('pB'), connect('pC'),
        ]);

        // 1. Host creates the room, others join. Catan default max is 4 — bring to 3.
        const create = await joinRoom(a, { roomId: null, playerName: 'Alice', gameType: 'catan' });
        expect(create.success).toBe(true);
        const roomId = create.room.id;
        await setMaxPlayers(a, 3);

        await joinRoom(b, { roomId, playerName: 'Bob', gameType: 'catan' });
        await joinRoom(c, { roomId, playerName: 'Carol', gameType: 'catan' });

        // 2. All seat in; host starts the game.
        await seatAll([a, b, c]);
        const aStarted = waitFor(a, 'GAME_STARTED', 3000);
        await emitAck(a, 'START_GAME', {});
        const { gameState: gs0 } = await aStarted;
        const startPlayerIndex = gs0.startPlayerIndex;
        expect(typeof startPlayerIndex).toBe('number');
        expect(startPlayerIndex).toBeGreaterThanOrEqual(0);
        expect(startPlayerIndex).toBeLessThan(3);

        // 3. Build snake order: round 1 forward, round 2 reverse.
        const clientsBySeat = [a, b, c];
        const N = 3;
        const order = [];
        for (let i = 0; i < N; i++) order.push((startPlayerIndex + i) % N);            // round 1
        for (let i = 0; i < N; i++) order.push(((startPlayerIndex - 1 - i) + 2 * N) % N); // round 2

        // 4. Capture all NEW_CHAT_MESSAGE events on client a.
        const chats = [];
        a.on('NEW_CHAT_MESSAGE', (m) => chats.push(m));
        let liveState = gs0;

        // 5. For each seat in the snake order, find a legal vertex + edge and emit.
        // We wait on client a's GAME_STATE_UPDATED (rather than the moving client's)
        // so liveState is freshly assigned from the resolved promise — no listener race.
        for (const seatIdx of order) {
            const client = clientsBySeat[seatIdx];
            const color = liveState.players[seatIdx].color;

            const vertex = allLandVertices(liveState.map).find(v =>
                canPlaceSettlement(liveState, color, v.q, v.r, v.vertex, { ignoreRoadRule: true })
            );
            expect(vertex, `no legal vertex for seat ${seatIdx}`).toBeDefined();

            const settled = waitFor(a, 'GAME_STATE_UPDATED', 3000);
            client.emit('GAME_ACTION', {
                type: 'PLACE_SETTLEMENT',
                payload: { q: vertex.q, r: vertex.r, vertex: vertex.vertex },
            });
            liveState = await settled;

            const edge = allLandEdges(liveState.map).find(e =>
                canPlaceSetupRoad(liveState, color, e.q, e.r, e.edge, liveState.pendingSetupRoad)
            );
            expect(edge, `no legal edge for seat ${seatIdx}`).toBeDefined();

            const roaded = waitFor(a, 'GAME_STATE_UPDATED', 3000);
            client.emit('GAME_ACTION', {
                type: 'PLACE_ROAD',
                payload: { q: edge.q, r: edge.r, edge: edge.edge },
            });
            liveState = await roaded;
        }

        // 6. Final state assertions.
        expect(liveState.phase).toBe('TURN_START');
        expect(liveState.currentPlayerIndex).toBe(startPlayerIndex);
        expect(liveState.pendingSetupRoad).toBeNull();

        // 7. Chat-message shape — 6 settlements + 6 roads = ≥12, plus the
        //    "开局摆放完成" transition message → ≥13.
        const systemChats = chats.filter(m => m.isSystem);
        expect(systemChats.length).toBeGreaterThanOrEqual(13);
        const last = systemChats[systemChats.length - 1];
        expect(last.text).toContain('开局摆放完成');
        const starterName = liveState.players[startPlayerIndex].name;
        expect(last.text).toContain(starterName);
    });
});

// ═════════════════════════════════════════════════════════════════════════
// Membership may span rooms; actions use only the current room session.
// ═════════════════════════════════════════════════════════════════════════
describe('retained room membership', () => {
    it('switches across games with the same room ID without losing the old seat or presence timestamp', async () => {
        const a = await connect('cross-game-alice');
        const first = await joinRoom(a, { playerName: 'Alice', gameType: 'battle-line' });
        await emitAck(a, 'TAKE_SEAT', { seatIndex: 0 });
        const old = roomManager.getRoom('battle-line', first.room.id);
        const next = roomManager.createRoom('cross-game-charlie', null, 'Charlie', 'catan', first.room.id);

        const joined = await joinRoom(a, { roomId: next.id, playerName: 'Alice', gameType: 'catan' });
        expect(joined.success).toBe(true);
        expect(old.hostId).toBe('cross-game-alice');
        expect(old.players[0]).toMatchObject({
            online: false, seated: true, seatIndex: 0, socketId: null,
        });
        expect(next.players.find(player => player.playerId === 'cross-game-alice').online).toBe(true);

        old.players[0].offlineSince = 123;
        await joinRoom(a, { playerName: 'Alice', gameType: 'catan' });
        expect(old.players[0].offlineSince).toBe(123);
    });

    it('does not deliver old-room state or errors to the player after switching away', async () => {
        const [a, b] = await Promise.all([connect('inactive-alice'), connect('inactive-bob')]);
        const first = await joinRoom(a, { playerName: 'Alice', gameType: 'battle-line' });
        await joinRoom(b, { roomId: first.room.id, playerName: 'Bob', gameType: 'battle-line' });
        const next = await joinRoom(a, { playerName: 'Alice', gameType: 'battle-line' });
        const received = [];
        const onUpdate = value => received.push(value);
        const onError = value => received.push(value);
        a.on('ROOM_UPDATED', onUpdate);
        a.on('GAME_ERROR', onError);
        try {
            const bobUpdate = waitFor(b, 'ROOM_UPDATED');
            await emitAck(b, 'TAKE_SEAT', { seatIndex: 0 });
            await bobUpdate;
            await new Promise(resolve => setTimeout(resolve, 50));
            expect(received).toEqual([]);
            const rejoined = await emitAck(a, 'REJOIN_ROOM', {
                roomId: first.room.id, gameId: 'battle-line',
            });
            expect(rejoined.success).toBe(true);
            expect(roomManager.getRoom('battle-line', next.room.id).players[0].online).toBe(false);
            expect(roomManager.getRoom('battle-line', first.room.id).players[0]).toMatchObject({
                playerId: 'inactive-alice', online: true, socketId: a.id,
            });
        } finally {
            a.off('ROOM_UPDATED', onUpdate);
            a.off('GAME_ERROR', onError);
        }
    });

    it('JOIN_OR_CREATE_ROOM retains all same-type rooms and routes actions to the current room', async () => {
        const a = await connect('multi-lobby-alice');

        const r1 = (await joinRoom(a, { playerName: 'Alice', gameType: 'battle-line' })).room;
        const r2 = (await joinRoom(a, { playerName: 'Alice', gameType: 'battle-line' })).room;

        const resp = await joinRoom(a, { roomId: null, playerName: 'Alice', gameType: 'battle-line' });
        expect(resp.success).toBe(true);
        const newRoomId = resp.room.id;

        const remaining = roomManager.findRoomsByPlayerId('multi-lobby-alice').filter(r => r.gameType === 'battle-line');
        expect(remaining.map(room => room.id).sort()).toEqual([r1.id, r2.id, newRoomId].sort());
        const seated = await emitAck(a, 'TAKE_SEAT', { seatIndex: 0 });
        expect(seated.success).toBe(true);
        for (const old of [r1, r2]) {
            expect(roomManager.getRoom('battle-line', old.id).players[0]).toMatchObject({
                seated: false, online: false, socketId: null,
            });
        }
        expect(roomManager.getRoom('battle-line', newRoomId).players[0].seated).toBe(true);
    });

    it('REJOIN_ROOM retains membership in both same-type rooms', async () => {
        const a = await connect('pB');

        // Create the real room pB will rejoin
        const createResp = await joinRoom(a, { roomId: null, playerName: 'Bob', gameType: 'battle-line' });
        expect(createResp.success).toBe(true);
        const targetRoomId = createResp.room.id;

        // Inject a second stale battle-line room with pB already in it
        const stale = roomManager.createRoom('pOther', null, 'Other', 'battle-line');
        stale.players.push({
            playerId: 'pB', socketId: null, name: 'Bob', isHost: false,
            online: false, offlineSince: null, seated: false, seatIndex: null
        });
        expect(roomManager.findRoomsByPlayerId('pB').filter(r => r.gameType === 'battle-line')).toHaveLength(2);

        // Simulate refresh: disconnect, reconnect, rejoin
        a.disconnect();
        liveClients.delete(a);
        await new Promise(r => setTimeout(r, 50));

        const b = await connect('pB');
        b.emit('REJOIN_ROOM', { roomId: targetRoomId, gameId: 'battle-line' });
        await waitFor(b, 'ROOM_UPDATED');

        // User exercise: update only these final assertions for retained membership.
        const remaining = roomManager.findRoomsByPlayerId('pB').filter(r => r.gameType === 'battle-line');
        expect(remaining).toHaveLength(2);
        expect(remaining).toContainEqual(expect.objectContaining({ id: targetRoomId }));
        expect(remaining).toContainEqual(expect.objectContaining({ id: stale.id }));
    });

    // A failed join/rejoin must preserve the current room and subscription.

    it('failed JOIN keeps the socket subscribed to its current room', async () => {
        const [a, b] = await Promise.all([
            connect('pFailedJoin'),
            connect('pFailedJoinPeer'),
        ]);
        const created = await joinRoom(a, {
            roomId: null, playerName: 'Alice', gameType: 'battle-line',
        });
        const roomA = created.room.id;
        await joinRoom(b, {
            roomId: roomA, playerName: 'Bob', gameType: 'battle-line',
        });

        const roomX = roomManager.createRoom(
            'pOtherJoin', null, 'Other', 'battle-line'
        );
        roomX.status = 'playing';

        const rejected = await joinRoom(a, {
            roomId: roomX.id, playerName: 'Alice', gameType: 'battle-line',
        });
        expect(rejected.success).toBe(false);
        expect(roomManager.findRoomsByPlayerId('pFailedJoin')
            .map(room => room.id)).toContain(roomA);

        const received = waitFor(a, 'NEW_CHAT_MESSAGE', 1_000);
        b.emit('CHAT_MESSAGE', 'still subscribed');
        await expect(received).resolves.toMatchObject({
            sender: 'Bob',
            text: 'still subscribed',
        });
    });

    it('failed REJOIN keeps the socket subscribed to its current room', async () => {
        const [a, b] = await Promise.all([
            connect('pFailedRejoin'),
            connect('pFailedRejoinPeer'),
        ]);
        const created = await joinRoom(a, {
            roomId: null, playerName: 'Alice', gameType: 'battle-line',
        });
        const roomA = created.room.id;
        await joinRoom(b, {
            roomId: roomA, playerName: 'Bob', gameType: 'battle-line',
        });

        const failedEvent = waitFor(a, 'REJOIN_FAILED');
        const rejected = await emitAck(a, 'REJOIN_ROOM', {
            roomId: 'ZZZZ',
            gameId: 'battle-line',
        });
        expect(rejected).toEqual({
            success: false,
            code: 'room_or_member_not_found',
            error: '❌ 房间不存在或您不在该房间中',
        });
        await failedEvent;
        expect(roomManager.findRoomsByPlayerId('pFailedRejoin')
            .map(room => room.id)).toContain(roomA);

        const received = waitFor(a, 'NEW_CHAT_MESSAGE', 1_000);
        b.emit('CHAT_MESSAGE', 'still subscribed');
        await expect(received).resolves.toMatchObject({
            sender: 'Bob',
            text: 'still subscribed',
        });
    });
});

// ═════════════════════════════════════════════════════════════════════════
// Player reactions — generic, sanitized, throttled, ephemeral broadcast
// ═════════════════════════════════════════════════════════════════════════
describe('SEND_REACTION relays a sanitized reaction and throttles spam', () => {
    async function startedRoom(idA, idB) {
        const [a, b] = await Promise.all([connect(idA), connect(idB)]);
        const createResp = await joinRoom(a, { roomId: null, playerName: 'Alice', gameType: 'battle-line' });
        const roomId = createResp.room.id;
        await joinRoom(b, { roomId, playerName: 'Bob', gameType: 'battle-line' });
        await seatAll([a, b]);
        await Promise.all([
            waitFor(a, 'GAME_STARTED', 3000),
            waitFor(b, 'GAME_STARTED', 3000),
            emitAck(a, 'START_GAME', {}),
        ]);
        return { a, b, roomId };
    }

    const noCtrl = (s) => [...s].every(ch => ch.charCodeAt(0) >= 32 && ch.charCodeAt(0) !== 127);

    it('relays a reaction to the room tagged with the sender id', async () => {
        const { a, b } = await startedRoom('pRx1', 'pRx2');
        const got = waitFor(b, 'PLAYER_REACTION', 2000);
        a.emit('SEND_REACTION', { key: 'taunt-3' });
        const payload = await got;
        expect(payload).toMatchObject({ playerId: 'pRx1', key: 'taunt-3' });
        expect(typeof payload.at).toBe('number');
    });

    it('strips control characters and caps key length', async () => {
        const { a, b } = await startedRoom('pRx3', 'pRx4');
        const got = waitFor(a, 'PLAYER_REACTION', 2000);
        // bell control char + an over-long tail
        b.emit('SEND_REACTION', { key: `taunt-${String.fromCharCode(7)}${'x'.repeat(40)}` });
        const payload = await got;
        expect(payload.key.length).toBeLessThanOrEqual(24);
        expect(noCtrl(payload.key)).toBe(true);
    });

    it('drops a second reaction from the same player within the cooldown', async () => {
        const { a, b } = await startedRoom('pRx5', 'pRx6');
        const first = waitFor(b, 'PLAYER_REACTION', 2000);
        a.emit('SEND_REACTION', { key: 'taunt-1' });
        await first;
        a.emit('SEND_REACTION', { key: 'taunt-2' });   // immediate — must be throttled
        await expect(waitFor(b, 'PLAYER_REACTION', 400)).rejects.toThrow(/Timeout/);
    });

    it('ignores an empty/whitespace key', async () => {
        const { a, b } = await startedRoom('pRx7', 'pRx8');
        a.emit('SEND_REACTION', { key: '   ' });
        await expect(waitFor(b, 'PLAYER_REACTION', 400)).rejects.toThrow(/Timeout/);
    });
});
