/**
 * shared/events.js — Socket 事件名的唯一权威表（前后端共享契约）。
 *
 * 所有 src 代码的 socket.emit / socket.on 必须引用这里的常量，禁止字符串
 * 字面量 —— typo 会变成引用错误（IDE 可跳转/重命名），且本表即为权威事件
 * 清单。测试文件例外：测试故意使用原始字符串，作为契约的"另一端"来兜底
 * 捕捉本表自身的 typo。
 *
 * Socket.io 保留事件（'connect' / 'disconnect' 等）不在此表，保持字面量。
 */

// 客户端 → 服务器
export const CLIENT_EVENTS = {
    // Read-only server clock ACK; never grants authority over a game deadline.
    SYNC_TIME: 'SYNC_TIME',
    // 房间生命周期
    JOIN_OR_CREATE_ROOM: 'JOIN_OR_CREATE_ROOM',
    REJOIN_ROOM: 'REJOIN_ROOM',
    LEAVE_ROOM: 'LEAVE_ROOM',
    RENAME: 'RENAME',
    CHANGE_SETTINGS: 'CHANGE_SETTINGS',
    // 座位
    TAKE_SEAT: 'TAKE_SEAT',
    LEAVE_SEAT: 'LEAVE_SEAT',
    // 对局
    START_GAME: 'START_GAME',
    GAME_ACTION: 'GAME_ACTION',
    RESTART_GAME: 'RESTART_GAME',
    END_GAME: 'END_GAME',
    PLAYER_REJOINED: 'PLAYER_REJOINED',
    // 聊天
    CHAT_MESSAGE: 'CHAT_MESSAGE',
    // 玩家互动（通用、跨游戏）：短 token 的临时反应（如「起哄」表情/喊话），
    // 服务端限流后原样广播，不进 gameState、不进聊天记录。
    SEND_REACTION: 'SEND_REACTION',
    // Dev-only（生产环境服务端直接忽略）
    DEV_SEED_STATE: 'DEV_SEED_STATE',
    DEV_DESTROY_ROOM: 'DEV_DESTROY_ROOM',
};

// 服务器 → 客户端
export const SERVER_EVENTS = {
    GAMES_AVAILABLE: 'GAMES_AVAILABLE',
    ACTIVE_ROOMS_INFO: 'ACTIVE_ROOMS_INFO',
    ROOM_UPDATED: 'ROOM_UPDATED',
    GAME_STARTED: 'GAME_STARTED',
    GAME_STATE_UPDATED: 'GAME_STATE_UPDATED',
    GAME_ERROR: 'GAME_ERROR',
    NEW_CHAT_MESSAGE: 'NEW_CHAT_MESSAGE',
    CHAT_HISTORY: 'CHAT_HISTORY',
    FORCE_BACK_TO_ROOM: 'FORCE_BACK_TO_ROOM',
    REJOIN_FAILED: 'REJOIN_FAILED',
    SESSION_TAKEOVER: 'SESSION_TAKEOVER',
    // 通用玩家反应广播（房间内所有人收到 { playerId, key, at }）。
    PLAYER_REACTION: 'PLAYER_REACTION',
};
