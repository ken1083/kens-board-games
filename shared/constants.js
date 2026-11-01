/**
 * shared/constants.js
 * 前后端共享的常量定义
 */

// 玩家颜色 (全局配置)
const PLAYER_COLORS = ['#ff3b30', '#007aff', '#8d30ff', '#34c759', '#ff9500', '#a66a3f', '#00a896', '#ff2d8d', '#5ac8fa'];
// Unicode code points, shared by the composer and server (a basic emoji counts once).
const CHAT_MAX_CHARACTERS = 100;
const CHAT_HISTORY_LIMIT = 500;
const MAX_ROOM_MEMBERS = 20;

// 注：事件名常量在 shared/events.js（唯一权威表）。
// 旧的 GAME_TYPES / ROOM_STATUS / SOCKET_EVENTS 因零引用已删除。

export {
    PLAYER_COLORS,
    CHAT_MAX_CHARACTERS,
    CHAT_HISTORY_LIMIT,
    MAX_ROOM_MEMBERS
};
