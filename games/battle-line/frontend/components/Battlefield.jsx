import React, { useRef } from 'react';
import { Card, CardSlot } from './Card';
import { Flag } from './Flag';
import { FLAG_STATUS, GAME_CONFIG } from '@games/battle-line/shared/constants';
import { Swords, Trash } from 'lucide-react';
import { useCopy } from '@/i18n/useCopy.js';
import { getBattleLineCardName } from '../cardCopy.js';

function flagCopy(flag, players, t) {
    const owner = players[flag.claimedBy];
    const claim = flag.status !== FLAG_STATUS.UNCLAIMED && owner
        ? t('battlefield.claimedBy', { name: owner.name })
        : t('battlefield.unclaimed');
    const environment = flag.environment === 'FOG' || flag.environment === 'MUD' ? t(`tactics.${flag.environment}`) : '';
    return { claim, environment };
}

function FlagMiniMap({ flags, players, player1Id, playerId, opponentId, onJump, showOverview, discardCount, playerName, opponentName, t }) {
    const discardLabel = t('battlefield.discardOverview', { count: discardCount });
    return (
        <div id="bl-flag-overview" hidden={!showOverview} className="bl-flag-minimap md:hidden w-full px-2 mb-2 z-30">
            <div className="flex items-stretch justify-between gap-1 px-2 py-2 rounded-xl bg-black/15 border border-[#7b5c3d]/40 shadow-inner">
                {flags.map((flag, idx) => {
                    const myCount = (flag.cards[playerId] || []).length;
                    const oppCount = (flag.cards[opponentId] || []).length;
                    const isUnclaimed = flag.status === FLAG_STATUS.UNCLAIMED;
                    const claimColor = !isUnclaimed
                        ? (flag.claimedBy === player1Id ? '#b13a3a' : '#3a5ab1')
                        : '#6b645c';
                    const { claim, environment } = flagCopy(flag, players, t);
                    const overview = t('battlefield.flagOverview', { number: idx + 1, opponent: opponentName, oppCount, player: playerName, myCount, claim });
                    const label = environment ? t('battlefield.flagWithEnvironment', { overview, environment }) : overview;
                    return (
                        <button
                            key={idx}
                            type="button"
                            aria-label={label}
                            title={label}
                            onClick={() => onJump(idx)}
                            className="flex-1 flex flex-col items-center gap-0.5 py-1 rounded-md transition-all active:scale-95 hover:bg-white/5"
                            style={{ minWidth: 0 }}
                        >
                            <span className="text-[11px] font-bold text-[#2d1e1a] leading-none">{oppCount}</span>
                            <span
                                className="bl-overview-flag w-4 h-4 rounded-sm border border-black/30 flex items-center justify-center text-[8px] font-black title-font text-white shadow-sm"
                                data-environment={environment ? flag.environment : undefined}
                                style={{ backgroundColor: claimColor }}
                            >
                                <span className="relative">{idx + 1}</span>
                            </span>
                            <span className="text-[11px] font-bold text-[#2d1e1a] leading-none">{myCount}</span>
                        </button>
                    );
                })}
                <button
                    type="button"
                    onClick={() => onJump(flags.length)}
                    aria-label={discardLabel}
                    title={discardLabel}
                    className="flex-1 min-w-0 flex flex-col items-center justify-center gap-1 py-1 rounded-md hover:bg-white/5 active:scale-95 text-[#2d1e1a]"
                >
                    <Trash size={14} aria-hidden="true" />
                    <span className="text-[11px] font-bold leading-none">{discardCount}</span>
                </button>
            </div>
        </div>
    );
}

function PlayerBadge({ player, isCurrentTurn, isTacticsMode, t }) {
    const totalChances = GAME_CONFIG.CLAIM_CHANCES || 3;
    const chances = player.claimChances;
    // The raw player colour and white are both unreadable on the beige board.
    const ink = `color-mix(in srgb, ${player.color} 35%, black)`;

    return (
        <div className="bl-player-badge w-full flex items-center justify-center gap-4 py-1 relative overflow-hidden group/badge">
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
                bl-badge-content relative flex min-w-0 items-center gap-3 md:gap-6 px-3 md:px-8
                transition-all duration-700 z-10
                ${isCurrentTurn ? 'scale-105' : 'scale-100'}
            `}>
                {/* Background Glow - Always Active */}
                <div
                    className="absolute inset-0 blur-2xl opacity-20 animate-pulse"
                    style={{ backgroundColor: player.color }}
                />

                {/* Player Name */}
                <div className="min-w-0">
                    <span
                        title={player.name}
                        className="bl-player-name block truncate text-[14px] font-black tracking-[0.2em] title-font uppercase"
                        style={{ color: ink }}
                    >
                        {player.name}
                    </span>
                </div>

                {/* Vertical Divider */}
                <div className="bl-badge-divider shrink-0 w-[2px] h-8 bg-gradient-to-b from-transparent via-white/20 to-transparent" />

                {/* Claim Chances (Pips) */}
                <div className="bl-claim-pips flex shrink-0 items-center gap-2 md:gap-3" role="img" aria-label={t('battlefield.claimChances', { count: chances })} title={t('battlefield.claimChances', { count: chances })}>
                    {Array.from({ length: totalChances }).map((_, i) => (
                        <div key={i} className="relative group/pip">
                            <Swords
                                aria-hidden="true"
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
                        <div className="bl-badge-divider shrink-0 w-[2px] h-8 bg-gradient-to-b from-transparent via-white/20 to-transparent" />

                        <div className="flex shrink-0 flex-col items-center px-2 py-[2px]" style={{ color: ink }} role="img" aria-label={t('battlefield.tacticsPlayedCount', { count: player.tacticsPlayed })} title={t('battlefield.tacticsPlayedCount', { count: player.tacticsPlayed })}>
                            <div className="bl-tactics-label text-[12px] font-bold uppercase leading-none mb-1">{t('battlefield.tacticsPlayed')}</div>
                            <div className="bl-tactics-count text-[14px] font-extrabold drop-shadow-[0_0_8px_rgba(98,41,159,0.4)] leading-none">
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
    showOverview = true,
    gameState,
    isTacticsMode,
    playerId,
    viewerId = playerId,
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
    const t = useCopy('battle-line');
    const me = gameState.players[playerId];
    const opponent = gameState.players[opponentId];
    const isMyTurn = gameState.turn === viewerId && viewerId === playerId;
    const canAct = isMyTurn && gameState.phase === 'PLAYING';
    const choosingDestination = guileAction?.step === 'SELECT_DESTINATION';
    const canChooseFlag = canAct && (gameState.subPhase === 'PLAYING' || gameState.subPhase === 'CLAIMING' || choosingDestination);
    const discardPile = gameState.discardPile || [];
    const player1Id = Object.keys(gameState.players)[0];
    const lanesRef = useRef(null);

    const handleJumpToLane = (idx) => {
        const container = lanesRef.current;
        if (!container) return;
        const lane = container.children[idx];
        if (!lane) return;
        // Center the lane within the scroll container without scrolling the page.
        const containerRect = container.getBoundingClientRect();
        const laneRect = lane.getBoundingClientRect();
        const delta = (laneRect.left - containerRect.left) - (containerRect.width - laneRect.width) / 2;
        container.scrollBy({ left: delta, behavior: 'smooth' });
    };

    return (
        <div
            className="w-full max-w-7xl mx-auto flex flex-col items-center relative group/battlefield"
            style={{
                '--my-extra-cards': Math.max(3, ...gameState.flags.map(flag => flag.cards[playerId]?.length || 0)) - 3,
                '--opp-extra-cards': Math.max(3, ...gameState.flags.map(flag => flag.cards[opponentId]?.length || 0)) - 3,
            }}
        >
            {/* Opponent Frontline Badge */}
            <div className="z-20 w-full px-4 mb-1">
                <PlayerBadge
                    player={opponent}
                    t={t}
                    isCurrentTurn={gameState.turn === opponentId}
                    isTacticsMode={isTacticsMode}
                />
            </div>

            {/* Mobile-only flag mini-map for whole-line overview + quick jump */}
            <FlagMiniMap
                t={t}
                discardCount={discardPile.length}
                showOverview={showOverview}
                flags={gameState.flags}
                players={gameState.players}
                player1Id={player1Id}
                playerId={playerId}
                playerName={viewerId === playerId ? t('battlefield.mySide') : me.name}
                opponentName={viewerId === playerId ? t('battlefield.otherSide') : opponent.name}
                opponentId={opponentId}
                onJump={handleJumpToLane}
            />

            {/* 9 Individual Battlefields (Lanes) + Discard Pile */}
            <div
                ref={lanesRef}
                data-bl-scroll
                className="w-full flex md:grid md:grid-cols-10 gap-1 px-2 relative z-10 overflow-x-auto md:overflow-visible snap-x snap-mandatory md:snap-none scroll-smooth scrollbar-thin"
            >
                {gameState.flags.map((flag, idx) => {
                    const { claim, environment } = flagCopy(flag, gameState.players, t);
                    const flagStatus = t('battlefield.flagStatus', { flag: t('battlefield.flag', { number: idx + 1 }), claim });
                    const flagLabel = environment ? t('battlefield.flagWithEnvironment', { overview: flagStatus, environment }) : flagStatus;
                    const myCards = flag.cards[playerId] || [];
                    const opponentCards = flag.cards[opponentId] || [];

                    return (
                        <div
                            key={idx}
                            className={`
                                flex flex-col items-center gap-4 relative py-4 px-1
                                shrink-0 snap-center min-w-[88px] md:min-w-0 md:shrink
                                transition-all duration-1000 rounded-2xl
                                border border-transparent
                                hover:bg-black/[0.03]
                                ${selectedPlacementIdx === idx || selectedClaimIdx === idx ? 'z-30' : 'z-10'}
                            `}
                        >

                            {/* Opponent Deployment */}
                            <div
                                onClick={() => onSelectForPlacement(idx)}
                                className="flex flex-col items-center bl-zone bl-zone-opp justify-end cursor-pointer group/opp"
                            >
                                <div className="flex flex-col items-center">
                                    {opponentCards.length === 0 ? (
                                        <div className="bl-empty-slot opacity-0 group-hover/opp:opacity-10 transition-opacity">
                                            <CardSlot
                                                playerNumber={playerId === Object.keys(gameState.players)[0] ? 2 : 1}
                                                color={opponent.color}
                                            />
                                        </div>
                                    ) : (
                                        opponentCards.slice().map((card, slotIdx) => {
                                            const isSelectableTarget = canAct &&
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
                                            const Target = isSelectableTarget ? 'button' : 'div';

                                            return (
                                                <Target
                                                    key={slotIdx}
                                                    type={isSelectableTarget ? 'button' : undefined}
                                                    data-bl-group={isSelectableTarget ? 'targets' : undefined}
                                                    data-bl-lane={idx}
                                                    data-bl-row={slotIdx}
                                                    tabIndex={isSelectableTarget ? -1 : undefined}
                                                    aria-label={isSelectableTarget ? t('battlefield.opponentCard', { lane: idx + 1, card: getBattleLineCardName(card, t) }) : undefined}
                                                    aria-pressed={isSelectableTarget ? Boolean(isSelectedTarget) : undefined}
                                                    onClick={(e) => {
                                                        if (isSelectableTarget) {
                                                            e.stopPropagation();
                                                            onSelectOpponentCardOnField(idx, slotIdx);
                                                        }
                                                    }}
                                                    className={`
                                                         ${isSelectableTarget ? 'bl-key-control' : ''} relative z-10
                                                         bl-stack-slot bl-stack-opp hover:z-[25]
                                                         ${isSelectableTarget ? 'is-active cursor-pointer filter drop-shadow-[0_0_8px_rgba(251,191,36,0.6)]' : ''}
                                                         ${isSelectedTarget ? '!z-30' : ''}
                                                     `}
                                                >
                                                    <Card
                                                        card={card}
                                                        isSelected={isSelectedTarget}
                                                        className={isSelectableTarget ? 'animate-pulse brightness-110' : ''}
                                                    />
                                                </Target>
                                            );
                                        })
                                    )}
                                </div>
                            </div>

                            {/* The Objective (Flag) - Center of the Line */}
                            <div className="relative group z-20 py-2">
                                {/* MUD Puddle (Beneath the Flag) */}
                                {flag.environment === 'MUD' && (
                                    <div className="absolute top-1/2 left-1/2 -translate-x-1/2 -translate-y-1/2 w-[140px] h-[140px] z-0 pointer-events-none flex items-center justify-center">
                                        {/* Dense mud puddle at base - realistic thick dark ground mud colors */}
                                        <div className="absolute w-[90px] h-[40px] rounded-[50%] bg-[#2a1f16] blur-[2px] translate-y-7" />
                                        <div className="absolute w-[60px] h-[30px] rounded-[50%] bg-[#382a1d] blur-[2px] -translate-x-5 translate-y-6" />
                                        <div className="absolute w-[65px] h-[35px] rounded-[50%] bg-[#423326]/90 blur-[3px] translate-x-5 translate-y-8" />

                                        {/* Wet specular highlights pooling in the mud tracks */}
                                        <div className="absolute w-[35px] h-[8px] rounded-[50%] bg-white/10 blur-[1px] translate-x-2 translate-y-9 mix-blend-overlay animate-pulse [animation-duration:3s]" />
                                        <div className="absolute w-[15px] h-[6px] rounded-[50%] bg-white/5 blur-[0px] -translate-x-6 translate-y-7 mix-blend-overlay animate-pulse [animation-duration:4s] delay-300" />
                                    </div>
                                )}

                                {/* MUD Dirt Filter (Over the Flag) */}
                                {flag.environment === 'MUD' && (
                                    <div className="absolute top-1/2 left-1/2 -translate-x-1/2 -translate-y-1/2 w-[70px] h-[70px] z-30 pointer-events-none flex items-center justify-center transition-all duration-[600ms] group-hover:opacity-80">
                                        {/* Splatter encrusting the flag cloth/pole */}
                                        <div className="absolute w-[18px] h-[18px] rounded-full bg-[#2a1f16]/90 blur-[1px] translate-x-3 -translate-y-2 mix-blend-multiply" />
                                        <div className="absolute w-[14px] h-[14px] rounded-full bg-[#382a1d]/80 blur-[1px] -translate-x-2 translate-y-2 mix-blend-multiply" />
                                        <div className="absolute w-[10px] h-[10px] rounded-full bg-[#1b140f] blur-[1px] -translate-x-3 -translate-y-3 mix-blend-multiply" />
                                    </div>
                                )}

                                {flag.environment === 'FOG' && (
                                    <div className="absolute top-1/2 left-1/2 -translate-x-1/2 -translate-y-1/2 w-[120px] h-[120px] z-30 pointer-events-none flex items-center justify-center transition-all duration-[800ms] ease-out group-hover:scale-125 group-hover:opacity-80">
                                        {/* Volumetric mist clouds (Desaturation mask removed so claimed flag color remains clear) */}
                                        <div className="absolute w-[90px] h-[50px] rounded-full bg-slate-100/70 blur-[12px] animate-pulse [animation-duration:5s]" />
                                        <div className="absolute w-[60px] h-[80px] rounded-[50%] bg-white/60 blur-[14px] animate-pulse [animation-duration:7s] -translate-x-3 translate-y-2" />
                                        <div className="absolute w-[80px] h-[60px] rounded-[50%] bg-slate-200/60 blur-[12px] animate-pulse [animation-duration:4s] translate-x-4 -translate-y-2" />

                                        {/* Drifting wisp */}
                                        <div className="absolute w-[110px] h-[30px] bg-white/50 rounded-full blur-[8px] -skew-x-12 translate-y-5 animate-pulse [animation-duration:6s]" />
                                    </div>
                                )}
                                <Flag
                                    index={idx}
                                    accessibleName={flagLabel}
                                    status={flag.status}
                                    claimedBy={flag.claimedBy}
                                    player1Id={Object.keys(gameState.players)[0]}
                                    data-bl-group="flags"
                                    tabIndex={idx === 0 ? 0 : -1}
                                    disabled={!canChooseFlag || flag.status !== FLAG_STATUS.UNCLAIMED ||
                                        (choosingDestination && (myCards.length >= (flag.environment === 'MUD' ? GAME_CONFIG.CARDS_PER_FLAG_MUD : GAME_CONFIG.CARDS_PER_FLAG) ||
                                            (guileAction.type === 'REDEPLOY' && guileAction.source.flagIndex === idx)))}
                                    onClick={() => gameState.subPhase === 'CLAIMING' ? onSelectForClaim(idx) : onSelectForPlacement(idx)}
                                    isSelected={selectedClaimIdx === idx || selectedPlacementIdx === idx}
                                />
                            </div>

                            {/* My Deployment */}
                            <div
                                className={`flex flex-col items-center bl-zone bl-zone-my justify-start transition-all duration-300 group/me ${guileAction?.step === 'SELECT_SOURCE' ? 'cursor-default' : 'cursor-pointer'}`}
                                onClick={() => {
                                    if (guileAction?.step === 'SELECT_SOURCE') return;
                                    onSelectForPlacement(idx);
                                }}
                            >
                                <div className="flex flex-col items-center">
                                    {myCards.length === 0 ? (
                                        <div className="bl-empty-slot" style={{ transform: 'translateY(var(--my-card-y))' }}>
                                            <CardSlot
                                                isSelected={selectedPlacementIdx === idx}
                                                // Bug fix: gate destination highlight on isMyTurn so the
                                                // opponent doesn't see their own lanes lit up as "destination"
                                                // when the turn player is in REDEPLOY/TRAITOR SELECT_DESTINATION.
                                                isDestination={isMyTurn && ((guileAction?.type === 'REDEPLOY' && guileAction?.step === 'SELECT_DESTINATION' && guileAction.source.flagIndex !== idx) || (guileAction?.type === 'TRAITOR' && guileAction?.step === 'SELECT_DESTINATION'))}
                                                playerNumber={playerId === Object.keys(gameState.players)[0] ? 1 : 2}
                                                color={me.color}
                                            />
                                        </div>
                                    ) : (
                                        myCards.map((card, slotIdx) => {
                                            const isSelectableSource = canAct &&
                                                guileAction?.type === 'REDEPLOY' &&
                                                guileAction?.step === 'SELECT_SOURCE' &&
                                                flag.status === FLAG_STATUS.UNCLAIMED;

                                            // Either locally pending or already confirmed on server.
                                            // Bug fix: gate the server-confirmed branch on isMyTurn so the
                                            // opponent doesn't see their own matching-index card highlighted
                                            // when the turn player picks a REDEPLOY source. The local-pending
                                            // branch is naturally safe (pending state is null on the non-turn
                                            // client because the click handler in Board.jsx requires isMyTurn).
                                            const isSelectedSource = (isMyTurn && guileAction?.type === 'REDEPLOY' &&
                                                guileAction?.step === 'SELECT_DESTINATION' &&
                                                guileAction.source.flagIndex === idx &&
                                                guileAction.source.cardIndex === slotIdx) ||
                                                (redeployPendingSource?.flagIndex === idx &&
                                                    redeployPendingSource?.cardIndex === slotIdx);
                                            const Source = isSelectableSource ? 'button' : 'div';

                                            return (
                                                <Source
                                                    key={slotIdx}
                                                    type={isSelectableSource ? 'button' : undefined}
                                                    data-bl-group={isSelectableSource ? 'targets' : undefined}
                                                    data-bl-lane={idx}
                                                    data-bl-row={slotIdx}
                                                    tabIndex={isSelectableSource ? -1 : undefined}
                                                    aria-label={isSelectableSource ? t('battlefield.myCard', { lane: idx + 1, card: getBattleLineCardName(card, t) }) : undefined}
                                                    aria-pressed={isSelectableSource ? Boolean(isSelectedSource) : undefined}
                                                    onClick={(e) => {
                                                        if (isSelectableSource) {
                                                            e.stopPropagation();
                                                            onSelectCardOnField(idx, slotIdx);
                                                        }
                                                    }}
                                                    className={`
                                                        ${isSelectableSource ? 'bl-key-control' : ''} relative z-10
                                                        bl-stack-slot bl-stack-my hover:z-[25]
                                                        ${isSelectableSource ? 'is-active cursor-pointer filter drop-shadow-[0_0_8px_rgba(251,191,36,0.6)]' : ''}
                                                        ${isSelectedSource && guileAction?.step === 'SELECT_SOURCE' ? '!z-30' : ''}
                                                    `}
                                                >
                                                    <Card
                                                        card={card}
                                                        isSelected={isSelectedSource}
                                                        className={isSelectableSource ? 'animate-pulse brightness-110' : ''}
                                                    />
                                                </Source>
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
                        bl-discard-pile flex flex-col items-center gap-2 relative py-3 px-1
                        shrink-0 snap-center min-w-[88px] md:min-w-0 md:shrink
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
                    <button type="button" className="bl-key-control relative group z-20 flex flex-col items-center gap-1"
                        data-bl-group="discard" tabIndex={0} aria-label={t('battlefield.chooseDiscard')} aria-pressed={Boolean(isDiscardSelected)}
                        disabled={!canAct || !(gameState.subPhase === 'PLAYING' || (guileAction?.type === 'REDEPLOY' && choosingDestination))}
                        onClick={event => { event.stopPropagation(); onSelectForDiscard(); }}>
                        <div className={`
                            w-10 h-10 rounded-full border-2 flex items-center justify-center transition-all duration-300
                            ${isDiscardSelected ? 'border-stone-600 scale-110 shadow-[0_0_15px_rgba(148,163,184,0.3)]' : 'border-[#7b5c3d]'}
                            bg-black/20
                        `}>
                            <Trash size={20} className={isDiscardSelected ? 'text-stone-600' : 'text-[#7b5c3d]'} />
                        </div>
                        <span className="bl-discard-label font-bold uppercase title-font text-[#7b5c3d] opacity-80">{t('battlefield.discard')}</span>
                    </button>

                    <div className="relative min-h-0 w-full flex-1">
                        <div className="bl-discard-scroll flex flex-col items-center bl-zone justify-start" tabIndex={0} role="region" aria-label={t('battlefield.discardCards')}>
                            {discardPile.map((card, slotIdx) => (
                                <div
                                    key={slotIdx}
                                    className="relative bl-stack-slot bl-stack-my hover:z-[25]"
                                >
                                    <Card card={card} />
                                </div>
                            ))}
                        </div>
                    </div>
                </div>
            </div>

            {/* Our Frontline Badge */}
            <div className="z-20 w-full px-4 mt-2">
                <PlayerBadge
                    player={me}
                    t={t}
                    isCurrentTurn={gameState.turn === playerId}
                    isTacticsMode={isTacticsMode}
                />
            </div>
        </div>
    );
}
