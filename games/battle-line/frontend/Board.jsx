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
                    <p className="text-neutral-500 font-bold uppercase tracking-widest text-sm">Synchronizing Frontlines...</p>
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
                @import url('https://fonts.googleapis.com/css2?family=Cinzel:wght@700;900&family=Outfit:wght@400;700;900&display=swap');
                .title-font { font-family: 'Cinzel', serif; }
                .body-font { font-family: 'Outfit', sans-serif; }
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

                        {/* Confirmation Dropzone Indicator (if needed) */}
                        <div className="h-20 flex items-center">
                            {selectedCardIdx !== null && selectedFlagIdx !== null && (
                                <button
                                    onClick={handleConfirmPlacement}
                                    className="px-16 py-4 bg-[#4a3e2e] text-[#f2efe4] font-bold rounded-2xl shadow-[0_15px_30px_rgba(74,62,46,0.3)] hover:scale-105 active:scale-95 transition-all animate-in fade-in slide-in-from-bottom-4 duration-500 flex items-center gap-4 group"
                                >
                                    <span className="uppercase tracking-[0.3em] font-black text-sm">Deploy Mission</span>
                                    <div className="w-6 h-6 rounded-full bg-white/20 flex items-center justify-center group-hover:rotate-45 transition-transform">
                                        <div className="w-2 h-2 rounded-full bg-white" />
                                    </div>
                                </button>
                            )}
                        </div>
                    </div>
                }
                actionSlot={
                    <div className="w-full max-w-7xl mx-auto flex items-end justify-between px-12 pb-10">
                        {/* Player Identity (Left) */}
                        <div className="flex flex-col items-center gap-3 w-32">
                            {(() => {
                                const me = initialRoomData?.players?.find(p => p.playerId === playerId);
                                if (!me) return null;

                                const playerIndices = Object.keys(gameState.players);
                                const isPlayer1 = playerId === playerIndices[0];
                                const teamColor = isPlayer1 ? '#3b82f6' : '#ef4444';

                                return (
                                    <>
                                        <div className="relative">
                                            <div
                                                className="w-16 h-16 rounded-full flex items-center justify-center font-black text-2xl 
                                                           shadow-[0_10px_20px_rgba(0,0,0,0.1)] border-4 border-white
                                                           overflow-hidden ring-1 ring-[#e3d7c1] mb-5"
                                                style={{ backgroundColor: teamColor, color: 'white' }}
                                            >
                                                {me.name.substring(0, 1).toUpperCase()}
                                            </div>
                                            {isMyTurn && (
                                                <div className="absolute top-1 right-0 w-4 h-4 bg-green-500 rounded-full 
                                                                border-2 border-white shadow-lg flex items-center justify-center 
                                                                animate-pulse">
                                                </div>
                                            )}
                                        </div>
                                        <div className="flex flex-col items-center">
                                            <span className="text-[12px] font-black uppercase tracking-widest text-[#4a3e2e] opacity-90 title-font">
                                                {me.name}
                                            </span>
                                            <span className="text-[9px] font-bold text-neutral-400 tracking-tighter uppercase">Operations Commander</span>
                                        </div>
                                    </>
                                );
                            })()}
                        </div>

                        {/* Player Hand (Center) */}
                        <div className="flex items-end gap-2 bg-[#fcf9f2]/50 p-4 rounded-3xl border border-[#e3d7c1]/30 shadow-inner">
                            {myPlayer?.hand.map((card, idx) => (
                                <Card
                                    key={idx}
                                    card={card}
                                    isSelected={selectedCardIdx === idx}
                                    onClick={() => handleSelectCard(idx)}
                                    className="transition-all duration-500"
                                />
                            ))}
                        </div>

                        {/* Deck (Right) */}
                        <div className="flex flex-col items-center gap-3 w-32">
                            <div className="group relative w-20 h-28 hover:scale-105 transition-all duration-500 cursor-help">
                                <img src={cardBack} alt="Deck" className="w-full h-full object-contain filter drop-shadow-[0_15px_25px_rgba(0,0,0,0.2)]" />
                                <div className="absolute inset-0 flex items-center justify-center">
                                    <div className="w-12 h-12 rounded-full bg-[#2c261f]/80 backdrop-blur-sm border border-white/20 flex items-center justify-center">
                                        <span className="text-white font-serif font-black text-2xl">
                                            {gameState.deck.length}
                                        </span>
                                    </div>
                                </div>
                                <div className="absolute -top-12 left-1/2 -translate-x-1/2 bg-[#2c261f] text-white text-[9px] px-4 py-2 rounded-xl opacity-0 group-hover:opacity-100 transition-all duration-300 whitespace-nowrap shadow-xl border border-white/10 uppercase tracking-[0.2em]">
                                    Strategic Reserves
                                </div>
                            </div>
                            <div className="flex flex-col items-center">
                                <span className="text-[12px] font-black uppercase tracking-widest text-[#4a3e2e] opacity-90 title-font">牌堆</span>
                                <span className="text-[9px] font-bold text-neutral-400 tracking-tighter uppercase">Tactical Pool</span>
                            </div>
                        </div>
                    </div>
                }
            />
        </>
    );
}
