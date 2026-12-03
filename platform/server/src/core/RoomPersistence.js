// ─────────────────────────────────────────────────────────────────────────
// RoomPersistence — 房间（含 gameState）的磁盘快照，让服务器重启不丢局。
//
// 设计：
//   • 单个 JSON 文件镜像整个 roomManager.rooms Map。不是日志、不是历史——
//     房间被销毁 / 被 sweep 后，下一次快照自然不再包含它，文件不会无限增长。
//   • 防抖保存（默认 1s）：所有状态变更最终都触发 emitPerPlayer 广播，
//     handler context 在那里调用 scheduleSave()；高频操作合并为一次磁盘写。
//   • 原子写入：先写 .tmp 再 rename。写到一半进程崩溃时旧快照仍完整。
//   • 恢复语义：进程重启后所有旧 socket 都已死，恢复时把每个玩家标记为
//     offline（socketId=null, offlineSince=now）。客户端重连会自动 REJOIN_ROOM
//     把人"激活"回来；没人回来的房间由既有的 24h sweep 照常回收 —— 快照
//     不引入新的生命周期规则，只是让既有规则跨进程生效。
//   • playerSessions 不持久化：会话由 REJOIN_ROOM 在重连时重建。
//
// 开关：
//   • ROOM_SNAPSHOT_PATH 显式指定路径（测试指向临时文件）；设为空串 = 禁用。
//   • 未设置时：NODE_ENV=test 下禁用（vitest 默认 NODE_ENV=test），
//     其它环境用默认路径 platform/server/data/rooms.snapshot.json。
// ─────────────────────────────────────────────────────────────────────────

import fs from 'fs';
import fsp from 'fs/promises';
import path from 'path';
import { fileURLToPath } from 'url';
import logger from '../utils/logger.js';
import { MAX_ROOM_MEMBERS, MAX_ROOMS_PER_GAME } from '../resourceLimits.js';
import { isValidRoomId } from '../../../../shared/validators.js';
import { normalizeGameId } from '../../../../shared/game-registry.js';

const __dirname = path.dirname(fileURLToPath(import.meta.url));

// 快照格式版本。引擎的 gameState 结构发生不兼容变化时手动 +1，
// 旧快照会被整体忽略（宁可丢局，不可让引擎读到旧结构后崩溃）。
const SNAPSHOT_VERSION = 1;

function safePersistenceError(err) {
    const safe = new Error(err?.code || err?.name || 'persistence_error');
    safe.name = err?.name || 'Error';
    if (err?.code) safe.code = err.code;
    return safe;
}

export function resolveSnapshotPath() {
    if (process.env.ROOM_SNAPSHOT_PATH !== undefined) {
        return process.env.ROOM_SNAPSHOT_PATH || null;   // '' → 禁用
    }
    if (process.env.NODE_ENV === 'test') return null;     // 测试默认关闭
    return path.resolve(__dirname, '../../data/rooms.snapshot.json');
}

export class RoomPersistence {
    /**
     * @param {object} opts
     * @param {string|null} opts.filePath   null = 禁用（所有方法变 no-op）
     * @param {number} [opts.debounceMs]    防抖窗口
     */
    constructor({ filePath, debounceMs = 1000, onWriteFailure = () => {} } = {}) {
        this.filePath = filePath || null;
        this.debounceMs = debounceMs;
        this.enabled = !!this.filePath;
        this.status = this.enabled ? 'healthy' : 'disabled';
        this.onWriteFailure = onWriteFailure;
        this.roomManager = null;
        this._timer = null;
        this._writeChain = Promise.resolve();   // 串行化写入，防止两次 save 交错
        logger.info(this.enabled
            ? { event: 'persistence.configured', result: 'success', storage: 'filesystem', debounceMs }
            : { event: 'persistence.configured', result: 'disabled', reason: 'empty_snapshot_path' });
    }

    attach(roomManager) {
        this.roomManager = roomManager;
    }

    /**
     * 启动时调用：把快照读回 roomManager.rooms。
     * 返回恢复的房间数。任何读取/解析失败都降级为"空启动"，绝不抛出。
     */
    load() {
        if (!this.enabled || !this.roomManager) return 0;
        const startedAt = performance.now();
        let raw;
        try {
            raw = fs.readFileSync(this.filePath, 'utf8');
        } catch (err) {
            const missing = err.code === 'ENOENT';
            if (!missing) this.status = 'failed';
            logger[missing ? 'info' : 'error']({
                event: 'persistence.loaded', result: missing ? 'missing' : 'failed',
                ...(!missing && { reason: 'read_error', err: safePersistenceError(err) }), roomCount: 0,
                durationMs: Math.round(performance.now() - startedAt),
            });
            return 0;
        }
        let data;
        try {
            data = JSON.parse(raw);
        } catch (err) {
            logger.warn({
                event: 'persistence.loaded', result: 'rejected', reason: 'invalid_json',
                roomCount: 0, durationMs: Math.round(performance.now() - startedAt),
                err: safePersistenceError(err),
            });
            return 0;
        }
        if (!data || data.version !== SNAPSHOT_VERSION || !Array.isArray(data.rooms)) {
            logger.warn({
                event: 'persistence.loaded', result: 'rejected', reason: 'unsupported_snapshot',
                expectedVersion: SNAPSHOT_VERSION, roomCount: 0,
                durationMs: Math.round(performance.now() - startedAt),
            });
            return 0;
        }

        const now = Date.now();
        let restored = 0;
        let invalidRooms = 0;
        const roomsByGame = {};
        const restoredRoomsByGame = new Map();
        for (const room of this.roomManager.rooms.values()) {
            restoredRoomsByGame.set(
                room.gameType,
                (restoredRoomsByGame.get(room.gameType) || 0) + 1,
            );
        }
        for (const room of data.rooms) {
            if (!room || typeof room.id !== 'string' || !isValidRoomId(room.id) ||
                typeof room.gameType !== 'string' || !/^[a-z0-9_-]{1,64}$/.test(room.gameType)) {
                invalidRooms++;
                continue;
            }
            room.gameType = normalizeGameId(room.gameType);
            // 注册表里已不存在的游戏（被禁用/删除）→ 跳过，避免后续引擎查找崩溃。
            if (!this.roomManager.gameRegistry.find(g => g.id === room.gameType)) {
                logger.warn({
                    event: 'persistence.room_skipped', result: 'rejected',
                    gameType: room.gameType, roomId: room.id, reason: 'unknown_game_type',
                });
                continue;
            }
            if (!Array.isArray(room.players) || room.players.some(player =>
                !player || typeof player !== 'object' || Array.isArray(player))) {
                invalidRooms++;
                continue;
            }
            if (room.players.length > MAX_ROOM_MEMBERS) {
                logger.warn({
                    event: 'persistence.room_skipped', result: 'rejected',
                    gameType: room.gameType, roomId: room.id, reason: 'member_capacity',
                    current: room.players.length, limit: MAX_ROOM_MEMBERS,
                });
                continue;
            }
            const restoredForGame = restoredRoomsByGame.get(room.gameType) || 0;
            if (restoredForGame >= MAX_ROOMS_PER_GAME) {
                logger.warn({
                    event: 'persistence.room_skipped', result: 'rejected',
                    gameType: room.gameType, roomId: room.id, reason: 'room_capacity',
                    current: restoredForGame, limit: MAX_ROOMS_PER_GAME,
                });
                continue;
            }
            // createdAt 是历史事实，原样保留；老快照（无该字段）回填为 now，
            // 这样新增时间戳字段无需 +SNAPSHOT_VERSION（字段是增量、向后兼容）。
            if (typeof room.createdAt !== 'number') room.createdAt = now;
            // 旧进程的 socket 全部失效：全员标记离线，等客户端 REJOIN_ROOM 激活；
            // offlineSince 从现在起算，无人认领的房间 24h 后被 sweep 回收。
            // firstJoinedAt/lastJoinedAt 同为历史事实，保留；缺失则回填 now。
            for (const p of room.players || []) {
                p.online = false;
                p.socketId = null;
                p.offlineSince = now;
                if (typeof p.firstJoinedAt !== 'number') p.firstJoinedAt = now;
                if (typeof p.lastJoinedAt !== 'number') p.lastJoinedAt = now;
            }
            this.roomManager.rooms.set(`${room.gameType}:${room.id}`, room);
            restoredRoomsByGame.set(room.gameType, restoredForGame + 1);
            roomsByGame[room.gameType] = (roomsByGame[room.gameType] || 0) + 1;
            restored++;
        }
        logger.info({
            event: 'persistence.loaded', result: 'restored', roomCount: restored,
            roomsByGame, invalidRooms,
            durationMs: Math.round(performance.now() - startedAt),
        });
        return restored;
    }

    /** 任何房间变更后调用（防抖）。窗口内的多次调用合并为一次写盘。 */
    scheduleSave() {
        if (!this.enabled) return;
        if (this._timer) return;   // 已有待写任务
        this._timer = setTimeout(() => {
            this._timer = null;
            this.saveNow().catch(() => {});
        }, this.debounceMs);
        if (this._timer.unref) this._timer.unref();   // 不阻塞进程退出
    }

    /** 立即落盘（原子写：tmp + rename）。多次并发调用按序串行执行。 */
    async saveNow({ shutdown = false } = {}) {
        if (!this.enabled || !this.roomManager) return;
        const startedAt = performance.now();
        const write = this._writeChain.then(async () => {
            const payload = JSON.stringify({
                version: SNAPSHOT_VERSION,
                savedAt: new Date().toISOString(),
                rooms: [...this.roomManager.rooms.values()].filter(room => !room.devScenario),
            });
            await fsp.mkdir(path.dirname(this.filePath), { recursive: true });
            const tmp = `${this.filePath}.tmp`;
            await fsp.writeFile(tmp, payload, 'utf8');
            await fsp.rename(tmp, this.filePath);
        });
        this._writeChain = write.catch(() => {});
        try {
            await write;
            const recovered = this.status === 'failed';
            this.status = 'healthy';
            if (recovered) {
                logger.info({
                    event: 'persistence.recovered', result: 'recovered',
                    previousState: 'failed',
                    durationMs: Math.round(performance.now() - startedAt),
                });
            }
        } catch (err) {
            const transitioned = this.status !== 'failed';
            this.status = 'failed';
            this.onWriteFailure();
            if (shutdown || transitioned) {
                logger.error({
                    event: shutdown ? 'persistence.shutdown_write_failed' : 'persistence.write_failed',
                    result: 'failed',
                    reason: shutdown ? 'final_snapshot_write' : 'snapshot_write',
                    durationMs: Math.round(performance.now() - startedAt),
                    err: safePersistenceError(err),
                });
            }
            throw err;
        }
    }

    /** 优雅停机：取消待写任务并立即落盘最终状态。 */
    async stop() {
        if (this._timer) {
            clearTimeout(this._timer);
            this._timer = null;
        }
        if (!this.enabled) return;
        try {
            await this.saveNow({ shutdown: true });
        } catch {}
    }
}
