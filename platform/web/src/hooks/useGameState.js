import { useState, useEffect, useRef } from 'react';
import { socket, setLastRoomContext, clearLastRoomContext } from '@services/socket';

export function useGameState({
    roomId,
    gameId,
    initialGameState,
    onBackToLobby,
    onBackToRoom
}) {
    const [gameState, setGameState] = useState(initialGameState);
    const [errorMsg, setErrorMsg] = useState('');
    const [chatLog, setChatLog] = useState([]);
    
    // We separate the generic selection to be handled by the game component,
    // but the hook handles the standard socket callbacks.

    const chatContainerRef = useRef(null);

    useEffect(() => {
        const handleUpdate = (state) => {
            if (state.roomId && state.roomId !== roomId) return;
            setGameState(state);
            setErrorMsg('');
        };

        const handleError = (msg) => {
            setErrorMsg(msg);
            setTimeout(() => setErrorMsg(''), 4000);
        };

        const handleChat = (msgObj) => {
            setChatLog(prev => [...prev, msgObj]);
            setTimeout(() => {
                if (chatContainerRef.current) {
                    chatContainerRef.current.scrollTop = chatContainerRef.current.scrollHeight;
                }
            }, 100);
        };

        const handleGameRestart = ({ gameState: newState, roomId: incomingRoomId }) => {
            if (incomingRoomId && incomingRoomId !== roomId) return;
            setGameState(newState);
            setErrorMsg('');
        };

        const handleForceBack = (room) => {
            if (room && room.id !== roomId) return;
            if (onBackToRoom) {
                onBackToRoom(room);
            } else {
                onBackToLobby();
            }
        };

        socket.on('GAME_STATE_UPDATED', handleUpdate);
        socket.on('GAME_STARTED', handleGameRestart);
        socket.on('GAME_ERROR', handleError);
        socket.on('NEW_CHAT_MESSAGE', handleChat);
        socket.on('FORCE_BACK_TO_ROOM', handleForceBack);

        if (!socket.connected) socket.connect();
        socket.emit('REJOIN_ROOM', { roomId: roomId?.trim().toUpperCase(), gameId });
        setLastRoomContext({ roomId: roomId?.trim().toUpperCase(), gameId });

        return () => {
            socket.off('GAME_STATE_UPDATED', handleUpdate);
            socket.off('GAME_STARTED', handleGameRestart);
            socket.off('GAME_ERROR', handleError);
            socket.off('NEW_CHAT_MESSAGE', handleChat);
            socket.off('FORCE_BACK_TO_ROOM', handleForceBack);
            clearLastRoomContext();
        };
    }, [roomId, gameId, onBackToLobby, onBackToRoom]);

    useEffect(() => {
        if (gameState?.message) {
            setChatLog(prev => {
                const lastMsg = prev[prev.length - 1];
                if (lastMsg && lastMsg.isSystem && lastMsg.text === gameState.message) {
                    return prev;
                }
                return [...prev, {
                    sender: '系统',
                    text: gameState.message,
                    time: Date.now(),
                    isSystem: true
                }];
            });
            setTimeout(() => {
                if (chatContainerRef.current) {
                    chatContainerRef.current.scrollTop = chatContainerRef.current.scrollHeight;
                }
            }, 100);
        }
    }, [gameState?.message]);

    const sendChat = (text) => {
        if (text.trim()) {
            socket.emit('CHAT_MESSAGE', text);
        }
    };

    return {
        gameState,
        setGameState,
        errorMsg,
        setErrorMsg,
        chatLog,
        chatContainerRef,
        sendChat
    };
}
