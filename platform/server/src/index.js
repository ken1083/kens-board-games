// MODULE_NOT_FOUND hint lives in start.cjs (npm scripts entry point). It can
// only run before imports if it's in a CJS file that dynamic-imports this one;
// ESM static imports are hoisted above any in-file top-level code, so a
// `process.on` here would register too late to catch import-time failures.

import express from 'express';
import http from 'http';
import { Server } from 'socket.io';
import cors from 'cors';
import path from 'path';
import { fileURLToPath, pathToFileURL } from 'url';
import roomManager from './core/RoomManager.js';
import gameDispatcher from './core/GameDispatcher.js';
import logger from './utils/logger.js';
import { isValidRoomId } from '../../../shared/validators.js';

const __filename = fileURLToPath(import.meta.url);
const __dirname = path.dirname(__filename);

const app = express();
app.use(cors());

// 提供前端静态文件(HTML/CSS/JS) (针对 LAN 部署)
const distPath = path.join(__dirname, '../../web/dist');
app.use(express.static(distPath));

// Fallback for React Router
app.get('*', (req, res) => {
    res.sendFile(path.join(distPath, 'index.html'));
});

const server = http.createServer(app);

const io = new Server(server, {
    cors: {
        origin: '*',
        methods: ['GET', 'POST']
    }
});

// playerSessions: Map { playerId → { gameType, roomId, socketId } }
// Keyed by stable playerId (not ephemeral socket.id) so refresh / auto-reconnect
// keep the session intact. socketId is stored so the disconnect handler can
// tell whether a disconnecting socket is the player's CURRENT socket or a
// superseded one (stale-socket guard).
const playerSessions = new Map();

// ─────────────────────────────────────────────────────────────────────────
// Duplicate-tab takeover: if a player already has a session bound to a
// different socket AND that socket is still connected, notify it that it is
// being superseded. The receiving client uses this to render an "inactive
// tab" overlay. The refresh case (old socket already disconnected) is a
// no-op because either (a) the session entry has already been cleared by
// the disconnect handler, or (b) `oldSocket` won't be `.connected` anymore.
// ─────────────────────────────────────────────────────────────────────────
function notifyTakeover(playerId, currentSocket) {
    const prev = playerSessions.get(playerId);
    if (!prev) return;
    if (prev.socketId === currentSocket.id) return;
    const oldSocket = io.sockets.sockets.get(prev.socketId);
    if (oldSocket && oldSocket.connected) {
        oldSocket.emit('SESSION_TAKEOVER');
    }
}

// ─────────────────────────────────────────────────────────────────────────
// Per-player view helpers (C1-C6 fix)
// Strip opponents' hidden info (hands, deck contents, targets, inventory)
// before sending any state over the wire.
// ─────────────────────────────────────────────────────────────────────────

/**
 * Return a copy of `room` whose gameState has been redacted for `viewerPlayerId`.
 * No-op for rooms without a running game (gameState may be undefined or status
 * may be 'lobby' — the lobby has nothing private worth redacting).
 */
function viewRoomForPlayer(room, viewerPlayerId) {
    if (!room || !room.gameState || room.status !== 'playing') return room;
    return {
        ...room,
        gameState: gameDispatcher.getStateForPlayer(
            room.gameType, room.gameState, viewerPlayerId
        )
    };
}

/**
 * Emit one event to every connected player in `room`, redacting per viewer.
 * `buildPayload(view)` receives the player-specific room view and returns the
 * payload to send. Pass `excludeSocketId` to skip a particular socket (useful
 * when the originating socket also gets the same data via its own callback).
 */
function emitPerPlayer(room, eventName, buildPayload, excludeSocketId = null) {
    if (!room || !Array.isArray(room.players)) return;
    for (const player of room.players) {
        if (!player.socketId) continue;
        if (excludeSocketId && player.socketId === excludeSocketId) continue;
        const view = viewRoomForPlayer(room, player.playerId);
        io.to(player.socketId).emit(eventName, buildPayload(view));
    }
}

// ─────────────────────────────────────────────────────────────────────────
// Turn timer (server-authoritative). A room with a running game may carry a
// gameState.turnDeadline (set by the engine when the turn-limit variant is on).
// We arm a single setTimeout per room from that deadline; on expiry the engine
// auto-resolves the current phase and we re-arm from the fresh deadline. The
// timer keeps running through disconnects so an AFK player never stalls play.
// ─────────────────────────────────────────────────────────────────────────
const roomTimers = new Map();   // roomKey ("gameType:roomId") → setTimeout handle

function clearTurnTimer(roomKey) {
    const h = roomTimers.get(roomKey);
    if (h) { clearTimeout(h); roomTimers.delete(roomKey); }
}

function armTurnTimer(room) {
    if (!room) return;
    const roomKey = `${room.gameType}:${room.id}`;
    clearTurnTimer(roomKey);
    if (room.status !== 'playing') return;
    const deadline = room.gameState?.turnDeadline;
    if (typeof deadline !== 'number') return;
    const delay = Math.max(0, deadline - Date.now());
    roomTimers.set(roomKey, setTimeout(() => handleTurnTimeout(room), delay));
}

function handleTurnTimeout(room) {
    const roomKey = `${room.gameType}:${room.id}`;
    roomTimers.delete(roomKey);
    if (!room || room.status !== 'playing' || !room.gameState) return;
    let res;
    try {
        res = gameDispatcher.processTimeout(room.gameType, room.gameState, { rng: Math.random });
    } catch (err) {
        logger.error('turn-timeout engine threw:', err);
        return;
    }
    if (res && Array.isArray(res.chatMessages)) {
        for (const text of res.chatMessages) {
            io.to(roomKey).emit('NEW_CHAT_MESSAGE', {
                sender: '系统', text, time: Date.now(), isSystem: true,
            });
        }
    }
    emitPerPlayer(room, 'GAME_STATE_UPDATED', view => ({
        ...view.gameState,
        roomId: room.id,
    }));
    armTurnTimer(room);   // re-arm from the engine's fresh turnDeadline (or stop if null)
}

io.on('connection', (socket) => {
    const { playerId } = socket.handshake.auth;
    if (!playerId) {
        logger.warn('Player connected without playerId');
    }
    else {
        logger.info('Player connected:', playerId);
        const playerRooms = roomManager.findRoomsByPlayerId(playerId);
        socket.emit('ACTIVE_ROOMS_INFO', playerRooms.map(r => viewRoomForPlayer(r, playerId)));
    }

    socket.on('JOIN_OR_CREATE_ROOM', ({ roomId, playerName, gameType }, callback) => {
        // H5: validate gameType against the registry before any side effects.
        // Without this, a malicious / buggy client can create rooms with arbitrary
        // gameType strings, which break downstream code (engine lookup fails →
        // START_GAME crashes; settings init uses fallback defaults silently).
        if (!gameType || typeof gameType !== 'string' ||
            !roomManager.gameRegistry.find(g => g.id === gameType)) {
            if (callback) callback({ success: false, error: '❌ 未知或缺失的游戏类型' });
            return;
        }

        roomId = roomId ? roomId.toUpperCase() : null;

        const currentRooms = Array.from(socket.rooms);
        currentRooms.forEach(r => {
            if (r !== socket.id) socket.leave(r);
        });

        // 强制“一游一房”限制
        const existingRooms = roomManager.findRoomsByPlayerId(playerId);
        const sameTypeRoom = existingRooms.find(r => r.gameType === gameType && r.id !== roomId);
        if (sameTypeRoom) {
            const leaveResult = roomManager.leaveRoom(sameTypeRoom.gameType, sameTypeRoom.id, playerId);
            if (leaveResult && !leaveResult.destroyed) {
                emitPerPlayer(leaveResult.room, 'ROOM_UPDATED', v => v);
            }
            const playerRooms = roomManager.findRoomsByPlayerId(playerId);
            socket.emit('ACTIVE_ROOMS_INFO', playerRooms.map(r => viewRoomForPlayer(r, playerId)));
        }

        if (!roomId) {
            const room = roomManager.createRoom(playerId, socket.id, playerName, gameType);
            const compositeRoomId = `${gameType}:${room.id}`;
            socket.join(compositeRoomId);
            notifyTakeover(playerId, socket);
            playerSessions.set(playerId, { gameType, roomId: room.id, socketId: socket.id });
            if (callback) callback({ success: true, room: viewRoomForPlayer(room, playerId) });
            return;
        }

        if (!isValidRoomId(roomId)) {
            if (callback) callback({ success: false, error: '❌ 房间号必须是4个字符，仅能包含字母和数字 (A-Z, 0-9)' });
            return;
        }

        const result = roomManager.joinRoom(roomId, playerId, socket.id, playerName, gameType);
        if (result.error) {
            if (callback) callback({ success: false, error: result.error });
            return;
        }

        const compositeRoomId = `${gameType}:${result.room.id}`;
        socket.join(compositeRoomId);
        notifyTakeover(playerId, socket);
        playerSessions.set(playerId, { gameType, roomId: result.room.id, socketId: socket.id });

        // 广播给其他人(per-player redaction); 自己通过 callback 拿到
        emitPerPlayer(result.room, 'ROOM_UPDATED', v => v, socket.id);
        // isNew=true 表示客户端用一个不存在的房间号 join，服务器自动创建了它。
        // 前端据此显示 "Room not found, created new one" 提示。
        if (callback) callback({ success: true, room: viewRoomForPlayer(result.room, playerId), isNew: !!result.isNew });
    });

    socket.on('REJOIN_ROOM', ({ roomId, gameId }) => {
        if (!roomId || !gameId) return;
        const normalizedRoomId = roomId.trim().toUpperCase();

        const compositeRoomId = `${gameId}:${normalizedRoomId}`;

        const currentRooms = Array.from(socket.rooms);
        currentRooms.forEach(r => {
            if (r !== socket.id && r !== compositeRoomId) socket.leave(r);
        });

        const room = roomManager.rejoinRoom(gameId, normalizedRoomId, playerId, socket.id);
        if (room) {
            socket.join(compositeRoomId);
            notifyTakeover(playerId, socket);
            playerSessions.set(playerId, { gameType: gameId, roomId: room.id, socketId: socket.id });

            const selfView = viewRoomForPlayer(room, playerId);
            socket.emit('ROOM_UPDATED', selfView);
            if (room.status === 'playing') {
                socket.emit('GAME_STARTED', {
                    room: selfView,
                    gameState: selfView.gameState,
                    roomId: room.id
                });
            }
            // 其他人也要被告知该玩家回来了 (per-player redaction)
            emitPerPlayer(room, 'ROOM_UPDATED', v => v, socket.id);
        } else {
            logger.info(`[Rejoin Failed] Player ${playerId} tried to rejoin non-existent room ${compositeRoomId}`);
            socket.emit('REJOIN_FAILED');
        }
    });

    socket.on('RENAME', (newName) => {
        const session = playerSessions.get(playerId);
        if (session && roomManager.renamePlayer(session.gameType, session.roomId, playerId, newName)) {
            const room = roomManager.getRoom(session.gameType, session.roomId);
            emitPerPlayer(room, 'ROOM_UPDATED', v => v);
        }
    });

    socket.on('CHANGE_SETTINGS', (newSettings) => {
        const session = playerSessions.get(playerId);
        if (session && roomManager.updateSettings(session.gameType, session.roomId, playerId, newSettings)) {
            const room = roomManager.getRoom(session.gameType, session.roomId);
            emitPerPlayer(room, 'ROOM_UPDATED', v => v);
        }
    });

    // ── 座位 / 观战事件 ──────────────────────────────────────────────────────

    socket.on('TAKE_SEAT', ({ seatIndex }, callback) => {
        const session = playerSessions.get(playerId);
        if (!session) {
            if (callback) callback({ success: false, error: '❌ 未连接到房间' });
            return;
        }
        const result = roomManager.takeSeat(session.gameType, session.roomId, playerId, seatIndex);
        if (result.success) {
            emitPerPlayer(result.room, 'ROOM_UPDATED', v => v);
            if (callback) callback({ success: true });
        } else {
            if (callback) callback({ success: false, error: result.error });
        }
    });

    socket.on('LEAVE_SEAT', (_, callback) => {
        const session = playerSessions.get(playerId);
        if (!session) {
            if (callback) callback({ success: false, error: '❌ 未连接到房间' });
            return;
        }
        const result = roomManager.leaveSeat(session.gameType, session.roomId, playerId);
        if (result.success) {
            emitPerPlayer(result.room, 'ROOM_UPDATED', v => v);
            if (callback) callback({ success: true });
        } else {
            if (callback) callback({ success: false, error: result.error });
        }
    });

    socket.on('START_GAME', ({ } = {}, callback) => {
        const session = playerSessions.get(playerId);
        if (!session) {
            if (callback) callback({ success: false, error: '❌ 未连接到房间' });
            return;
        }
        const room = roomManager.getRoom(session.gameType, session.roomId);
        if (!room) {
            if (callback) callback({ success: false, error: '❌ 房间不存在' });
            return;
        }
        if (room.hostId !== playerId) {
            if (callback) callback({ success: false, error: '❌ 只有房主可以开始游戏' });
            return;
        }
        if (room.status !== 'lobby') {
            if (callback) callback({ success: false, error: '❌ 游戏已经在进行中' });
            return;
        }

        // 仅以已入座的玩家作为游戏参与者
        const seatedPlayers = roomManager.getSeatedPlayers(room);
        if (seatedPlayers.length !== room.settings.maxPlayers) {
            if (callback) callback({
                success: false,
                error: `❌ 需要 ${room.settings.maxPlayers} 人就座 (当前 ${seatedPlayers.length} 人)`
            });
            return;
        }

        room.status = 'playing';
        room.gameState = gameDispatcher.initializeGame(room.gameType, seatedPlayers, room);
        // Per-player redaction: each player gets a view of room.gameState
        // tailored to what they're allowed to see (own hand, deck lengths only).
        emitPerPlayer(room, 'GAME_STARTED', view => ({
            room: view,
            gameState: view.gameState,
            roomId: session.roomId,
        }));
        armTurnTimer(room);   // engine seeded turnDeadline in initializeGame
        if (callback) callback({ success: true });
    });

    socket.on('GAME_ACTION', (actionData) => {
        const session = playerSessions.get(playerId);
        if (!session) return;
        const room = roomManager.getRoom(session.gameType, session.roomId);

        if (room && room.status === 'playing') {
            // H4: trap engine exceptions so a malformed payload (or an engine
            // bug) returns a GAME_ERROR to the offending client instead of
            // killing the socket / crashing the process.
            let res;
            try {
                res = gameDispatcher.processGameAction(
                    room.gameType,
                    room.gameState,
                    playerId,
                    actionData
                );
            } catch (err) {
                logger.error('GAME_ACTION engine threw:', err);
                socket.emit('GAME_ERROR', '❌ 操作失败：服务端处理时出错');
                return;
            }

            if (res && res.error) {
                socket.emit('GAME_ERROR', res.error);
                return;
            }
            // Engine-emitted system chat messages (Catan Phase 3+). For each
            // string in res.chatMessages, broadcast a system NEW_CHAT_MESSAGE
            // alongside the state update.
            if (res && Array.isArray(res.chatMessages)) {
                const compositeRoomId = `${session.gameType}:${session.roomId}`;
                for (const text of res.chatMessages) {
                    io.to(compositeRoomId).emit('NEW_CHAT_MESSAGE', {
                        sender: '系统',
                        text,
                        time: Date.now(),
                        isSystem: true,
                    });
                }
            }
            // Private system messages (e.g. robber steal reveal): each entry is
            // delivered only to the sockets of its `playerIds`, so opponents never
            // see which specific card moved.
            if (res && Array.isArray(res.privateMessages)) {
                for (const pm of res.privateMessages) {
                    const targets = new Set(pm.playerIds || []);
                    if (targets.size === 0 || !pm.text) continue;
                    for (const player of room.players) {
                        if (player.socketId && targets.has(player.playerId)) {
                            io.to(player.socketId).emit('NEW_CHAT_MESSAGE', {
                                sender: '系统',
                                text: pm.text,
                                time: Date.now(),
                                isSystem: true,
                                isPrivate: true,
                            });
                        }
                    }
                }
            }
            // Recompute the deadline FIRST so the broadcast below carries the
            // fresh turnDeadline (clients sync their countdown from it); then
            // re-arm the server-side timer.
            gameDispatcher.refreshTurnDeadline(room.gameType, room.gameState);
            // Per-player redaction at the broadcast.
            emitPerPlayer(room, 'GAME_STATE_UPDATED', view => ({
                ...view.gameState,
                roomId: session.roomId,
            }));
            armTurnTimer(room);
        }
    });

    // ── DEV_SEED_STATE ─────────────────────────────────────────────────
    // Dev-only escape hatch for the debug-game tool: the host of an active
    // room may overwrite the live gameState with a prepared snapshot so the
    // debug session can jump to a target scenario without replaying setup.
    //
    // Guards (all required):
    //   • NODE_ENV !== 'production' — disabled entirely in prod builds.
    //   • Caller must be host of the room.
    //   • Room must be in 'playing' status (so room.gameState already exists
    //     and the broadcast path makes sense).
    socket.on('DEV_SEED_STATE', ({ roomId, gameType, gameState } = {}) => {
        if (process.env.NODE_ENV === 'production') return;
        if (!roomId || !gameType || !gameState) return;
        const room = roomManager.getRoom(gameType, roomId);
        if (!room || room.status !== 'playing') return;
        if (room.hostId !== playerId) return;
        room.gameState = gameState;
        gameDispatcher.refreshTurnDeadline(room.gameType, room.gameState);
        emitPerPlayer(room, 'GAME_STATE_UPDATED', view => ({
            ...view.gameState,
            roomId,
        }));
        armTurnTimer(room);
    });

    socket.on('RESTART_GAME', () => {
        const session = playerSessions.get(playerId);
        if (!session) return;
        const room = roomManager.getRoom(session.gameType, session.roomId);

        if (room && room.hostId === playerId && room.status === 'playing') {
            const seatedPlayers = roomManager.getSeatedPlayers(room);
            room.gameState = gameDispatcher.initializeGame(room.gameType, seatedPlayers, room);
            emitPerPlayer(room, 'GAME_STARTED', view => ({
                room: view,
                gameState: view.gameState,
                roomId: session.roomId,
            }));
            armTurnTimer(room);
            const compositeRoomId = `${session.gameType}:${session.roomId}`;
            io.to(compositeRoomId).emit('NEW_CHAT_MESSAGE', { sender: '系统', text: '房主重开了游戏', time: Date.now() });
        }
    });

    socket.on('END_GAME', () => {
        const session = playerSessions.get(playerId);
        if (!session) return;
        const room = roomManager.getRoom(session.gameType, session.roomId);

        if (room && room.hostId === playerId) {
            clearTurnTimer(`${session.gameType}:${session.roomId}`);
            room.status = 'lobby';
            room.gameState = null;
            // 终止游戏时让所有玩家回到观战状态，需要重新入座
            for (const p of room.players) {
                p.seated = false;
                p.seatIndex = null;
            }
            // After END_GAME, status=lobby and gameState=null so viewRoomForPlayer
            // is effectively a passthrough — but use emitPerPlayer for consistency.
            emitPerPlayer(room, 'ROOM_UPDATED', v => v);
            emitPerPlayer(room, 'FORCE_BACK_TO_ROOM', v => v);
        }
    });

    socket.on('PLAYER_REJOINED', () => {
        const session = playerSessions.get(playerId);
        if (!session) return;
        const room = roomManager.getRoom(session.gameType, session.roomId);
        if (!room) return;

        const player = room.players.find(p => p.playerId === playerId);
        if (player) {
            const compositeRoomId = `${session.gameType}:${session.roomId}`;
            io.to(compositeRoomId).emit('NEW_CHAT_MESSAGE', {
                sender: '系统',
                text: `${player.name} 已重新进入游戏`,
                time: Date.now()
            });
        }
    });

    socket.on('CHAT_MESSAGE', (text) => {
        const session = playerSessions.get(playerId);
        if (!session) return;
        const room = roomManager.getRoom(session.gameType, session.roomId);

        if (room && text.trim()) {
            const p = room.players.find(p => p.playerId === playerId);
            if (p) {
                const compositeRoomId = `${session.gameType}:${session.roomId}`;
                io.to(compositeRoomId).emit('NEW_CHAT_MESSAGE', {
                    sender: p.name,
                    text: text.substring(0, 100),
                    time: Date.now()
                });
            }
        }
    });

    socket.on('LEAVE_ROOM', () => {
        const session = playerSessions.get(playerId);
        if (!session) return;
        // Stale-socket guard (same reasoning as `disconnect`): a LEAVE_ROOM
        // from a superseded socket must not remove the live player.
        if (session.socketId !== socket.id) return;

        const result = roomManager.leaveRoom(session.gameType, session.roomId, playerId);
        playerSessions.delete(playerId);
        const compositeRoomId = `${session.gameType}:${session.roomId}`;
        socket.leave(compositeRoomId);

        if (result && !result.destroyed) {
            emitPerPlayer(result.room, 'ROOM_UPDATED', v => v);
        } else if (result && result.destroyed) {
            clearTurnTimer(compositeRoomId);
        }

        const playerRooms = roomManager.findRoomsByPlayerId(playerId);
        socket.emit('ACTIVE_ROOMS_INFO', playerRooms.map(r => viewRoomForPlayer(r, playerId)));
    });

    socket.on('disconnect', () => {
        const session = playerSessions.get(playerId);
        if (!session) return;
        // Stale-socket guard: a late disconnect from a superseded socket (the
        // player already rejoined on a newer socket) must NOT flip the live
        // player offline. Only act if this socket IS the player's current one.
        if (session.socketId !== socket.id) return;

        const room = roomManager.markPlayerOffline(session.gameType, session.roomId, playerId);
        playerSessions.delete(playerId);

        if (room) {
            emitPerPlayer(room, 'ROOM_UPDATED', v => v);
        }
    });
});

// ─────────────────────────────────────────────────────────────────────────
// Lifecycle: start() / stop()
// Exporting these lets integration tests start and tear down the server
// cleanly (no leaked sweep timer / open sockets between test files).
// ─────────────────────────────────────────────────────────────────────────

let sweepIntervalHandle = null;

async function start(port = process.env.PORT || 3000) {
    await roomManager.initialize();
    await gameDispatcher.initialize();
    await new Promise((resolve) => {
        server.listen(port, () => {
            logger.info(`Server Board Engines are FULLY LOADED on port ${server.address().port}`);
            resolve();
        });
    });

    // H5: 周期性扫描，销毁所有玩家都长时间离线的房间。
    // 默认阈值 24h、扫描间隔 1h — 友好对待长会话（朋友局开几个小时是正常）。
    // 测试或本地调试可通过 env var 缩短。
    const threshold = Number(process.env.ROOM_OFFLINE_TIMEOUT_MS) || 24 * 60 * 60 * 1000;
    const interval = Number(process.env.ROOM_SWEEP_INTERVAL_MS) || 60 * 60 * 1000;
    sweepIntervalHandle = setInterval(() => {
        const destroyed = roomManager.sweepInactiveRooms(threshold);
        if (destroyed.length > 0) {
            for (const d of destroyed) clearTurnTimer(`${d.gameType}:${d.roomId}`);
            logger.info(`Swept ${destroyed.length} inactive room(s):`, destroyed);
        }
    }, interval);
    // 守护进程定时器：在 Node 单线程退出时不阻塞进程结束（无活跃句柄即可退出）
    if (sweepIntervalHandle.unref) sweepIntervalHandle.unref();

    return server;
}

async function stop() {
    if (sweepIntervalHandle) {
        clearInterval(sweepIntervalHandle);
        sweepIntervalHandle = null;
    }
    for (const h of roomTimers.values()) clearTimeout(h);
    roomTimers.clear();
    await new Promise((resolve) => io.close(() => resolve()));
    await new Promise((resolve) => {
        if (!server.listening) return resolve();
        server.close(() => resolve());
    });
}

// 仅在直接 `node index.js` 启动时自启；被 require/import (测试) 时不自启。
// In ESM, the equivalent of `require.main === module` is comparing
// `import.meta.url` with the URL form of the entry script. start.cjs uses
// dynamic import('./index.js'), so this branch evaluates false there too —
// start.cjs handles invoking start() explicitly.
if (import.meta.url === pathToFileURL(process.argv[1]).href) {
    start();
}

export { app, server, io, start, stop, roomManager, gameDispatcher };
