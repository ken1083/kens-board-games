import { useCallback, useEffect } from 'react';
import { getEnabledGames } from '@shared/game-registry';
import { useParams, useLocation, useNavigate } from 'react-router';
import { setPreviewMode } from '../core/services/socket';
import GameMount from '../components/GameMount';
import { getLazyGameComponent } from '../lib/lazyGameComponent';
import { useRoom } from '../core/contexts/RoomContext';

const ErrorScreen = ({ onBackToLobby, message = '该游戏暂时无法加载，请返回大厅重试' }) => (
    <div className="min-h-screen flex items-center justify-center bg-neutral-100">
        <div className="text-center" role="alert">
            <h1 className="text-3xl font-bold text-neutral-900 mb-4">⚠️ 游戏加载失败</h1>
            <p className="text-neutral-600 mb-6">{message}</p>
            <button
                onClick={onBackToLobby}
                className="px-6 py-3 bg-blue-600 text-white rounded-xl font-bold hover:bg-blue-700"
            >
                返回大厅
            </button>
        </div>
    </div>
);

export default function Game() {
    const { gameId, roomId } = useParams();
    const location = useLocation();
    const navigate = useNavigate();
    const { availableGameIds } = useRoom();
    const onBackToLobby = useCallback(() => navigate('/'), [navigate]);
    const onBackToRoom = useCallback(() => navigate(`/${gameId}/${roomId}`), [navigate, gameId, roomId]);

    const gameDef = getEnabledGames().find((g) => g.id === gameId);

    // Initial state injected from Room.jsx navigation (or DevScenario live mode)
    const initialGameState = location.state?.gameState;
    const initialRoomData = location.state?.room;
    const isPreview = !!location.state?.preview;
    const isUnavailable = !isPreview && availableGameIds !== null && !availableGameIds.includes(gameId);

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
        return <ErrorScreen
            onBackToLobby={onBackToLobby}
            message={isUnavailable ? '该游戏暂不可用，请返回大厅选择其他游戏' : undefined}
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
            onBackToRoom={onBackToRoom}
        />
    );
}
