// ─────────────────────────────────────────────────────────────────────────
// Catan · BottomDock — 5-column action bar (compact, matches YOU card height)
// ─────────────────────────────────────────────────────────────────────────
// Grid columns: [Resources] [Dev Cards] [Pieces] [Dice] [Buttons]

import React from 'react';
import { HUD_PALETTE, PLAYER_COLORS } from '../theme.js';
import { RES_LIST } from '../resources.jsx';
import { ResChip } from './ResChip.jsx';
import { Settlement, City, Road } from '../Pieces.jsx';
import { AnimatedDie } from '../Dice.jsx';
import { DEV_META } from '../DevCardChip.jsx';
import { DEV_CARDS, PHASES, ACTIONS } from '../../../shared/constants.js';
import { getCurrentPlayer } from './playerHelpers.js';

const PIECE_LIMITS = { settlement: 5, city: 4, road: 15 };

function piecesLeft(gameState, color) {
    return {
        settlement: PIECE_LIMITS.settlement - (gameState?.settlements || []).filter(s => s.color === color).length,
        city: PIECE_LIMITS.city - (gameState?.cities || []).filter(c => c.color === color).length,
        road: PIECE_LIMITS.road - (gameState?.roads || []).filter(r => r.color === color).length,
    };
}

/** Group dev cards by kind → { kind, count } */
function groupDevCards(cards) {
    if (!cards || cards.length === 0) return [];
    const map = {};
    for (const c of cards) {
        if (!map[c.kind]) map[c.kind] = { kind: c.kind, count: 0 };
        map[c.kind].count += 1;
    }
    return Object.values(map);
}

export default function BottomDock({
    gameState,
    currentPlayerId,
    sendAction,
    onOpenBuildMenu,
    onOpenTrade,
    onPlayDevCard,
}) {
    const players = gameState?.players || [];
    const you = players.find(p => p.id === currentPlayerId) || players[0];
    if (!you) return null;

    const current = getCurrentPlayer(gameState);
    const isYourTurn = current?.id === you.id;
    const phase = gameState?.phase;
    const p = PLAYER_COLORS[you.color] || PLAYER_COLORS.red;
    const left = piecesLeft(gameState, you.color);
    const dice = gameState?.diceRoll || { d1: 1, d2: 1, total: 2, rolling: false };
    const devGroups = groupDevCards(you.devCards);
    const hasRolled = phase === PHASES.MAIN_PHASE;

    return (
        <div style={{
            background: HUD_PALETTE.paper,
            border: `2px solid ${p.fill}`,
            borderRadius: 14,
            boxShadow: '0 12px 32px rgba(0,0,0,0.32)',
            padding: '8px 10px',
            display: 'grid',
            gridTemplateColumns: '30% 20% 1fr 1fr 1fr',
            gap: 8,
            alignItems: 'center',
            fontFamily: '"Helvetica Neue", Helvetica, Arial, sans-serif',
            height: '100%',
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

            {/* ── Col 2: Dev Cards — 3-row × 2-col grid ── */}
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
                            const meta = DEV_META[g.kind];
                            if (!meta) return null;
                            return (
                                <button
                                    key={g.kind}
                                    type="button"
                                    title={`${meta.name} (${meta.nameEn})`}
                                    onClick={() => {
                                        // Play the first card of this kind
                                        const idx = (you.devCards || []).findIndex(
                                            c => c.kind === g.kind && !c.justBought && c.kind !== DEV_CARDS.VP
                                        );
                                        if (idx >= 0) onPlayDevCard?.(you.devCards[idx], idx);
                                    }}
                                    disabled={g.kind === DEV_CARDS.VP || !(you.devCards || []).some(c => c.kind === g.kind && !c.justBought)}
                                    style={{
                                        display: 'flex', alignItems: 'center', gap: 4,
                                        padding: '3px 6px',
                                        background: HUD_PALETTE.cream,
                                        border: `1px solid ${HUD_PALETTE.rule}`,
                                        borderRadius: 6,
                                        fontSize: 10, fontWeight: 700,
                                        color: HUD_PALETTE.ink,
                                        cursor: g.kind === DEV_CARDS.VP ? 'default' : 'pointer',
                                        opacity: g.kind === DEV_CARDS.VP ? 0.5 : 1,
                                        fontFamily: 'inherit',
                                        whiteSpace: 'nowrap',
                                        minWidth: 0,
                                    }}
                                >
                                    <span style={{
                                        width: 16, height: 16, borderRadius: '50%',
                                        background: meta.color, color: '#fff',
                                        display: 'inline-flex', alignItems: 'center', justifyContent: 'center',
                                        fontSize: 9, fontWeight: 700, flexShrink: 0,
                                    }}>{meta.icon}</span>
                                    <span style={{ overflow: 'hidden', textOverflow: 'ellipsis', flex: 1 }}>{meta.name}</span>
                                    <span style={{ fontWeight: 800, fontSize: 11, color: HUD_PALETTE.ink, flexShrink: 0 }}>{g.count}</span>
                                </button>
                            );
                        })}
                    </div>
                )}
            </div>

            {/* ── Col 3: Pieces — 品 layout: road top center, settlement+city bottom ── */}
            <div style={{ ...colStyle, borderLeft: `1px solid ${HUD_PALETTE.rule}`, paddingLeft: 8 }}>
                <div style={colLabel}>棋子</div>
                <div style={{ display: 'flex', flexDirection: 'column', gap: 3, alignItems: 'center' }}>
                    <div style={{ width: '60%' }}>
                        <PieceCell color={you.color} kind="road" count={left.road} max={PIECE_LIMITS.road} label="道路" />
                    </div>
                    <div style={{ display: 'grid', gridTemplateColumns: '1fr 1fr', gap: 3, width: '100%' }}>
                        <PieceCell color={you.color} kind="settlement" count={left.settlement} max={PIECE_LIMITS.settlement} label="村庄" />
                        <PieceCell color={you.color} kind="city" count={left.city} max={PIECE_LIMITS.city} label="城市" />
                    </div>
                </div>
            </div>

            {/* ── Col 4: Dice — 2 rows: dice pair on top, button/number below ── */}
            <div style={{ ...colStyle, borderLeft: `1px solid ${HUD_PALETTE.rule}`, paddingLeft: 8 }}>
                <div style={colLabel}>骰子</div>
                <div style={{ display: 'flex', flexDirection: 'column', alignItems: 'center', gap: 8 }}>
                    {/* Row 1: dice pair */}
                    <div style={{ display: 'flex', gap: 4 }}>
                        <AnimatedDie value={dice.d1} rolling={dice.rolling} size={30} />
                        <AnimatedDie value={dice.d2} rolling={dice.rolling} size={30} accent />
                    </div>
                    {/* Row 2: roll button OR rolled number */}
                    {hasRolled && !dice.rolling ? (
                        <div style={{
                            fontSize: 16, fontWeight: 800, color: HUD_PALETTE.ink,
                            fontVariantNumeric: 'tabular-nums',
                            padding: '2px 10px',
                            marginTop: 4,
                            background: HUD_PALETTE.cream,
                            border: `1px solid ${HUD_PALETTE.rule}`,
                            borderRadius: 6,
                            textAlign: 'center',
                            minWidth: 36,
                        }}>
                            {dice.total}
                        </div>
                    ) : (
                        <button
                            type="button"
                            onClick={() => sendAction(ACTIONS.ROLL_DICE)}
                            disabled={!isYourTurn || phase !== PHASES.TURN_START || dice.rolling}
                            style={{
                                marginTop: 4,
                                padding: '3px 12px',
                                fontFamily: 'inherit',
                                fontSize: 10, fontWeight: 700, letterSpacing: 0.5,
                                textTransform: 'uppercase',
                                border: 'none', cursor: dice.rolling ? 'wait' : 'pointer',
                                borderRadius: 6,
                                background: HUD_PALETTE.accent, color: HUD_PALETTE.cream,
                                opacity: (!isYourTurn || phase !== PHASES.TURN_START || dice.rolling) ? 0.5 : 1,
                                boxShadow: '0 2px 0 rgba(0,0,0,0.18)',
                                whiteSpace: 'nowrap',
                            }}
                        >
                            {dice.rolling ? '掷骰中…' : '掷骰'}
                        </button>
                    )}
                </div>
            </div>

            {/* ── Col 5: Buttons — 3 rows ── */}
            <div style={{ ...colStyle, borderLeft: `1px solid ${HUD_PALETTE.rule}`, paddingLeft: 8 }}>
                <div style={colLabel}>操作</div>
                <div style={{ display: 'flex', flexDirection: 'column', gap: 5 }}>
                    <ActionButton
                        label="建造"
                        onClick={onOpenBuildMenu}
                        disabled={!isYourTurn || phase !== PHASES.MAIN_PHASE}
                        variant="primary"
                    />
                    <ActionButton
                        label="交易"
                        onClick={onOpenTrade}
                        disabled={!isYourTurn || phase !== PHASES.MAIN_PHASE}
                        variant="default"
                    />
                    <ActionButton
                        label="结束回合"
                        onClick={() => sendAction(ACTIONS.END_TURN)}
                        disabled={!isYourTurn || phase !== PHASES.MAIN_PHASE}
                        variant="accent"
                    />
                </div>
            </div>
        </div>
    );
}

// ─── Sub-components ─────────────────────────────────────────────────────

function PieceCell({ color, kind, count, max, label }) {
    const Comp = kind === 'settlement' ? Settlement : kind === 'city' ? City : Road;
    const low = count <= 1;
    return (
        <div
            title={label}
            style={{
                display: 'flex', flexDirection: 'column', alignItems: 'center', gap: 2,
                padding: '4px 2px',
                background: HUD_PALETTE.cream,
                border: `1px solid ${HUD_PALETTE.rule}`,
                borderRadius: 6,
            }}
        >
            <svg viewBox="-14 -14 28 28" width="22" height="22">
                {kind === 'road'
                    ? <g transform="rotate(-90)"><Comp color={color} scale={0.55} /></g>
                    : <Comp color={color} scale={0.6} />}
            </svg>
            <div style={{ display: 'flex', alignItems: 'baseline', gap: 1 }}>
                <span style={{
                    fontSize: 10, fontWeight: 800,
                    color: low ? 'oklch(0.55 0.20 25)' : HUD_PALETTE.ink,
                    fontVariantNumeric: 'tabular-nums',
                }}>{count}</span>
                <span style={{ fontSize: 8, color: HUD_PALETTE.inkSoft }}>/{max}</span>
            </div>
        </div>
    );
}

function ActionButton({ label, onClick, disabled, variant = 'default' }) {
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
            style={{
                padding: '5px 14px',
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
                width: '100%',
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
