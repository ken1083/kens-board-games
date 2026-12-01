/**
 * socket.js - Socket.io 客户端配置和初始化
 *
 * 职责：
 * 1. 创建Socket.io客户端实例
 * 2. 配置服务器连接地址（开发environment vs 生产environment）
 * 3. 管理房间上下文（用于重连后重新加入房间）
 * 4. 管理不活跃标签页状态（多标签页取代）
 * 5. 导出socket实例供整个应用使用
 *
 * Preview 模式（仅开发使用）：
 *   通过 setPreviewMode(true) 启用后，所有 socket.emit(...) 调用变为 no-op。
 *   服务器完全收不到任何东西，不会有 GAME_ERROR / REJOIN_FAILED 等回流。
 *   listeners 仍然注册（保持卸载逻辑一致），但 server 不会推送给本 socket。
 *   退出 preview 时务必 setPreviewMode(false)，恢复正常的 emit 行为。
 */

import { io } from 'socket.io-client';
import { CLIENT_EVENTS, SERVER_EVENTS } from '@shared/events';

export const SOCKET_ACK_TIMEOUT_MS = 8_000;

export const socket = io(import.meta.env.VITE_SOCKET_URL || '', {
  autoConnect: false,
});

// ─── Preview mode: globally no-op socket.emit ────────────────────────────────
// We swap socket.emit on the instance itself so EVERY callsite in the codebase
// (Battle Line, Treasure Hunt, Marrakech, useGameState, …) automatically
// becomes a no-op without touching each emit call individually.

let _previewMode = false;
const _realEmit = socket.emit.bind(socket);

socket.emit = function previewAwareEmit(...args) {
    if (_previewMode) {
        // Socket.IO normally consumes these per-emit modifiers. Keeping a
        // swallowed timeout/volatile flag would change the next live emit/ack.
        socket.flags = {};
        return socket;
    }
    return _realEmit(...args);
};

export function setPreviewMode(value) {
    _previewMode = !!value;
}

export function emitSocketMaintenance(...args) {
    return _realEmit(...args);
}

export function isPreviewMode() {
    return _previewMode;
}

// ─── Last room context: auto-rejoin on reconnect ──────────────────────────────
// When the client reconnects (refresh, network blip, etc), we re-emit REJOIN_ROOM
// using the lastRoomContext to restore the session.

let _lastRoomContext = null;

export function setLastRoomContext(context, rejoin) {
    _lastRoomContext = { context, rejoin };
}

export function clearLastRoomContext() {
    _lastRoomContext = null;
}

socket.on('connect', () => {
    // Inactive-tab gate: once this tab has been superseded (SESSION_TAKEOVER),
    // it must NOT re-emit REJOIN_ROOM on auto-reconnect — that would steal the
    // session back from the new active tab (ping-pong). Cleared only by a full
    // page reload, which is the explicit "make this tab active again" gesture.
    if (_isInactiveTab) return;
    if (_lastRoomContext && !_previewMode) {
        const { context, rejoin } = _lastRoomContext;
        if (rejoin) rejoin();
        else socket.emit(CLIENT_EVENTS.REJOIN_ROOM, context);
    }
});

// ─── Inactive tab state: SESSION_TAKEOVER listener ───────────────────────────
// When a newer tab takes over the session, this tab marks itself inactive and
// does not ping-pong the session back via reconnect listeners.

let _isInactiveTab = false;
const _inactiveTabSubscribers = new Set();

socket.on(SERVER_EVENTS.SESSION_TAKEOVER, () => {
    _isInactiveTab = true;
    _inactiveTabSubscribers.forEach(cb => cb(true));
});

export function isInactiveTabActive() {
    return _isInactiveTab;
}

export function subscribeInactiveTab(callback) {
    _inactiveTabSubscribers.add(callback);
    return () => _inactiveTabSubscribers.delete(callback);
}
