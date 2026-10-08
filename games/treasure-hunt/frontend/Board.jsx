import { useEffect, useState } from 'react';
import { useParams } from 'react-router';
import { socket } from '@services/socket';
import { CLIENT_EVENTS } from '@shared/events';
import { getGameViewer } from '@shared/game-viewer.js';
import { useIdentity } from '../../../platform/web/src/hooks/useIdentity';
import { rules } from '../shared/rules';
import { THEME } from './theme';

import { useGameState } from '../../../platform/web/src/hooks/useGameState';
import { GameLayout } from '../../../platform/web/src/components/game/GameLayout';

import { PlayerIntel } from './components/PlayerIntel';
import { GridBoard } from './components/GridBoard';
import { PlayerAction } from './components/PlayerAction';
import { WinnerLeaderboard } from './components/WinnerLeaderboard';

export default function TreasureHuntBoard({ gameDef, initialRoomData, initialGameState, onBackToLobby, onBackToRoom }) {
    const { roomId } = useParams();
    const playerId = useIdentity();
    const isHost = initialRoomData?.hostId === playerId;

    const {
        gameState,
        errorMsg,
        chatLog,
        chatContainerRef,
        sendChat
    } = useGameState({
        roomId,
        gameId: gameDef.id,
        initialGameState,
        onBackToLobby,
        onBackToRoom
    });

    const [inGameSelection, setInGameSelection] = useState(null);
    const [winnerLeaderboardOpen, setWinnerLeaderboardOpen] = useState(false);

    useEffect(() => {
        setInGameSelection(null);
    }, [gameState?.phase, gameState?.turnIndex]);

    useEffect(() => {
        if (gameState?.winner) setWinnerLeaderboardOpen(true);
    }, [gameState?.winner]);

    // 加载状态/错误状态
    if (!gameState) {
        return (
            <div className="min-h-screen flex items-center justify-center bg-neutral-100">
                <div className="text-center p-8 bg-white rounded-2xl shadow-lg">
                    <p className="text-2xl font-bold text-neutral-900">⏳ Loading game...</p>
                </div>
            </div>
        );
    }

    if (!gameState.board || !gameState.players) {
        return (
            <div className="min-h-screen flex items-center justify-center bg-neutral-100">
                <div className="text-center p-8 bg-white rounded-2xl shadow-lg">
                    <p className="text-2xl font-bold text-red-600">❌ Game Error</p>
                    <p className="mt-2 text-neutral-600">Invalid game state received</p>
                    <button onClick={onBackToLobby} className="mt-4 px-6 py-3 bg-blue-600 text-white rounded-xl font-bold hover:bg-blue-700">
                        Back to Lobby
                    </button>
                </div>
            </div>
        );
    }

    // 辅助变量
    const isSetupPhase = gameState.phase === 'SETUP_POSITIONS';
    const currentPlayer = gameState.turnIndex !== undefined && gameState.turnIndex !== null
        ? gameState.players[gameState.turnIndex]
        : null;
    const isMyTurn = !isSetupPhase && currentPlayer && currentPlayer.id === playerId;

    // 操作处理
    const handleCellClick = (r, c) => {
        if (gameState.winner || getGameViewer(gameState, playerId).role !== 'participant') return;

        if (isSetupPhase) {
            socket.emit(CLIENT_EVENTS.GAME_ACTION, { payload: { r, c } });
            return;
        }

        if (!isMyTurn) {
            // Error managed safely via hook if needed, but we don't have setErrorMsg exposed.
            // Just return if not my turn. (The visual hint is enough).
            return;
        }

        setInGameSelection({ r, c });
    };

    const handleConfirmInGameAction = () => {
        if (!inGameSelection || !isMyTurn) return;
        socket.emit(CLIENT_EVENTS.GAME_ACTION, {
            type: gameState.phase,
            payload: inGameSelection
        });
        setInGameSelection(null);
    };

    const playerAction = (
        <PlayerAction
            gameState={gameState}
            playerId={playerId}
            isSetupPhase={isSetupPhase}
            isMyTurn={isMyTurn}
            currentPlayer={currentPlayer}
            inGameSelection={inGameSelection}
            onConfirmInGameAction={handleConfirmInGameAction}
        />
    );

    return (
        <GameLayout
            gameDef={gameDef}
            roomId={roomId}
            isHost={isHost}
            onEndGame={() => socket.emit(CLIENT_EVENTS.END_GAME)}
            onRestartGame={() => socket.emit(CLIENT_EVENTS.RESTART_GAME)}
            onBackToLobby={onBackToLobby}
            errorMsg={errorMsg}
            chatLog={chatLog}
            currentPlayerId={playerId}
            chatContainerRef={chatContainerRef}
            onSendChat={sendChat}
            rules={rules}
            themeThemeBg={THEME.bg}
            theme="treasure-hunt"
            
            // Slots for Treasure Hunt specifically
            intelSlot={
                <PlayerIntel 
                    gameState={gameState} 
                    playerId={playerId} 
                    isSetupPhase={isSetupPhase} 
                    initialRoomData={initialRoomData} 
                />
            }
            compactIntelSlot={
                <PlayerIntel
                    gameState={gameState}
                    playerId={playerId}
                    isSetupPhase={isSetupPhase}
                    initialRoomData={initialRoomData}
                    compact
                />
            }
            
            boardSlot={
                <>
                    <GridBoard 
                        gameState={gameState} 
                        playerId={playerId} 
                        isSetupPhase={isSetupPhase} 
                        isMyTurn={isMyTurn} 
                        inGameSelection={inGameSelection} 
                        onCellClick={handleCellClick} 
                    />
                    <WinnerLeaderboard
                        gameState={gameState}
                        open={winnerLeaderboardOpen}
                        modalOnly
                        onClose={() => setWinnerLeaderboardOpen(false)}
                        onOpen={() => setWinnerLeaderboardOpen(true)}
                    />
                </>
            }

            actionSlot={
                gameState.winner ? <div className="w-full max-w-[550px] flex flex-col items-center gap-3">
                    {getGameViewer(gameState, playerId).role === 'spectator' && playerAction}
                    <WinnerLeaderboard
                        gameState={gameState}
                        open={winnerLeaderboardOpen}
                        triggerOnly
                        onClose={() => setWinnerLeaderboardOpen(false)}
                        onOpen={() => setWinnerLeaderboardOpen(true)}
                    />
                </div> : playerAction
            }
        />
    );
}
