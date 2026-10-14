import { Suspense } from 'react';
import OfflinePlayersBanner from './game/OfflinePlayersBanner';
import { GameNavigationContext } from '../core/contexts/GameNavigationContext';
import { useRoom } from '@core/contexts/RoomContext';
import { useIdentity } from '@hooks/useIdentity';
import { selectRoomMembers } from '../lib/presence';

const LoadingScreen = () => (
    <div className="min-h-screen flex items-center justify-center bg-neutral-100">
        <div className="text-center">
            <div className="animate-spin rounded-full h-12 w-12 border-b-2 border-blue-600 mx-auto mb-4"></div>
            <p className="text-neutral-600 font-medium">游戏加载中...</p>
        </div>
    </div>
);

const ErrorScreen = ({ onBackToLobby }) => (
    <div className="min-h-screen flex items-center justify-center bg-neutral-100">
        <div className="text-center">
            <h1 className="text-3xl font-bold text-neutral-900 mb-4">⚠️ 游戏加载失败</h1>
            <p className="text-neutral-600 mb-6">该游戏暂时无法加载，请返回大厅重试</p>
            <button
                onClick={onBackToLobby}
                className="px-6 py-3 bg-blue-600 text-white rounded-xl font-bold hover:bg-blue-700"
            >
                返回大厅
            </button>
        </div>
    </div>
);

/**
 * Mounts a pre-resolved lazy game component (passed as the `GameComponent` prop,
 * e.g. from getLazyGameComponent) with the standard prop contract. The component
 * is a prop — not created during render — so dynamic game mounting is lint-safe.
 */
export default function GameMount({ GameComponent, gameDef, onBackToLobby, ...props }) {
    const { activeRooms } = useRoom();
    const viewerId = useIdentity();
    if (!GameComponent) return <ErrorScreen onBackToLobby={onBackToLobby} />;
    // Mode is fixed while the room is playing. State factories can supply a mode
    // without replay settings, so the actual initial state takes precedence.
    const mode = props.initialGameState?.mode
        ?? props.initialRoomData?.settings?.mode
        ?? gameDef?.gamePlay?.defaultMode;
    const roomId = (props.initialRoomData?.id ?? props.initialGameState?.roomId)?.trim().toUpperCase();
    const room = (!props.previewMode && activeRooms.find(candidate =>
        candidate.id === roomId && candidate.gameType === gameDef?.id)) || props.initialRoomData;
    const members = selectRoomMembers(room, room?.gameState?.players ? room.gameState : props.initialGameState, gameDef?.id);
    return (
        <GameNavigationContext value={{ mode, roomId, members, viewerId }}>
            <Suspense fallback={<LoadingScreen />}>
                {/* Platform-level: surfaces offline seated players above any game's
                    layout. Game-agnostic — no per-game wiring. */}
                <OfflinePlayersBanner />
                <GameComponent gameDef={gameDef} onBackToLobby={onBackToLobby} {...props} />
            </Suspense>
        </GameNavigationContext>
    );
}
