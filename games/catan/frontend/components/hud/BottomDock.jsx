// ─────────────────────────────────────────────────────────────────────────
// Catan · BottomDock — primary actions for the active player
// ─────────────────────────────────────────────────────────────────────────
// 3-column grid:
//   LEFT   resource hand + dev cards
//   MID    pieces remaining counter (settlement / city / road)
//   RIGHT  dice display + Build / Trade / End-turn buttons

import React from 'react';
import { HUD_PALETTE, PLAYER_COLORS } from '../theme.js';
import { RES_LIST } from '../resources.jsx';
import { ResChip } from './ResChip.jsx';
import { Settlement, City, Road } from '../Pieces.jsx';
import { AnimatedDie } from '../Dice.jsx';
import { DevCardRow } from '../DevCardChip.jsx';
import { PHASES, ACTIONS } from '../../../shared/constants.js';
import { getCurrentPlayer } from './playerHelpers.js';

const PIECE_LIMITS = { settlement: 5, city: 4, road: 15 };

function piecesLeft(gameState, color) {
    return {
        settlement: PIECE_LIMITS.settlement - (gameState?.settlements || []).filter(s => s.color === color).length,
        city:       PIECE_LIMITS.city       - (gameState?.cities      || []).filter(c => c.color === color).length,
        road:       PIECE_LIMITS.road       - (gameState?.roads       || []).filter(r => r.color === color).length,
    };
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

    return (
        <div style={{
            position: 'absolute', left: 312, right: 16, bottom: 16, zIndex: 5,
            background: HUD_PALETTE.paper,
            border: `2px solid ${p.fill}`,
            borderRadius: 14,
            boxShadow: '0 12px 32px rgba(0,0,0,0.32)',
            padding: 12,
            display: 'grid',
            gridTemplateColumns: 'minmax(0, 1fr) auto auto',
            gap: 12, alignItems: 'stretch',
            fontFamily: '"Helvetica Neue", Helvetica, Arial, sans-serif',
        }}>
            {/* LEFT: hand + dev cards */}
            <div style={cardPanel}>
                <div>
                    <div style={dockLabel}>你的资源</div>
                    <div style={{ display: 'flex', gap: 3 }}>
                        {RES_LIST.map(r => (
                            <ResChip key={r} resource={r} count={you.resources?.[r] || 0} small />
                        ))}
                    </div>
                </div>
                <div>
                    <div style={dockLabel}>发展卡</div>
                    <DevCardRow
                        cards={you.devCards || []}
                        onPlay={onPlayDevCard}
                    />
                </div>
            </div>

            {/* MID: pieces remaining */}
            <div style={{ ...cardPanel, minWidth: 144 }}>
                <div style={dockLabel}>剩余棋子</div>
                <PieceCounter color={you.color} kind="settlement" count={left.settlement} max={PIECE_LIMITS.settlement} />
                <PieceCounter color={you.color} kind="city"       count={left.city}       max={PIECE_LIMITS.city} />
                <PieceCounter color={you.color} kind="road"       count={left.road}       max={PIECE_LIMITS.road} />
            </div>

            {/* RIGHT: dice + actions */}
            <div style={{ ...cardPanel, minWidth: 184, alignItems: 'center' }}>
                <div style={{ display: 'flex', flexDirection: 'column', alignItems: 'center', gap: 6 }}>
                    <div style={{ display: 'flex', gap: 8, minHeight: 50, alignItems: 'center' }}>
                        <AnimatedDie value={dice.d1} rolling={dice.rolling} size={42} />
                        <AnimatedDie value={dice.d2} rolling={dice.rolling} size={42} accent />
                    </div>
                    <div style={{
                        fontSize: 10, color: HUD_PALETTE.inkSoft,
                        letterSpacing: 0.5, textTransform: 'uppercase',
                    }}>
                        {dice.rolling
                            ? '掷骰中…'
                            : <>已掷 <strong style={{ color: HUD_PALETTE.ink, fontSize: 12 }}>{dice.total}</strong></>}
                    </div>
                    <button
                        type="button"
                        onClick={() => sendAction(ACTIONS.ROLL_DICE)}
                        disabled={!isYourTurn || phase !== PHASES.TURN_START || dice.rolling}
                        style={diceBtn(dice.rolling)}
                    >
                        掷骰
                    </button>
                </div>
                <div style={{ display: 'flex', gap: 5, marginTop: 'auto' }}>
                    <button
                        type="button"
                        onClick={onOpenBuildMenu}
                        disabled={!isYourTurn || phase !== PHASES.MAIN_PHASE}
                        style={actionBtn({ primary: true })}
                    >
                        建造
                    </button>
                    <button
                        type="button"
                        onClick={onOpenTrade}
                        disabled={!isYourTurn || phase !== PHASES.MAIN_PHASE}
                        style={actionBtn({})}
                    >
                        交易
                    </button>
                    <button
                        type="button"
                        onClick={() => sendAction(ACTIONS.END_TURN)}
                        disabled={!isYourTurn || phase !== PHASES.MAIN_PHASE}
                        style={actionBtn({ accent: true })}
                    >
                        结束回合
                    </button>
                </div>
            </div>
        </div>
    );
}

function PieceCounter({ color, kind, count, max }) {
    const Comp = kind === 'settlement' ? Settlement
              : kind === 'city'        ? City
                                       : Road;
    const label = kind === 'settlement' ? '村庄'
               : kind === 'city'        ? '城市'
                                        : '道路';
    const low = count <= 1;
    return (
        <div style={{
            display: 'flex', alignItems: 'center', gap: 8,
            padding: '4px 8px',
            background: HUD_PALETTE.paper,
            border: `1px solid ${HUD_PALETTE.rule}`,
            borderRadius: 6,
        }}>
            <svg viewBox="-14 -14 28 28" width="22" height="22" style={{ flex: '0 0 auto' }}>
                {kind === 'road'
                    ? <g transform="rotate(-90)"><Comp color={color} scale={0.6} /></g>
                    : <Comp color={color} scale={0.7} />}
            </svg>
            <div style={{
                fontSize: 10, fontWeight: 700, color: HUD_PALETTE.inkSoft,
                letterSpacing: 0.3, flex: 1,
            }}>{label}</div>
            <div style={{
                fontSize: 13, fontWeight: 800,
                color: low ? 'oklch(0.55 0.20 25)' : HUD_PALETTE.ink,
                fontVariantNumeric: 'tabular-nums',
            }}>{count}</div>
            <div style={{ fontSize: 9, color: HUD_PALETTE.inkSoft, fontVariantNumeric: 'tabular-nums' }}>
                / {max}
            </div>
        </div>
    );
}

// ─── styles ──────────────────────────────────────────────────────────────

const cardPanel = {
    padding: '8px 10px',
    background: HUD_PALETTE.cream,
    border: `1.5px solid ${HUD_PALETTE.rule}`,
    borderRadius: 10,
    display: 'flex', flexDirection: 'column', gap: 8,
    minWidth: 0,
};

const dockLabel = {
    fontSize: 9, fontWeight: 700, color: HUD_PALETTE.inkSoft,
    letterSpacing: 0.6, textTransform: 'uppercase', marginBottom: 5,
};

function actionBtn({ primary = false, accent = false }) {
    return {
        padding: '8px 12px',
        fontFamily: 'inherit',
        fontSize: 12, fontWeight: 700, letterSpacing: 0.5,
        textTransform: 'uppercase',
        border: 'none', cursor: 'pointer',
        borderRadius: 8,
        background: accent ? HUD_PALETTE.accent
                  : primary ? HUD_PALETTE.ink
                            : HUD_PALETTE.cream,
        color: (primary || accent) ? HUD_PALETTE.cream : HUD_PALETTE.ink,
        boxShadow: (primary || accent)
            ? '0 2px 0 rgba(0,0,0,0.18)'
            : `inset 0 0 0 1.5px ${HUD_PALETTE.rule}`,
    };
}

function diceBtn(rolling) {
    return {
        padding: '6px 14px',
        fontFamily: 'inherit',
        fontSize: 10, fontWeight: 700, letterSpacing: 0.6,
        textTransform: 'uppercase',
        border: 'none', cursor: rolling ? 'wait' : 'pointer',
        borderRadius: 6,
        background: HUD_PALETTE.accent, color: HUD_PALETTE.cream,
        opacity: rolling ? 0.6 : 1,
        boxShadow: '0 2px 0 rgba(0,0,0,0.18)',
    };
}
