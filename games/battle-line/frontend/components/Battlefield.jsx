import React from 'react';
import { Card, CardSlot } from './Card';
import { Flag } from './Flag';
import { FLAG_STATUS, GAME_CONFIG } from '@games/battle-line/shared/constants';
import cardBack from '../assets/CardBack.svg';

export function Battlefield({
    gameState,
    playerId,
    opponentId,
    onSelectForPlacement,
    onSelectForClaim,
    selectedPlacementIdx,
    selectedClaimIdx
}) {
    const me = gameState.players[playerId];
    const opponent = gameState.players[opponentId];

    const renderPips = (chances) => {
        const total = GAME_CONFIG.CLAIM_CHANCES || 3;
        let pips = '';
        for (let i = 0; i < total; i++) {
            pips += i < chances ? ' ●' : ' ○';
        }
        return pips;
    };

    return (
        <div className="w-full max-w-6xl mx-auto flex flex-col items-center relative group/battlefield">
            {/* Opponent Frontline Label */}
            <div className="mb-[-20px] z-20">
                <div className="px-6 py-1.5 rounded-full text-[10px] font-black tracking-widest text-white shadow-sm uppercase flex items-center gap-2"
                    style={{ backgroundColor: opponent.color }}>
                    <span>{opponent.name}</span>
                    <span className="opacity-80 text-[12px] translate-y-[-1px]">{renderPips(opponent.claimChances)}</span>
                </div>
            </div>

            <div className="w-full rounded-[18px] border border-[#3a342f] pb-[75px] px-8 relative overflow-hidden"
                style={{
                    background: 'radial-gradient(circle at 50% 40%, #2a2622, #161412)'
                }}
            >
                {/* Subtle Background Pattern */}
                <div className="grid grid-cols-9 gap-2 relative z-10">
                    {gameState.flags.map((flag, idx) => {
                        const myCards = flag.cards[playerId] || [];
                        const opponentCards = flag.cards[opponentId] || [];

                        return (
                            <div key={idx} className="flex flex-col items-center gap-2 relative">
                                {/* Opponent Deployment - Stacked from top down (last card at the bottom) */}
                                <div 
                                    onClick={() => onSelectForPlacement(idx)}
                                    className="flex flex-col items-center h-[120px] justify-end cursor-pointer"
                                >
                                    {opponentCards.length === 0 ? (
                                        <div className="h-10" />
                                    ) : (
                                        [...opponentCards].reverse().map((card, slotIdx) => (
                                            <div key={slotIdx} className="h-7 transition-all">
                                                <Card card={card} isSmall className="hover:z-20" />
                                            </div>
                                        ))
                                    )}
                                </div>

                                {/* The Objective (Flag) - Center of the Line */}
                                <div className="relative group z-20 pt-[75px]">
                                    <Flag
                                        index={idx}
                                        status={flag.status}
                                        claimedBy={flag.claimedBy}
                                        playerId={playerId}
                                        player1Id={Object.keys(gameState.players)[0]}
                                        onClick={() => onSelectForClaim(idx)}
                                        isSelected={selectedClaimIdx === idx || selectedPlacementIdx === idx}
                                    />
                                </div>

                                {/* My Deployment - Stacked from bottom up */}
                                <div 
                                    onClick={() => onSelectForPlacement(idx)}
                                    className={`flex flex-col items-center h-[120px] justify-start transition-all duration-300 cursor-pointer ${selectedPlacementIdx === idx ? 'scale-105' : ''}`}
                                >
                                    {myCards.length === 0 ? (
                                        <div className="h-10">
                                            <CardSlot
                                                isSelected={selectedPlacementIdx === idx}
                                                playerNumber={playerId === Object.keys(gameState.players)[0] ? 1 : 2}
                                            />
                                        </div>
                                    ) : (
                                        myCards.map((card, slotIdx) => (
                                            <div key={slotIdx} className="h-7 transition-all">
                                                <Card card={card} isSmall className="hover:z-20" />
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
                <div className="px-6 py-1.5 rounded-full text-[10px] font-black tracking-widest text-white shadow-sm uppercase flex items-center gap-2"
                    style={{ backgroundColor: me.color }}>
                    <span>{me.name}</span>
                    <span className="opacity-80 text-[12px] translate-y-[-1px]">{renderPips(me.claimChances)}</span>
                </div>
            </div>
        </div>
    );
}
