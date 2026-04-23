import React from 'react';
import { Card, CardSlot } from './Card';
import { Flag } from './Flag';
import { FLAG_STATUS } from '@games/battle-line/shared/constants';
import cardBack from '../assets/CardBack.svg';

export function Battlefield({ 
    gameState, 
    playerId, 
    opponentId, 
    onSelectFlag, 
    selectedFlagIdx,
    handleClaim
}) {
    return (
        <div className="w-full max-w-6xl mx-auto py-8 px-4 flex flex-col gap-8 bg-[#fdfaf6] rounded-[32px] shadow-2xl border border-[#e3d7c1]/50 relative overflow-hidden">
            {/* Background Texture Overlay */}
            <div className="absolute inset-0 opacity-[0.03] pointer-events-none bg-[url('https://www.transparenttextures.com/patterns/linen.png')]" />

            <div className="grid grid-cols-9 gap-4 relative z-10">
                {gameState.flags.map((flag, idx) => {
                    const myCards = flag.cards[playerId] || [];
                    const opponentCards = flag.cards[opponentId] || [];

                    return (
                        <div key={idx} className="flex flex-col items-center gap-6">
                            {/* Opponent Deployment Layer */}
                            <div className="flex flex-col gap-1 items-center h-32 justify-end opacity-90 scale-90">
                                {opponentCards.length === 0 ? (
                                    <div className="h-8">
                                        <div className="w-14 h-8 border-b-2 border-neutral-200/50" />
                                    </div>
                                ) : (
                                    [...opponentCards].reverse().map((card, slotIdx) => (
                                        <div key={slotIdx} className="h-8">
                                            <Card card={card} isSmall />
                                        </div>
                                    ))
                                )}
                            </div>

                            {/* The Objective (Flag) */}
                            <div className="relative group">
                                <Flag 
                                    index={idx}
                                    status={flag.status}
                                    claimedBy={flag.claimedBy}
                                    playerId={playerId}
                                    player1Id={Object.keys(gameState.players)[0]}
                                    onClick={() => onSelectFlag(idx)}
                                    isSelected={selectedFlagIdx === idx}
                                />
                                
                                {/* Claim Button Overlay */}
                                {flag.status === FLAG_STATUS.UNCLAIMED && (
                                    <div className="absolute -top-8 left-1/2 -translate-x-1/2 opacity-0 group-hover:opacity-100 transition-opacity whitespace-nowrap">
                                        <button 
                                            onClick={(e) => { e.stopPropagation(); handleClaim(idx); }}
                                            className="px-3 py-1 bg-blue-600 text-white text-[10px] font-bold rounded-full shadow-lg hover:scale-110 active:scale-95 transition-all"
                                        >
                                            Secure
                                        </button>
                                    </div>
                                )}
                            </div>

                            {/* My Deployment Layer */}
                            <div className={`flex flex-col gap-1 items-center h-32 transition-all duration-300 ${selectedFlagIdx === idx ? 'scale-105' : ''}`}>
                                {myCards.length === 0 ? (
                                    <div className="h-8 relative">
                                        <CardSlot 
                                            isSelected={selectedFlagIdx === idx}
                                            onClick={() => onSelectFlag(idx)}
                                            playerNumber={playerId === Object.keys(gameState.players)[0] ? 1 : 2}
                                        />
                                    </div>
                                ) : (
                                    myCards.map((card, slotIdx) => (
                                        <div key={slotIdx} className="h-8 relative">
                                            <Card card={card} isSmall />
                                        </div>
                                    ))
                                )}
                            </div>
                        </div>
                    );
                })}
            </div>
        </div>
    );
}
