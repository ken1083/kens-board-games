import { useEffect, useRef, useState } from 'react';
import { useParams } from 'react-router';
import { socket, isPreviewMode, SOCKET_ACK_TIMEOUT_MS } from '@services/socket';
import { CLIENT_EVENTS, SERVER_EVENTS } from '@shared/events';
import { useIdentity } from '@hooks/useIdentity';
import { useGameState } from '@hooks/useGameState';
import { GameErrorBanner } from '@/components/game/GameErrorBanner';
import { useCopy } from '@/i18n/useCopy.js';
import { ACTIONS, PHASES } from '../shared/constants.js';
import { highSocietyPreviewLog } from '../shared/feedback.js';
import { HighSocietyTable } from './HighSocietyTable.jsx';

export default function HighSocietyBoard({ gameDef, initialRoomData, initialGameState, onBackToLobby, onBackToRoom }) {
    const t = useCopy();
    const { roomId: routeRoomId } = useParams();
    const roomId = (routeRoomId ?? initialRoomData?.id)?.toUpperCase();
    const viewerId = useIdentity();
    const preview = isPreviewMode();
    const [connected, setConnected] = useState(() => preview || socket.connected);
    const [pending, setPending] = useState(false);
    const pendingRef = useRef(false);
    const timeoutRef = useRef(null);
    const [draft, setDraft] = useState({ seq: null, cards: [] });
    const releasePending = () => {
        clearTimeout(timeoutRef.current);
        pendingRef.current = false;
        setPending(false);
    };
    const { gameState, errorEvent, setErrorMsg, chatLog, chatContainerRef, sendChat } = useGameState({
        roomId, gameId: gameDef.id, initialGameState, onBackToLobby, onBackToRoom,
        onGameError: releasePending,
    });

    useEffect(() => {
        const handleState = state => {
            if (state.roomId && state.roomId !== roomId) return;
            releasePending();
            setConnected(preview || socket.connected);
            setDraft({ seq: null, cards: [] });
        };
        const handleDisconnect = () => {
            releasePending();
            setConnected(false);
        };
        socket.on(SERVER_EVENTS.GAME_STATE_UPDATED, handleState);
        socket.on(SERVER_EVENTS.GAME_STARTED, handleState);
        socket.on('disconnect', handleDisconnect);
        return () => {
            clearTimeout(timeoutRef.current);
            socket.off(SERVER_EVENTS.GAME_STATE_UPDATED, handleState);
            socket.off(SERVER_EVENTS.GAME_STARTED, handleState);
            socket.off('disconnect', handleDisconnect);
        };
    }, [roomId, preview]);

    const me = gameState?.players.find(player => player.id === viewerId);
    const selected = draft.seq === gameState?.actionSeq ? draft.cards : [];
    const myTurn = me && gameState.players[gameState.active]?.id === viewerId && gameState.phase !== PHASES.ENDED;
    const canAct = myTurn && connected && !pending;
    const editDraft = change => {
        if (!canAct) return;
        setDraft({ seq: gameState.actionSeq, cards: selected, ...change });
    };
    const submit = (type, payload = {}) => {
        if (!canAct || pendingRef.current || (!preview && !socket.connected)) return;
        if (type === ACTIONS.BID && (gameState.phase !== PHASES.AUCTION || !payload.cards?.length
            || [...me.bid, ...payload.cards].reduce((total, value) => total + value, 0) <= gameState.highBid)) return;
        if (type === ACTIONS.PASS && gameState.phase !== PHASES.AUCTION) return;
        if (!preview) {
            pendingRef.current = true;
            setPending(true);
            timeoutRef.current = setTimeout(() => {
                releasePending();
                setErrorMsg({ key: 'high-society:feedback.timeout' });
            }, SOCKET_ACK_TIMEOUT_MS);
        }
        // Never queue a stale bid to be sent automatically after reconnect.
        socket.volatile.emit(CLIENT_EVENTS.GAME_ACTION, {
            type, payload: { ...payload, actionSeq: gameState.actionSeq },
        });
    };
    const previewLog = preview && gameState ? highSocietyPreviewLog(gameState.log) : [];

    return <>
        <GameErrorBanner errorEvent={errorEvent} />
        {gameState ? <HighSocietyTable gameDef={gameDef} view={gameState} viewerId={viewerId} roomId={roomId}
            isHost={initialRoomData?.hostId === viewerId} connected={connected} pending={pending}
            selected={selected}
            onToggleMoney={value => editDraft({ cards: selected.includes(value) ? selected.filter(card => card !== value) : [...selected, value] })}
            onClearSelection={() => editDraft({ cards: [] })}
            submit={submit}
            onEndGame={() => socket.emit(CLIENT_EVENTS.END_GAME)}
            onRestartGame={() => socket.emit(CLIENT_EVENTS.RESTART_GAME)} onBackToLobby={onBackToLobby}
            chatLog={preview ? [...previewLog, ...chatLog] : chatLog} chatContainerRef={chatContainerRef} onSendChat={sendChat} />
            : <main className="hsm-shell grid place-items-center" role="status">{t('gameFeedback.loading')}</main>}
    </>;
}
