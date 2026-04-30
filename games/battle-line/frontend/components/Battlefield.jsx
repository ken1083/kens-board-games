import React from 'react';
import { Card, CardSlot } from './Card';
import { Flag } from './Flag';
import { FLAG_STATUS, GAME_CONFIG } from '@games/battle-line/shared/constants';
import { Swords, Trash } from 'lucide-react';
import cardBack from '../assets/CardBack.svg';

function PlayerBadge({ player, isCurrentTurn, isTacticsMode }) {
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

                {/* Tactics count indicator */}
                {isTacticsMode && player.tacticsPlayed !== undefined && (
                    <>
                        {/* Vertical Divider */}
                        <div className="w-[2px] h-8 bg-gradient-to-b from-transparent via-white/20 to-transparent" />

                        <div className="flex flex-col items-center px-2 py-[2px]" style={{ color: player.color }}>
                            <div className="text-[9px] font-bold uppercase tracking-widest leading-none mb-1 shadow-sm">Tactics</div>
                            <div className="text-[12px] font-extrabold drop-shadow-[0_0_8px_rgba(98,41,159,0.4)] leading-none">
                                {player.tacticsPlayed}
                            </div>
                        </div>
                    </>
                )}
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
    isTacticsMode,
    playerId,
    opponentId,
    onSelectForPlacement,
    onSelectForClaim,
    onSelectForDiscard,
    onSelectCardOnField,
    onSelectOpponentCardOnField,
    selectedPlacementIdx,
    selectedClaimIdx,
    isDiscardSelected,
    guileAction,
    redeployPendingSource,
    deserterPendingTarget,
    traitorPendingSource
}) {
    const me = gameState.players[playerId];
    const opponent = gameState.players[opponentId];
    const isMyTurn = gameState.turn === playerId;
    const discardPile = gameState.discardPile || [];

    return (
        <div className="w-full max-w-7xl mx-auto flex flex-col items-center relative group/battlefield">
            {/* Opponent Frontline Badge */}
            <div className="z-20 w-full px-4 mb-1">
                <PlayerBadge
                    player={opponent}
                    isCurrentTurn={gameState.turn === opponentId}
                    isTacticsMode={isTacticsMode}
                />
            </div>

            {/* 9 Individual Battlefields (Lanes) + Discard Pile */}
            <div className="w-full grid grid-cols-10 gap-1 px-2 relative z-10">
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
                                         opponentCards.slice().map((card, slotIdx) => {
                                             const isSelectableTarget = isMyTurn &&
                                                 ((guileAction?.type === 'DESERTER' &&
                                                 guileAction?.step === 'SELECT_TARGET') || 
                                                 (guileAction?.type === 'TRAITOR' &&
                                                 guileAction?.step === 'SELECT_SOURCE' &&
                                                 card.type === undefined)) && // Only troop cards for traitor
                                                 flag.status === FLAG_STATUS.UNCLAIMED;

                                             const isSelectedTarget = (deserterPendingTarget?.flagIndex === idx &&
                                                 deserterPendingTarget?.cardIndex === slotIdx) || 
                                                 (traitorPendingSource?.flagIndex === idx && 
                                                 traitorPendingSource?.cardIndex === slotIdx);

                                             return (
                                                 <div
                                                     key={slotIdx}
                                                     onClick={(e) => {
                                                         if (isSelectableTarget) {
                                                             e.stopPropagation();
                                                             onSelectOpponentCardOnField(idx, slotIdx);
                                                         }
                                                     }}
                                                     className={`
                                                         h-7 transition-all translate-y-[-65px] 
                                                         ${isSelectableTarget ? 'cursor-pointer hover:z-20 hover:-translate-y-[70px] filter drop-shadow-[0_0_8px_rgba(251,191,36,0.6)]' : 'hover:z-10'}
                                                         ${isSelectedTarget ? 'z-30' : ''}
                                                     `}
                                                 >
                                                     <Card
                                                         card={card}
                                                         isSmall
                                                         isSelected={isSelectedTarget}
                                                         className={isSelectableTarget ? 'animate-pulse brightness-110' : ''}
                                                     />
                                                 </div>
                                             );
                                         })
                                     )}
                                </div>
                            </div>

                            {/* The Objective (Flag) - Center of the Line */}
                            <div className="relative group z-20 py-2">
                                {flag.environment && flag.environment !== 'NONE' && (
                                    <div className="absolute -top-12 left-1/2 -translate-x-1/2 z-30 animate-in fade-in zoom-in slide-in-from-top-4 duration-500 pointer-events-none">
                                        <Card
                                            card={{ type: 'ENVIRONMENT', id: flag.environment, name: flag.environment === 'FOG' ? '大雾' : '泥潭', roman: flag.environment === 'FOG' ? 'V' : 'VI' }}
                                            isSmall
                                            className="scale-[0.55] shadow-2xl ring-2 ring-purple-500/80 rounded-lg brightness-110"
                                        />
                                    </div>
                                )}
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
                                className={`flex flex-col items-center h-[140px] justify-start transition-all duration-300 group/me ${guileAction?.step === 'SELECT_SOURCE' ? 'cursor-default' : 'cursor-pointer'}`}
                                onClick={() => {
                                    if (guileAction?.step === 'SELECT_SOURCE') return;
                                    onSelectForPlacement(idx);
                                }}
                            >
                                <div className="flex flex-col items-center">
                                    {myCards.length === 0 ? (
                                        <div className="h-[106px] translate-y-[-10px]">
                                            <CardSlot
                                                isSelected={selectedPlacementIdx === idx}
                                                isDestination={(guileAction?.type === 'REDEPLOY' && guileAction?.step === 'SELECT_DESTINATION' && guileAction.source.flagIndex !== idx) || (guileAction?.type === 'TRAITOR' && guileAction?.step === 'SELECT_DESTINATION')}
                                                playerNumber={playerId === Object.keys(gameState.players)[0] ? 1 : 2}
                                                color={me.color}
                                            />
                                        </div>
                                    ) : (
                                        myCards.map((card, slotIdx) => {
                                            const isSelectableSource = isMyTurn &&
                                                guileAction?.type === 'REDEPLOY' &&
                                                guileAction?.step === 'SELECT_SOURCE' &&
                                                flag.status === FLAG_STATUS.UNCLAIMED;

                                            // Either locally pending or already confirmed on server
                                            const isSelectedSource = (guileAction?.type === 'REDEPLOY' &&
                                                guileAction?.step === 'SELECT_DESTINATION' &&
                                                guileAction.source.flagIndex === idx &&
                                                guileAction.source.cardIndex === slotIdx) ||
                                                (redeployPendingSource?.flagIndex === idx &&
                                                    redeployPendingSource?.cardIndex === slotIdx);

                                            return (
                                                <div
                                                    key={slotIdx}
                                                    onClick={(e) => {
                                                        if (isSelectableSource) {
                                                            e.stopPropagation();
                                                            onSelectCardOnField(idx, slotIdx);
                                                        }
                                                    }}
                                                    className={`
                                                        h-7 transition-all translate-y-[-10px] 
                                                        ${isSelectableSource ? 'cursor-pointer hover:z-20 hover:-translate-y-4 filter drop-shadow-[0_0_8px_rgba(251,191,36,0.6)]' : 'hover:z-10'}
                                                        ${isSelectedSource && guileAction?.step === 'SELECT_SOURCE' ? 'z-30' : ''}
                                                    `}
                                                >
                                                    <Card
                                                        card={card}
                                                        isSmall
                                                        isSelected={isSelectedSource}
                                                        className={isSelectableSource ? 'animate-pulse brightness-110' : ''}
                                                    />
                                                </div>
                                            );
                                        })
                                    )}
                                </div>
                            </div>
                        </div>
                    );
                })}

                {/* Discard Pile (10th column) */}
                <div
                    className={`
                        flex flex-col items-center gap-4 relative py-3 px-1
                        transition-all duration-500 rounded-2xl
                        border-2 border-dashed
                        ${isDiscardSelected
                            ? 'z-30 border-[#7b5c3d]/90 shadow-[0_0_20px_rgba(148,163,184,0.1)]'
                            : 'z-10 border-[#7b5c3d]/50'}
                        bg-black/[0.02]
                        hover:bg-red-900/5 hover:border-[#7b5c3d]
                        cursor-pointer
                    `}
                    onClick={() => onSelectForDiscard()}
                >
                    <div className="relative group z-20 flex flex-col items-center gap-1">
                        <div className={`
                            w-10 h-10 rounded-full border-2 flex items-center justify-center transition-all duration-300
                            ${isDiscardSelected ? 'border-stone-600 scale-110 shadow-[0_0_15px_rgba(148,163,184,0.3)]' : 'border-[#7b5c3d]'}
                            bg-black/20
                        `}>
                            <Trash size={20} className={isDiscardSelected ? 'text-stone-600' : 'text-[#7b5c3d]'} />
                        </div>
                        <span className="text-[13px] font-bold uppercase tracking-widest title-font text-[#7b5c3d] my-1 opacity-80">弃牌堆</span>
                    </div>

                    <div className="flex flex-col items-center h-[140px] justify-start overflow-visible">
                        {discardPile.map((card, slotIdx) => (
                            <div
                                key={slotIdx}
                                className="h-7 transition-all translate-y-[-10px] hover:translate-y-[-14px]"
                            >
                                <Card card={card} isSmall />
                            </div>
                        ))}
                    </div>
                </div>
            </div>

            {/* Our Frontline Badge */}
            <div className="z-20 w-full px-4 mt-2">
                <PlayerBadge
                    player={me}
                    isCurrentTurn={isMyTurn}
                    isTacticsMode={isTacticsMode}
                />
            </div>
        </div>
    );
}
