import { useState, useEffect, useEffectEvent, useRef } from 'react';
import {
    socket,
    setLastRoomContext,
    clearLastRoomContext,
    SOCKET_ACK_TIMEOUT_MS,
} from '@services/socket';
import { CLIENT_EVENTS, SERVER_EVENTS } from '@shared/events';

const mkSystemMsg = (text) => ({ sender: '系统', text, time: Date.now(), isSystem: true });

export function useGameState({
    roomId,
    gameId,
    initialGameState,
    onBackToLobby,
    onBackToRoom,
    onGameError,
}) {
    const [gameState, setGameState] = useState(initialGameState);
    const [errorMsg, setErrorMsg] = useState('');
    const notifyGameError = useEffectEvent(msg => onGameError?.(msg));
    // gameState.message 的系统消息在收到状态的事件回调里追加（而不是用
    // effect 监听 gameState.message —— effect 内同步 setState 会触发级联
    // 渲染）。初始状态自带的 message 在这里直接作为第一条聊天记录。
    const [chatLog, setChatLog] = useState(() =>
        initialGameState?.message ? [mkSystemMsg(initialGameState.message)] : []
    );

    // We separate the generic selection to be handled by the game component,
    // but the hook handles the standard socket callbacks.

    const chatContainerRef = useRef(null);

    // 服务器端的房间号始终是大写；URL 参数可能是小写（手动输入）。
    // 统一归一化，emit 与比较都用同一个值，避免静默丢弃状态更新。
    const normalizedRoomId = (roomId ?? initialGameState?.roomId)?.trim().toUpperCase();

    useEffect(() => {
        let active = true;

        const scrollChatSoon = () => {
            setTimeout(() => {
                if (chatContainerRef.current) {
                    chatContainerRef.current.scrollTop = chatContainerRef.current.scrollHeight;
                }
            }, 100);
        };

        // 把 state.message 追加为系统聊天行（与上一条相同则去重，
        // 避免重连重播同一条消息时刷屏）。
        const appendStateMessage = (msg) => {
            if (!msg) return;
            setChatLog(prev => {
                const lastMsg = prev[prev.length - 1];
                if (lastMsg && lastMsg.isSystem && lastMsg.text === msg) return prev;
                return [...prev, mkSystemMsg(msg)];
            });
            scrollChatSoon();
        };

        const handleUpdate = (state) => {
            if (state.roomId && state.roomId !== normalizedRoomId) return;
            setGameState(state);
            appendStateMessage(state?.message);
            setErrorMsg('');
        };

        const handleError = (msg) => {
            notifyGameError(msg);
            setErrorMsg(msg);
            setTimeout(() => setErrorMsg(''), 4000);
        };

        const handleChat = (msgObj) => {
            setChatLog(prev => [...prev, msgObj]);
            scrollChatSoon();
        };

        const handleGameRestart = ({ gameState: newState, roomId: incomingRoomId }) => {
            if (incomingRoomId && incomingRoomId !== normalizedRoomId) return;
            setGameState(newState);
            appendStateMessage(newState?.message);
            setErrorMsg('');
        };

        const handleForceBack = (room) => {
            if (room && room.id !== normalizedRoomId) return;
            if (onBackToRoom) {
                onBackToRoom(room);
            } else {
                onBackToLobby();
            }
        };

        socket.on(SERVER_EVENTS.GAME_STATE_UPDATED, handleUpdate);
        socket.on(SERVER_EVENTS.GAME_STARTED, handleGameRestart);
        socket.on(SERVER_EVENTS.GAME_ERROR, handleError);
        socket.on(SERVER_EVENTS.NEW_CHAT_MESSAGE, handleChat);
        socket.on(SERVER_EVENTS.FORCE_BACK_TO_ROOM, handleForceBack);
        socket.on(SERVER_EVENTS.REJOIN_FAILED, handleForceBack);

        socket.timeout(SOCKET_ACK_TIMEOUT_MS).emit(
            CLIENT_EVENTS.REJOIN_ROOM,
            { roomId: normalizedRoomId, gameId },
            (timeoutError, response) => {
                if (!active) return;
                if (timeoutError) {
                    setErrorMsg('连接服务器超时，请检查网络后重试');
                } else if (response?.success) {
                    setLastRoomContext({ roomId: normalizedRoomId, gameId });
                }
            },
        );

        return () => {
            active = false;
            socket.off(SERVER_EVENTS.GAME_STATE_UPDATED, handleUpdate);
            socket.off(SERVER_EVENTS.GAME_STARTED, handleGameRestart);
            socket.off(SERVER_EVENTS.GAME_ERROR, handleError);
            socket.off(SERVER_EVENTS.NEW_CHAT_MESSAGE, handleChat);
            socket.off(SERVER_EVENTS.FORCE_BACK_TO_ROOM, handleForceBack);
            socket.off(SERVER_EVENTS.REJOIN_FAILED, handleForceBack);
            clearLastRoomContext();
        };
    }, [normalizedRoomId, gameId, onBackToLobby, onBackToRoom]);

    const sendChat = (text) => {
        if (text.trim()) {
            socket.emit(CLIENT_EVENTS.CHAT_MESSAGE, text);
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
