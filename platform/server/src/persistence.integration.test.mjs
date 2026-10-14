// 端到端验证 index.js 的持久化接线：建房 → stop()（落盘）→ 清空内存
// （模拟进程死亡）→ start()（从快照恢复）。
//
// 必须在 import index.js 之前设置 ROOM_SNAPSHOT_PATH —— resolveSnapshotPath()
// 在模块加载时求值；NODE_ENV=test 下若不设置则持久化被禁用（其余集成测试
// 正是依赖这一点保持互不干扰）。

import { describe, it, expect, afterAll } from 'vitest';
import { io as ioc } from 'socket.io-client';
import fs from 'fs';
import os from 'os';
import path from 'path';
import { SESSION_COOKIE, getSessionSecret, signSession } from './middlewares/auth.js';

const snapshotPath = path.join(
    fs.mkdtempSync(path.join(os.tmpdir(), 'persist-int-')),
    'rooms.snapshot.json'
);
process.env.ROOM_SNAPSHOT_PATH = snapshotPath;

const { start, stop, server, roomManager, counters } = await import('./index.js');

afterAll(() => {
    fs.rmSync(path.dirname(snapshotPath), { recursive: true, force: true });
});

const emitAck = (sock, event, payload, ms = 3000) => new Promise((resolve, reject) => {
    const t = setTimeout(() => reject(new Error(`Ack timeout: ${event}`)), ms);
    sock.emit(event, payload, (resp) => { clearTimeout(t); resolve(resp); });
});

describe('persistence wiring: rooms survive a stop/start cycle', () => {
    it('a created room is restored after restart with all players offline', async () => {
        await start(0);
        const port = server.address().port;

        const client = ioc(`http://localhost:${port}`, {
            extraHeaders: {
                Cookie: `${SESSION_COOKIE}=${signSession('persist-p1', getSessionSecret(process.env))}`,
            },
            transports: ['websocket'],
            forceNew: true,
            reconnection: false,
        });
        await new Promise((resolve, reject) => {
            const t = setTimeout(() => reject(new Error('connect timeout')), 2000);
            client.once('connect', () => { clearTimeout(t); resolve(); });
            client.once('connect_error', reject);
        });

        const created = await emitAck(client, 'JOIN_OR_CREATE_ROOM', {
            roomId: null, playerName: 'Persist Alice', gameType: 'battle-line',
        });
        expect(created.success).toBe(true);
        const roomId = created.room.id;

        client.removeAllListeners();
        client.disconnect();
        await stop();                       // 优雅停机 → 快照落盘
        expect(fs.existsSync(snapshotPath)).toBe(true);

        roomManager.rooms.clear();          // 模拟新进程的空内存
        await start(0);                     // 重启 → load() 恢复
        try {
            const room = roomManager.getRoom('battle-line', roomId);
            expect(room).toBeDefined();
            expect(room.players).toHaveLength(1);
            expect(room.players[0].name).toBe('Persist Alice');
            // 恢复语义：旧 socket 全部失效 → 离线 + offlineSince 重新计时
            expect(room.players[0].online).toBe(false);
            expect(room.players[0].socketId).toBeNull();
            expect(typeof room.players[0].offlineSince).toBe('number');
        } finally {
            await stop();
        }
    });

    it('counts a failed final snapshot write through the shared counters object', async () => {
        const snapshotDir = path.dirname(snapshotPath);
        const before = counters.persistenceWriteFailures;
        fs.rmSync(snapshotDir, { recursive: true, force: true });
        fs.writeFileSync(snapshotDir, 'not a directory', 'utf8');

        await start(0);
        await stop();

        expect(counters.persistenceWriteFailures).toBe(before + 1);
        fs.rmSync(snapshotDir);
        fs.mkdirSync(snapshotDir);
    });
});
