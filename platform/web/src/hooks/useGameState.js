import { useCallback, useState, useEffect, useEffectEvent, useRef } from 'react';
import {
    socket,
    setLastRoomContext,
    clearLastRoomContext,
    SOCKET_ACK_TIMEOUT_MS,
    isPreviewMode,
} from '@services/socket';
import { CLIENT_EVENTS, SERVER_EVENTS } from '@shared/events';
import { GAME_ERROR_CODES } from '@shared/game-error-codes.js';
import { FOR_SALE_ERROR_KEYS } from '../../../../games/for-sale/shared/feedback.js';
import { readTreasureHuntStateRecord, TREASURE_HUNT_ERROR_KEYS } from '../../../../games/treasure-hunt/shared/feedback.js';
import { readMarrakechStateRecord, MARRAKECH_ERROR_KEYS } from '../../../../games/marrakech/shared/feedback.js';
import { readNoThanksStateRecord, NO_THANKS_ERROR_KEYS } from '../../../../games/no-thanks/shared/feedback.js';
import { HIGH_SOCIETY_ERROR_KEYS } from '../../../../games/high-society/shared/feedback.js';
import { BATTLE_LINE_ERROR_KEYS, readPublicBattleLineRecord } from '../../../../games/battle-line/shared/feedback.js';
import { readCatanStateRecord } from '../../../../games/catan/shared/feedback.js';
import { mergeChatMessages } from '../lib/chat-history.js';
import { useCopy } from '../i18n/useCopy.js';
import { roomRequestFailure } from '../i18n/roomCopy.js';

const sharedErrorCodes = new Set(Object.values(GAME_ERROR_CODES));

function previewStateMessage(state, gameId) {
    const text = state?.message;
    const message = gameId === 'treasure-hunt' ? readTreasureHuntStateRecord(state)
        : gameId === 'marrakech' ? readMarrakechStateRecord(state)
            : gameId === 'no-thanks' ? readNoThanksStateRecord(state)
                : gameId === 'battle-line' ? readPublicBattleLineRecord(state?.messageDescriptor)
                    : gameId === 'catan' ? readCatanStateRecord(state) : null;
    return text || message ? { sender: '系统', text, time: Date.now(), isSystem: true, gameId, message } : null;
}

export function useGameState({
    roomId,
    gameId,
    initialGameState,
    onBackToLobby,
    onBackToRoom,
    onGameError,
}) {
    const [gameState, setGameState] = useState(initialGameState);
    const t = useCopy();
    const [errorMessage, setErrorMsgState] = useState('');
    const [errorEvent, setErrorEvent] = useState(null);
    const setErrorMsg = useCallback(message => {
        if (message) setErrorEvent(previous => ({
            message,
            revision: (previous?.revision ?? 0) + 1,
        }));
        setErrorMsgState(message);
    }, []);
    // Shared failures arrive as raw server text; games get the player's language instead.
    const notifyGameError = useEffectEvent((msg, code) => onGameError?.(
        sharedErrorCodes.has(code) ? t(`common:gameFeedback.errors.${code}`) : msg));
    // Live state hints arrive as server-owned chat records. Only frozen preview
    // scenarios synthesize them locally; replaying a state must not duplicate chat.
    const [chatLog, setChatLog] = useState(() => {
        const message = isPreviewMode() ? previewStateMessage(initialGameState, gameId) : null;
        return message ? mergeChatMessages([], [message]) : [];
    });
    const historyLoaded = useRef({ roomKey: null, historyId: null });

    // We separate the generic selection to be handled by the game component,
    // but the hook handles the standard socket callbacks.

    const chatContainerRef = useRef(null);

    // 服务器端的房间号始终是大写；URL 参数可能是小写（手动输入）。
    // 统一归一化，emit 与比较都用同一个值，避免静默丢弃状态更新。
    const normalizedRoomId = (roomId ?? initialGameState?.roomId)?.trim().toUpperCase();

    useEffect(() => {
        let active = true;
        let errorTimer;
        let rejoinAttempt = 0;
        const roomKey = `${gameId}:${normalizedRoomId}`;
        if (historyLoaded.current.roomKey !== roomKey) {
            if (historyLoaded.current.roomKey !== null) setChatLog([]);
            historyLoaded.current = { roomKey, historyId: null };
        }

        // Frozen scenarios do not have a server history.
        const appendStateMessage = (state) => {
            const message = isPreviewMode() ? previewStateMessage(state, gameId) : null;
            if (!message) return;
            setChatLog(prev => {
                const lastMsg = prev[prev.length - 1];
                if (lastMsg?.isSystem && lastMsg.text === message.text) return prev;
                return mergeChatMessages(prev, [message]);
            });
        };

        const handleUpdate = (state) => {
            if (state.roomId && state.roomId !== normalizedRoomId) return;
            setGameState(state);
            appendStateMessage(state);
            clearTimeout(errorTimer);
            setErrorMsg('');
        };

        const displayError = message => {
            clearTimeout(errorTimer);
            setErrorMsg(message);
            errorTimer = setTimeout(() => setErrorMsg(''), 4000);
        };

        const handleError = (message, code) => {
            notifyGameError(message, code);
            const gameErrorKey = gameId === 'for-sale' && typeof code === 'string' && Object.hasOwn(FOR_SALE_ERROR_KEYS, code) ? FOR_SALE_ERROR_KEYS[code] : null;
            const treasureErrorKey = gameId === 'treasure-hunt' && typeof code === 'string' && Object.hasOwn(TREASURE_HUNT_ERROR_KEYS, code) ? TREASURE_HUNT_ERROR_KEYS[code] : null;
            const marrakechErrorKey = gameId === 'marrakech' && typeof code === 'string' && Object.hasOwn(MARRAKECH_ERROR_KEYS, code) ? MARRAKECH_ERROR_KEYS[code] : null;
            const noThanksErrorKey = gameId === 'no-thanks' && typeof code === 'string' && Object.hasOwn(NO_THANKS_ERROR_KEYS, code) ? NO_THANKS_ERROR_KEYS[code] : null;
            const highSocietyErrorKey = gameId === 'high-society' && typeof code === 'string' && Object.hasOwn(HIGH_SOCIETY_ERROR_KEYS, code) ? HIGH_SOCIETY_ERROR_KEYS[code] : null;
            const battleLineErrorKey = gameId === 'battle-line' && typeof code === 'string' && Object.hasOwn(BATTLE_LINE_ERROR_KEYS, code) ? BATTLE_LINE_ERROR_KEYS[code] : null;
            const translatedGameError = treasureErrorKey ?? marrakechErrorKey ?? noThanksErrorKey ?? highSocietyErrorKey ?? battleLineErrorKey;
            displayError(sharedErrorCodes.has(code) ? { key: `common:gameFeedback.errors.${code}` }
                : gameErrorKey ? { key: `for-sale:${gameErrorKey}` }
                    : translatedGameError ? { key: translatedGameError } : message);
        };

        const handleChat = (msgObj) => {
            if ((msgObj.roomId && msgObj.roomId !== normalizedRoomId) || (msgObj.gameId && msgObj.gameId !== gameId)) return;
            setChatLog(prev => mergeChatMessages(prev, [msgObj]));
        };
        const handleHistory = snapshot => {
            if (snapshot.roomId !== normalizedRoomId || snapshot.gameId !== gameId) return;
            const historical = historyLoaded.current.historyId !== snapshot.historyId;
            historyLoaded.current.historyId = snapshot.historyId;
            setChatLog(prev => mergeChatMessages(prev, snapshot.messages, {
                historical, firstSeq: snapshot.firstSeq, historyId: snapshot.historyId,
            }));
        };

        const handleGameRestart = ({ gameState: newState, roomId: incomingRoomId }) => {
            if (incomingRoomId && incomingRoomId !== normalizedRoomId) return;
            setGameState(newState);
            appendStateMessage(newState);
            clearTimeout(errorTimer);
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
        socket.on(SERVER_EVENTS.CHAT_HISTORY, handleHistory);
        socket.on(SERVER_EVENTS.FORCE_BACK_TO_ROOM, handleForceBack);
        socket.on(SERVER_EVENTS.REJOIN_FAILED, handleForceBack);

        const roomContext = { roomId: normalizedRoomId, gameId };
        function requestRejoin() {
            if (!active) return;
            const attempt = ++rejoinAttempt;
            socket.timeout(SOCKET_ACK_TIMEOUT_MS).emit(CLIENT_EVENTS.REJOIN_ROOM, roomContext, (timeoutError, response) => {
                if (!active || attempt !== rejoinAttempt || !socket.connected) return;
                if (timeoutError) {
                    displayError({ key: 'common:gameFeedback.restoreTimeout' });
                } else if (!response?.success) {
                    displayError(roomRequestFailure(response, 'room:recovery.unavailable'));
                }
            });
        }
        setLastRoomContext(roomContext, requestRejoin);
        if (socket.connected || isPreviewMode()) requestRejoin();

        return () => {
            active = false;
            clearTimeout(errorTimer);
            socket.off(SERVER_EVENTS.GAME_STATE_UPDATED, handleUpdate);
            socket.off(SERVER_EVENTS.GAME_STARTED, handleGameRestart);
            socket.off(SERVER_EVENTS.GAME_ERROR, handleError);
            socket.off(SERVER_EVENTS.NEW_CHAT_MESSAGE, handleChat);
            socket.off(SERVER_EVENTS.CHAT_HISTORY, handleHistory);
            socket.off(SERVER_EVENTS.FORCE_BACK_TO_ROOM, handleForceBack);
            socket.off(SERVER_EVENTS.REJOIN_FAILED, handleForceBack);
            clearLastRoomContext();
        };
    }, [normalizedRoomId, gameId, onBackToLobby, onBackToRoom, setErrorMsg]);

    const sendChat = (text, requestId) => {
        if (isPreviewMode()) return Promise.resolve({ success: false, code: 'preview' });
        if (!socket.connected) return Promise.resolve({ success: false, code: 'offline' });
        return new Promise(resolve => {
            // Never buffer a failed chat for an unexpected send after reconnect.
            socket.volatile.timeout(SOCKET_ACK_TIMEOUT_MS).emit(CLIENT_EVENTS.CHAT_MESSAGE, { text, requestId }, (timeoutError, response) => {
                resolve(timeoutError
                    ? { success: false, code: 'timeout' }
                    : response?.success ? { success: true }
                        : { success: false, code: response?.code, error: response?.error });
            });
        });
    };

    return {
        gameState,
        setGameState,
        errorMsg: typeof errorMessage?.key === 'string' ? t(errorMessage.key, errorMessage.params) : errorMessage,
        errorEvent,
        setErrorMsg,
        chatLog,
        chatContainerRef,
        sendChat
    };
}
