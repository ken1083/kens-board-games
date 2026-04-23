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
                themeThemeBg="bg-[#f0eadd] text-[#2c261f]"
                hideIntel={true}
                
                boardSlot={
                    <div className="w-full flex flex-col items-center gap-8 py-4 animate-fade-in">
                        {/* Game Status Banner */}
                        <div className="flex flex-col items-center">
                            <h1 className="title-font text-5xl font-black tracking-tighter text-[#4a3e2e] mb-2">BATTLE LINE</h1>
                            <div className={`px-6 py-1.5 rounded-full text-[10px] font-black tracking-widest uppercase border transition-all duration-500 ${isMyTurn ? 'bg-appleGreen/10 border-appleGreen text-appleGreen shadow-[0_0_15px_rgba(52,199,89,0.2)]' : 'bg-neutral-200 border-neutral-300 text-neutral-500'}`}>
                                {isMyTurn ? 'Your Strategic Move' : "Awaiting Opponent's Maneuver"}
                            </div>
                        </div>

                        {/* Main Battlefield */}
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
                    <div className="w-full max-w-6xl mx-auto flex flex-col items-center gap-4 pb-8">
                        {/* Action Hint */}
                        <div className="h-6 flex items-center">
                            {isMyTurn && (
                                <p className="text-[10px] font-black text-neutral-400 border-x border-neutral-300 px-4 uppercase tracking-[0.3em] animate-pulse">
                                    {selectedCardIdx === null ? "Choose Operative" : (selectedFlagIdx === null ? "Target Deployment Zone" : "Awaiting Strategy")}
                                </p>
                            )}
                        </div>

                        <div className="w-full grid grid-cols-9 gap-4 px-6 items-end">
                            {/* Player Identity (Column 1) */}
                            <div className="col-span-1 flex flex-col items-center gap-2 pb-1 pr-4 border-r border-[#a89574]/20">
                                {(() => {
                                    const me = initialRoomData?.players?.find(p => p.playerId === playerId);
                                    if (!me) return null;
                                    
                                    const playerIndices = Object.keys(gameState.players);
                                    const isPlayer1 = playerId === playerIndices[0];
                                    const teamColor = isPlayer1 ? '#3b82f6' : '#ef4444';
                                    
                                    return (
                                        <>
                                            <div className="relative group">
                                                <div 
                                                    className="w-14 h-14 rounded-full flex items-center justify-center font-black text-xl shadow-xl border-2 border-white"
                                                    style={{ 
                                                        backgroundColor: teamColor,
                                                        color: 'white'
                                                    }}
                                                >
                                                    {me.name.substring(0, 1).toUpperCase()}
                                                </div>
                                                {isMyTurn && (
                                                    <div className="absolute -top-1 -right-1 w-5 h-5 bg-appleGreen rounded-full border-2 border-[#f0eadd] shadow-[0_0_10px_rgba(52,199,89,0.5)] flex items-center justify-center">
                                                        <div className="w-2 h-2 rounded-full bg-white animate-ping" />
                                                    </div>
                                                )}
                                            </div>
                                            <span className="text-[10px] font-black uppercase tracking-[0.2em] text-[#4a3e2e] truncate max-w-[80px] text-center opacity-80 title-font">
                                                {me.name}
                                            </span>
                                        </>
                                    );
                                })()}
                            </div>

                            {/* Player Hand (Spans 7 columns: 2-8) */}
                            <div className="col-span-7 flex justify-center gap-3">
                                {myPlayer?.hand.map((card, idx) => (
                                    <div key={idx} className="transition-all duration-300">
                                        <Card 
                                            card={card}
                                            isSelected={selectedCardIdx === idx}
                                            onClick={() => handleSelectCard(idx)}
                                        />
                                    </div>
                                ))}
                            </div>

                            {/* Deck (Beside the hand, in the 9th column) */}
                            <div className="flex flex-col items-center gap-2">
                                <div className="group relative w-16 h-24 hover:scale-105 transition-all duration-300 cursor-help">
                                    <img src={cardBack} alt="Deck" className="w-full h-full object-contain filter drop-shadow-lg" />
                                    <div className="absolute inset-0 flex items-center justify-center">
                                        <span className="text-white font-serif font-black text-2xl drop-shadow-[0_2px_4px_rgba(0,0,0,0.8)]">
                                            {gameState.deck.length}
                                        </span>
                                    </div>
                                    {/* Tooltip */}
                                    <div className="absolute -top-10 left-1/2 -translate-x-1/2 bg-neutral-900 text-white text-[8px] px-3 py-1.5 rounded-lg opacity-0 group-hover:opacity-100 transition-opacity whitespace-nowrap z-20 pointer-events-none shadow-xl border border-white/20 uppercase tracking-widest">
                                        Strategic Reserves
                                    </div>
                                </div>
                                <span className="text-[10px] font-black uppercase tracking-widest text-[#a89574] opacity-80">Pool</span>
                            </div>
                        </div>

                        {/* Confirmation Button */}
                        <div className="h-16 flex items-center mt-2">
                            {selectedCardIdx !== null && selectedFlagIdx !== null && (
                                <button 
                                    onClick={handleConfirmPlacement}
                                    className="px-12 py-4 bg-[#2c261f] text-[#f0eadd] font-bold rounded-2xl shadow-2xl hover:scale-110 active:scale-95 transition-all animate-in slide-in-from-bottom-4 duration-500 flex items-center gap-3 border border-[#a89574]/30"
                                >
                                    <span className="uppercase tracking-[0.2em] font-black text-sm">Deploy Mission</span>
                                    <div className="w-6 h-6 rounded-full bg-[#a89574]/20 flex items-center justify-center">
                                        <div className="w-2 h-2 rounded-full bg-[#f0eadd] animate-ping" />
                                    </div>
                                </button>
                            )}
                        </div>
                    </div>
                }
            />
        </>
    );
}
