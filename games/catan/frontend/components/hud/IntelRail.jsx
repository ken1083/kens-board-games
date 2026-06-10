// ─────────────────────────────────────────────────────────────────────────
// Catan · IntelRail — left sidebar
// ─────────────────────────────────────────────────────────────────────────
// Brand chip + bank intel + players listed top→bottom in seat order
// (player 1 first, player 2 second, …). The viewer's own card is tagged
// "(你)". Pure render of derived gameState — no actions dispatched from here.

import React, { useState, useEffect } from 'react';
import { HUD_PALETTE, PLAYER_COLORS } from '../theme.js';
import { RES_LIST, RES_LABEL_CH } from '../resources.jsx';
import { ResourceCardFace } from '../ResourceCard.jsx';
import { DEV_CARDS } from '../../../shared/constants.js';
import { describeVariants } from '../../../shared/variants.js';
import {
    getPlayerByColor, totalResources, calcVP,
} from './playerHelpers.js';
import { getPlayerRoadLength } from './roadLength.js';

// Authoritative bank counts come from the server: the engine maintains
// gameState.bank as the global remainder, and getStateForPlayer does not
// redact it by default. (Deriving bank locally from player hands would be wrong
// here — opponent resources are zeroed by Phase 9 hidden-info filtering.)
//
// `hiddenBank` variant: getStateForPlayer encodes per-resource and dev-deck
// stock as one of:
//   • number                              — exact (off mode)
//   • null  / 0                           — full mode: "some, count hidden" / "empty"
//   • { available, bucket, label }        — range mode
// All shapes flow through here unchanged; BankCard formats them downstream.
function computeBank(gameState) {
    const bank = { WOOD: 0, BRICK: 0, SHEEP: 0, WHEAT: 0, ORE: 0 };
    Object.assign(bank, gameState?.bank || {});
    // Preserve null (full-mode "count hidden") and objects (range mode).
    // Only fall back to 0 when the field is completely absent (undefined).
    const dev = gameState?.devDeckRemaining;
    bank.DEV = dev !== undefined ? dev : 0;
    return bank;
}

/**
 * Live remaining seconds until `deadline` (epoch ms), ticking each second.
 * Returns null when there's no deadline (timer off / END_GAME).
 */
function useCountdown(deadline) {
    const [now, setNow] = useState(() => Date.now());
    useEffect(() => {
        if (!deadline) return undefined;
        setNow(Date.now());
        const id = setInterval(() => setNow(Date.now()), 1000);
        return () => clearInterval(id);
    }, [deadline]);
    if (!deadline) return null;
    return Math.max(0, Math.ceil((deadline - now) / 1000));
}

/**
 * The set of player ids the turn timer is currently waiting on — mirrors the
 * engine's deadline priority: gold-pickers, else discarders, else the current
 * player. Empty when there's no active deadline.
 */
function waitingPlayerIds(gameState) {
    if (!gameState?.turnDeadline) return new Set();
    const gold = gameState.pendingGoldChoices;
    if (gold && Object.keys(gold).length) return new Set(Object.keys(gold));
    if (gameState.phase === 'WAIT_DISCARD' && gameState.pendingDiscards) {
        return new Set(Object.keys(gameState.pendingDiscards));
    }
    const cur = gameState.players?.[gameState.currentPlayerIndex];
    return cur ? new Set([cur.id]) : new Set();
}

export default function IntelRail({ gameState, currentPlayerId, playerSlotRefs, hideBank = false }) {
    const bank = computeBank(gameState);
    const players = gameState?.players || [];
    const currentIdx = gameState?.currentPlayerIndex ?? 0;
    const current = players[currentIdx];

    // Turn-timer countdown: one ticking value shown on whoever the timer waits on.
    const secondsLeft = useCountdown(gameState?.turnDeadline);
    const waiting = waitingPlayerIds(gameState);

    // Active room rules surfaced as read-only chips — table-driven so any new
    // variant shows up here automatically. goalVp is the accent (win condition);
    // a boolean that's OFF is dimmed so enabled rules stand out.
    const ACCENT_KEYS = new Set(['goalVp', 'discardLimit']);
    const settingChips = describeVariants(gameState?.settings, players.length).map(d => ({
        label: d.label,
        value: d.value,
        accent: ACCENT_KEYS.has(d.key),
        dim: d.on === false,
    }));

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
                <div style={{ flex: 1, minWidth: 0 }}>
                    <div style={{
                        color: '#fff', fontSize: 13, fontWeight: 700, letterSpacing: 0.4,
                        whiteSpace: 'nowrap', overflow: 'hidden', textOverflow: 'ellipsis',
                    }}>
                        卡坦岛
                    </div>
                    {/* Game-settings strip: map, victory target, and (future)
                        any other room settings. Accent chip = win condition. */}
                    <div style={{
                        display: 'flex', alignItems: 'center', gap: 5,
                        marginTop: 3, flexWrap: 'wrap',
                    }}>
                        {settingChips.map(c => (
                            <span key={c.label} style={{
                                fontSize: 9, fontWeight: 700, letterSpacing: 0.4,
                                padding: '1px 6px', borderRadius: 7,
                                background: c.accent
                                    ? 'oklch(0.62 0.18 30)'
                                    : c.dim ? 'rgba(255,255,255,0.05)' : 'rgba(255,255,255,0.14)',
                                color: c.dim ? 'rgba(255,255,255,0.5)' : '#fff',
                                whiteSpace: 'nowrap',
                                fontVariantNumeric: 'tabular-nums',
                            }}>
                                {c.label} · {c.value}
                            </span>
                        ))}
                    </div>
                </div>
            </div>

            {/* Bank — shown here only when not separated into its own grid cell */}
            {!hideBank && (
                <div style={{ flex: '0 0 auto' }}>
                    <BankCard bank={bank} />
                </div>
            )}

            {/* Spacer — pushes players to the bottom */}
            <div style={{ flex: '1 1 auto' }} />

            {/* Players — bottom-aligned, seat order top→bottom (player 1 first,
                player 2 next…). The viewer's own card is tagged "(你)". */}
            <div style={{
                flex: '0 1 auto', minHeight: 0,
                display: 'flex', flexDirection: 'column', gap: 6,
                overflow: 'auto',
            }}>
                {players.map(p => (
                    <div key={p.id} ref={playerSlotRefs?.[p.color]}>
                        <PlayerIntelCard
                            gameState={gameState}
                            player={p}
                            isCurrent={p.id === current?.id}
                            you={p.id === currentPlayerId}
                            countdown={waiting.has(p.id) ? secondsLeft : null}
                        />
                    </div>
                ))}
            </div>
        </div>
    );
}

export { PlayerIntelCard, BankCard, computeBank };

function BankCard({ bank }) {
    return (
        <div style={{
            padding: '8px 10px',
            background: HUD_PALETTE.paper,
            border: `2px solid ${HUD_PALETTE.rule}`,
            borderRadius: 12,
            boxShadow: '0 4px 16px rgba(0,0,0,0.18)',
            // Flex column that owns the fixed bank cell (canvas grid row = 20%).
            // minHeight:0 + overflow:hidden guarantee nothing spills outside the
            // bordered box on short screens.
            height: '100%', boxSizing: 'border-box',
            display: 'flex', flexDirection: 'column', gap: 6,
            minHeight: 0, overflow: 'hidden',
        }}>
            <div style={{ ...railLabel, marginBottom: 0, flex: '0 0 auto' }}>Bank · 银行</div>
            {/* Same illustrated card face as the deck (ResourceCardFace), but the
                count is OVERLAID as a corner badge rather than stacked below — a
                below-card count is the first thing clipped when the fixed 20%
                bank cell is short, hiding the number. Overlaying keeps it visible
                whenever the card is, and the cards auto-shrink with column width
                on narrow rails. */}
            <div style={{
                display: 'grid', gridTemplateColumns: 'repeat(5, 1fr)', gap: 4,
                flex: '0 1 auto', minHeight: 0, justifyItems: 'center', alignItems: 'start',
            }}>
                {RES_LIST.map(r => (
                    <div key={r} title={`${RES_LABEL_CH[r] || r}${bankTooltip(bank[r])}`} style={{
                        position: 'relative', width: '100%', maxWidth: 30,
                    }}>
                        <div style={{
                            width: '100%', aspectRatio: '3 / 4',
                            filter: 'drop-shadow(0 1px 2px rgba(0,0,0,0.18))',
                        }}>
                            <ResourceCardFace resource={r} showLabel={false} />
                        </div>
                        <BankStockBadge value={bank[r]} />
                    </div>
                ))}
            </div>
            <div style={{
                display: 'flex', alignItems: 'center', gap: 6,
                padding: '4px 7px',
                background: HUD_PALETTE.cream,
                border: `1px solid ${HUD_PALETTE.rule}`,
                borderRadius: 6,
                flex: '0 0 auto',
            }}>
                <span style={{
                    width: 16, height: 16, borderRadius: 4,
                    background: 'oklch(0.42 0.10 30)', color: '#fff',
                    display: 'inline-flex', alignItems: 'center', justifyContent: 'center',
                    fontSize: 10, fontWeight: 700, flexShrink: 0,
                }}>D</span>
                {/* Label + count share a text baseline so the number reads as
                    aligned with the CJK label — centering the digit's line-box
                    leaves it sitting visually high against the CJK glyphs. */}
                <div style={{
                    flex: 1, minWidth: 0,
                    display: 'flex', alignItems: 'baseline', gap: 6,
                }}>
                    <span style={{
                        fontSize: 11, fontWeight: 600, color: HUD_PALETTE.inkSoft,
                        flex: 1, minWidth: 0, whiteSpace: 'nowrap',
                    }}>
                        发展卡牌堆
                    </span>
                    <span title={`发展卡牌堆${bankTooltip(bank.DEV)}`} style={{
                        fontSize: 13, fontWeight: 800,
                        color: HUD_PALETTE.ink, fontVariantNumeric: 'tabular-nums', flexShrink: 0,
                        display: 'inline-flex', alignItems: 'baseline', gap: 4,
                    }}>
                        <BankStockInline value={bank.DEV} />
                    </span>
                </div>
            </div>
        </div>
    );
}

const fmtCountdown = (s) => (s >= 60 ? `${Math.floor(s / 60)}:${String(s % 60).padStart(2, '0')}` : `${s}s`);

function PlayerIntelCard({ gameState, player, isCurrent, you = false, countdown = null }) {
    const p = PLAYER_COLORS[player.color] || PLAYER_COLORS.red;
    const vp = calcVP(gameState, player.color);
    const cards = totalResources(player);
    // Over-limit risk uses the room's configured discard limit, not a fixed 7.
    const discardLimit = gameState?.settings?.discardLimit ?? 7;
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
                    {[...(player.name || '?')][0]}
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
                        {countdown != null && (
                            <span style={{
                                fontSize: 9, padding: '1px 5px', borderRadius: 8,
                                background: countdown <= 10 ? 'rgba(239,68,68,0.15)' : 'rgba(0,0,0,0.06)',
                                color: countdown <= 10 ? '#ef4444' : HUD_PALETTE.inkSoft,
                                fontWeight: 800, fontVariantNumeric: 'tabular-nums',
                                whiteSpace: 'nowrap',
                            }}>⏱ {fmtCountdown(countdown)}</span>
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
                {/* Cards over the discard limit turns the count red — matches the
                    discard-on-7-roll rule (settings.discardLimit, default 7).
                    Visible for ALL players: lets you spot who's at risk.
                    Road / Knights take the player's color when this player
                    currently holds longest-road / largest-army. */}
                <IntelStat label="Cards" value={cards} alert={cards > discardLimit} />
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

// ─── Bank-stock display ──────────────────────────────────────────────────
// Three shapes from getStateForPlayer:
//   number                        → off mode, exact
//   null / 0                      → full mode, "some, hidden" / "empty"
//   { available, bucket, label }  → range mode (filled pips)

// Resources top out at 19 (bucket idx 0-4); dev deck goes to 25 (bucket idx 5).
const BANK_PIPS_MAX_RES = 4;   // resource badge — 4 pips at most
const BANK_PIPS_MAX_DEV = 5;   // dev-deck inline — 5 pips at most

// Suffix for the `title` (native tooltip) — appended to "木"/"砖"/… so hover
// surfaces the exact range under range mode while staying empty otherwise.
function bankTooltip(value) {
    if (value && typeof value === 'object' && 'label' in value) return ` · ${value.label}`;
    if (value === null) return ' · ???';
    return '';
}

// Badge for the resource-card corner. Pips for range mode, '?' for full mode,
// numeral otherwise.
function BankStockBadge({ value }) {
    const isRange = value && typeof value === 'object' && 'bucket' in value;
    const isHidden = value === null;
    // 4 pips × 2px + 3 gaps × 2px = 14px content + 6px padding = 20px min.
    const minW = isRange ? 20 : 15;
    return (
        <span style={{
            position: 'absolute', right: -3, bottom: -4,
            minWidth: minW, height: 15, padding: '0 3px',
            borderRadius: 8, boxSizing: 'border-box',
            background: HUD_PALETTE.ink, color: '#fbf6e9',
            fontSize: 10, fontWeight: 800, lineHeight: 1,
            display: 'flex', alignItems: 'center', justifyContent: 'center',
            fontVariantNumeric: 'tabular-nums',
            boxShadow: '0 1px 2px rgba(0,0,0,0.30)',
        }}>
            {isRange ? <PipsIndicator filled={value.bucket} max={BANK_PIPS_MAX_RES} />
                : isHidden ? '?'
                    : Math.max(0, value)}
        </span>
    );
}

// Inline (baseline-aligned) version used in the dev-deck row. Numeral when off,
// '?' when full, pips when range.
// The row background is cream so pips must use dark ink colours (not cream).
function BankStockInline({ value }) {
    const isRange = value && typeof value === 'object' && 'bucket' in value;
    const isHidden = value === null;
    if (isRange) return (
        <PipsIndicator
            filled={value.bucket}
            max={BANK_PIPS_MAX_DEV}
            filledColor={HUD_PALETTE.ink}
            emptyColor="rgba(0,0,0,0.15)"
        />
    );
    if (isHidden) return '?';
    return value;
}

// Signal-bar pip strip. `filled` bars are solid, the rest translucent.
// Defaults to cream-on-dark (for the badge corner on a dark ink background).
// Pass dark filledColor/emptyColor for the cream dev-deck row.
// gap:2 is used instead of 1 so sub-pixel rounding can't produce unequal spaces.
function PipsIndicator({
    filled, max,
    filledColor = '#fbf6e9',
    emptyColor = 'rgba(251,246,233,0.30)',
}) {
    const pips = [];
    for (let i = 0; i < max; i++) {
        pips.push(
            <span key={i} style={{
                width: 2, height: 8, borderRadius: 1,
                background: i < filled ? filledColor : emptyColor,
                display: 'inline-block',
            }} />
        );
    }
    return (
        <span style={{ display: 'inline-flex', alignItems: 'center', gap: 2 }}>
            {pips}
        </span>
    );
}
