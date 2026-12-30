// RoomPersistence — 房间快照的存取/恢复语义。
// 用假的 roomManager（{ rooms: Map, gameRegistry }）+ 临时目录里的快照文件，
// 不触碰真实的 platform/server/data/。

import { describe, it, expect, beforeEach, afterEach, vi } from 'vitest';
import fs from 'fs';
import os from 'os';
import path from 'path';
import { RoomPersistence } from './RoomPersistence.js';
import logger from '../utils/logger.js';

let tmpDir;
let snapshotPath;
let persistenceLogs;

function capturePersistenceLogs() {
    const records = [];
    const spies = ['info', 'warn', 'error'].map(level =>
        vi.spyOn(logger, level).mockImplementation(fields => records.push({ level, ...fields })));
    return { records, restore: () => spies.forEach(spy => spy.mockRestore()) };
}

const fakeManager = () => ({
    rooms: new Map(),
    gameRegistry: [{ id: 'battle-line' }, { id: 'catan' }],
});

const makeRoom = (over = {}) => ({
    id: 'AAAA',
    gameType: 'battle-line',
    hostId: 'p1',
    status: 'playing',
    settings: { maxPlayers: 2, mode: 'CLASSIC' },
    players: [
        { playerId: 'p1', socketId: 's1', name: 'Alice', isHost: true, online: true, offlineSince: null, seated: true, seatIndex: 0 },
        { playerId: 'p2', socketId: 's2', name: 'Bob', isHost: false, online: true, offlineSince: null, seated: true, seatIndex: 1 },
    ],
    gameState: { phase: 'MAIN', secretDeck: ['A', 'B'], turn: 'p1' },
    ...over,
});

beforeEach(() => {
    persistenceLogs = capturePersistenceLogs();
    tmpDir = fs.mkdtempSync(path.join(os.tmpdir(), 'room-persist-'));
    snapshotPath = path.join(tmpDir, 'rooms.snapshot.json');
});

afterEach(() => {
    vi.useRealTimers();
    persistenceLogs.restore();
    fs.rmSync(tmpDir, { recursive: true, force: true });
});

describe('RoomPersistence — save/load round-trip', () => {
    it.each([
        ['battle_line', 'battle-line'],
        ['treasure_hunt', 'treasure-hunt'],
    ])('loads a %s snapshot under %s without changing game state', (legacy, canonical) => {
        const oldRoom = makeRoom({ gameType: legacy });
        fs.writeFileSync(snapshotPath, JSON.stringify({ version: 1, rooms: [oldRoom] }), 'utf8');
        const manager = { rooms: new Map(), gameRegistry: [{ id: canonical }] };
        const persistence = new RoomPersistence({ filePath: snapshotPath });
        persistence.attach(manager);
        expect(persistence.load()).toBe(1);
        const restored = manager.rooms.get(`${canonical}:AAAA`);
        expect(restored.gameType).toBe(canonical);
        expect(restored.gameState).toEqual(oldRoom.gameState);
        expect(manager.rooms.has(`${legacy}:AAAA`)).toBe(false);
    });

    it('restores rooms (incl. gameState) and marks every player offline', async () => {
        const m1 = fakeManager();
        m1.rooms.set('battle-line:AAAA', makeRoom());
        const p1 = new RoomPersistence({ filePath: snapshotPath });
        p1.attach(m1);
        await p1.saveNow();

        const m2 = fakeManager();
        const p2 = new RoomPersistence({ filePath: snapshotPath });
        p2.attach(m2);
        const restored = p2.load();

        expect(restored).toBe(1);
        expect(persistenceLogs.records).toContainEqual(expect.objectContaining({
            event: 'persistence.loaded', result: 'restored', roomCount: 1,
            roomsByGame: { 'battle-line': 1 }, invalidRooms: 0,
        }));
        const room = m2.rooms.get('battle-line:AAAA');
        expect(room.status).toBe('playing');
        expect(room.gameState).toEqual({ phase: 'MAIN', secretDeck: ['A', 'B'], turn: 'p1' });
        // 旧进程的 socket 全部失效 → 全员离线、socketId 清空、offlineSince 计时开始
        for (const p of room.players) {
            expect(p.online).toBe(false);
            expect(p.socketId).toBeNull();
            expect(typeof p.offlineSince).toBe('number');
        }
    });

    it('preserves historical timestamps (createdAt/firstJoinedAt/lastJoinedAt) across restart', async () => {
        const m1 = fakeManager();
        const room = makeRoom({
            createdAt: 1000,
            players: [
                { playerId: 'p1', socketId: 's1', name: 'Alice', isHost: true, online: true,
                  offlineSince: null, firstJoinedAt: 1000, lastJoinedAt: 2000, seated: true, seatIndex: 0 },
            ],
        });
        m1.rooms.set('battle-line:AAAA', room);
        const p1 = new RoomPersistence({ filePath: snapshotPath });
        p1.attach(m1);
        await p1.saveNow();

        const m2 = fakeManager();
        const p2 = new RoomPersistence({ filePath: snapshotPath });
        p2.attach(m2);
        p2.load();

        const restored = m2.rooms.get('battle-line:AAAA');
        // createdAt / firstJoinedAt / lastJoinedAt 是历史事实，重启原样保留
        expect(restored.createdAt).toBe(1000);
        expect(restored.players[0].firstJoinedAt).toBe(1000);
        expect(restored.players[0].lastJoinedAt).toBe(2000);
        // 只有 offlineSince 被重置为 now（既有语义）
        expect(restored.players[0].offlineSince).toBeGreaterThan(2000);
    });

    it('backfills missing timestamps for pre-timestamp snapshots (no version bump needed)', async () => {
        // 旧版快照：房间/玩家没有任何时间戳字段
        const legacy = makeRoom();
        delete legacy.createdAt;
        for (const p of legacy.players) { delete p.firstJoinedAt; delete p.lastJoinedAt; }
        fs.writeFileSync(snapshotPath, JSON.stringify({ version: 1, rooms: [legacy] }), 'utf8');

        const m = fakeManager();
        const p = new RoomPersistence({ filePath: snapshotPath });
        p.attach(m);
        const before = Date.now();
        expect(p.load()).toBe(1);

        const room = m.rooms.get('battle-line:AAAA');
        expect(typeof room.createdAt).toBe('number');
        expect(room.createdAt).toBeGreaterThanOrEqual(before);
        for (const pl of room.players) {
            expect(typeof pl.firstJoinedAt).toBe('number');
            expect(typeof pl.lastJoinedAt).toBe('number');
        }
    });

    it('a destroyed room disappears from the next snapshot (file mirrors memory)', async () => {
        const m = fakeManager();
        m.rooms.set('battle-line:AAAA', makeRoom());
        m.rooms.set('catan:BBBB', makeRoom({ id: 'BBBB', gameType: 'catan' }));
        const p = new RoomPersistence({ filePath: snapshotPath });
        p.attach(m);
        await p.saveNow();

        m.rooms.delete('battle-line:AAAA');   // 房间销毁
        await p.saveNow();

        const m2 = fakeManager();
        const p2 = new RoomPersistence({ filePath: snapshotPath });
        p2.attach(m2);
        expect(p2.load()).toBe(1);
        expect(m2.rooms.has('battle-line:AAAA')).toBe(false);
        expect(m2.rooms.has('catan:BBBB')).toBe(true);
    });

    it('never writes dev scenario rooms to the snapshot', async () => {
        const m = fakeManager();
        m.rooms.set('catan:AAAA', makeRoom({ id: 'AAAA', gameType: 'catan', devScenario: true }));
        m.rooms.set('catan:BBBB', makeRoom({ id: 'BBBB', gameType: 'catan' }));
        const p = new RoomPersistence({ filePath: snapshotPath });
        p.attach(m);
        await p.saveNow();

        const m2 = fakeManager();
        const p2 = new RoomPersistence({ filePath: snapshotPath });
        p2.attach(m2);
        expect(p2.load()).toBe(1);
        expect(m2.rooms.has('catan:AAAA')).toBe(false);
    });
});

describe('RoomPersistence — degraded loads never throw', () => {
    it('no snapshot file → 0 restored', () => {
        const p = new RoomPersistence({ filePath: snapshotPath });
        p.attach(fakeManager());
        expect(p.load()).toBe(0);
        expect(persistenceLogs.records).toContainEqual(expect.objectContaining({
            event: 'persistence.loaded', result: 'missing', roomCount: 0,
        }));
    });

    it('snapshot read failure stays failed until the first successful save recovers it', async () => {
        fs.mkdirSync(snapshotPath);
        const p = new RoomPersistence({ filePath: snapshotPath });
        p.attach(fakeManager());
        expect(p.load()).toBe(0);
        expect(p.status).toBe('failed');
        expect(persistenceLogs.records).toContainEqual(expect.objectContaining({
            level: 'error', event: 'persistence.loaded', result: 'failed',
            reason: 'read_error', roomCount: 0, err: expect.any(Error),
        }));
        const { err } = persistenceLogs.records.find(record =>
            record.event === 'persistence.loaded' && record.result === 'failed');
        expect(err.message).not.toContain(snapshotPath);
        expect(err.stack).not.toContain(snapshotPath);
        expect(err.path).toBeUndefined();

        fs.rmdirSync(snapshotPath);
        await p.saveNow();
        await p.saveNow();
        expect(p.status).toBe('healthy');
        expect(persistenceLogs.records.filter(record =>
            record.event === 'persistence.recovered')).toHaveLength(1);
    });

    it('corrupt JSON → 0 restored, no throw', () => {
        fs.writeFileSync(snapshotPath, '{ not valid json !!!', 'utf8');
        const p = new RoomPersistence({ filePath: snapshotPath });
        p.attach(fakeManager());
        expect(p.load()).toBe(0);
        expect(persistenceLogs.records).toContainEqual(expect.objectContaining({
            level: 'warn', event: 'persistence.loaded', result: 'rejected',
            reason: 'invalid_json', roomCount: 0, err: expect.any(Error),
        }));
    });

    it('version mismatch → snapshot ignored entirely', () => {
        fs.writeFileSync(snapshotPath, JSON.stringify({ version: 999, rooms: [makeRoom()] }), 'utf8');
        const p = new RoomPersistence({ filePath: snapshotPath });
        p.attach(fakeManager());
        expect(p.load()).toBe(0);
        expect(persistenceLogs.records).toContainEqual(expect.objectContaining({
            level: 'warn', event: 'persistence.loaded', result: 'rejected',
            reason: 'unsupported_snapshot', expectedVersion: 1, roomCount: 0,
        }));
    });

    it('rooms with unknown gameType are skipped, known ones still restore', async () => {
        const m1 = fakeManager();
        m1.rooms.set('battle-line:AAAA', makeRoom());
        m1.rooms.set('ghost_game:CCCC', makeRoom({ id: 'CCCC', gameType: 'ghost_game' }));
        m1.rooms.set('unsafe:room', makeRoom({ id: 'bad\nroom', gameType: 'bad\ngame' }));
        const p1 = new RoomPersistence({ filePath: snapshotPath });
        p1.attach(m1);
        await p1.saveNow();

        const m2 = fakeManager();   // registry 不含 ghost_game
        const p2 = new RoomPersistence({ filePath: snapshotPath });
        p2.attach(m2);
        expect(p2.load()).toBe(1);
        expect(m2.rooms.has('ghost_game:CCCC')).toBe(false);
        expect(persistenceLogs.records).toContainEqual(expect.objectContaining({
            level: 'warn', event: 'persistence.room_skipped', result: 'rejected',
            gameType: 'ghost_game', roomId: 'CCCC', reason: 'unknown_game_type',
        }));
        expect(persistenceLogs.records).toContainEqual(expect.objectContaining({
            event: 'persistence.loaded', result: 'restored', roomCount: 1, invalidRooms: 1,
        }));
        expect(JSON.stringify(persistenceLogs.records)).not.toContain('bad\\nroom');
        expect(JSON.stringify(persistenceLogs.records)).not.toContain('bad\\ngame');
    });

    it('restores at most 50 rooms for each game', () => {
        const rooms = Array.from({ length: 51 }, (_, i) => makeRoom({
            id: String(i).padStart(4, '0'),
        }));
        fs.writeFileSync(snapshotPath, JSON.stringify({ version: 1, rooms }), 'utf8');

        const manager = fakeManager();
        const persistence = new RoomPersistence({ filePath: snapshotPath });
        persistence.attach(manager);

        expect(persistence.load()).toBe(50);
        expect(manager.rooms).toHaveLength(50);
        expect(manager.rooms.has('battle-line:0050')).toBe(false);
        expect(persistenceLogs.records).toContainEqual(expect.objectContaining({
            event: 'persistence.room_skipped', result: 'rejected',
            gameType: 'battle-line', roomId: '0050', reason: 'room_capacity',
            current: 50, limit: 50,
        }));
    });

    it('counts rooms already in memory against the restore limit', () => {
        const manager = fakeManager();
        for (let i = 0; i < 50; i++) {
            const room = makeRoom({ id: String(i).padStart(4, '0') });
            manager.rooms.set(`battle-line:${room.id}`, room);
        }
        fs.writeFileSync(
            snapshotPath,
            JSON.stringify({ version: 1, rooms: [makeRoom({ id: 'OVER' })] }),
            'utf8',
        );
        const persistence = new RoomPersistence({ filePath: snapshotPath });
        persistence.attach(manager);

        expect(persistence.load()).toBe(0);
        expect(manager.rooms).toHaveLength(50);
        expect(manager.rooms.has('battle-line:OVER')).toBe(false);
    });

    it('skips a restored room instead of truncating its 21 members', () => {
        const players = Array.from({ length: 21 }, (_, i) => ({
            playerId: `p${i}`,
            socketId: `s${i}`,
            name: `Player ${i}`,
            isHost: i === 0,
            online: true,
            offlineSince: null,
            seated: i < 2,
            seatIndex: i < 2 ? i : null,
        }));
        fs.writeFileSync(
            snapshotPath,
            JSON.stringify({ version: 1, rooms: [makeRoom({ players })] }),
            'utf8',
        );

        const manager = fakeManager();
        const persistence = new RoomPersistence({ filePath: snapshotPath });
        persistence.attach(manager);

        expect(persistence.load()).toBe(0);
        expect(manager.rooms.has('battle-line:AAAA')).toBe(false);
        expect(persistenceLogs.records).toContainEqual(expect.objectContaining({
            event: 'persistence.room_skipped', result: 'rejected',
            gameType: 'battle-line', roomId: 'AAAA', reason: 'member_capacity',
            current: 21, limit: 20,
        }));
    });

    it('aggregates malformed member containers instead of logging unsafe fields', () => {
        fs.writeFileSync(snapshotPath, JSON.stringify({
            version: 1,
            rooms: [
                makeRoom({ id: 'NULL', players: null }),
                makeRoom({ id: 'MEMB', players: [null] }),
            ],
        }), 'utf8');

        const manager = fakeManager();
        const persistence = new RoomPersistence({ filePath: snapshotPath });
        persistence.attach(manager);

        expect(() => persistence.load()).not.toThrow();
        expect(manager.rooms).toHaveLength(0);
        expect(persistenceLogs.records).toContainEqual(expect.objectContaining({
            event: 'persistence.loaded', result: 'restored', roomCount: 0, invalidRooms: 2,
        }));
        expect(persistenceLogs.records.some(record =>
            record.event === 'persistence.room_skipped')).toBe(false);
    });
});

describe('RoomPersistence — disabled mode & write semantics', () => {
    it('filePath=null disables everything (no file ever written)', async () => {
        const m = fakeManager();
        m.rooms.set('battle-line:AAAA', makeRoom());
        const p = new RoomPersistence({ filePath: null });
        p.attach(m);
        p.scheduleSave();
        await p.saveNow();
        await p.stop();
        expect(fs.existsSync(snapshotPath)).toBe(false);
        expect(p.load()).toBe(0);
        expect(p.status).toBe('disabled');
        expect(persistenceLogs.records).toContainEqual(expect.objectContaining({
            event: 'persistence.configured', result: 'disabled', reason: 'empty_snapshot_path',
        }));
    });

    it('scheduleSave debounces: many calls within the window → one write', async () => {
        vi.useFakeTimers({ toFake: ['setTimeout', 'clearTimeout'] });
        const m = fakeManager();
        m.rooms.set('battle-line:AAAA', makeRoom());
        const p = new RoomPersistence({ filePath: snapshotPath, debounceMs: 30 });
        p.attach(m);
        const saveNow = vi.spyOn(p, 'saveNow');
        for (let i = 0; i < 50; i++) p.scheduleSave();
        vi.advanceTimersByTime(29);
        expect(saveNow).not.toHaveBeenCalled();   // 窗口未到，尚未写盘
        vi.advanceTimersByTime(1);
        expect(saveNow).toHaveBeenCalledTimes(1);
        await saveNow.mock.results[0].value;   // 等写盘真正完成，不猜磁盘要多久
        expect(fs.existsSync(snapshotPath)).toBe(true);
        expect(fs.existsSync(`${snapshotPath}.tmp`)).toBe(false);   // 原子写完成后无残留
        expect(persistenceLogs.records.some(record =>
            ['persistence.write_failed', 'persistence.recovered'].includes(record.event))).toBe(false);
    });

    it('stop() flushes a pending debounced save', async () => {
        const m = fakeManager();
        m.rooms.set('battle-line:AAAA', makeRoom());
        const p = new RoomPersistence({ filePath: snapshotPath, debounceMs: 60_000 });
        p.attach(m);
        p.scheduleSave();                  // 一小时级防抖，正常等不到
        await p.stop();                    // 停机必须立即落盘
        expect(fs.existsSync(snapshotPath)).toBe(true);
    });

    it('a later save runs after an earlier filesystem failure', async () => {
        const blockedDir = path.join(tmpDir, 'blocked');
        const blockedSnapshot = path.join(blockedDir, 'rooms.snapshot.json');
        fs.writeFileSync(blockedDir, 'not a directory', 'utf8');

        const m = fakeManager();
        m.rooms.set('battle-line:AAAA', makeRoom());
        const onWriteFailure = vi.fn();
        const p = new RoomPersistence({ filePath: blockedSnapshot, onWriteFailure });
        p.attach(m);

        await expect(p.saveNow()).rejects.toThrow();
        expect(p.status).toBe('failed');
        expect(persistenceLogs.records.filter(record =>
            record.event === 'persistence.write_failed')).toHaveLength(1);
        expect(onWriteFailure).toHaveBeenCalledOnce();

        await expect(p.saveNow()).rejects.toThrow();
        expect(persistenceLogs.records.filter(record =>
            record.event === 'persistence.write_failed')).toHaveLength(1);
        expect(onWriteFailure).toHaveBeenCalledTimes(2);

        fs.rmSync(blockedDir);
        fs.mkdirSync(blockedDir);

        await expect(p.saveNow()).resolves.toBeUndefined();
        expect(p.status).toBe('healthy');
        expect(persistenceLogs.records.filter(record =>
            record.event === 'persistence.recovered')).toHaveLength(1);
        expect(fs.existsSync(blockedSnapshot)).toBe(true);
    });

    it('stop logs a distinct final-write failure and leaves failed status', async () => {
        const blockedDir = path.join(tmpDir, 'blocked');
        fs.writeFileSync(blockedDir, 'not a directory', 'utf8');
        const onWriteFailure = vi.fn();
        const p = new RoomPersistence({
            filePath: path.join(blockedDir, 'rooms.snapshot.json'), onWriteFailure,
        });
        p.attach(fakeManager());

        await expect(p.stop()).resolves.toBeUndefined();

        expect(p.status).toBe('failed');
        expect(onWriteFailure).toHaveBeenCalledOnce();
        expect(persistenceLogs.records.filter(record =>
            record.event === 'persistence.shutdown_write_failed')).toHaveLength(1);
        expect(persistenceLogs.records).toContainEqual(expect.objectContaining({
            level: 'error', event: 'persistence.shutdown_write_failed', result: 'failed',
            reason: 'final_snapshot_write', err: expect.any(Error),
        }));
        const { err } = persistenceLogs.records.find(record =>
            record.event === 'persistence.shutdown_write_failed');
        expect(err.message).not.toContain(blockedDir);
        expect(err.stack).not.toContain(blockedDir);
        expect(err.path).toBeUndefined();
    });
});
