import React, { useState } from 'react';
import { useParams } from 'react-router-dom';
import { socket } from '@services/socket';
import { useIdentity } from '@hooks/useIdentity';
import { useGameState } from '@hooks/useGameState';
import { GameLayout } from '@/components/game/GameLayout';
import { ACTION_TYPES, FLAG_STATUS } from '@games/battle-line/shared/constants';
import { Battlefield } from './components/Battlefield';
import { Card } from './components/Card';
import cardBack from './assets/CardBack.svg';
import { PLAYER_COLORS } from '@shared/constants';

/**
 * BATTLE LINE - PREMIUM TABLETOP RE-IMAGINATION
 */

export default function BattleLineBoard({ gameDef, initialRoomData, initialGameState, onBackToLobby, onBackToRoom }) {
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

    const [selectedCardIdx, setSelectedCardIdx] = useState(null);
    const [selectedFlagIdx, setSelectedFlagIdx] = useState(null);

    if (!gameState || !gameState.flags || !gameState.players) {
        return (
            <div className="min-h-screen bg-[#fdfaf6] flex items-center justify-center">
                <div className="animate-pulse flex flex-col items-center">
                    <div className="w-16 h-16 border-4 border-appleBlue border-t-transparent rounded-full animate-spin mb-4" />
                    <p className="text-neutral-500 font-bold uppercase tracking-widest text-sm">Loading...</p>
                </div>
            </div>
        );
    }

    const isMyTurn = gameState.turn === playerId;
    const myPlayer = gameState.players[playerId];
    const opponentId = Object.keys(gameState.players).find(id => id !== playerId);

    // --- Action Handlers ---
    const handleSelectCard = (idx) => {
        if (!isMyTurn) return;
        setSelectedCardIdx(idx === selectedCardIdx ? null : idx);
    };

    const handleSelectFlag = (idx) => {
        if (!isMyTurn) return;
        if (gameState.flags[idx].status !== FLAG_STATUS.UNCLAIMED) return;
        setSelectedFlagIdx(idx === selectedFlagIdx ? null : idx);
    };

    const handleConfirmPlacement = () => {
        if (selectedCardIdx !== null && selectedFlagIdx !== null) {
            socket.emit('GAME_ACTION', {
                type: ACTION_TYPES.PLAY_CARD,
                payload: {
                    cardIndex: selectedCardIdx,
                    flagIndex: selectedFlagIdx
                }
            });
            setSelectedCardIdx(null);
            setSelectedFlagIdx(null);
        }
    };

    const handleClaim = (idx) => {
        socket.emit('GAME_ACTION', {
            type: ACTION_TYPES.CLAIM_FLAG,
            payload: { flagIndex: idx }
        });
    };

    return (
        <>
            <style>{`
                @import url('https://fonts.googleapis.com/css2?family=Cinzel:wght@700;900&family=Outfit:wght@400;700;900&family=Brawler:wght@400;700&display=swap');
                .title-font { font-family: 'Cinzel', serif; }
                .body-font { font-family: 'Outfit', sans-serif; }

                .action-slot-container {
                    background: #5c1a1a;
                    border-top: 2px solid #8c3030;
                    box-shadow: 0 -25px 60px rgba(0,0,0,0.5);
                    position: relative;
                }

                .hand-slot-inner {
                    background: #3e0f0f;
                    border-top: 2px solid #7a2020;
                    border-left: 2px solid #7a2020;
                    border-bottom: 2px solid #8c3030;
                    border-right: 2px solid #8c3030;
                    box-shadow: inset 0 10px 25px rgba(0,0,0,0.6);
                    position: relative;
                }

                .wine-text {
                    color: #c08060;
                }
            `}</style>

            <GameLayout
                gameDef={gameDef}
                roomId={roomId}
                isHost={isHost}
                onEndGame={() => socket.emit('END_GAME')}
                onRestartGame={() => socket.emit('RESTART_GAME')}
                onBackToLobby={onBackToLobby}
                errorMsg={errorMsg}
                chatLog={chatLog}
                chatContainerRef={chatContainerRef}
                onSendChat={sendChat}
                themeThemeBg="bg-[#f2efe4] text-[#4a3e2e]"
                hideIntel={true}

                boardSlot={
                    <div className="w-full h-full flex flex-col items-center gap-6 animate-fade-in overflow-y-auto">
                        {/* Main Battlefield Area */}
                        <Battlefield
                            gameState={gameState}
                            playerId={playerId}
                            opponentId={opponentId}
                            onSelectFlag={handleSelectFlag}
                            selectedFlagIdx={selectedFlagIdx}
                            handleClaim={handleClaim}
                        />

                    </div>
                }
                actionSlot={
                    <div className="w-full max-w-7xl mx-auto flex items-center px-12 py-3 action-slot-container rounded-t-[40px]">
                        {/* Deck (Left) */}
                        <div className="flex-1 flex justify-center">
                            <div className="flex flex-col items-center gap-3 w-32 mr-8">
                                <div className="group relative w-[76px] h-[106px] mt-3 hover:scale-105 transition-all duration-500 cursor-help">
                                    <img
                                        src={cardBack}
                                        alt="Deck"
                                        className="w-full h-full object-contain filter brightness-110 sepia-[0.4] hue-rotate-[-30deg] saturate-[1.5] contrast-[1.1] drop-shadow-[0_10px_20px_rgba(0,0,0,0.5)]"
                                    />
                                    <div className="absolute -top-[35px] left-1/2 -translate-x-1/2 bg-[#3e0f0f] text-[#e8c070] text-[9px] text-bold px-4 py-2 rounded-xl opacity-0 group-hover:opacity-100 transition-all duration-300 whitespace-nowrap shadow-xl border border-[#8c3030] uppercase tracking-[0.2em] title-font">
                                        Card Deck
                                    </div>
                                </div>
                                <div className="wine-text text-[15px] title-font uppercase tracking-[0.2em] font-bold">
                                    {gameState.deck.length} LEFT
                                </div>
                            </div>
                        </div>

                        {/* Player Hand (Center) */}
                        <div className="flex items-center justify-center gap-5 hand-slot-inner px-8 py-6 rounded-[32px] shrink-0">
                            {myPlayer?.hand.map((card, idx) => (
                                <Card
                                    key={idx}
                                    card={card}
                                    isSelected={selectedCardIdx === idx}
                                    onClick={() => handleSelectCard(idx)}
                                    className={`${selectedCardIdx === idx ? '-translate-y-2 selected' : ''}`}
                                />
                            ))}
                        </div>

                        {/* Action Area (Right) */}
                        <div className="flex-1 flex justify-end">
                            <div className="flex flex-col items-center w-48 gap-3">
                                <button
                                    disabled={!isMyTurn || selectedCardIdx === null || selectedFlagIdx === null}
                                    onClick={handleConfirmPlacement}
                                    className={`w-full py-3.5 mt-6 rounded-xl font-bold title-font text-[16px] uppercase tracking-[0.2em] transition-all
                                        ${(!isMyTurn || selectedCardIdx === null || selectedFlagIdx === null)
                                            ? 'bg-black/20 text-white/20 border border-white/10 cursor-not-allowed'
                                            : 'bg-[#e8c070] text-[#3e0f0f] shadow-lg border border-[#c09060] hover:scale-105 active:scale-95'
                                        }`}
                                >
                                    确认摆放
                                </button>

                                <div className="text-[11px] font-bold uppercase tracking-[0.1em] wine-text title-font min-h-[1.5em]">
                                    {isMyTurn ? selectedFlagIdx !== null && selectedCardIdx !== null ? `你已选择战场 ${selectedFlagIdx + 1}` : '请选择卡牌和战场' : '轮到对方行动'}
                                </div>
                            </div>
                        </div>
                    </div>
                }
            />
        </>
    );
}
