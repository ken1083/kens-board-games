// ─────────────────────────────────────────────────────────────────────────
// Catan · IntelRail — left sidebar
// ─────────────────────────────────────────────────────────────────────────
// Brand chip + bank intel + opponents (top→bottom = furthest in rotation) +
// "YOU" pinned at the bottom. Pure render of derived gameState — no actions
// dispatched from here.

import React from 'react';
import { HUD_PALETTE, PLAYER_COLORS } from '../theme.js';
import { ResGlyph, RES_LIST, RES_COLORS } from '../resources.jsx';
import {
    getPlayerByColor, totalResources, calcVP,
} from './playerHelpers.js';

// Bank totals per official Catan
const BANK_TOTAL = { WOOD: 19, BRICK: 19, SHEEP: 19, WHEAT: 19, ORE: 19, DEV: 25 };

function computeBank(gameState) {
    const bank = { ...BANK_TOTAL };
    bank.DEV = gameState?.devDeckRemaining ?? BANK_TOTAL.DEV;
    for (const p of gameState?.players || []) {
        const hand = p.resources || {};
        for (const r of RES_LIST) {
            bank[r] = (bank[r] || 0) - (hand[r] || 0);
        }
    }
    return bank;
}

export default function IntelRail({ gameState, currentPlayerId, playerSlotRefs }) {
    const bank = computeBank(gameState);
    const players = gameState?.players || [];
    const currentIdx = gameState?.currentPlayerIndex ?? 0;
    const youIdx = players.findIndex(p => p.id === currentPlayerId);
    const you = youIdx >= 0 ? players[youIdx] : players[0];
    const current = players[currentIdx];

    // Opponents top→bottom: furthest-in-rotation from YOU first, the player
    // who plays just before YOU last.
    const opponents = [];
    if (you) {
        for (let off = players.length - 1; off >= 1; off--) {
            const idx = (youIdx + off) % players.length;
            opponents.push(players[idx]);
        }
    }

    return (
        <div style={{
            position: 'absolute', top: 16, left: 16, bottom: 16, zIndex: 5,
            width: 280,
            display: 'flex', flexDirection: 'column', gap: 10,
            overflow: 'hidden',
            fontFamily: '"Helvetica Neue", Helvetica, Arial, sans-serif',
        }}>
            {/* Title / status chip */}
            <div style={{
                padding: '12px 14px',
                background: 'rgba(0,0,0,0.40)',
                border: '1px solid rgba(255,255,255,0.10)',
                backdropFilter: 'blur(8px)',
                borderRadius: 12,
                display: 'flex', alignItems: 'center', gap: 10,
                flex: '0 0 auto',
            }}>
                <div style={{
                    width: 32, height: 32, borderRadius: 7,
                    background: 'oklch(0.62 0.18 30)',
                    display: 'flex', alignItems: 'center', justifyContent: 'center',
                    color: '#fff', fontWeight: 800, fontSize: 16,
                    boxShadow: '0 4px 12px rgba(0,0,0,0.25)',
                }}>⛰</div>
                <div style={{ flex: 1, minWidth: 0 }}>
                    <div style={{ color: '#fff', fontSize: 15, fontWeight: 700, letterSpacing: 0.4 }}>
                        卡坦岛
                    </div>
                    <div style={{
                        color: 'rgba(255,255,255,0.70)', fontSize: 10, letterSpacing: 0.4,
                        whiteSpace: 'nowrap', overflow: 'hidden', textOverflow: 'ellipsis',
                    }}>
                        {gameState?.message || (gameState?.phase ?? '准备中')}
                    </div>
                </div>
            </div>

            {/* Bank */}
            <div style={{ flex: '0 0 auto' }}>
                <BankCard bank={bank} />
            </div>

            {/* Opponents */}
            <div style={{
                flex: '1 1 auto', minHeight: 0,
                display: 'flex', flexDirection: 'column', gap: 6,
                overflow: 'auto',
            }}>
                {opponents.map(p => (
                    <div key={p.id} ref={playerSlotRefs?.[p.color]}>
                        <PlayerIntelCard
                            gameState={gameState}
                            player={p}
                            isCurrent={p.id === current?.id}
                        />
                    </div>
                ))}
            </div>

            {/* YOU pinned bottom */}
            {you && (
                <div ref={playerSlotRefs?.[you.color]} style={{ flex: '0 0 auto' }}>
                    <PlayerIntelCard
                        gameState={gameState}
                        player={you}
                        isCurrent={you.id === current?.id}
                        you
                    />
                </div>
            )}
        </div>
    );
}

function BankCard({ bank }) {
    return (
        <div style={{
            padding: '10px 12px 8px',
            background: HUD_PALETTE.paper,
            border: `2px solid ${HUD_PALETTE.rule}`,
            borderRadius: 12,
            boxShadow: '0 4px 16px rgba(0,0,0,0.18)',
        }}>
            <div style={railLabel}>Bank · 银行</div>
            <div style={{ display: 'grid', gridTemplateColumns: 'repeat(5, 1fr)', gap: 4, marginBottom: 6 }}>
                {RES_LIST.map(r => (
                    <div key={r} style={{
                        display: 'flex', flexDirection: 'column', alignItems: 'center',
                        padding: '4px 2px',
                        background: HUD_PALETTE.cream,
                        border: `1px solid ${HUD_PALETTE.rule}`,
                        borderRadius: 6,
                    }}>
                        <svg viewBox="-9 -9 18 18" width="22" height="22">
                            <ResGlyph resource={r} color={RES_COLORS[r]} size={1.3} />
                        </svg>
                        <div style={{
                            fontSize: 11, fontWeight: 700,
                            color: HUD_PALETTE.ink, marginTop: 2,
                            fontVariantNumeric: 'tabular-nums',
                        }}>
                            {Math.max(0, bank[r])}
                        </div>
                    </div>
                ))}
            </div>
            <div style={{
                display: 'flex', alignItems: 'center', gap: 6,
                padding: '5px 7px',
                background: HUD_PALETTE.cream,
                border: `1px solid ${HUD_PALETTE.rule}`,
                borderRadius: 6,
            }}>
                <span style={{
                    width: 18, height: 18, borderRadius: 4,
                    background: 'oklch(0.42 0.10 30)', color: '#fff',
                    display: 'inline-flex', alignItems: 'center', justifyContent: 'center',
                    fontSize: 10, fontWeight: 700,
                }}>D</span>
                <span style={{ fontSize: 11, fontWeight: 600, color: HUD_PALETTE.inkSoft, flex: 1 }}>
                    发展卡牌堆
                </span>
                <span style={{
                    fontSize: 13, fontWeight: 800,
                    color: HUD_PALETTE.ink, fontVariantNumeric: 'tabular-nums',
                }}>
                    {bank.DEV}
                </span>
            </div>
        </div>
    );
}

function PlayerIntelCard({ gameState, player, isCurrent, you = false }) {
    const p = PLAYER_COLORS[player.color] || PLAYER_COLORS.red;
    const vp = calcVP(gameState, player.color);
    const cards = totalResources(player);
    const devs = player.devCards?.length || 0;
    const knights = player.knightsPlayed || 0;
    const lr = gameState?.longestRoadLengths?.[player.color] || 0;

    return (
        <div style={{
            padding: you ? '10px 12px' : '6px 8px',
            background: isCurrent ? HUD_PALETTE.paper : 'rgba(246, 241, 230, 0.92)',
            border: `2px solid ${isCurrent ? p.fill : HUD_PALETTE.rule}`,
            borderRadius: 10,
            boxShadow: isCurrent
                ? `0 6px 20px ${p.fill}33, 0 0 0 1px ${p.fill}55`
                : '0 2px 8px rgba(0,0,0,0.12)',
            transition: 'all 0.25s',
        }}>
            <div style={{ display: 'flex', alignItems: 'center', gap: 8 }}>
                <div style={{
                    width: you ? 38 : 26, height: you ? 38 : 26, borderRadius: '50%',
                    background: p.soft, color: p.ink,
                    border: `${you ? 2.5 : 2}px solid ${p.fill}`,
                    display: 'flex', alignItems: 'center', justifyContent: 'center',
                    fontWeight: 800, fontSize: you ? 15 : 11,
                    flex: '0 0 auto',
                }}>
                    {(player.name || '?')[0]}
                </div>
                <div style={{ flex: 1, minWidth: 0 }}>
                    <div style={{
                        fontSize: you ? 14 : 12, fontWeight: 700, color: HUD_PALETTE.ink,
                        display: 'flex', alignItems: 'center', gap: 5,
                    }}>
                        <span style={{ whiteSpace: 'nowrap', overflow: 'hidden', textOverflow: 'ellipsis' }}>
                            {you ? `${player.name} (你)` : player.name}
                        </span>
                        {isCurrent && (
                            <span style={{
                                fontSize: 8, padding: '1px 4px', borderRadius: 8,
                                background: p.fill, color: '#fff',
                                letterSpacing: 0.5, textTransform: 'uppercase', fontWeight: 700,
                            }}>turn</span>
                        )}
                    </div>
                    <div style={{
                        fontSize: 9, color: HUD_PALETTE.inkSoft,
                        letterSpacing: 0.4, textTransform: 'uppercase',
                    }}>
                        {player.color}
                    </div>
                </div>
                <div style={{
                    display: 'flex', flexDirection: 'column', alignItems: 'center',
                    minWidth: you ? 36 : 32, padding: '2px 7px',
                    background: p.fill, color: '#fff',
                    borderRadius: 6,
                }}>
                    <div style={{
                        fontSize: you ? 18 : 16, fontWeight: 800, lineHeight: 1,
                        fontVariantNumeric: 'tabular-nums',
                    }}>{vp}</div>
                    <div style={{ fontSize: 7, letterSpacing: 0.5, opacity: 0.85 }}>VP</div>
                </div>
            </div>

            <div style={{
                marginTop: you ? 8 : 6,
                display: 'grid', gridTemplateColumns: 'repeat(4, 1fr)', gap: 4,
            }}>
                <IntelStat icon="🂠" label="Cards"   value={cards}   compact={!you} />
                <IntelStat icon="◇" label="Dev"     value={devs}    compact={!you} />
                <IntelStat icon="▬" label="Road"    value={lr}      compact={!you} />
                <IntelStat icon="⚔" label="Knights" value={knights} compact={!you} />
            </div>
        </div>
    );
}

function IntelStat({ icon, label, value, compact = false }) {
    return (
        <div style={{
            padding: compact ? '2px 3px' : '3px 4px',
            background: HUD_PALETTE.cream,
            border: `1px solid ${HUD_PALETTE.rule}`,
            borderRadius: 5,
            display: 'flex', flexDirection: 'column', alignItems: 'center',
        }}>
            <div style={{ fontSize: compact ? 9 : 11, lineHeight: 1, color: HUD_PALETTE.inkSoft }}>
                {icon}
            </div>
            <div style={{
                fontSize: compact ? 11 : 12, fontWeight: 800,
                color: HUD_PALETTE.ink, lineHeight: 1.2,
                fontVariantNumeric: 'tabular-nums',
            }}>
                {value}
            </div>
            <div style={{
                fontSize: 7, color: HUD_PALETTE.inkSoft,
                letterSpacing: 0.4, textTransform: 'uppercase', marginTop: 1,
            }}>
                {label}
            </div>
        </div>
    );
}

const railLabel = {
    fontSize: 9, fontWeight: 700, color: HUD_PALETTE.inkSoft,
    letterSpacing: 0.6, textTransform: 'uppercase', marginBottom: 6,
};
