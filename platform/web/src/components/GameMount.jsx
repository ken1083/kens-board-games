import { Suspense } from 'react';
import OfflinePlayersBanner from './game/OfflinePlayersBanner';
import { GameNavigationContext } from '../core/contexts/GameNavigationContext';
import { useRoom } from '@core/contexts/RoomContext';
import { useIdentity } from '@hooks/useIdentity';
import { selectRoomMembers } from '../lib/presence';
import { GameLoadBoundary, GameLoadError, GameLoading } from './game/GameLoadFeedback';
import { holdsLoading, NeverLoads } from './loadingHold.js';

/**
 * Mounts a pre-resolved lazy game component (passed as the `GameComponent` prop,
 * e.g. from getLazyGameComponent) with the standard prop contract. The component
 * is a prop — not created during render — so dynamic game mounting is lint-safe.
 */
export default function GameMount({ GameComponent, gameDef, onBackToLobby, onLoadErrorBack = onBackToLobby, ...props }) {
    const { activeRooms } = useRoom();
    const viewerId = useIdentity();
    if (!GameComponent) return <GameLoadError onBackToLobby={onLoadErrorBack} />;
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
            <GameLoadBoundary key={JSON.stringify([gameDef?.id, roomId])} onBackToLobby={onLoadErrorBack}>
                <Suspense fallback={<GameLoading />}>
                    <OfflinePlayersBanner roomId={roomId} gameId={gameDef?.id} viewerId={viewerId}
                        previewMode={props.previewMode} />
                    {holdsLoading('game') ? <NeverLoads />
                        : <GameComponent gameDef={gameDef} onBackToLobby={onBackToLobby} {...props}
                            {...(holdsLoading('state') && { initialGameState: null })} />}
                </Suspense>
            </GameLoadBoundary>
        </GameNavigationContext>
    );
}
