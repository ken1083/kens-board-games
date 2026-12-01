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
import rulebookUrl from '../GIGAMIC_MARRAKESH_RULES_EN.pdf?url';
import { GAME_PHASES } from '../shared/constants';
import { THEME } from './theme';
import { handleMarrakechKeyDown } from './keyboard-controls';
import { KeyBindingsContent } from './KeyBindingsContent';
import { useRankingShortcut } from '../../../platform/web/src/hooks/useRankingShortcut.js';

import { useGameState } from '../../../platform/web/src/hooks/useGameState';
import { GameLayout } from '../../../platform/web/src/components/game/GameLayout';

import { PlayerIntel } from './components/PlayerIntel';
import { GridBoard } from './components/GridBoard';
import { PlayerAction } from './components/PlayerAction';
import { RankingModal } from './components/RankingModal';

export default function MarrakechBoard({ gameDef, initialRoomData, initialGameState, onBackToLobby, onBackToRoom }) {
    const { roomId } = useParams();
    const playerId = useIdentity();
    const t = useCopy('marrakech');
    const { locale } = useLocale();
    const isHost = initialRoomData?.hostId === playerId;

    const {
        gameState,
        errorMsg,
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

    // 可以在组件内部维护临时的选择状态，例如玩家正在选择阿萨姆的方向、或者选地毯的格子
    const [inGameSelection, setInGameSelection] = useState(null);
    const [tempAssamDir, setTempAssamDir] = useState(null);
    const isGameOver = gameState?.phase === GAME_PHASES.GAME_OVER;
    const [rankingsOpen, setRankingsOpen] = useState(isGameOver);
    useRankingShortcut(isGameOver, '#marrakech-ranking-trigger');

    useEffect(() => {
        setInGameSelection(null);
        setTempAssamDir(null);
    }, [gameState?.phase, gameState?.turnIndex]);

    useEffect(() => {
        setRankingsOpen(isGameOver);
    }, [isGameOver]);

    useEffect(() => {
        if (typeof document === 'undefined' || !gameState || isGameOver || gameState.winner ||
            getGameViewer(gameState, playerId).role !== 'participant' ||
            gameState.players[gameState.turnIndex]?.id !== playerId ||
            gameState.players[gameState.turnIndex]?.isBankrupt) return;
        const handleKeyDown = event => handleMarrakechKeyDown(event, {
            board: document.querySelector('[data-board="marrakech"]'),
            actions: document.querySelector('[data-action-dock="marrakech"]'),
            cancel: () => { setTempAssamDir(null); setInGameSelection(null); },
        });
        document.addEventListener('keydown', handleKeyDown);
        return () => document.removeEventListener('keydown', handleKeyDown);
    }, [gameState, isGameOver, playerId]);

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
                    <div role="alert">
                        <p className="text-2xl font-bold text-red-600">❌ {t('board.errorTitle')}</p>
                        <p className="mt-2 text-neutral-600">{t('board.invalidState')}</p>
                    </div>
                    <button onClick={onBackToLobby} className="mt-4 px-6 py-3 bg-blue-600 text-white rounded-xl font-bold hover:bg-blue-700">
                        {t('common:navigation.backToLobby')}
                    </button>
                </div>
            </div>
        );
    }

    // 辅助变量
    // isSetupPhase? Marrakech 没有明显的预先Setup面板，初始化即开始回合
    const currentPlayer = gameState.turnIndex !== undefined && gameState.turnIndex !== null
        ? gameState.players[gameState.turnIndex]
        : null;
    const isMyTurn = !isGameOver && currentPlayer && currentPlayer.id === playerId;

    // 处理格子点击交互
    const handleCellClick = (r, c) => {
        if (gameState.winner) return;

        if (!isMyTurn || gameState.phase !== 'PLACE_RUG') {
            return;
        }

        setInGameSelection(prev => {
            const current = Array.isArray(prev) ? prev : [];
            
            // 如果已选中，则取消选中
            if (current.some(cell => cell.r === r && cell.c === c)) {
                return current.filter(cell => cell.r !== r || cell.c !== c);
            }
            
            // 尚未选中满2个，则添加
            if (current.length < 2) {
                return [...current, {r, c}];
            } else {
                // 如果已经选中了2个又点击别的，替换掉后选的那个，或者清空重选
                // 这里选择替换掉最近点击的一个
                return [current[0], {r, c}];
            }
        });
    };

    const localizedRules = localizeGameRules('marrakech', rules, locale);
    const layout = (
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
            rules={{ ...localizedRules, rulebook: { ...localizedRules.rulebook, href: rulebookUrl } }}
            keyBindings={<KeyBindingsContent />}
            themeThemeBg={THEME.bg}
            
            // Player Intel Block
            intelSlot={
                <PlayerIntel 
                    t={t}
                    gameState={gameState} 
                    playerId={playerId} 
                />
            }
            compactIntelSlot={
                <PlayerIntel
                    compact
                    t={t}
                    gameState={gameState}
                    playerId={playerId}
                />
            }
            theme="marrakech"
            
            // Main Board Block
            boardSlot={
                <GridBoard
                    t={t}
                    gameState={gameState}
                    playerId={playerId}
                    isMyTurn={isMyTurn}
                    inGameSelection={inGameSelection}
                    onCellClick={handleCellClick}
                    tempAssamDir={tempAssamDir}
                    onSelectDir={setTempAssamDir}
                />
            }

            // Player Operations Block
            actionSlot={
                <PlayerAction 
                    t={t}
                    gameState={gameState}
                    playerId={playerId}
                    isMyTurn={isMyTurn}
                    currentPlayer={currentPlayer}
                    inGameSelection={inGameSelection}
                    setInGameSelection={setInGameSelection}
                    tempAssamDir={tempAssamDir}
                    setTempAssamDir={setTempAssamDir}
                    errorMsg={errorMsg}
                    onOpenRankings={() => setRankingsOpen(true)}
                />
            }
        />
    );

    if (!rankingsOpen) return layout;

    return (
        <>
            {layout}
            <RankingModal
                t={t}
                finalScores={gameState.finalScores ?? []}
                onClose={() => setRankingsOpen(false)}
            />
        </>
    );
}
