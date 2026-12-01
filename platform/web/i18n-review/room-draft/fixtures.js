// This module is appended only to the isolated draft server's Socket module.
import { getPlayerId } from '../../src/hooks/useIdentity.js';
import { GAME_REGISTRY } from '../../../../shared/game-registry.js';

export const sceneChoices = [
    ['host-open', '房主／未坐满'], ['spectator', '观战／空位'], ['host-unseated', '未入座的房主'],
    ['nonhost-seated', '非房主／已入座'], ['host-full', '房主／已坐满'], ['host-offline', '离线座位／开始确认'],
    ['shrink', '人数缩减／确认与结果'], ['affected', '自己的座位被移除'],
    ['playing-seated', '进行中／已入座'], ['playing-spectator', '进行中／观战'],
    ['disconnected', '连接断开'], ['recovering', '房间恢复等待'], ['recovery-timeout', '恢复超时'],
    ['recovery-denied', '恢复拒绝'], ['recovery-fallback', '恢复默认失败'], ['server-feedback', '服务端反馈候选'],
];

export function installRoomFixtures(socket, CLIENT_EVENTS, SERVER_EVENTS) {
    const query = new URLSearchParams(location.search);
    const scene = query.get('roomScene') || 'host-open';
    const gameId = location.pathname.split('/')[1];
    const game = GAME_REGISTRY.find(item => item.id === gameId) || GAME_REGISTRY.find(item => item.id === 'for-sale');
    let room;
    let nextError;
    let refuseNextRejoin = false;
    let timedOut = false;
    const calls = [];
    const inbound = (event, payload) => socket.listeners(event).forEach(listener => listener(payload));
    function publish() { inbound(SERVER_EVENTS.ROOM_UPDATED, structuredClone(room)); }
    function makeRoom() {
        const self = getPlayerId();
        const capacity = ['shrink', 'affected'].includes(scene) ? 6 : Math.max(3, game.gamePlay.minPlayers);
        const maxPlayers = Math.min(capacity, game.gamePlay.maxPlayers);
        const host = ['spectator', 'nonhost-seated', 'affected', 'playing-spectator'].includes(scene) ? 'draft-mira' : self;
        const names = { [self]: 'Ken', 'draft-mira': 'Mira', 'draft-lee': 'Lee、Jr', 'draft-june': 'June <&>' };
        let seated = [self, 'draft-mira'];
        if (scene === 'nonhost-seated') seated = ['draft-mira', self];
        if (['spectator', 'host-unseated', 'playing-spectator'].includes(scene)) seated = ['draft-mira', 'draft-lee'];
        if (['host-full', 'host-offline', 'playing-seated', 'server-feedback'].includes(scene)) seated = [self, 'draft-mira', 'draft-lee'].slice(0, maxPlayers);
        if (scene === 'playing-spectator') seated = ['draft-mira', 'draft-lee', 'draft-june'].slice(0, maxPlayers);
        let players = Object.entries(names).map(([playerId, name]) => ({ playerId, name, online: true,
            seated: seated.includes(playerId), seatIndex: seated.includes(playerId) ? seated.indexOf(playerId) : null,
            isHost: playerId === host,
        }));
        if (['shrink', 'affected'].includes(scene)) players = players.map((player, index) => ({ ...player, seated: true,
            seatIndex: scene === 'affected' && player.playerId === self ? 5 : index === 2 ? 4 : index,
        }));
        else if (scene === 'host-offline') players.find(player => player.playerId === 'draft-lee').online = false;
        else if (scene === 'host-open' || scene === 'spectator') players.find(player => player.playerId === 'draft-june').online = false;
        return { id: 'DRAF', gameType: game.id, hostId: host, status: scene.startsWith('playing') ? 'playing' : 'lobby',
            settings: { maxPlayers, mode: game.gamePlay.defaultMode,
                [game.id]: Object.fromEntries((game.variants || []).map(variant => [variant.key, variant.default])),
            }, players, chat: [], gameState: null,
        };
    }
    function ensureRoom() { room ||= makeRoom(); return room; }
    function resize(maxPlayers) {
        ensureRoom();
        room.settings.maxPlayers = maxPlayers;
        room.players = room.players.map(player => player.seated && player.seatIndex >= maxPlayers
            ? { ...player, seated: false, seatIndex: null } : player);
        publish();
    }
    socket.connected = false;
    socket.connect = () => {
        socket.connected = true;
        queueMicrotask(() => { inbound('connect'); inbound(SERVER_EVENTS.GAMES_AVAILABLE, GAME_REGISTRY.map(item => item.id)); });
        return socket;
    };
    socket.disconnect = () => { socket.connected = false; inbound('disconnect', 'draft fixture'); return socket; };
    socket.emit = (event, payload, callback) => {
        socket.flags = {};
        calls.push({ event, payload });
        ensureRoom();
        if (event === CLIENT_EVENTS.REJOIN_ROOM) {
            if (scene === 'recovering' && !timedOut) return socket;
            const firstAttempt = !timedOut;
            const refused = refuseNextRejoin;
            refuseNextRejoin = false;
            setTimeout(() => {
                if (refused) {
                    callback?.(null, { success: false, code: 'game_unavailable' });
                    return;
                }
                if (scene === 'recovery-timeout' && firstAttempt) { timedOut = true; callback?.(new Error('Draft timeout')); return; }
                if (scene === 'recovery-fallback' && firstAttempt) { timedOut = true; callback?.(null, { success: false }); return; }
                if (scene === 'recovery-denied' && firstAttempt) {
                    timedOut = true; callback?.(null, { success: false, code: 'room_or_member_not_found' }); return;
                }
                callback?.(null, { success: true }); publish();
                if (scene === 'disconnected') socket.disconnect();
            }, 20);
            return socket;
        }
        if (nextError && [CLIENT_EVENTS.START_GAME, CLIENT_EVENTS.TAKE_SEAT, CLIENT_EVENTS.LEAVE_SEAT].includes(event)) {
            const code = nextError; nextError = null;
            queueMicrotask(() => callback?.({ success: false, ...(code === 'fallback' ? {} : { code }) }));
            return socket;
        }
        if (event === CLIENT_EVENTS.CHANGE_SETTINGS) {
            if ('maxPlayers' in payload) resize(payload.maxPlayers);
            else { for (const [key, value] of Object.entries(payload)) room.settings[key] = typeof value === 'object' ? { ...room.settings[key], ...value } : value; publish(); }
        } else if (event === CLIENT_EVENTS.TAKE_SEAT) {
            room.players = room.players.map(player => player.playerId === getPlayerId() ? { ...player, seated: true, seatIndex: payload.seatIndex } : player);
            callback?.({ success: true }); publish();
        } else if (event === CLIENT_EVENTS.LEAVE_SEAT) {
            room.players = room.players.map(player => player.playerId === getPlayerId() ? { ...player, seated: false, seatIndex: null } : player);
            callback?.({ success: true }); publish();
        } else if (event === CLIENT_EVENTS.RENAME) {
            room.players = room.players.map(player => player.playerId === getPlayerId() ? { ...player, name: payload } : player); publish();
        } else if (event === CLIENT_EVENTS.START_GAME) {
            if (scene === 'server-feedback') {
                callback?.({ success: false, code: query.get('feedback') || 'host_only_start', params: { required: 3, count: 2 } });
            } else { callback?.({ success: true }); room.status = 'playing'; publish(); }
        }
        return socket;
    };
    window.__roomDraft = {
        calls, scene, snapshot: () => structuredClone(ensureRoom()),
        resize, publish,
        feedback: code => { nextError = code; },
        disconnect: () => socket.disconnect(),
        reconnect: () => { timedOut = true; socket.connect(); publish(); },
        reconnectWithRefusal: () => {
            refuseNextRejoin = true;
            socket.disconnect();
            socket.connect();
        },
        connectionCapacity: () => inbound('connect_error', {
            context: { responseText: JSON.stringify({ message: 'server capacity reached' }) },
        }),
        changeRoster: () => { ensureRoom(); room.players = room.players.map(player => player.playerId === 'draft-lee' ? { ...player, seated: false, seatIndex: null } : player); publish(); },
        membershipLost: () => inbound(SERVER_EVENTS.REJOIN_FAILED),
    };
}
