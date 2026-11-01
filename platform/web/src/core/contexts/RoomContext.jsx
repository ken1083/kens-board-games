import React, { createContext, useContext, useState, useEffect, useCallback } from 'react';
import { socket } from '../services/socket';
import { useIdentity } from '@hooks/useIdentity';
import { SERVER_EVENTS } from '@shared/events';
import PersistentNotice from '../../components/PersistentNotice';

const RoomContext = createContext();
const CAPACITY_ERROR_MESSAGE = '服务器当前连接人数已满，请稍后重试。';

const isSocketCapacityError = (error) => {
    try {
        return JSON.parse(error?.context?.responseText)?.message === 'server capacity reached';
    } catch {
        return false;
    }
};

// 房间号只在 `gameType:roomId` 复合键下唯一（不同游戏可能撞出同一个 4 位
// 房号），所以所有查找/更新都必须同时匹配 gameType 与 id。
const sameRoom = (a, b) => a.id === b.id && a.gameType === b.gameType;

// 当前观看者在某房间里的"最近加入时刻"。用于把房间按"最近在最上"排序。
// 房间快照里的 players[] 始终带本人的记录（只有 gameState 会被 redact）。
const myLastJoinedAt = (room, playerId) =>
    room.players?.find(p => p.playerId === playerId)?.lastJoinedAt ?? 0;

export const useRoom = () => {
    const context = useContext(RoomContext);
    if (!context) {
        throw new Error('useRoom must be used within a RoomProvider');
    }
    return context;
};

export const RoomProvider = ({ children }) => {
    const [activeRooms, setActiveRooms] = useState([]);
    const [connectionError, setConnectionError] = useState('');
    const [availableGameIds, setAvailableGameIds] = useState(null);
    const playerId = useIdentity();

    useEffect(() => {
        // ⚠️ 必须用命名函数引用，否则 socket.off('event') 会移除该事件的所有监听器
        // (包括 Room.jsx 等其他组件注册的)，导致他们静默失效。
        const handleActiveRoomsInfo = (rooms) => {
            setActiveRooms(rooms);
        };

        const handleRoomUpdated = (updatedRoom) => {
            setActiveRooms(prev => {
                const index = prev.findIndex(r => sameRoom(r, updatedRoom));
                if (index !== -1) {
                    const newList = [...prev];
                    newList[index] = updatedRoom;
                    return newList;
                } else {
                    return [...prev, updatedRoom];
                }
            });
        };

        const handleConnectError = (error) => {
            if (isSocketCapacityError(error)) setConnectionError(CAPACITY_ERROR_MESSAGE);
        };

        const handleGamesAvailable = ids => setAvailableGameIds(ids);
        const handleConnect = () => {
            setConnectionError('');
            setAvailableGameIds(null);
        };

        socket.on(SERVER_EVENTS.ACTIVE_ROOMS_INFO, handleActiveRoomsInfo);
        socket.on(SERVER_EVENTS.ROOM_UPDATED, handleRoomUpdated);
        socket.on(SERVER_EVENTS.GAMES_AVAILABLE, handleGamesAvailable);
        socket.on('connect_error', handleConnectError);
        socket.on('connect', handleConnect);
        if (!socket.connected) socket.connect();

        return () => {
            // 只移除自己注册的监听器，不影响其他组件
            socket.off(SERVER_EVENTS.ACTIVE_ROOMS_INFO, handleActiveRoomsInfo);
            socket.off(SERVER_EVENTS.ROOM_UPDATED, handleRoomUpdated);
            socket.off(SERVER_EVENTS.GAMES_AVAILABLE, handleGamesAvailable);
            socket.off('connect_error', handleConnectError);
            socket.off('connect', handleConnect);
        };
    }, []);

    // Memberships survive room switches; list all rooms with the most recent first.
    const getActiveRoomsByGame = useCallback((gameId) => {
        return activeRooms
            .filter(r => r.gameType === gameId)
            .sort((a, b) => myLastJoinedAt(b, playerId) - myLastJoinedAt(a, playerId));
    }, [activeRooms, playerId]);

    const removeActiveRoom = useCallback((roomId, gameType) => {
        setActiveRooms(prev => prev.filter(r =>
            !(r.id === roomId && (gameType == null || r.gameType === gameType))
        ));
    }, []);

    const updateActiveRoom = useCallback((updatedRoom) => {
        setActiveRooms(prev => {
            const index = prev.findIndex(r => sameRoom(r, updatedRoom));
            if (index !== -1) {
                const newList = [...prev];
                newList[index] = updatedRoom;
                return newList;
            } else {
                return [...prev, updatedRoom];
            }
        });
    }, []);

    const value = {
        availableGameIds,
        activeRooms,
        setActiveRooms,
        getActiveRoomsByGame,
        removeActiveRoom,
        updateActiveRoom
    };

    return (
        <RoomContext.Provider value={value}>
            {connectionError && (
                <PersistentNotice>
                    <div role="alert" className="rounded-xl bg-red-600 px-4 py-3 text-center font-semibold text-white shadow-lg [overflow-wrap:anywhere]">
                        {connectionError}
                    </div>
                </PersistentNotice>
            )}
            {children}
        </RoomContext.Provider>
    );
};
