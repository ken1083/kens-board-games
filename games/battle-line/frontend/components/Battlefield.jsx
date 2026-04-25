import React from 'react';
import { Card, CardSlot } from './Card';
import { Flag } from './Flag';
import { FLAG_STATUS, GAME_CONFIG } from '@games/battle-line/shared/constants';
import { Swords, Sword, Shield } from 'lucide-react';
import cardBack from '../assets/CardBack.svg';

function PlayerBadge({ player, isCurrentTurn }) {
    const totalChances = GAME_CONFIG.CLAIM_CHANCES || 3;
    const chances = player.claimChances;

    return (
        <div className="w-full flex items-center justify-center gap-4 py-1 relative overflow-hidden group/badge">
            {/* Left Expansion Line */}
            <div className="flex-1 h-[1px] relative">
                <div
                    className="absolute inset-0 transition-opacity duration-1000"
                    style={{
                        background: `linear-gradient(to left, ${player.color}, transparent)`,
                        opacity: isCurrentTurn ? 0.8 : 0.3,
                        boxShadow: isCurrentTurn ? `0 0 10px ${player.color}` : 'none'
                    }}
                />
                <div
                    className="absolute right-0 w-1.5 h-1.5 rotate-45 border top-1/2"
                    style={{ borderColor: player.color, backgroundColor: isCurrentTurn ? player.color : 'transparent', transform: 'translate(50%, -50%)' }}
                />
            </div>

            {/* Central Badge */}
            <div className={`
                relative flex items-center gap-6 px-8
                transition-all duration-700 z-10
                ${isCurrentTurn ? 'scale-105' : 'scale-100'}
            `}>
                {/* Background Glow - Always Active */}
                <div
                    className="absolute inset-0 blur-2xl opacity-20 animate-pulse"
                    style={{ backgroundColor: player.color }}
                />

                {/* Player Name */}
                <div className="flex flex-col items-center">
                    <span
                        className="text-[14px] font-black tracking-[0.2em] title-font uppercase text-white drop-shadow-[0_2px_4px_rgba(0,0,0,0.5)]"
                    >
                        {player.name}
                    </span>
                </div>

                {/* Vertical Divider */}
                <div className="w-[2px] h-8 bg-gradient-to-b from-transparent via-white/20 to-transparent" />

                {/* Claim Chances (Pips) */}
                <div className="flex items-center gap-3">
                    {Array.from({ length: totalChances }).map((_, i) => (
                        <div key={i} className="relative group/pip">
                            <Swords
                                size={14}
                                className={`transition-all duration-500 ${i < chances ? 'scale-110 drop-shadow-[0_0_8px_currentColor]' : 'opacity-100 scale-100 grayscale'}`}
                                fill={i < chances ? player.color : 'rgba(255,255,255,1)'}
                                stroke={i < chances ? player.color : 'rgba(255,255,255,1)'}
                            />
                            {/* Hover Tooltip or subtle indicator */}
                            {i < chances && isCurrentTurn && (
                                <div className="absolute inset-0 blur-md opacity-30 animate-pulse -z-10" style={{ backgroundColor: player.color }} />
                            )}
                        </div>
                    ))}
                </div>
            </div>

            {/* Right Expansion Line */}
            <div className="flex-1 h-[1px] relative">
                <div
                    className="absolute inset-0 transition-opacity duration-1000"
                    style={{
                        background: `linear-gradient(to right, ${player.color}, transparent)`,
                        opacity: isCurrentTurn ? 0.8 : 0.3,
                        boxShadow: isCurrentTurn ? `0 0 10px ${player.color}` : 'none'
                    }}
                />
                <div
                    className="absolute left-0 w-1.5 h-1.5 rotate-45 border top-1/2"
                    style={{ borderColor: player.color, backgroundColor: isCurrentTurn ? player.color : 'transparent', transform: 'translate(-50%, -50%)' }}
                />
            </div>
        </div>
    );
}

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
    const isMyTurn = gameState.turn === playerId;

    return (
        <div className="w-full max-w-7xl mx-auto flex flex-col items-center relative group/battlefield">
            {/* Opponent Frontline Badge */}
            <div className="z-20 w-full px-4 mb-1">
                <PlayerBadge
                    player={opponent}
                    isCurrentTurn={gameState.turn === opponentId}
                />
            </div>

            {/* 9 Individual Battlefields (Lanes) */}
            <div className="w-full grid grid-cols-9 gap-1 px-2 relative z-10">
                {gameState.flags.map((flag, idx) => {
                    const myCards = flag.cards[playerId] || [];
                    const opponentCards = flag.cards[opponentId] || [];

                    return (
                        <div
                            key={idx}
                            className={`
                                flex flex-col items-center gap-4 relative py-4 px-1
                                transition-all duration-500 rounded-2xl
                                border border-transparent
                                hover:bg-black/[0.03]
                                ${selectedPlacementIdx === idx || selectedClaimIdx === idx ? 'z-30' : 'z-10'}
                            `}
                        >
                            {/* Opponent Deployment */}
                            <div
                                onClick={() => onSelectForPlacement(idx)}
                                className="flex flex-col items-center h-[140px] justify-end cursor-pointer group/opp"
                            >
                                <div className="flex flex-col items-center">
                                    {opponentCards.length === 0 ? (
                                        <div className="h-[106px] opacity-0 group-hover/opp:opacity-10 transition-opacity">
                                            <CardSlot
                                                playerNumber={playerId === Object.keys(gameState.players)[0] ? 2 : 1}
                                                color={opponent.color}
                                            />
                                        </div>
                                    ) : (
                                        opponentCards.slice().reverse().map((card, slotIdx) => (
                                            <div
                                                key={slotIdx}
                                                className="h-7 transition-all translate-y-[-65px] hover:translate-y-[-64px]"
                                                style={{ zIndex: 10 + slotIdx }}
                                            >
                                                <Card card={card} isSmall />
                                            </div>
                                        ))
                                    )}
                                </div>
                            </div>

                            {/* The Objective (Flag) - Center of the Line */}
                            <div className="relative group z-20 py-2">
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

                            {/* My Deployment */}
                            <div
                                onClick={() => onSelectForPlacement(idx)}
                                className={`flex flex-col items-center h-[140px] justify-start transition-all duration-300 cursor-pointer group/me`}
                            >
                                <div className="flex flex-col items-center">
                                    {myCards.length === 0 ? (
                                        <div className="h-[106px] translate-y-[-10px]">
                                            <CardSlot
                                                isSelected={selectedPlacementIdx === idx}
                                                playerNumber={playerId === Object.keys(gameState.players)[0] ? 1 : 2}
                                                color={me.color}
                                            />
                                        </div>
                                    ) : (
                                        myCards.map((card, slotIdx) => (
                                            <div
                                                key={slotIdx}
                                                className="h-7 transition-all translate-y-[-10px] hover:translate-y-[-14px]"
                                                style={{ zIndex: 10 + slotIdx }}
                                            >
                                                <Card card={card} isSmall />
                                            </div>
                                        ))
                                    )}
                                </div>
                            </div>
                        </div>
                    );
                })}
            </div>

            {/* Our Frontline Badge */}
            <div className="z-20 w-full px-4 mt-1">
                <PlayerBadge
                    player={me}
                    isCurrentTurn={isMyTurn}
                />
            </div>
        </div>
    );
}

