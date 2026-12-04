import { useCallback, useEffect } from 'react';
import { getEnabledGames } from '@shared/game-registry';
import { useParams, useLocation, useNavigate } from 'react-router';
import { setPreviewMode } from '../core/services/socket';
import GameMount from '../components/GameMount';
import { getLazyGameComponent } from '../lib/lazyGameComponent';
import { useRoom } from '../core/contexts/RoomContext';
import { GameLoadError } from '../components/game/GameLoadFeedback';
import { useCopy } from '../i18n/useCopy.js';
import { useDocumentTitle } from '../hooks/useDocumentTitle.js';

function recoverFromLoadFailure() {
    // A fresh document can retry an import rejected in this tab or after a deploy.
    window.location.assign('/');
}

export default function Game() {
    const { gameId, roomId } = useParams();
    const location = useLocation();
    const navigate = useNavigate();
    const { availableGameIds } = useRoom();
    const onBackToLobby = useCallback(() => navigate('/'), [navigate]);
    const onBackToRoom = useCallback(() => navigate(`/${gameId}/${roomId}`), [navigate, gameId, roomId]);

    const gameDef = getEnabledGames().find((g) => g.id === gameId);
    const t = useCopy();
    useDocumentTitle(gameDef && t(`games:${gameId}.name`), roomId && t('menu:savedRooms.code', { roomCode: roomId.trim().toUpperCase() }));

    // Initial state injected from Room.jsx navigation (or DevScenario live mode)
    const initialGameState = location.state?.gameState;
    const initialRoomData = location.state?.room;
    const isPreview = !!location.state?.preview;
    const isUnavailable = !!gameDef && !isPreview && availableGameIds !== null && !availableGameIds.includes(gameId);

    // Preview mode toggle (dev only): swallow all socket.emit calls so the server
    // never sees REJOIN_ROOM, GAME_ACTION, etc. from this preview session.
    // Active for the lifetime of the Game route — cleared on unmount or when the
    // user navigates away (e.g., back to lobby, into a real room).
    useEffect(() => {
        setPreviewMode(isPreview);
        return () => setPreviewMode(false);
    }, [isPreview]);

    // 如果状态丢失（刷新页面），跳转回房间大厅重新获取。
    // navigate 不能在 render 期间调用（React 会告警），所以放进 effect。
    const missingState = !!gameDef && !initialGameState && !isUnavailable;
    useEffect(() => {
        if (missingState) navigate(`/${gameId}/${roomId}`, { replace: true });
    }, [missingState, gameId, roomId, navigate]);

    // 1. 验证游戏定义是否存在
    if (!gameDef || isUnavailable) {
        return <GameLoadError
            onBackToLobby={onBackToLobby}
            title={isUnavailable ? 'gameFeedback.unavailable' : 'gameFeedback.unknown'}
            body={isUnavailable ? 'gameFeedback.unavailableBody' : 'gameFeedback.unknownBody'}
        />;
    }

    if (!initialGameState) {
        return null;
    }

    return (
        <GameMount
            GameComponent={getLazyGameComponent(gameId)}
            gameDef={gameDef}
            initialRoomData={initialRoomData}
            initialGameState={initialGameState}
            previewMode={isPreview}
            onBackToLobby={onBackToLobby}
            onLoadErrorBack={recoverFromLoadFailure}
            onBackToRoom={onBackToRoom}
        />
    );
}
