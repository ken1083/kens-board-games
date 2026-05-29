// ─────────────────────────────────────────────────────────────────────────
// Catan · IntelRail — left sidebar
// ─────────────────────────────────────────────────────────────────────────
// Brand chip + bank intel + opponents (top→bottom = furthest in rotation) +
// "YOU" pinned at the bottom. Pure render of derived gameState — no actions
// dispatched from here.

import React from 'react';
import { HUD_PALETTE, PLAYER_COLORS } from '../theme.js';
import { ResGlyph, RES_LIST, RES_COLORS, RES_LABEL_CH } from '../resources.jsx';
import { getVpToWin, DEV_CARDS } from '../../../shared/constants.js';
import {
    getPlayerByColor, totalResources, calcVP,
} from './playerHelpers.js';
import { getPlayerRoadLength } from './roadLength.js';

// Authoritative bank counts come from the server: the engine maintains
// gameState.bank as the global remainder, and getStateForPlayer does not
// redact it. (Deriving bank locally from player hands would be wrong here —
// opponent resources are zeroed by Phase 9 hidden-info filtering.)
function computeBank(gameState) {
    const bank = { WOOD: 0, BRICK: 0, SHEEP: 0, WHEAT: 0, ORE: 0 };
    Object.assign(bank, gameState?.bank || {});
    bank.DEV = gameState?.devDeckRemaining ?? 0;
    return bank;
}

export default function IntelRail({ gameState, currentPlayerId, playerSlotRefs, hideBank = false }) {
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
            display: 'flex', flexDirection: 'column', gap: 8,
            overflow: 'hidden', height: '100%',
            fontFamily: '"Helvetica Neue", Helvetica, Arial, sans-serif',
        }}>
            {/* Title / status chip — pinned top */}
            <div style={{
                padding: '10px 12px',
                background: 'rgba(0,0,0,0.40)',
                border: '1px solid rgba(255,255,255,0.10)',
                backdropFilter: 'blur(8px)',
                borderRadius: 12,
                display: 'flex', alignItems: 'center', gap: 10,
                flex: '0 0 auto',
            }}>
                <div style={{
                    width: 28, height: 28, borderRadius: 6,
                    background: 'oklch(0.62 0.18 30)',
                    display: 'flex', alignItems: 'center', justifyContent: 'center',
                    color: '#fff', fontWeight: 800, fontSize: 14,
                    boxShadow: '0 4px 12px rgba(0,0,0,0.25)',
                }}>⛰</div>
                <div style={{ flex: 1, minWidth: 0 }}>
                    <div style={{
                        display: 'flex', alignItems: 'baseline', gap: 6,
                        color: '#fff', fontSize: 13, fontWeight: 700, letterSpacing: 0.4,
                    }}>
                        <span>卡坦岛</span>
                        {/* Victory target — scales 10 (3-4P) vs 15 (2P variant). */}
                        <span style={{
                            fontSize: 9, fontWeight: 700, letterSpacing: 0.6,
                            padding: '1px 6px', borderRadius: 8,
                            background: 'oklch(0.62 0.18 30)', color: '#fff',
                            textTransform: 'uppercase',
                            fontVariantNumeric: 'tabular-nums',
                            whiteSpace: 'nowrap',
                        }}>
                            首达 {getVpToWin(players.length)} 分
                        </span>
                    </div>
                    <div style={{
                        color: 'rgba(255,255,255,0.70)', fontSize: 9, letterSpacing: 0.4,
                        whiteSpace: 'nowrap', overflow: 'hidden', textOverflow: 'ellipsis',
                    }}>
                        {gameState?.message || (gameState?.phase ?? '准备中')}
                    </div>
                </div>
            </div>

            {/* Bank — shown here only when not separated into its own grid cell */}
            {!hideBank && (
                <div style={{ flex: '0 0 auto' }}>
                    <BankCard bank={bank} />
                </div>
            )}

            {/* Spacer — pushes players to bottom */}
            <div style={{ flex: '1 1 auto' }} />

            {/* Opponents — bottom-aligned, closest-to-YOU at the very bottom */}
            <div style={{
                flex: '0 1 auto', minHeight: 0,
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

export { PlayerIntelCard, BankCard, computeBank };

function BankCard({ bank }) {
    return (
        <div style={{
            padding: '10px 12px 8px',
            background: HUD_PALETTE.paper,
            border: `2px solid ${HUD_PALETTE.rule}`,
            borderRadius: 12,
            boxShadow: '0 4px 16px rgba(0,0,0,0.18)',
            height: '100%', boxSizing: 'border-box',
        }}>
            <div style={railLabel}>Bank · 银行</div>
            <div style={{ display: 'grid', gridTemplateColumns: 'repeat(5, 1fr)', gap: 4, marginBottom: 6 }}>
                {RES_LIST.map(r => (
                    <div key={r} title={RES_LABEL_CH[r] || r} style={{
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
    // Opponent devCards are redacted to a count (Phase 9); fall back to it.
    const devs = player.devCardCount ?? player.devCards?.length ?? 0;
    const knights = player.knightsPlayed || 0;
    const isLongestRoadHolder = gameState?.longestRoad?.holderId === player.id;
    const isLargestArmyHolder = gameState?.largestArmy?.holderId === player.id;
    // Holding either bonus tints the whole card border in the player's own
    // color (rather than the neutral rule color), so LR/LA ownership reads at
    // a glance even when it isn't that player's turn.
    const holdsBonus = isLongestRoadHolder || isLargestArmyHolder;
    const borderColor = (isCurrent || holdsBonus) ? p.fill : HUD_PALETTE.rule;
    const lr = getPlayerRoadLength(gameState, player.color);
    // Hidden VP cards are only present on the viewer's own slot (Phase 9
    // redaction replaces opponent devCards with []). Surfacing the count
    // here is safe — opponents will always read 0.
    const vpDevCount = (player.devCards || []).filter(c => c.type === DEV_CARDS.VP).length;

    return (
        <div style={{
            padding: '6px 8px',
            background: isCurrent ? HUD_PALETTE.paper : 'rgba(246, 241, 230, 0.92)',
            border: `2px solid ${borderColor}`,
            borderRadius: 10,
            boxShadow: isCurrent
                ? `0 6px 20px ${p.fill}33, 0 0 0 1px ${p.fill}55`
                : '0 2px 8px rgba(0,0,0,0.12)',
            transition: 'all 0.25s',
        }}>
            <div style={{ display: 'flex', alignItems: 'center', gap: 8 }}>
                <div style={{
                    width: 30, height: 30, borderRadius: '50%',
                    background: p.soft, color: p.ink,
                    border: `2px solid ${p.fill}`,
                    display: 'flex', alignItems: 'center', justifyContent: 'center',
                    fontWeight: 800, fontSize: 11,
                    flex: '0 0 auto',
                }}>
                    {(player.name || '?')[0]}
                </div>
                <div style={{ flex: 1, minWidth: 0 }}>
                    <div style={{
                        fontSize: 12, fontWeight: 700, color: HUD_PALETTE.ink,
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
                <div style={{ display: 'flex', alignItems: 'baseline', gap: 3 }}>
                    <div style={{
                        display: 'flex', flexDirection: 'row', alignItems: 'baseline', gap: 4,
                        padding: '4px 9px',
                        background: p.fill, color: '#fff',
                        borderRadius: 6,
                        fontVariantNumeric: 'tabular-nums',
                    }}>
                        <span style={{ fontSize: 9, fontWeight: 700, letterSpacing: 0.5, opacity: 0.85 }}>VP</span>
                        <span style={{ fontSize: 16, fontWeight: 800, lineHeight: 1 }}>{vp}</span>
                    </div>
                    {vpDevCount > 0 && (
                        <span style={{ fontSize: 11, fontWeight: 700, color: p.fill }}>
                            (+{vpDevCount})
                        </span>
                    )}
                </div>
            </div>

            <div style={{
                marginTop: 6,
                display: 'grid', gridTemplateColumns: 'repeat(4, 1fr)', gap: 4,
            }}>
                {/* Cards > 7 turns the count red — same threshold as the
                    discard-on-7-roll rule (CONSTANTS.MAX_CARDS_BEFORE_DISCARD).
                    Visible for ALL players: lets you spot who's at risk.
                    Road / Knights take the player's color when this player
                    currently holds longest-road / largest-army. */}
                <IntelStat label="Cards" value={cards} alert={cards > 7} />
                <IntelStat label="Dev" value={devs} />
                <IntelStat label="Road" value={lr} holderColor={isLongestRoadHolder ? p.fill : null} />
                <IntelStat label="Knights" value={knights} holderColor={isLargestArmyHolder ? p.fill : null} />
            </div>
        </div>
    );
}

/**
 * Compact value + label stat tile. Two optional emphasis modes:
 *   • `alert` — red border + red value (for "cards > 7" risk signal)
 *   • `holderColor` — colored border + colored value, using the player's
 *     identity color. Used when this player holds longest-road / largest-army.
 *
 * Alert wins over holderColor if both happen to be set (they shouldn't be —
 * different stats).
 */
function IntelStat({ label, value, alert = false, holderColor = null }) {
    const tone = alert
        ? HUD_PALETTE.accent
        : (holderColor || null);
    const borderColor = tone || HUD_PALETTE.rule;
    const valueColor = tone || HUD_PALETTE.ink;
    return (
        <div style={{
            padding: '8px 3px',
            background: HUD_PALETTE.cream,
            border: `${tone ? 1.5 : 1}px solid ${borderColor}`,
            borderRadius: 5,
            marginBottom: 1,
            display: 'flex', flexDirection: 'column', alignItems: 'center', gap: 3,
        }}>
            <div style={{
                fontSize: 14, fontWeight: 900,
                color: valueColor,
                lineHeight: 1,
                fontVariantNumeric: 'tabular-nums',
            }}>
                {value}
            </div>
            <div style={{
                fontSize: 8, color: HUD_PALETTE.inkSoft,
                letterSpacing: 0.4, textTransform: 'uppercase',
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
