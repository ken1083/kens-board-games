// ─────────────────────────────────────────────────────────────────────────
// Catan · BottomDock — 4-column action bar
// ─────────────────────────────────────────────────────────────────────────
// Grid columns:
//   [Resources 30%] [Dev Cards 18%] [Action cards 42%] [Dice + End Turn 10%]
//
// The 5 action cards (Road / Settlement / City / Buy Dev / Trade) share the
// same visual rhythm as ResChip cards in the Resources column. Click a piece
// card to toggle build mode for that piece; click Buy Dev → BUY_DEV_CARD;
// click Trade → open trade modal. Dice pair itself is clickable to roll.

import React, { useEffect, useRef, useState } from 'react';
import { HUD_PALETTE, PLAYER_COLORS } from '../theme.js';
import { RES_LIST } from '../resources.jsx';
import { ResChip } from './ResChip.jsx';
import { Settlement, City, Road } from '../Pieces.jsx';
import { AnimatedDie } from '../Dice.jsx';
import { DEV_META } from '../DevCardChip.jsx';
import { DevCardFace } from '../DevCard.jsx';
import { DEV_CARDS, PHASES, ACTIONS, BUILD_COSTS } from '../../../shared/constants.js';
import { getCurrentPlayer } from './playerHelpers.js';

// Total starting stock — used by PieceCard's "x/MAX" badge.
const PIECE_LIMITS = { settlement: 5, city: 4, road: 15 };

const RES_LABEL = { WOOD: '木', BRICK: '砖', SHEEP: '羊', WHEAT: '麦', ORE: '矿' };

function canAffordCost(player, cost) {
    for (const [res, n] of Object.entries(cost)) {
        if ((player?.resources?.[res] || 0) < n) return false;
    }
    return true;
}

function costLabel(cost) {
    return Object.entries(cost).map(([r, n]) => `${n}${RES_LABEL[r] || r}`).join('+');
}

/**
 * Reason a build action is currently disabled, or null if it's available.
 * `kind` is one of 'road' | 'settlement' | 'city' | 'devCard' | 'trade'.
 */
function disabledReason({ kind, isYourTurn, phase, you, piecesLeftCount, devDeckLeft }) {
    if (!isYourTurn) return '不是你的回合';
    if (phase === PHASES.TURN_START) return '请先掷骰';
    if (phase !== PHASES.MAIN_PHASE) return '此阶段不能操作';
    if (kind === 'trade') return null;
    if (kind === 'devCard') {
        if (devDeckLeft <= 0) return '发展卡牌堆已空';
        if (!canAffordCost(you, BUILD_COSTS.DEV_CARD)) return `需要 ${costLabel(BUILD_COSTS.DEV_CARD)}`;
        return null;
    }
    // road / settlement / city
    if (piecesLeftCount <= 0) return '存货已用完';
    const cost = BUILD_COSTS[kind.toUpperCase()];
    if (!canAffordCost(you, cost)) return `需要 ${costLabel(cost)}`;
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
    onInvalidAction,   // (reasonText) → surface a toast/banner
    buildMode = null,  // currently active build mode for highlighting
}) {
    const players = gameState?.players || [];
    const you = players.find(p => p.id === currentPlayerId) || players[0];
    if (!you) return null;

    const current = getCurrentPlayer(gameState);
    const isYourTurn = current?.id === you.id;
    const phase = gameState?.phase;
    const p = PLAYER_COLORS[you.color] || PLAYER_COLORS.red;
    // Piece stock — engine-authoritative.
    const stock = you.piecesLeft || { ROAD: 0, SETTLEMENT: 0, CITY: 0 };
    const left = {
        road: stock.ROAD ?? 0,
        settlement: stock.SETTLEMENT ?? 0,
        city: stock.CITY ?? 0,
    };
    const dice = gameState?.diceRoll || { d1: 1, d2: 1, total: 2, seq: 0 };
    const devGroups = groupDevCards(you.devCards);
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
    const hasOfferForMe = !!(pt && pt.proposerId !== you.id &&
        (!pt.targetIds || pt.targetIds.includes(you.id)));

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

    const canMainPhase = isYourTurn && phase === PHASES.MAIN_PHASE;
    const canRoll = isYourTurn && phase === PHASES.TURN_START && !isRolling;

    useEffect(() => {
        const handleKeyDown = (e) => {
            if (e.ctrlKey || e.altKey || e.metaKey) return;
            const tag = document.activeElement?.tagName;
            if (tag === 'INPUT' || tag === 'TEXTAREA' || document.activeElement?.contentEditable === 'true') return;
            if (e.key.toLowerCase() === 'r' && canRoll) sendAction(ACTIONS.ROLL_DICE);
            if (e.key.toLowerCase() === 'e' && canMainPhase) sendAction(ACTIONS.END_TURN);
        };
        document.addEventListener('keydown', handleKeyDown);
        return () => document.removeEventListener('keydown', handleKeyDown);
    }, [canRoll, canMainPhase, sendAction]);

    const togglePiece = (kind) => onSelectBuild?.(buildMode === kind ? null : kind);

    return (
        <div style={{
            background: HUD_PALETTE.paper,
            border: `2px solid ${p.fill}`,
            borderRadius: 14,
            boxShadow: '0 12px 32px rgba(0,0,0,0.32)',
            padding: '8px 10px',
            display: 'grid',
            gridTemplateColumns: '3fr 2fr 3fr 2fr',
            gap: 8,
            alignItems: 'center',
            fontFamily: '"Helvetica Neue", Helvetica, Arial, sans-serif',
            height: '100%',
            boxSizing: 'border-box',
        }}>
            {/* ── Col 1: Resources — 5-col grid ── */}
            <div style={colStyle}>
                <div style={colLabel}>资源</div>
                <div style={{ display: 'grid', gridTemplateColumns: 'repeat(5, 1fr)', gap: 2, alignItems: 'center' }}>
                    {RES_LIST.map(r => (
                        <ResChip key={r} resource={r} count={you.resources?.[r] || 0} small />
                    ))}
                </div>
            </div>

            {/* ── Col 2: Dev Cards — owned cards (play here) ── */}
            <div style={{ ...colStyle, borderLeft: `1px solid ${HUD_PALETTE.rule}`, paddingLeft: 8 }}>
                <div style={colLabel}>发展卡</div>
                {devGroups.length === 0 ? (
                    <div style={{ fontSize: 10, color: HUD_PALETTE.inkSoft, padding: '4px 0' }}>
                        无
                    </div>
                ) : (
                    <div style={{
                        display: 'grid',
                        gridTemplateColumns: 'repeat(2, 1fr)',
                        gridTemplateRows: 'repeat(3, auto)',
                        gap: 3,
                    }}>
                        {devGroups.map(g => {
                            const meta = DEV_META[g.type];
                            if (!meta) return null;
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
                            const playable = hasUnlocked && phaseOk && isYourTurn && !devPlayedThisTurn;
                            const reason = isVp ? '胜利点卡 — 终局自动结算'
                                : !isYourTurn ? '不是你的回合'
                                    : devPlayedThisTurn ? '本回合已出过发展卡'
                                        : !hasUnlocked ? '本回合刚买，下回合才能出'
                                            : !phaseOk ? (g.type === DEV_CARDS.KNIGHT ? '此阶段不能出' : '请先掷骰')
                                                : `出 ${meta.name}`;
                            return (
                                <button
                                    key={g.type}
                                    type="button"
                                    title={reason}
                                    aria-disabled={!playable}
                                    onClick={() => {
                                        // Surface the reason via the shared error banner
                                        // (toast) when the player tries to play an
                                        // invalid card — avoids the "click does nothing"
                                        // mystery on touch devices where hover-title is
                                        // invisible.
                                        if (!playable) {
                                            onInvalidAction?.(reason);
                                            return;
                                        }
                                        const idx = (you.devCards || []).findIndex(
                                            c => c.type === g.type && !c.boughtThisTurn && c.type !== DEV_CARDS.VP
                                        );
                                        if (idx >= 0) onPlayDevCard?.(you.devCards[idx], idx);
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
                                    <span style={{
                                        width: 16, height: 21, flexShrink: 0,
                                        display: 'inline-block',
                                    }}>
                                        <DevCardFace type={g.type} showLabel={false} />
                                    </span>
                                    <span style={{ overflow: 'hidden', textOverflow: 'ellipsis', flex: 1 }}>{meta.name}</span>
                                    <span style={{ fontWeight: 800, fontSize: 11, color: HUD_PALETTE.ink, flexShrink: 0 }}>{g.count}</span>
                                </button>
                            );
                        })}
                    </div>
                )}
            </div>

            {/* ── Col 3: Action cards — 5 cards in a row ── */}
            <div style={{ ...colStyle, borderLeft: `1px solid ${HUD_PALETTE.rule}`, paddingLeft: 8 }}>
                <div style={colLabel}>操作</div>
                <div style={{ display: 'grid', gridTemplateColumns: 'repeat(5, 1fr)', gap: 2, alignItems: 'center' }}>
                    {(() => {
                        const reasonFor = (kind, count) => disabledReason({
                            kind, isYourTurn, phase, you,
                            piecesLeftCount: count, devDeckLeft,
                        });
                        const roadReason = reasonFor('road', left.road);
                        const settReason = reasonFor('settlement', left.settlement);
                        const cityReason = reasonFor('city', left.city);
                        const devBuyReason = reasonFor('devCard');
                        const tradeReason = reasonFor('trade');
                        return (
                            <>
                                <PieceCard
                                    kind="road" label="道路"
                                    color={you.color}
                                    count={left.road} max={PIECE_LIMITS.road}
                                    active={buildMode === 'road'}
                                    disabled={!!roadReason}
                                    reason={roadReason}
                                    onClick={() => togglePiece('road')}
                                />
                                <PieceCard
                                    kind="settlement" label="村庄"
                                    color={you.color}
                                    count={left.settlement} max={PIECE_LIMITS.settlement}
                                    active={buildMode === 'settlement'}
                                    disabled={!!settReason}
                                    reason={settReason}
                                    onClick={() => togglePiece('settlement')}
                                />
                                <PieceCard
                                    kind="city" label="城市"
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
                                    disabled={!!tradeReason && !hasOfferForMe}
                                    reason={tradeReason}
                                    notification={hasOfferForMe}
                                    onClick={() => onOpenTrade?.()}
                                    // Clicking the greyed card explains WHY it's unavailable.
                                    onDisabledClick={() => tradeReason && onInvalidAction?.(tradeReason)}
                                />
                            </>
                        );
                    })()}
                </div>
            </div>

            {/* ── Col 4: Dice (clickable) + End Turn ── */}
            <div style={{ ...colStyle, borderLeft: `1px solid ${HUD_PALETTE.rule}`, paddingLeft: 8 }}>
                <div style={colLabel}>回合</div>
                <div style={{ display: 'flex', flexDirection: 'column', alignItems: 'center', gap: 6 }}>
                    <button
                        type="button"
                        onClick={() => sendAction(ACTIONS.ROLL_DICE)}
                        disabled={!canRoll}
                        title={canRoll ? '点击掷骰' : (isRolling ? '掷骰中…' : '现在不能掷骰')}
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
                        <AnimatedDie value={dice.d1} rolling={isRolling} size={30} />
                        <AnimatedDie value={dice.d2} rolling={isRolling} size={30} accent />
                    </button>
                    <ActionButton
                        label="结束回合"
                        onClick={() => sendAction(ACTIONS.END_TURN)}
                        disabled={!canMainPhase}
                        title={!isYourTurn ? '不是你的回合' : (phase === PHASES.TURN_START ? '请先掷骰' : '结束当前回合')}
                        variant="accent"
                    />
                </div>
            </div>
        </div>
    );
}

// ─── Action-card primitives (share ResChip-like visual) ─────────────────

function ActionCardShell({ tone, label, count, max, active, disabled, onClick, title, notification, children, onDisabledClick }) {
    // "Soft disabled": looks disabled but stays clickable so the click can
    // surface WHY it's unavailable (e.g. a toast) instead of doing nothing.
    const soft = disabled && !!onDisabledClick;
    return (
        <button
            type="button"
            onClick={soft ? onDisabledClick : onClick}
            disabled={disabled && !soft}
            title={title || label}
            style={{
                display: 'flex', flexDirection: 'column', alignItems: 'center', gap: 6,
                padding: 0, background: 'transparent', border: 'none',
                cursor: (disabled && !soft) ? 'default' : 'pointer',
                opacity: disabled ? 0.45 : 1,
                fontFamily: 'inherit',
                minWidth: 0,
                position: 'relative',
            }}
        >
            {notification && (
                <span style={{
                    position: 'absolute', top: -3, right: -3, zIndex: 2,
                    width: 10, height: 10, borderRadius: '50%',
                    background: '#dc2626',
                    border: '2px solid #fbf6e9',
                    boxShadow: '0 0 0 1px rgba(0,0,0,0.2)',
                }} />
            )}
            <div style={{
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
                {children}
            </div>
            <div style={{
                fontWeight: 700, fontSize: 11, color: HUD_PALETTE.ink,
                lineHeight: 1, fontVariantNumeric: 'tabular-nums',
                textAlign: 'center', minHeight: 11,
            }}>
                {count != null && max != null ? (
                    <>
                        {count}<span style={{ color: HUD_PALETTE.inkSoft, fontWeight: 600 }}>/{max}</span>
                    </>
                ) : (count != null ? count : label)}
            </div>
        </button>
    );
}

// Universal neutral tone for all 5 action cards — piece glyphs already
// carry the player color, so the card surface is intentionally generic.
const ACTION_TONE = HUD_PALETTE.cream;

function PieceCard({ kind, label, color, count, max, active, disabled, reason, onClick }) {
    const Comp = kind === 'settlement' ? Settlement : kind === 'city' ? City : Road;
    return (
        <ActionCardShell
            tone={ACTION_TONE}
            label={label}
            count={count} max={max}
            active={active} disabled={disabled}
            onClick={onClick}
            title={reason || `${label} (${count}/${max})`}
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
    return (
        <ActionCardShell
            tone={ACTION_TONE}
            label="发展卡"
            disabled={disabled}
            onClick={onClick}
            title={reason || '购买发展卡'}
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

function TradeCard({ disabled, reason, notification, onClick, onDisabledClick }) {
    return (
        <ActionCardShell
            tone={ACTION_TONE}
            label="交易"
            disabled={disabled}
            onClick={onClick}
            onDisabledClick={onDisabledClick}
            title={notification ? '有交易提议待回应' : (reason || '发起交易')}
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
    const bg = isAccent ? HUD_PALETTE.accent
        : isPrimary ? HUD_PALETTE.ink
            : HUD_PALETTE.cream;
    const fg = (isPrimary || isAccent) ? HUD_PALETTE.cream : HUD_PALETTE.ink;

    return (
        <button
            type="button"
            onClick={onClick}
            disabled={disabled}
            title={title || label}
            style={{
                padding: '6px 14px',
                fontFamily: 'inherit',
                fontSize: 11, fontWeight: 700, letterSpacing: 0.4,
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
        </button>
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
