import { useState } from 'react';
import { useParams } from 'react-router-dom';
import { socket } from '@services/socket';
import { CLIENT_EVENTS } from '@shared/events';
import { useIdentity } from '../../../platform/web/src/hooks/useIdentity';
import { rules } from '../shared/rules';
import { THEME } from './theme';

import { useGameState } from '../../../platform/web/src/hooks/useGameState';
import { GameLayout } from '../../../platform/web/src/components/game/GameLayout';

import { PlayerIntel } from './components/PlayerIntel';
import { GridBoard } from './components/GridBoard';
import { PlayerAction } from './components/PlayerAction';

export default function MarrakechBoard({ gameDef, initialRoomData, initialGameState, onBackToLobby, onBackToRoom }) {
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

    // 可以在组件内部维护临时的选择状态，例如玩家正在选择阿萨姆的方向、或者选地毯的格子
    const [inGameSelection, setInGameSelection] = useState(null);
    const [tempAssamDir, setTempAssamDir] = useState(null);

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
    const isGameOver = gameState.phase === 'GAME_OVER';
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
            chatContainerRef={chatContainerRef}
            onSendChat={sendChat}
            rules={rules}
            themeThemeBg={THEME.bg}
            
            // Player Intel Block
            intelSlot={
                <PlayerIntel 
                    gameState={gameState} 
                    playerId={playerId} 
                    initialRoomData={initialRoomData} 
                />
            }
            
            // Main Board Block
            boardSlot={
                <>
                    {gameState.winner && (
                        <div className="w-full max-w-[550px] text-center mb-6 min-h-[44px] flex items-center justify-center shrink-0 animate-in fade-in slide-in-from-top-4 duration-500">
                            <div className="inline-block bg-yellow-400 text-yellow-900 px-8 py-3 rounded-2xl font-black text-xl shadow-lg border border-yellow-500/50">
                                👑 游戏结束！赢家： {gameState.winner} 👑
                            </div>
                        </div>
                    )}
                    <GridBoard 
                        gameState={gameState} 
                        playerId={playerId} 
                        isMyTurn={isMyTurn} 
                        inGameSelection={inGameSelection} 
                        onCellClick={handleCellClick} 
                        tempAssamDir={tempAssamDir}
                        onSelectDir={setTempAssamDir}
                    />
                </>
            }

            // Player Operations Block
            actionSlot={
                <PlayerAction 
                    gameState={gameState}
                    playerId={playerId}
                    isMyTurn={isMyTurn}
                    currentPlayer={currentPlayer}
                    inGameSelection={inGameSelection}
                    setInGameSelection={setInGameSelection}
                    tempAssamDir={tempAssamDir}
                    setTempAssamDir={setTempAssamDir}
                />
            }
        />
    );
}
