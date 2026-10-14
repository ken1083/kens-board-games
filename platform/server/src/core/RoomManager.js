// ─── 玩家名验证 / 去重辅助 ────────────────────────────────────────────────────
// 服务端 hardening：客户端可能被绕过，所以服务器必须自行清洗、校验、去重。

import { MAX_ROOM_MEMBERS, MAX_ROOMS_PER_GAME } from '../resourceLimits.js';
import { GAME_REGISTRY, normalizeGameId } from '../../../../shared/game-registry.js';

const MAX_NAME_LEN = 15;

/**
 * 清洗玩家输入的昵称：
 *   - 去除前后空白
 *   - 移除控制字符 / null 字节（防止终端注入 / 渲染异常）
 *   - 截断到 MAX_NAME_LEN
 * 返回 null 表示无效（空 / 纯空白）。
 */
function sanitizeName(raw) {
    if (typeof raw !== 'string') return null;
    // 去除 ASCII 控制字符 (0x00-0x1F, 0x7F)
    const cleaned = raw.replace(/[\x00-\x1F\x7F]/g, '').trim();
    if (cleaned.length === 0) return null;
    return cleaned.slice(0, MAX_NAME_LEN);
}

/**
 * 在给定的玩家列表中为 base 找一个唯一的名字。
 * 若 base 已存在，追加 (2)、(3)… 直到找到空位。
 * excludePlayerId 用于 rename 场景：自己当前的名字不算冲突。
 */
function findUniqueName(base, players, excludePlayerId = null) {
    const taken = new Set(
        players
            .filter(p => p.playerId !== excludePlayerId)
            .map(p => p.name)
    );
    if (!taken.has(base)) return base;
    let suffix = 2;
    let candidate = `${base} (${suffix})`;
    // 防止 base 已经接近 MAX_NAME_LEN 上限，截断到能容纳后缀的长度
    while (taken.has(candidate)) {
        suffix++;
        candidate = `${base} (${suffix})`;
        if (suffix > 999) break; // 安全阀，避免极端构造下死循环
    }
    return candidate;
}

class RoomManager {
    constructor() {
        this.rooms = new Map();
        // GAME_REGISTRY is now a static ESM import — available synchronously.
        // Tests override this field with a synthetic registry; leaving it
        // settable preserves that contract.
        this.gameRegistry = GAME_REGISTRY;
    }

    // Kept as an async no-op so existing callers (server start, tests)
    // continue to work without changes after the ESM migration.
    async initialize() {}

    generateRoomId(gameType) {
        const chars = 'ABCDEFGHJKLMNPQRSTUVWXYZ0123456789';
        let id;
        do {
            id = '';
            for (let i = 0; i < 4; i++) {
                id += chars.charAt(Math.floor(Math.random() * chars.length));
            }
        } while (this.rooms.has(`${gameType}:${id}`));
        return id;
    }

    // ─── 创建 / 加入 / 重连 / 离开 ────────────────────────────────────────────

    createRoom(hostPlayerId, hostSocketId, hostName, gameType, forcedRoomId = null) {
        gameType = normalizeGameId(gameType);
        let roomsForGame = 0;
        for (const room of this.rooms.values()) {
            if (room.gameType === gameType) roomsForGame++;
        }
        if (roomsForGame >= MAX_ROOMS_PER_GAME) {
            return null;
        }

        const roomId = forcedRoomId ? forcedRoomId.toUpperCase() : this.generateRoomId(gameType);
        const roomKey = `${gameType}:${roomId}`;

        const gameDef = this.gameRegistry.find(g => g.id === gameType);
        const initialMaxPlayers = gameDef?.gamePlay?.maxPlayers || 2;
        const initialMode = gameDef?.gamePlay?.defaultMode || 'CLASSIC';

        const safeName = sanitizeName(hostName) || `Player ${Math.floor(Math.random() * 99)}`;
        const now = Date.now();

        const room = {
            id: roomId,
            gameType: gameType,
            hostId: hostPlayerId,
            status: 'lobby',
            createdAt: now,             // 房间创建时刻（历史事实，重启时原样保留）
            settings: { maxPlayers: initialMaxPlayers, mode: initialMode },
            players: [
                {
                    playerId: hostPlayerId,
                    socketId: hostSocketId,
                    name: safeName,
                    isHost: true,
                    online: true,
                    offlineSince: null, // H5: 用于 sweepInactiveRooms 判断
                    firstJoinedAt: now, // 该玩家首次进入本房（历史事实）
                    lastJoinedAt: now,  // 最近一次进入/重连（用于"最近在最上"排序）
                    seated: false,      // 新加入默认观战
                    seatIndex: null
                }
            ],
            gameState: { counter: 0 }
        };
        this.rooms.set(roomKey, room);
        return room;
    }

    getRoom(gameType, roomId) {
        return this.rooms.get(`${normalizeGameId(gameType)}:${roomId}`);
    }

    findRoomsByPlayerId(playerId) {
        const playerRooms = [];
        for (const room of this.rooms.values()) {
            if (room.players.some(p => p.playerId === playerId)) {
                playerRooms.push(room);
            }
        }
        return playerRooms;
    }

    joinRoom(roomId, playerId, socketId, playerName, gameType) {
        gameType = normalizeGameId(gameType);
        const roomKey = `${gameType}:${roomId}`;
        let room = this.rooms.get(roomKey);

        if (!room) {
            room = this.createRoom(playerId, socketId, playerName, gameType, roomId);
            if (!room) return { error: '该游戏的房间数量已达到服务器上限，请稍后再试', code: 'room_capacity' };
            return { room, isNew: true };
        }

        const existingPlayer = room.players.find(p => p.playerId === playerId);
        if (existingPlayer) {
            existingPlayer.socketId = socketId;
            existingPlayer.online = true;
            existingPlayer.offlineSince = null; // H5
            existingPlayer.lastJoinedAt = Date.now();
            return { room, isNew: false, isRejoin: true };
        }

        if (room.players.length >= MAX_ROOM_MEMBERS) {
            return { error: '这个房间已满（包括观战者）', code: 'member_capacity' };
        }

        if (room.status !== 'lobby') {
            // 当前规则拒绝新身份中途加入；已有成员的重连在上方处理。
            return { error: '❌ 这个房间的游戏早就开始了，不可硬闯！', code: 'game_in_progress' };
        }

        // 服务端 hardening：清洗 + 循环去重
        const base = sanitizeName(playerName) || `Player ${Math.floor(Math.random() * 99)}`;
        const finalName = findUniqueName(base, room.players);
        const now = Date.now();

        room.players.push({
            playerId,
            socketId,
            name: finalName,
            isHost: false,
            online: true,
            offlineSince: null, // H5
            firstJoinedAt: now,
            lastJoinedAt: now,
            seated: false,      // 新加入默认观战
            seatIndex: null
        });
        return { room, isNew: false, isRejoin: false };
    }

    rejoinRoom(gameType, roomId, playerId, socketId) {
        gameType = normalizeGameId(gameType);
        const room = this.rooms.get(`${gameType}:${roomId}`);
        if (!room) return null;

        const player = room.players.find(p => p.playerId === playerId);
        if (player) {
            player.socketId = socketId;
            player.online = true;
            player.offlineSince = null; // H5
            player.lastJoinedAt = Date.now();
            return room;
        }
        return null;
    }

    markPlayerOffline(gameType, roomId, playerId) {
        const room = this.rooms.get(`${gameType}:${roomId}`);
        if (!room) return null;

        const player = room.players.find(p => p.playerId === playerId);
        if (player) {
            player.online = false;
            player.offlineSince = Date.now(); // H5
        }
        return room;
    }

    /**
     * sweepInactiveRooms (H5)
     * 销毁所有玩家都离线、且"最近一个掉线者"已离线超过 maxOfflineMs 毫秒的房间。
     * 返回被销毁的 [{gameType, roomId}] 列表，便于调用方记录。
     *
     * `now` 参数化是为了让测试可以注入固定时间戳。
     *
     * 注意：使用 newestOffline (最近的掉线时间) 而非 oldestOffline，
     * 语义是"所有人都已离开超过 N 毫秒"——最严格的解读，避免还有人在
     * 短暂断线重连窗口内就把房间清掉。
     */
    sweepInactiveRooms(maxOfflineMs, now = Date.now()) {
        const destroyed = [];
        for (const [key, room] of this.rooms.entries()) {
            const players = room.players;
            if (!players || players.length === 0) continue;
            const allOffline = players.every(p => p.online === false && typeof p.offlineSince === 'number');
            if (!allOffline) continue;
            const newestOffline = Math.max(...players.map(p => p.offlineSince));
            if (now - newestOffline > maxOfflineMs) {
                const [gameType, roomId] = key.split(':');
                this.rooms.delete(key);
                destroyed.push({ gameType, roomId });
            }
        }
        return destroyed;
    }

    /**
     * 改名（服务端 hardening）：
     *   - 清洗输入（去除控制字符、修剪、截断）
     *   - 拒绝空 / 纯空白名
     *   - 与房间内其他玩家重名时追加 (2)、(3)… 后缀
     * 返回 true = 成功（房间需要广播）；false = 拒绝（房间 / 玩家不存在或无效名）
     */
    renamePlayer(gameType, roomId, playerId, newName) {
        const room = this.rooms.get(`${gameType}:${roomId}`);
        if (!room) return false;

        const player = room.players.find(p => p.playerId === playerId);
        if (!player) return false;

        const base = sanitizeName(newName);
        if (!base) return false;     // 空 / 纯空白 / 全是控制字符 → 拒绝

        // 与其他玩家去重（排除自己当前的名字）
        const finalName = findUniqueName(base, room.players, playerId);

        // 名字没变化就不算一次有效改名（避免无谓广播）
        if (finalName === player.name) return false;

        player.name = finalName;
        return true;
    }

    /**
     * 更新房间设置（仅房主，仅 lobby 状态）。
     *
     * 安全策略：白名单字段 + 范围 / 枚举校验。绝不直接 `...newSettings` 合并，
     * 防止恶意客户端注入未授权字段或越界值。
     *
     * 支持字段：
     *   - maxPlayers: number, 必须在 gameSpec.gamePlay 的 [minPlayers, maxPlayers] 范围内
     *   - mode:       string, 必须是 gameSpec.gamePlay.gameModes 数组中的值
     */
    updateSettings(gameType, roomId, playerId, newSettings) {
        const room = this.rooms.get(`${gameType}:${roomId}`);
        if (!room) return false;
        if (room.hostId !== playerId) return false;
        if (room.status !== 'lobby') return false;
        if (!newSettings || typeof newSettings !== 'object') return false;

        const gameDef = this.gameRegistry.find(g => g.id === gameType);
        const validated = {};

        // ── maxPlayers 校验 ────────────────────────────────────────────────
        if ('maxPlayers' in newSettings) {
            const min = gameDef?.gamePlay?.minPlayers || 2;
            const max = gameDef?.gamePlay?.maxPlayers || 2;
            const v = newSettings.maxPlayers;
            if (typeof v !== 'number' || !Number.isInteger(v) || v < min || v > max) {
                return false; // 越界 / 类型错误，拒绝整个变更
            }
            validated.maxPlayers = v;
        }

        // ── mode 校验 ──────────────────────────────────────────────────────
        if ('mode' in newSettings) {
            const allowedModes = gameDef?.gamePlay?.gameModes || ['CLASSIC'];
            const v = newSettings.mode;
            if (typeof v !== 'string' || !allowedModes.includes(v)) {
                return false; // 不在白名单内，拒绝
            }
            validated.mode = v;
        }

        // ── 游戏专属变体设置 (schema-driven) ──────────────────────────────
        // Each game may declare a `variants` schema on its registry entry. The
        // sub-bag is namespaced by gameType (e.g. newSettings.catan). Validation
        // is generic: boolean must be a boolean, enum must match an option value.
        // Any illegal value rejects the whole update. Platform stays game-agnostic.
        const schema = gameDef?.variants;
        if (schema && newSettings[gameType] && typeof newSettings[gameType] === 'object') {
            const sub = newSettings[gameType];
            const validatedSub = {};
            for (const def of schema) {
                if (!(def.key in sub)) continue;
                const v = sub[def.key];
                if (def.type === 'boolean') {
                    if (typeof v !== 'boolean') return false;
                } else if (def.type === 'enum') {
                    if (!def.options.some(o => o.value === v)) return false;
                } else if (def.type === 'number') {
                    if (v === null) {
                        if (!def.nullable) return false;      // null only when nullable
                    } else if (!Number.isInteger(v) || v < def.min || v > def.max) {
                        return false;
                    }
                }
                validatedSub[def.key] = v;
            }
            if (Object.keys(validatedSub).length > 0) validated[gameType] = validatedSub;
        }

        // 没有任何合法字段就视为无操作
        if (Object.keys(validated).length === 0) return false;

        const oldMax = room.settings.maxPlayers;
        // Deep-merge the game-specific sub-bag so a partial update (e.g. just
        // `map`) doesn't clobber other variant settings.
        const mergedSub = validated[gameType]
            ? { ...(room.settings[gameType] || {}), ...validated[gameType] }
            : undefined;
        room.settings = { ...room.settings, ...validated };
        if (mergedSub) room.settings[gameType] = mergedSub;

        // 如果 maxPlayers 缩小了，把超出新范围的座位的玩家踢回观战
        if (typeof validated.maxPlayers === 'number' && validated.maxPlayers < oldMax) {
            for (const p of room.players) {
                if (p.seated && typeof p.seatIndex === 'number' && p.seatIndex >= validated.maxPlayers) {
                    p.seated = false;
                    p.seatIndex = null;
                }
            }
        }
        return true;
    }

    leaveRoom(gameType, roomId, playerId) {
        const room = this.rooms.get(`${gameType}:${roomId}`);
        if (!room) return null;
        const previousHostId = room.hostId;

        // 游戏进行中、且该玩家已入座（是对局参与者）：不能直接移除——
        // gameState 仍引用其 playerId，移除会让对局永久卡死。改为标记离线
        // （与断线同等对待），玩家随时可 REJOIN 回来继续。观战者照常移除。
        const player = room.players.find(p => p.playerId === playerId);
        if (room.status === 'playing' && player?.seated) {
            player.online = false;
            player.offlineSince = Date.now();
            return { destroyed: false, room, markedOffline: true };
        }

        room.players = room.players.filter(p => p.playerId !== playerId);

        if (room.players.length === 0) {
            this.rooms.delete(`${gameType}:${roomId}`);
            return { destroyed: true };
        }

        if (room.hostId === playerId && room.players.length > 0) {
            room.hostId = room.players[0].playerId;
            room.players[0].isHost = true;
        }

        const hostTransfer = previousHostId === playerId && room.hostId !== previousHostId
            ? { previousHostId, playerId: room.hostId }
            : undefined;
        return { destroyed: false, room, hostTransfer };
    }

    destroyRoom(gameType, roomId) {
        const key = `${gameType}:${roomId}`;
        const room = this.rooms.get(key);
        if (!room) return null;
        this.rooms.delete(key);
        return room;
    }

    // ─── 座位 / 观战 ─────────────────────────────────────────────────────────

    /**
     * 入座
     * @returns {{ success: boolean, error?: string, room?: Room }}
     */
    takeSeat(gameType, roomId, playerId, seatIndex) {
        const room = this.rooms.get(`${gameType}:${roomId}`);
        if (!room) return { success: false, code: 'room_not_found', error: '❌ 房间不存在' };
        if (room.status !== 'lobby') return { success: false, code: 'game_in_progress', error: '❌ 游戏已开始，无法入座' };

        const maxSeats = room.settings.maxPlayers;
        if (!Number.isInteger(seatIndex) || seatIndex < 0 || seatIndex >= maxSeats) {
            return { success: false, code: 'invalid_seat', error: '❌ 无效的座位' };
        }

        const player = room.players.find(p => p.playerId === playerId);
        if (!player) return { success: false, code: 'member_not_found', error: '❌ 你不在这个房间里' };

        // 该座位已被占了？
        const occupant = room.players.find(p => p.seated && p.seatIndex === seatIndex);
        if (occupant) {
            // 自己点自己的座位 — no-op 成功
            if (occupant.playerId === playerId) return { success: true, room };
            return { success: false, code: 'seat_occupied', error: '❌ 该座位已被占用' };
        }

        // 入座 / 换座：直接覆写 seatIndex (原来未入座时 player.seated === false)
        player.seated = true;
        player.seatIndex = seatIndex;
        return { success: true, room };
    }


    /**
     * 离座 (回到观战)
     */
    leaveSeat(gameType, roomId, playerId) {
        const room = this.rooms.get(`${gameType}:${roomId}`);
        if (!room) return { success: false, code: 'room_not_found', error: '❌ 房间不存在' };
        if (room.status !== 'lobby') return { success: false, code: 'game_in_progress', error: '❌ 游戏已开始，无法离座' };

        const player = room.players.find(p => p.playerId === playerId);
        if (!player) return { success: false, code: 'member_not_found', error: '❌ 你不在这个房间里' };
        if (!player.seated) return { success: false, code: 'already_unseated', error: '❌ 你还没入座' };

        player.seated = false;
        player.seatIndex = null;
        return { success: true, room };
    }

    /**
     * 获取已入座的玩家列表 (按座位号排序)
     */
    getSeatedPlayers(room) {
        return room.players
            .filter(p => p.seated && typeof p.seatIndex === 'number')
            .sort((a, b) => a.seatIndex - b.seatIndex);
    }
}

export default new RoomManager();
