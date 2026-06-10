import React, { createContext, useContext, useState, useEffect, useCallback } from 'react';
import { socket } from '../services/socket';
import { SERVER_EVENTS } from '@shared/events';

const RoomContext = createContext();

// 房间号只在 `gameType:roomId` 复合键下唯一（不同游戏可能撞出同一个 4 位
// 房号），所以所有查找/更新都必须同时匹配 gameType 与 id。
const sameRoom = (a, b) => a.id === b.id && a.gameType === b.gameType;

export const useRoom = () => {
    const context = useContext(RoomContext);
    if (!context) {
        throw new Error('useRoom must be used within a RoomProvider');
    }
    return context;
};

export const RoomProvider = ({ children }) => {
    const [activeRooms, setActiveRooms] = useState([]);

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

        socket.on(SERVER_EVENTS.ACTIVE_ROOMS_INFO, handleActiveRoomsInfo);
        socket.on(SERVER_EVENTS.ROOM_UPDATED, handleRoomUpdated);

        return () => {
            // 只移除自己注册的监听器，不影响其他组件
            socket.off(SERVER_EVENTS.ACTIVE_ROOMS_INFO, handleActiveRoomsInfo);
            socket.off(SERVER_EVENTS.ROOM_UPDATED, handleRoomUpdated);
        };
    }, []);

    const getActiveRoomByGame = useCallback((gameId) => {
        return activeRooms.find(r => r.gameType === gameId);
    }, [activeRooms]);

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
        activeRooms,
        setActiveRooms,
        getActiveRoomByGame,
        removeActiveRoom,
        updateActiveRoom
    };

    return (
        <RoomContext.Provider value={value}>
            {children}
        </RoomContext.Provider>
    );
};
