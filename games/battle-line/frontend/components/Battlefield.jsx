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
        <div className="w-full max-w-6xl mx-auto px-4 flex flex-col items-center relative group/battlefield">
            {/* Opponent Frontline Label */}
            <div className="mb-[-20px] z-20">
                <div className="bg-[#ccc5b9] px-6 py-1.5 rounded-full text-[10px] font-black tracking-widest text-white shadow-sm uppercase">
                    对手阵线
                </div>
            </div>

            <div className="w-full bg-[#fcf9f2] rounded-[40px] shadow-[0_20px_50px_rgba(0,0,0,0.05)] border border-[#e3d7c1]/40 pt-10 pb-12 px-8 relative overflow-hidden">
                {/* Subtle Background Pattern */}
                <div className="absolute inset-0 opacity-[0.02] pointer-events-none bg-[url('https://www.transparenttextures.com/patterns/natural-paper.png')]" />

                <div className="grid grid-cols-9 gap-2 relative z-10">
                    {gameState.flags.map((flag, idx) => {
                        const myCards = flag.cards[playerId] || [];
                        const opponentCards = flag.cards[opponentId] || [];

                        return (
                            <div key={idx} className="flex flex-col items-center gap-2 relative">
                                {/* Opponent Deployment - Stacked from top down (last card at the bottom) */}
                                <div className="flex flex-col-reverse gap-0.5 items-center h-[140px] justify-end py-2">
                                    {opponentCards.length === 0 ? (
                                        <div className="h-10" />
                                    ) : (
                                        [...opponentCards].reverse().map((card, slotIdx) => (
                                            <div key={slotIdx} className="h-10 transition-all">
                                                <Card card={card} isSmall className="shadow-sm hover:z-20" />
                                            </div>
                                        ))
                                    )}
                                </div>

                                {/* The Objective (Flag) - Center of the Line */}
                                <div className="relative group z-20 py-2">
                                    <Flag 
                                        index={idx}
                                        status={flag.status}
                                        claimedBy={flag.claimedBy}
                                        playerId={playerId}
                                        player1Id={Object.keys(gameState.players)[0]}
                                        onClick={() => onSelectFlag(idx)}
                                        isSelected={selectedFlagIdx === idx}
                                    />
                                    
                                    {flag.status === FLAG_STATUS.UNCLAIMED && (
                                        <div className="absolute -top-4 left-1/2 -translate-x-1/2 opacity-0 group-hover:opacity-100 transition-opacity">
                                            <button 
                                                onClick={(e) => { e.stopPropagation(); handleClaim(idx); }}
                                                className="px-3 py-1 bg-blue-600 text-white text-[8px] font-bold rounded-full shadow-lg"
                                            >
                                                Secure
                                            </button>
                                        </div>
                                    )}
                                </div>

                                {/* My Deployment - Stacked from bottom up */}
                                <div className={`flex flex-col gap-0.5 items-center h-[140px] justify-start py-2 transition-all duration-300 ${selectedFlagIdx === idx ? 'scale-105' : ''}`}>
                                    {myCards.length === 0 ? (
                                        <div className="h-10">
                                            <CardSlot 
                                                isSelected={selectedFlagIdx === idx}
                                                onClick={() => onSelectFlag(idx)}
                                                playerNumber={playerId === Object.keys(gameState.players)[0] ? 1 : 2}
                                            />
                                        </div>
                                    ) : (
                                        myCards.map((card, slotIdx) => (
                                            <div key={slotIdx} className="h-10 transition-all">
                                                <Card card={card} isSmall className="shadow-lg hover:z-20" />
                                            </div>
                                        ))
                                    )}
                                </div>
                            </div>
                        );
                    })}
                </div>
            </div>

            {/* Our Frontline Label */}
            <div className="mt-[-20px] z-20">
                <div className="bg-[#ccc5b9] px-6 py-1.5 rounded-full text-[10px] font-black tracking-widest text-white shadow-sm uppercase">
                    我方阵线
                </div>
            </div>
        </div>
    );
}
