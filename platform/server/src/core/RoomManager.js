class RoomManager {
    constructor() {
        this.rooms = new Map();
        this.gameRegistry = [];
    }

    async initialize() {
        try {
            const registryModule = await import('../../../../shared/game-registry.js');
            this.gameRegistry = registryModule.GAME_REGISTRY;
            console.log('✅ RoomManager registry loaded');
        } catch (error) {
            console.error('❌ RoomManager failed to load registry:', error);
        }
    }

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
        const roomId = forcedRoomId ? forcedRoomId.toUpperCase() : this.generateRoomId(gameType);
        const roomKey = `${gameType}:${roomId}`;

        const gameDef = this.gameRegistry.find(g => g.id === gameType);
        const initialMaxPlayers = gameDef?.gamePlay?.maxPlayers || 2;

        const room = {
            id: roomId,
            gameType: gameType,
            hostId: hostPlayerId,
            status: 'lobby',
            settings: { maxPlayers: initialMaxPlayers },
            players: [
                {
                    playerId: hostPlayerId,
                    socketId: hostSocketId,
                    name: hostName.substring(0, 15),
                    isHost: true,
                    online: true,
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
        return this.rooms.get(`${gameType}:${roomId}`);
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
        const roomKey = `${gameType}:${roomId}`;
        let room = this.rooms.get(roomKey);

        if (!room) {
            console.log(`[+] 连进未建立的房间 ${roomId} (${gameType})，现已自动开创它。`);
            room = this.createRoom(playerId, socketId, playerName, gameType, roomId);
            return { room, isNew: true };
        }

        const existingPlayer = room.players.find(p => p.playerId === playerId);
        if (existingPlayer) {
            existingPlayer.socketId = socketId;
            existingPlayer.online = true;
            return { room, isNew: false, isRejoin: true };
        }

        if (room.status !== 'lobby') {
            // 游戏进行中允许后来者进入观战，但不能入座
            // 简单处理：拒绝加入正在游戏中的房间
            return { error: '❌ 这个房间的游戏早就开始了，不可硬闯！' };
        }

        let finalName = playerName.substring(0, 15);
        if (room.players.some(p => p.name === finalName)) {
            finalName = finalName + ' (2)';
        }

        room.players.push({
            playerId,
            socketId,
            name: finalName,
            isHost: false,
            online: true,
            seated: false,      // 新加入默认观战
            seatIndex: null
        });
        console.log(`[+] 玩家 ${playerId} 用名字 ${finalName} 加入房间 ${roomId} (${gameType}) 作为观战者`);
        return { room, isNew: false, isRejoin: false };
    }

    rejoinRoom(gameType, roomId, playerId, socketId) {
        const room = this.rooms.get(`${gameType}:${roomId}`);
        if (!room) return null;

        const player = room.players.find(p => p.playerId === playerId);
        if (player) {
            player.socketId = socketId;
            player.online = true;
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
        }
        return room;
    }

    renamePlayer(gameType, roomId, playerId, newName) {
        const room = this.rooms.get(`${gameType}:${roomId}`);
        if (!room) return false;

        const player = room.players.find(p => p.playerId === playerId);
        if (player) {
            player.name = newName.substring(0, 15);
            return true;
        }
        return false;
    }

    updateSettings(gameType, roomId, playerId, newSettings) {
        const room = this.rooms.get(`${gameType}:${roomId}`);
        if (!room) return false;
        if (room.hostId !== playerId) return false;
        if (room.status !== 'lobby') return false;

        const oldMax = room.settings.maxPlayers;
        room.settings = { ...room.settings, ...newSettings };

        // 如果 maxPlayers 缩小了，把超出新范围的座位的玩家踢回观战
        if (typeof newSettings.maxPlayers === 'number' && newSettings.maxPlayers < oldMax) {
            for (const p of room.players) {
                if (p.seated && typeof p.seatIndex === 'number' && p.seatIndex >= newSettings.maxPlayers) {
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

        room.players = room.players.filter(p => p.playerId !== playerId);

        if (room.players.length === 0) {
            this.rooms.delete(`${gameType}:${roomId}`);
            return { destroyed: true };
        }

        if (room.hostId === playerId && room.players.length > 0) {
            room.hostId = room.players[0].playerId;
            room.players[0].isHost = true;
        }

        return { destroyed: false, room };
    }

    // ─── 座位 / 观战 ─────────────────────────────────────────────────────────

    /**
     * 入座
     * @returns {{ success: boolean, error?: string, room?: Room }}
     */
    takeSeat(gameType, roomId, playerId, seatIndex) {
        const room = this.rooms.get(`${gameType}:${roomId}`);
        if (!room) return { success: false, error: '❌ 房间不存在' };
        if (room.status !== 'lobby') return { success: false, error: '❌ 游戏已开始，无法入座' };

        const maxSeats = room.settings.maxPlayers;
        if (typeof seatIndex !== 'number' || seatIndex < 0 || seatIndex >= maxSeats) {
            return { success: false, error: '❌ 无效的座位' };
        }

        const player = room.players.find(p => p.playerId === playerId);
        if (!player) return { success: false, error: '❌ 你不在这个房间里' };

        // 该座位已被占了？
        const occupant = room.players.find(p => p.seated && p.seatIndex === seatIndex);
        if (occupant) {
            // 自己点自己的座位 — no-op 成功
            if (occupant.playerId === playerId) return { success: true, room };
            return { success: false, error: '❌ 该座位已被占用' };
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
        if (!room) return { success: false, error: '❌ 房间不存在' };
        if (room.status !== 'lobby') return { success: false, error: '❌ 游戏已开始，无法离座' };

        const player = room.players.find(p => p.playerId === playerId);
        if (!player) return { success: false, error: '❌ 你不在这个房间里' };
        if (!player.seated) return { success: false, error: '❌ 你还没入座' };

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

module.exports = new RoomManager();
