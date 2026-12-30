// ─────────────────────────────────────────────────────────────────────────
// Catan · BottomDock — 4-column action bar
// ─────────────────────────────────────────────────────────────────────────
// Grid columns:
//   Resources / owned dev / actions share space; turn controls stay compact.
//
// The 5 action cards (Road / Settlement / City / Buy Dev / Trade) share the
// same visual rhythm as ResChip cards in the Resources column. Click a piece
// card to toggle build mode for that piece; click Buy Dev → BUY_DEV_CARD;
// click Trade → open trade modal. Dice pair itself is clickable to roll.

import React, { useEffect, useId, useRef, useState } from 'react';
import { getGameViewer } from '../../../../../shared/game-viewer.js';
import { useCopy } from '@/i18n/useCopy.js';
import { HUD_PALETTE, PLAYER_COLORS } from '../theme.js';
import { RES_LIST } from '../resources.jsx';
import { ResChip } from './ResChip.jsx';
import { Settlement, City, Road } from '../Pieces.jsx';
import { AnimatedDie } from '../Dice.jsx';
import { DevCardBack, DevCardFace } from '../DevCard.jsx';
import { DEV_CARDS, PHASES, ACTIONS, BUILD_COSTS } from '../../../shared/constants.js';
import { getCurrentPlayer } from './playerHelpers.js';
import { BankCard, computeBank } from './IntelRail.jsx';

// Total starting stock — used by PieceCard's "x/MAX" badge.
const PIECE_LIMITS = { settlement: 5, city: 4, road: 15 };

function canAffordCost(player, cost) {
    for (const [res, n] of Object.entries(cost)) {
        if ((player?.resources?.[res] || 0) < n) return false;
    }
    return true;
}

function costLabel(cost, t) {
    return Object.entries(cost).map(([r, n]) => t('cost.item', { count: n, resource: t(`cost.short.${r}`) }))
        .join(t('cost.separator'));
}

// Native top-layer popovers keep explanations above the dock without changing its size.
function ReasonButton({ disabled, hardDisabled = false, reason, onClick, children, ...props }) {
    const hintId = useId();
    const hintRef = useRef(null);
    const pinned = useRef(false);
    const explainable = disabled && !hardDisabled && !!reason;
    const hide = () => {
        if (hintRef.current?.matches(':popover-open')) hintRef.current.hidePopover();
        pinned.current = false;
    };
    const show = event => {
        if (!explainable) return;
        const hint = hintRef.current;
        if (!hint.matches(':popover-open')) hint.showPopover();
        const button = event.currentTarget.getBoundingClientRect();
        const box = hint.getBoundingClientRect();
        hint.style.left = `${Math.max(8, Math.min(innerWidth - box.width - 8, button.left + button.width / 2 - box.width / 2))}px`;
        hint.style.top = `${Math.max(8, button.top - box.height - 6 >= 8 ? button.top - box.height - 6 : Math.min(innerHeight - box.height - 8, button.bottom + 6))}px`;
    };
    useEffect(() => {
        const hint = hintRef.current;
        const close = () => {
            if (hint?.matches(':popover-open')) hint.hidePopover();
            pinned.current = false;
        };
        close();
        if (!explainable) return undefined;
        window.addEventListener('resize', close);
        window.addEventListener('scroll', close, true);
        return () => {
            close();
            window.removeEventListener('resize', close);
            window.removeEventListener('scroll', close, true);
        };
    }, [explainable, reason]);
    return <>
        <button {...props} disabled={disabled && !explainable}
            aria-disabled={disabled || undefined} aria-describedby={explainable ? hintId : undefined}
            popoverTarget={explainable ? hintId : undefined}
            onClick={event => {
                if (disabled) {
                    event.preventDefault();
                    if (!explainable) return;
                    if (pinned.current) hide();
                    else { show(event); pinned.current = true; }
                    return;
                }
                onClick?.(event);
            }}
            onPointerEnter={event => { if (event.pointerType === 'mouse') show(event); }}
            onPointerLeave={() => { if (!pinned.current) hide(); }}
            onFocus={event => { if (event.currentTarget.matches(':focus-visible')) show(event); }}
            onBlur={hide}
        >{children}</button>
        {explainable && <div id={hintId} ref={hintRef} popover="auto" role="tooltip" className="catan-action-hint"
            onToggle={event => { if (event.newState === 'closed') pinned.current = false; }}
            style={{ position: 'fixed', margin: 0, padding: '7px 10px', width: 'max-content', maxWidth: 'min(280px, calc(100vw - 16px))',
                maxHeight: 'calc(100dvh - 16px)', overflow: 'auto', boxSizing: 'border-box',
                background: HUD_PALETTE.cream, color: HUD_PALETTE.ink, border: `1px solid ${HUD_PALETTE.rule}`,
                borderRadius: 8, boxShadow: '0 3px 12px rgba(31,27,21,0.18)', fontSize: 12, lineHeight: 1.4 }}
        >{reason}</div>}
    </>;
}

/**
 * Reason a build action is currently disabled, or null if it's available.
 * `kind` is one of 'road' | 'settlement' | 'city' | 'devCard' | 'trade'.
 */
function disabledReason({ kind, isYourTurn, phase, you, piecesLeftCount, devDeckLeft, t }) {
    if (!isYourTurn) return t('reason.notYourTurn');
    if (phase === PHASES.TURN_START) return t('reason.rollFirst');
    if (phase !== PHASES.MAIN_PHASE) return t(`reason.${({
        [PHASES.WAIT_DISCARD]: 'finishDiscards',
        [PHASES.MOVE_ROBBER]: 'finishRobber',
        [PHASES.ROAD_BUILDING]: 'finishFreeRoads',
        [PHASES.SETUP_ROUND_1]: 'finishSetup',
        [PHASES.SETUP_ROUND_2]: 'finishSetup',
        [PHASES.END_GAME]: 'gameOver',
    })[phase]}`);
    if (kind === 'trade') return null;
    if (kind === 'devCard') {
        if (devDeckLeft <= 0) return t('reason.devDeckEmpty');
        if (!canAffordCost(you, BUILD_COSTS.DEV_CARD)) return t('reason.needs', { cost: costLabel(BUILD_COSTS.DEV_CARD, t) });
        return null;
    }
    // road / settlement / city
    if (piecesLeftCount <= 0) return t('reason.noPiecesLeft');
    const cost = BUILD_COSTS[kind.toUpperCase()];
    if (!canAffordCost(you, cost)) return t('reason.needs', { cost: costLabel(cost, t) });
    return null;
}

/** Group dev cards by type → { type, count } */
function groupDevCards(cards) {
    if (!cards || cards.length === 0) return [];
    const map = {};
    for (const c of cards) {
        if (!map[c.type]) map[c.type] = { type: c.type, count: 0 };
        map[c.type].count += 1;
    }
    return Object.values(map);
}

export default function BottomDock({
    gameState,
    currentPlayerId,
    sendAction,
    onSelectBuild,     // (kind|null) → enter / exit build mode
    onBuyDevCard,      // () → BUY_DEV_CARD
    onOpenTrade,
    onPlayDevCard,
    turnAction,        // required-action reopen or waiting state in the turn slot
    buildMode = null,  // currently active build mode for highlighting
    reducedMotion = false,
}) {
    const t = useCopy('catan');
    const players = gameState?.players || [];
    const { role: viewerRole, player: you } = getGameViewer(gameState, currentPlayerId);

    const current = getCurrentPlayer(gameState);
    const isYourTurn = !!you && current?.id === currentPlayerId;
    const goldPending = Object.values(gameState?.pendingGoldChoices || {}).some(n => n > 0);
    const phase = gameState?.phase;
    const p = PLAYER_COLORS[you?.color] || PLAYER_COLORS.red;
    // Piece stock — engine-authoritative.
    const stock = you?.piecesLeft || { ROAD: 0, SETTLEMENT: 0, CITY: 0 };
    const left = {
        road: stock.ROAD ?? 0,
        settlement: stock.SETTLEMENT ?? 0,
        city: stock.CITY ?? 0,
    };
    const dice = gameState?.diceRoll || { d1: 1, d2: 1, total: 2, seq: 0 };
    const devGroups = groupDevCards(you?.devCards);
    // Hidden Bank: server may redact devDeckRemaining as:
    //   • `null`  (full mode, some-but-hidden)
    //   • `0`     (verifiably empty)
    //   • `{ available, bucket, label }`  (range mode)
    //   • number  (off mode)
    // Treat any "available > 0" signal as plenty for affordability gating —
    // the engine still enforces the actual stock when BUY_DEV_CARD lands.
    // Must NOT use ?? here: null means "full-hidden, deck has cards" and must
    // reach the `=== null` branch below. ?? collapses null → 0 (wrong).
    const devDeckRaw = gameState?.devDeckRemaining !== undefined
        ? gameState.devDeckRemaining
        : (gameState?.devDeck?.length ?? 0);
    let devDeckLeft;
    if (devDeckRaw === null) devDeckLeft = Infinity;
    else if (typeof devDeckRaw === 'object') devDeckLeft = devDeckRaw.available ? Infinity : 0;
    else devDeckLeft = devDeckRaw;
    // Pending-trade badge: any open offer whose target list includes us.
    const pt = gameState?.pendingTrade;
    const hasOfferForMe = players.some(player => player.id === currentPlayerId)
        && !!(pt && pt.proposerId !== currentPlayerId &&
            (!pt.targetIds || pt.targetIds.includes(currentPlayerId)));
    const hasDealForMe = !!pt && (pt.proposerId === currentPlayerId || hasOfferForMe);

    // Buttons and shortcuts share the same phase, resource and stock checks.
    const reasonFor = (kind, count) => goldPending ? t('reason.finishGold') : disabledReason({
        kind, isYourTurn, phase, you, piecesLeftCount: count, devDeckLeft, t,
    });
    const roadReason = reasonFor('road', left.road);
    const settReason = reasonFor('settlement', left.settlement);
    const cityReason = reasonFor('city', left.city);
    const devBuyReason = reasonFor('devCard');
    const tradeReason = reasonFor('trade');
    const canOpenTrade = !!you && (!tradeReason || hasDealForMe);

    // Drive a shared tumble signal off `dice.seq` (monotonic per roll).
    // Both dice animate together — even when one face lands the same as last roll.
    const [isRolling, setIsRolling] = useState(false);
    const prevSeqRef = useRef(dice.seq);
    useEffect(() => {
        if (dice.seq === prevSeqRef.current) return undefined;
        prevSeqRef.current = dice.seq;
        setIsRolling(true);
        const t = setTimeout(() => setIsRolling(false), 850);
        return () => clearTimeout(t);
    }, [dice.seq]);

    const canMainPhase = isYourTurn && phase === PHASES.MAIN_PHASE && !goldPending;
    const canRoll = isYourTurn && phase === PHASES.TURN_START && !isRolling && !goldPending;

    useEffect(() => {
        const handleKeyDown = (e) => {
            if (e.defaultPrevented || e.ctrlKey || e.altKey || e.metaKey || e.repeat || e.isComposing || e.keyCode === 229) return;
            if (document.activeElement?.closest('input, textarea, select, [contenteditable]:not([contenteditable="false"])')) return;
            if (document.querySelector('dialog[open], [role="dialog"][aria-modal="true"], [popover]:popover-open')) return;
            if (e.key.toLowerCase() === 'r' && canRoll) { e.preventDefault(); sendAction(ACTIONS.ROLL_DICE); }
            if (e.key.toLowerCase() === 'e' && canMainPhase && !turnAction) { e.preventDefault(); sendAction(ACTIONS.END_TURN); }
            const build = { '1': ['road', roadReason], '2': ['settlement', settReason], '3': ['city', cityReason] }[e.key];
            if (build && !build[1]) {
                e.preventDefault();
                onSelectBuild?.(buildMode === build[0] ? null : build[0]);
            }
            if (e.key.toLowerCase() === 'd' && !devBuyReason) { e.preventDefault(); onBuyDevCard?.(); }
            if (e.key.toLowerCase() === 't' && canOpenTrade) { e.preventDefault(); onOpenTrade?.(); }
        };
        document.addEventListener('keydown', handleKeyDown);
        return () => document.removeEventListener('keydown', handleKeyDown);
    }, [canRoll, canMainPhase, sendAction, turnAction, roadReason, settReason, cityReason,
        devBuyReason, canOpenTrade, buildMode, onSelectBuild, onBuyDevCard, onOpenTrade]);

    const togglePiece = (kind) => onSelectBuild?.(buildMode === kind ? null : kind);

    // Keep hooks in the same order while player data is loading.
    if (viewerRole === 'pending') return null;
    if (viewerRole === 'spectator') return (
        <div className="catan-spectator-dock" style={{ display: 'flex', gap: 12, alignItems: 'center',
            padding: 8, background: HUD_PALETTE.paper, color: HUD_PALETTE.ink,
            border: `1px solid ${HUD_PALETTE.rule}`, borderRadius: 14, minWidth: 0 }}>
            <div style={{ flex: '1 0 160px', minWidth: 0 }} role="group" aria-label={t('dock.bankStock')}><BankCard bank={computeBank(gameState)} /></div>
            <div style={{ flex: '0 1 160px', minWidth: 0, textAlign: 'center' }}>
                <p role="status" style={{ fontWeight: 700 }}>{t('dock.spectating')}</p>
                {gameState.diceRoll && <div className="catan-dice-button" aria-label={t('dock.dice', { d1: dice.d1, d2: dice.d2 })}
                    style={{ display: 'flex', gap: 4, padding: 2, alignItems: 'center', justifyContent: 'center', marginInline: 'auto' }}>
                    <AnimatedDie value={dice.d1} rolling={isRolling} reducedMotion={reducedMotion} size={30} />
                    <AnimatedDie value={dice.d2} rolling={isRolling} reducedMotion={reducedMotion} size={30} accent />
                </div>}
                {gameState.phase === PHASES.END_GAME && turnAction && (
                    <ActionButton label={turnAction.label} title={turnAction.title} onClick={turnAction.onClick}
                        disabled={!!turnAction.disabled} variant="accent" />
                )}
            </div>
        </div>
    );

    return (
        <div className="catan-bottom-dock" data-dev-type-count={devGroups.length} style={{
            background: HUD_PALETTE.paper,
            border: `2px solid ${p.fill}`,
            borderRadius: 14,
            boxShadow: '0 12px 32px rgba(0,0,0,0.32)',
            padding: '8px 10px',
            gap: 8,
            alignItems: 'center',
            fontFamily: '"Helvetica Neue", Helvetica, Arial, sans-serif',
            height: '100%',
            boxSizing: 'border-box',
        }} onKeyDownCapture={event => {
            if (event.repeat && (event.key === 'Enter' || event.key === ' ')) event.preventDefault();
        }}>
            <div className="catan-dock-bank"><BankCard bank={computeBank(gameState)} /></div>
            <details className="catan-bank-disclosure">
                <summary aria-label={t('dock.bankToggle')}>
                    <svg viewBox="0 0 24 24" width="24" height="24" fill="none" stroke="currentColor" strokeWidth="1.5" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">
                        <path d="M2 9 12 2 22 9Z" />
                        <path d="M4 10v8m5-8v8m6-8v8m5-8v8" />
                        <path d="M2 19h20v3H2Z" />
                    </svg>
                    <span className="catan-bank-tooltip" role="tooltip">{t('dock.bankStock')}</span>
                </summary>
                <BankCard bank={computeBank(gameState)} />
            </details>
            {/* ── Col 1: Resources — 5-col grid ── */}
            <section className="catan-dock-resources" data-dock-region="resources" style={colStyle}>
                <div style={colLabel}>{t('dock.resources')}</div>
                <div className="catan-resource-grid" style={{ display: 'grid', gridTemplateColumns: 'repeat(5, 1fr)', gap: 2, alignItems: 'center' }}>
                    {RES_LIST.map(r => (
                        <ResChip key={r} resource={r} count={you.resources?.[r] || 0} small />
                    ))}
                </div>
            </section>

            {/* ── Col 2: Dev Cards — owned cards (play here) ── */}
            <section className="catan-dock-owned-dev" data-dock-region="owned-dev" style={colStyle}>
                <div className="catan-dock-label" style={colLabel}>{t('dock.devCards')}</div>
                {(() => {
                    const devList = devGroups.length === 0 ? (
                        <div className="catan-dev-list catan-dev-empty" data-dev-type-count={0} style={{ fontSize: 10, color: HUD_PALETTE.inkSoft, padding: '4px 0' }}>
                        </div>
                    ) : (
                        <div className="catan-dev-list" data-dev-type-count={devGroups.length} style={{
                            '--catan-dev-type-count': devGroups.length,
                            display: 'grid',
                            gridTemplateColumns: `repeat(${devGroups.length}, minmax(0, 1fr))`,
                            gap: 6,
                        }}>
                            {devGroups.map(g => {
                                if (!Object.values(DEV_CARDS).includes(g.type)) return null;
                                const cardName = t(`devCard.${g.type}`);
                                const isVp = g.type === DEV_CARDS.VP;
                                const hasUnlocked = (you.devCards || []).some(c => c.type === g.type && !c.boughtThisTurn);
                                // Engine rules:
                                //   • KNIGHT — playable in TURN_START or MAIN_PHASE
                                //   • Others — MAIN_PHASE only
                                //   • Only one non-VP dev card per turn (turnFlags.devCardPlayed)
                                //   • VP cards are never "played"
                                const phaseOk = g.type === DEV_CARDS.KNIGHT
                                    ? (phase === PHASES.TURN_START || phase === PHASES.MAIN_PHASE)
                                    : phase === PHASES.MAIN_PHASE;
                                const devPlayedThisTurn = !!gameState?.turnFlags?.devCardPlayed;
                                const playable = !isVp && hasUnlocked && phaseOk && isYourTurn && !devPlayedThisTurn && !goldPending;
                                const reason = isVp ? t('reason.vpCard')
                                    : goldPending ? t('reason.finishGold')
                                        : !isYourTurn ? t('reason.notYourTurn')
                                        : devPlayedThisTurn ? t('reason.devAlreadyPlayed')
                                            : !hasUnlocked ? t('reason.devBoughtThisTurn')
                                                : !phaseOk ? t(g.type === DEV_CARDS.KNIGHT ? 'reason.devWrongPhase' : 'reason.rollFirst')
                                                    : t('reason.playDev', { card: cardName });
                                return (
                                    <ReasonButton
                                        key={g.type}
                                        className="catan-owned-dev-card"
                                        data-dev-type={g.type}
                                        type="button"
                                        title={t('dock.actionTitle', { name: cardName, title: reason })}
                                        aria-label={t('dock.devCardAria', { card: cardName, count: g.count, reason })}
                                        aria-disabled={!playable}
                                        disabled={!playable}
                                        reason={t('dock.actionReason', { name: cardName, reason })}
                                        onClick={(event) => {
                                            if (!playable) {
                                                return;
                                            }
                                            const idx = (you.devCards || []).findIndex(
                                                c => c.type === g.type && !c.boughtThisTurn && c.type !== DEV_CARDS.VP
                                            );
                                            if (idx >= 0) {
                                                onPlayDevCard?.(you.devCards[idx], idx);
                                                event.currentTarget.closest('details')?.removeAttribute('open');
                                            }
                                        }}
                                        style={{
                                            display: 'flex', alignItems: 'center', gap: 4,
                                            padding: '3px 6px',
                                            background: HUD_PALETTE.cream,
                                            border: `1px solid ${HUD_PALETTE.rule}`,
                                            borderRadius: 6,
                                            fontSize: 10, fontWeight: 700,
                                            color: HUD_PALETTE.ink,
                                            cursor: playable ? 'pointer' : 'not-allowed',
                                            opacity: playable ? 1 : 0.5,
                                            fontFamily: 'inherit',
                                            whiteSpace: 'nowrap',
                                            minWidth: 0,
                                        }}
                                    >
                                        <span className="catan-owned-dev-face" style={{
                                            width: 16, height: 21, flexShrink: 0,
                                            display: 'inline-block',
                                        }}>
                                            <DevCardFace type={g.type} />
                                        </span>
                                        <span className="catan-owned-dev-meta">
                                            <span className="catan-owned-dev-count">{g.count}</span>
                                        </span>
                                    </ReasonButton>
                                );
                            })}
                        </div>
                    );
                    return (
                        <>
                            {devGroups.length > 0 && <details className="catan-mobile-dev" data-dev-type-count={devGroups.length}>
                                <summary data-dev-summary title={t('dock.devCards')} aria-label={t('dock.ownedDevCards', { count: you.devCards?.length || 0 })}>
                                    <span className="catan-dev-summary-face"><DevCardBack /></span>
                                    <span className="catan-dev-summary-meta">
                                        <strong>{you.devCards?.length || 0}</strong>
                                    </span>
                                </summary>
                                {devList}
                            </details>}
                            {devList}
                        </>
                    );
                })()}
            </section>

            {/* ── Col 3: Action cards — 5 cards in a row ── */}
            <section className="catan-dock-actions" data-dock-region="actions" style={colStyle}>
                <div className="catan-dock-label" style={colLabel}>{t('dock.actions')}</div>
                <div className="catan-action-grid" style={{ display: 'grid', gridTemplateColumns: 'repeat(5, 1fr)', gap: 2, alignItems: 'center' }}>
                    {(() => {
                        return (
                            <>
                                <PieceCard
                                    kind="road" label="Road"
                                    color={you.color}
                                    count={left.road} max={PIECE_LIMITS.road}
                                    active={buildMode === 'road'}
                                    disabled={!!roadReason}
                                    reason={roadReason}
                                    onClick={() => togglePiece('road')}
                                />
                                <PieceCard
                                    kind="settlement" label="Settlement"
                                    color={you.color}
                                    count={left.settlement} max={PIECE_LIMITS.settlement}
                                    active={buildMode === 'settlement'}
                                    disabled={!!settReason}
                                    reason={settReason}
                                    onClick={() => togglePiece('settlement')}
                                />
                                <PieceCard
                                    kind="city" label="City"
                                    color={you.color}
                                    count={left.city} max={PIECE_LIMITS.city}
                                    active={buildMode === 'city'}
                                    disabled={!!cityReason}
                                    reason={cityReason}
                                    onClick={() => togglePiece('city')}
                                />
                                <DevBuyCard
                                    disabled={!!devBuyReason}
                                    reason={devBuyReason}
                                    onClick={() => onBuyDevCard?.()}
                                />
                                <TradeCard
                                    // Normally your-turn only, but an opponent with an
                                    // open offer for them can always reopen it to respond
                                    // or change their mind after closing the modal.
                                    disabled={!canOpenTrade}
                                    reason={tradeReason}
                                    notification={hasDealForMe}
                                    onClick={() => onOpenTrade?.()}
                                    // Clicking the greyed card explains WHY it's unavailable.
                                />
                            </>
                        );
                    })()}
                </div>
            </section>

            {/* ── Col 4: Dice (clickable) + End Turn ── */}
            <section className="catan-dock-turn" data-dock-region="turn" style={colStyle}>
                <div className="catan-turn-controls" style={{ display: 'flex', flexDirection: 'column', alignItems: 'center', gap: 6 }}>
                    <ReasonButton
                        className="catan-dice-button"
                        type="button"
                        onClick={() => sendAction(ACTIONS.ROLL_DICE)}
                        disabled={!canRoll}
                        hardDisabled={isRolling}
                        reason={goldPending ? t('turnAction.waitingGold') : !isYourTurn ? t('reason.notYourTurn') : phase !== PHASES.TURN_START ? t('dock.cantRollPhase') : t('dock.rolling')}
                        title={canRoll ? t('dock.rollNow') : (isRolling ? t('dock.rolling') : t('dock.cantRoll'))}
                        aria-label={gameState?.diceRoll ? t('dock.dice', { d1: dice.d1, d2: dice.d2 }) : t('dock.diceIdle')}
                        style={{
                            display: 'flex', gap: 4, padding: 2,
                            background: 'transparent', border: 'none',
                            cursor: canRoll ? 'pointer' : 'default',
                            opacity: canRoll ? 1 : 0.55,
                            transition: 'opacity 0.15s, transform 0.1s',
                        }}
                        onMouseDown={(e) => { if (canRoll) e.currentTarget.style.transform = 'scale(0.95)'; }}
                        onMouseUp={(e) => { e.currentTarget.style.transform = ''; }}
                        onMouseLeave={(e) => { e.currentTarget.style.transform = ''; }}
                    >
                        <AnimatedDie value={dice.d1} rolling={isRolling} reducedMotion={reducedMotion} size={30} />
                        <AnimatedDie value={dice.d2} rolling={isRolling} reducedMotion={reducedMotion} size={30} accent />
                    </ReasonButton>
                    <ActionButton
                        label={turnAction?.label || t(goldPending ? 'turnAction.waiting' : 'turnAction.endTurn')}
                        onClick={turnAction?.onClick || (() => sendAction(ACTIONS.END_TURN))}
                        disabled={turnAction ? !!turnAction.disabled : !canMainPhase}
                        title={turnAction?.title || t(goldPending ? 'turnAction.waitingGold' : !isYourTurn ? 'reason.notYourTurn' : (phase === PHASES.TURN_START ? 'reason.rollFirst' : 'turnAction.endTurnTitle'))}
                        variant="accent"
                    />
                </div>
            </section>
        </div>
    );
}

// ─── Action-card primitives (share ResChip-like visual) ─────────────────

function ActionCardShell({ tone, label, count, max, active, disabled, onClick, title, notification, children }) {
    const t = useCopy('catan');
    const name = t(`action.${label.toLowerCase()}`);
    return (
        <ReasonButton
            className="catan-action-card"
            data-action={label.toLowerCase()}
            aria-keyshortcuts={{ Road: '1', Settlement: '2', City: '3', Dev: 'D', Trade: 'T' }[label]}
            type="button"
            onClick={onClick}
            disabled={disabled}
            reason={t('dock.actionReason', { name, reason: title })}
            title={title ? t('dock.actionTitle', { name, title }) : name}
            aria-label={max != null ? t('dock.actionReason', { name, reason: t('dock.piecesLeft', { count, max }) }) : name}
            aria-description={notification ? t('dock.tradeInProgress') : undefined}
            style={{
                display: 'flex', flexDirection: 'column', alignItems: 'center', gap: 6,
                padding: 0, background: 'transparent', border: 'none',
                cursor: 'pointer',
                opacity: disabled ? 0.45 : 1,
                fontFamily: 'inherit',
                minWidth: 0,
                position: 'relative',
            }}
        >
            <div className="catan-action-face" style={{
                position: 'relative',
                width: '100%',
                aspectRatio: '3 / 4',
                background: tone,
                border: active ? `2px solid ${HUD_PALETTE.accent}` : `1.5px solid ${HUD_PALETTE.rule}`,
                boxShadow: active
                    ? `0 0 0 2px ${HUD_PALETTE.accent}55, 0 1px 3px rgba(0,0,0,0.12)`
                    : 'inset 0 -2px 0 rgba(0,0,0,0.06), 0 1px 3px rgba(0,0,0,0.10)',
                borderRadius: 8,
                display: 'flex', alignItems: 'center', justifyContent: 'center',
            }}>
                {notification && (
                    <span className="catan-trade-notification" aria-hidden="true" style={{
                        position: 'absolute', top: 0, right: 0, zIndex: 2,
                        width: 10, height: 10, borderRadius: '50%',
                        background: '#dc2626',
                    }} />
                )}
                {children}
            </div>
            <div className="catan-action-meta" style={{
                fontWeight: 700, fontSize: 11, color: HUD_PALETTE.ink,
                lineHeight: 1, fontVariantNumeric: 'tabular-nums',
                textAlign: 'center', minHeight: 11,
            }}>
                {count == null && <span className="catan-action-label">{name}</span>}
                {count != null && (
                    <span className="catan-action-count">
                        {count}{max != null && <span style={{ color: HUD_PALETTE.inkSoft, fontWeight: 600 }}>/{max}</span>}
                    </span>
                )}
            </div>
        </ReasonButton>
    );
}

// Universal neutral tone for all 5 action cards — piece glyphs already
// carry the player color, so the card surface is intentionally generic.
const ACTION_TONE = HUD_PALETTE.cream;

function PieceCard({ kind, label, color, count, max, active, disabled, reason, onClick }) {
    const t = useCopy('catan');
    const Comp = kind === 'settlement' ? Settlement : kind === 'city' ? City : Road;
    return (
        <ActionCardShell
            tone={ACTION_TONE}
            label={label}
            count={count} max={max}
            active={active} disabled={disabled}
            onClick={onClick}
            title={reason || t('dock.piecesLeft', { count, max })}
        >
            <svg viewBox="-9 -9 18 18" width="28" height="28">
                {kind === 'road'
                    ? <g transform="rotate(-90)"><Comp color={color} scale={0.5} /></g>
                    : <Comp color={color} scale={0.55} />}
            </svg>
        </ActionCardShell>
    );
}

function DevBuyCard({ disabled, reason, onClick }) {
    const t = useCopy('catan');
    return (
        <ActionCardShell
            tone={ACTION_TONE}
            label="Dev"
            disabled={disabled}
            onClick={onClick}
            title={reason || t('dock.buyDevCard')}
        >
            <svg viewBox="-9 -9 18 18" width="28" height="28">
                {/* Clean card silhouette + centered serif "?" — the corner-fold
                    detail was busy at small sizes; this reads instantly. */}
                <rect x="-5" y="-7" width="10" height="14" rx="1.5"
                    fill="#fbf2dc" stroke="#1f1b15" strokeWidth="1.2" />
                <text x="0" y="3.8" textAnchor="middle"
                    fontFamily='Georgia, "Times New Roman", serif'
                    fontSize="11" fontWeight="700" fill="#1f1b15">?</text>
            </svg>
        </ActionCardShell>
    );
}

function TradeCard({ disabled, reason, notification, onClick }) {
    const t = useCopy('catan');
    return (
        <ActionCardShell
            tone={ACTION_TONE}
            label="Trade"
            disabled={disabled}
            onClick={onClick}
            title={notification ? t('dock.tradeInProgressTitle') : (reason || t('dock.startTrade'))}
            notification={notification}
        >
            <svg viewBox="-9 -9 18 18" width="28" height="28">
                {/* Two opposing straight arrows. Arrow heads are symmetric about
                    the shaft axis — the old curved version had heads mirrored
                    about the wrong axis (y, not tangent), which looked bent. */}
                <g fill="none" stroke="#1f1b15" strokeWidth="1.5"
                    strokeLinecap="round" strokeLinejoin="round">
                    {/* Top arrow → : shaft + symmetric chevron head */}
                    <path d="M -6.5 -3 L 5 -3" />
                    <path d="M 3 -5 L 5.5 -3 L 3 -1" />
                    {/* Bottom arrow ← : shaft + symmetric chevron head */}
                    <path d="M 6.5 3 L -5 3" />
                    <path d="M -3 1 L -5.5 3 L -3 5" />
                </g>
            </svg>
        </ActionCardShell>
    );
}

function ActionButton({ label, onClick, disabled, title, variant = 'default' }) {
    const isPrimary = variant === 'primary';
    const isAccent = variant === 'accent';
    const bg = isAccent ? HUD_PALETTE.accentDeep
        : isPrimary ? HUD_PALETTE.ink
            : HUD_PALETTE.cream;
    const fg = (isPrimary || isAccent) ? HUD_PALETTE.cream : HUD_PALETTE.ink;

    return (
        <ReasonButton
            className="catan-end-turn"
            type="button"
            onClick={onClick}
            disabled={disabled}
            reason={title || label}
            title={title || label}
            style={{
                '--catan-button-bg': bg,
                '--catan-button-shadow': (isPrimary || isAccent)
                    ? '0 2px 0 rgba(0,0,0,0.18)'
                    : `inset 0 0 0 1.5px ${HUD_PALETTE.rule}`,
                padding: '6px 4px',
                boxSizing: 'border-box', minWidth: 68, minHeight: 44, maxWidth: '100%',
                fontFamily: 'inherit',
                fontSize: 12, fontWeight: 700, letterSpacing: 0,
                textTransform: 'uppercase',
                border: 'none', cursor: disabled ? 'default' : 'pointer',
                borderRadius: 7,
                background: bg,
                color: fg,
                opacity: disabled ? 0.5 : 1,
                boxShadow: (isPrimary || isAccent)
                    ? '0 2px 0 rgba(0,0,0,0.18)'
                    : `inset 0 0 0 1.5px ${HUD_PALETTE.rule}`,
                whiteSpace: 'nowrap',
                textAlign: 'center',
            }}
        >
            {label}
        </ReasonButton>
    );
}

// ─── Shared styles ──────────────────────────────────────────────────────

const colStyle = {
    display: 'flex', flexDirection: 'column', gap: 4, minWidth: 0,
    alignSelf: 'stretch',
};

const colLabel = {
    fontSize: 8, fontWeight: 700, color: HUD_PALETTE.inkSoft,
    letterSpacing: 0.5, textTransform: 'uppercase',
};
