import React, { createContext, useContext, useState, useEffect, useCallback } from 'react';
import { socket } from '../services/socket';

const RoomContext = createContext();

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
                const index = prev.findIndex(r => r.id === updatedRoom.id);
                if (index !== -1) {
                    const newList = [...prev];
                    newList[index] = updatedRoom;
                    return newList;
                } else {
                    return [...prev, updatedRoom];
                }
            });
        };

        socket.on('ACTIVE_ROOMS_INFO', handleActiveRoomsInfo);
        socket.on('ROOM_UPDATED', handleRoomUpdated);

        return () => {
            // 只移除自己注册的监听器，不影响其他组件
            socket.off('ACTIVE_ROOMS_INFO', handleActiveRoomsInfo);
            socket.off('ROOM_UPDATED', handleRoomUpdated);
        };
    }, []);

    const getActiveRoomByGame = useCallback((gameId) => {
        return activeRooms.find(r => r.gameType === gameId);
    }, [activeRooms]);

    const removeActiveRoom = useCallback((roomId) => {
        setActiveRooms(prev => prev.filter(r => r.id !== roomId));
    }, []);

    const updateActiveRoom = useCallback((updatedRoom) => {
        setActiveRooms(prev => {
            const index = prev.findIndex(r => r.id === updatedRoom.id);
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
