import { useEffect, useState } from 'react';
import { useParams } from 'react-router';
import { socket } from '@services/socket';
import { CLIENT_EVENTS } from '@shared/events';
import { getGameViewer } from '@shared/game-viewer.js';
import { useIdentity } from '../../../platform/web/src/hooks/useIdentity';
import { useLocale } from '../../../platform/web/src/core/contexts/LocaleContext.jsx';
import { useCopy } from '../../../platform/web/src/i18n/useCopy.js';
import { localizeGameRules } from '../../../platform/web/src/i18n/gameCopy.js';
import { rules } from '../shared/rules';
import { THEME } from './theme';
import { handleTreasureHuntKeyDown } from './keyboard-controls';
import { KeyBindingsContent } from './KeyBindingsContent';
import { useRankingShortcut } from '../../../platform/web/src/hooks/useRankingShortcut.js';

import { useGameState } from '../../../platform/web/src/hooks/useGameState';
import { GameLayout } from '../../../platform/web/src/components/game/GameLayout';

import { PlayerIntel } from './components/PlayerIntel';
import { GridBoard } from './components/GridBoard';
import { PlayerAction } from './components/PlayerAction';
import { WinnerLeaderboard } from './components/WinnerLeaderboard';

export default function TreasureHuntBoard({ gameDef, initialRoomData, initialGameState, onBackToLobby, onBackToRoom }) {
    const t = useCopy('treasure-hunt');
    const { locale } = useLocale();
    const { roomId } = useParams();
    const playerId = useIdentity();
    const isHost = initialRoomData?.hostId === playerId;

    const {
        gameState,
        errorEvent,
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
    useRankingShortcut(Boolean(gameState?.winner), '[data-treasure-rankings]');

    useEffect(() => {
        setInGameSelection(null);
    }, [gameState?.phase, gameState?.turnIndex]);

    useEffect(() => {
        if (gameState?.winner) setWinnerLeaderboardOpen(true);
    }, [gameState?.winner]);

    useEffect(() => {
        if (typeof document === 'undefined' || !gameState || gameState.winner ||
            getGameViewer(gameState, playerId).role !== 'participant') return;
        const setup = gameState.phase === 'SETUP_POSITIONS';
        if (setup ? (gameState.playerConfigCount?.[playerId] ?? 0) >= 2
            : gameState.players[gameState.turnIndex]?.id !== playerId) return;
        const handleKeyDown = event => handleTreasureHuntKeyDown(event, {
            board: document.querySelector('[data-chrome="treasure-hunt"] .th-board'),
            button: document.querySelector('[data-treasure-confirm]'),
            cancel: () => {
                if (setup) socket.emit(CLIENT_EVENTS.GAME_ACTION, { type: 'CANCEL_SETUP_SELECTION', payload: {} });
                else setInGameSelection(null);
            },
        });
        document.addEventListener('keydown', handleKeyDown);
        return () => document.removeEventListener('keydown', handleKeyDown);
    }, [gameState, playerId]);

    // 加载状态/错误状态
    if (!gameState) {
        return (
            <div className="min-h-screen flex items-center justify-center bg-neutral-100">
                <div className="text-center p-8 bg-white rounded-2xl shadow-lg">
                    <p className="text-2xl font-bold text-neutral-900" role="status">⏳ {t('common:gameFeedback.loading')}</p>
                </div>
            </div>
        );
    }

    if (!gameState.board || !gameState.players) {
        return (
            <div className="min-h-screen flex items-center justify-center bg-neutral-100">
                <div className="text-center p-8 bg-white rounded-2xl shadow-lg">
                    <p className="text-2xl font-bold text-red-600">❌ {t('board.errorTitle')}</p>
                    <p className="mt-2 text-neutral-600" role="alert">{t('board.invalidState')}</p>
                    <button type="button" onClick={onBackToLobby} className="mt-4 px-6 py-3 bg-blue-600 text-white rounded-xl font-bold hover:bg-blue-700">
                        {t('common:navigation.backToLobby')}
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
            t={t}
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
            errorEvent={errorEvent}
            chatLog={chatLog}
            currentPlayerId={playerId}
            chatContainerRef={chatContainerRef}
            onSendChat={sendChat}
            rules={localizeGameRules('treasure-hunt', rules, locale)}
            keyBindings={<KeyBindingsContent />}
            themeThemeBg={THEME.bg}
            theme="treasure-hunt"
            
            // Slots for Treasure Hunt specifically
            intelSlot={
                <PlayerIntel
                    t={t}
                    gameState={gameState} 
                    playerId={playerId} 
                    isSetupPhase={isSetupPhase} 
                />
            }
            compactIntelSlot={
                <PlayerIntel
                    t={t}
                    gameState={gameState}
                    playerId={playerId}
                    isSetupPhase={isSetupPhase}
                    compact
                />
            }
            
            boardSlot={
                <>
                    <GridBoard
                        t={t}
                        locale={locale}
                        gameState={gameState} 
                        playerId={playerId} 
                        isSetupPhase={isSetupPhase} 
                        isMyTurn={isMyTurn} 
                        inGameSelection={inGameSelection} 
                        onCellClick={handleCellClick} 
                    />
                    <WinnerLeaderboard
                        t={t}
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
                        t={t}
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
