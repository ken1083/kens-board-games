// ─────────────────────────────────────────────────────────────────────────
// Catan · IntelRail — left sidebar
// ─────────────────────────────────────────────────────────────────────────
// Brand chip + bank intel + players listed top→bottom in seat order
// (player 1 first, player 2 second, …). The viewer's own card is tagged
// "YOU". Public-state view with measured status heights; no game actions dispatched.

import React, { useLayoutEffect, useRef } from 'react';
import { useCountdown } from '@hooks/useCountdown';
import { HUD_PALETTE, PLAYER_COLORS } from '../theme.js';
import { RES_LIST, RES_LABEL_CH } from '../resources.jsx';
import { ResourceCardBack, ResourceCardFace } from '../ResourceCard.jsx';
import { DevCardBack } from '../DevCard.jsx';
import { Road, Robber, Settlement, City } from '../Pieces.jsx';
import { DEV_CARDS, PHASES } from '../../../shared/constants.js';
import { CATAN_VARIANTS, describeVariants } from '../../../shared/variants.js';
import { RoomSettingsList } from '@/components/game/RoomSettingsList';
import { localizeRoomVariant } from '@/i18n/roomCopy.js';
import { translate } from '@/i18n/runtime.js';
import {
    getPlayerByColor, totalResources, calcVP, isWinningPlayer,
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
 * The set of player ids the turn timer is currently waiting on — mirrors the
 * engine's deadline priority: gold-pickers, else discarders, else the current
 * player. Empty when there's no active deadline.
 */
function waitingPlayerIds(gameState) {
    if (!['running', 'paused'].includes(gameState?.turnTimer?.status)) return new Set();
    const gold = gameState.pendingGoldChoices;
    if (gold && Object.keys(gold).length) return new Set(Object.keys(gold));
    if (gameState.phase === 'WAIT_DISCARD' && gameState.pendingDiscards) {
        return new Set(Object.keys(gameState.pendingDiscards));
    }
    const cur = gameState.players?.[gameState.currentPlayerIndex];
    return cur ? new Set([cur.id]) : new Set();
}

/** Render player/bank information and the shared clock on the players currently waiting. */
export default function IntelRail({ gameState, currentPlayerId, playerSlotRefs, hideBank = false }) {
    const bank = computeBank(gameState);
    const players = gameState?.players || [];
    const currentIdx = gameState?.currentPlayerIndex ?? 0;
    const current = players[currentIdx];
    const statuses = players.map(p => playerStatus(gameState, p.id, currentPlayerId));

    // Turn-timer countdown: one ticking value shown on whoever the timer waits on.
    const countdown = useCountdown(gameState?.turnTimer);
    const waiting = waitingPlayerIds(gameState);
    const railRef = useRef(null);

    // Status text can wrap; reserve its rendered height before sizing the card bodies.
    useLayoutEffect(() => {
        const rail = railRef.current;
        if (!rail) return undefined;
        const statuses = [...rail.querySelectorAll('.catan-player-status')];
        const updateBudget = () => {
            const height = statuses.reduce((sum, status) => {
                const style = getComputedStyle(status);
                return sum + Math.max(0, status.getBoundingClientRect().height
                    + (parseFloat(style.marginTop) || 0) + (parseFloat(style.marginBottom) || 0));
            }, 0);
            const value = `${Math.ceil(height)}px`;
            if (rail.style.getPropertyValue('--catan-status-total-height') !== value) {
                rail.style.setProperty('--catan-status-total-height', value);
            }
        };
        let frame = 0;
        const observer = typeof ResizeObserver === 'undefined' ? null : new ResizeObserver(() => {
            cancelAnimationFrame(frame);
            frame = requestAnimationFrame(updateBudget);
        });
        updateBudget();
        observer?.observe(rail);
        statuses.forEach(status => observer?.observe(status));
        return () => {
            observer?.disconnect();
            cancelAnimationFrame(frame);
        };
    }, [gameState, currentPlayerId]);

    return (
        <div className="catan-intel-rail" ref={railRef} style={{
            '--catan-player-count': Math.max(1, players.length),
            '--catan-player-status-count': statuses.filter(Boolean).length,
            display: 'flex', flexDirection: 'column', gap: 8,
            overflow: 'hidden', height: '100%',
            fontFamily: '"Helvetica Neue", Helvetica, Arial, sans-serif',
        }}>
            <SettingsSummary gameState={gameState} />

            {!hideBank && (
                <div style={{ flex: '0 0 auto' }}>
                    <BankCard bank={bank} />
                </div>
            )}
            <div className="catan-intel-spacer" style={{ flex: '1 1 auto' }} />
            <div className="catan-player-list" data-player-count={players.length} style={{
                flex: '0 1 auto', minHeight: 0,
                display: 'flex', flexDirection: 'column', gap: 6, overflow: 'auto',
            }}>
                {players.map(/** Place the shared countdown only on the actors still waiting. */ (p, index) => {
                    const status = statuses[index];
                    const playerCountdown = waiting.has(p.id) ? countdown : null;
                    return (
                    <div className="catan-player-slot" key={p.id} ref={playerSlotRefs?.[p.color]}>
                        <PlayerIntelCard
                            gameState={gameState} player={p}
                            isCurrent={p.id === current?.id} you={p.id === currentPlayerId}
                            seatNumber={index + 1}
                        />
                        {status && (
                            <div
                                className={`catan-player-status${playerCountdown ? ' catan-player-status--timed' : ''}`}
                                data-catan-robber-reminder={status === '拖动强盗到新的位置' ? '' : undefined}
                                role={status === '拖动强盗到新的位置' ? 'status' : undefined}
                                aria-label={status === '拖动强盗到新的位置' ? status : undefined}
                                title={status === '拖动强盗到新的位置' ? status : undefined}
                            >
                                <span className="catan-player-status-text" aria-hidden={status === '拖动强盗到新的位置' ? 'true' : undefined}>{status}</span>
                                {playerCountdown && (
                                    <span className="catan-player-timer" role="timer" aria-live="off"
                                        title={playerCountdown.isSynced ? '服务器计时' : '正在同步服务器时间，显示可能有误差'}
                                        style={{ color: playerCountdown.secondsLeft != null && playerCountdown.secondsLeft <= 10 ? '#fca5a5' : 'inherit' }}>
                                        ⏱ {playerCountdown.secondsLeft == null ? '同步中' : `${playerCountdown.status === 'paused' ? '暂停 ' : playerCountdown.isSynced ? '' : '约 '}${fmtCountdown(playerCountdown.secondsLeft)}`}
                                    </span>
                                )}
                            </div>
                        )}
                    </div>
                    );
                })}
            </div>
        </div>
    );
}

export function RoomSettingsContent({ gameState, locale }) {
    const t = (key, options) => translate(key, locale, options);
    const definitions = CATAN_VARIANTS.map(variant => localizeRoomVariant(variant, 'catan', t));
    const settings = describeVariants(gameState.settings, gameState.players?.length || 0, {
        definitions, onLabel: t('roomPanel.on'), offLabel: t('roomPanel.off'),
    });
    return <RoomSettingsList rows={settings.map(setting => ({ ...setting,
        description: definitions.find(variant => variant.key === setting.key).description,
    }))} />;
}

export function SettingsSummary({ gameState, expanded = false }) {
    const settings = describeVariants(gameState?.settings, gameState?.players?.length || 0);
    const settingSummary = ['map', 'goalVp', 'turnLimitSec'].map(key => settings.find(setting => setting.key === key));
    return (
        <section className="catan-intel-summary" style={{
            padding: '10px 12px',
            background: 'rgba(0,0,0,0.40)',
            border: '1px solid rgba(255,255,255,0.10)',
            backdropFilter: 'blur(8px)',
            borderRadius: 12,
            flex: '0 0 auto',
        }}>
            <details className="catan-settings-disclosure" open={expanded || undefined}>
                <summary>
                    <span className="catan-setting-summary">
                        {settingSummary.map(setting => (
                            <span
                                key={setting.key}
                                data-setting-summary={setting.key}
                                title={setting.value}
                                aria-label={`${setting.label}: ${setting.value}`}
                            >
                                <strong tabIndex={0} aria-label={`${setting.label}: ${setting.value}`}>
                                    {setting.value}{setting.key === 'goalVp' ? ' VP' : ''}
                                </strong>
                            </span>
                        ))}
                    </span>
                    <svg className="catan-settings-chevron" aria-hidden="true" viewBox="0 0 20 20">
                        <path d="m5 7.5 5 5 5-5" />
                    </svg>
                </summary>
                <div className="catan-settings-list">
                    {settings.map(setting => (
                        <div
                            className="catan-setting-row"
                            data-setting-key={setting.key}
                            data-enabled={setting.on == null ? undefined : String(setting.on)}
                            key={setting.key}
                        >
                            <span>{setting.label}</span>
                            <strong>{setting.value}</strong>
                        </div>
                    ))}
                </div>
            </details>
        </section>

    );
}

export { PlayerIntelCard, BankCard, computeBank };

function BankCard({ bank }) {
    return (
        <div className="catan-bank-card" style={{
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
                display: 'grid', gridTemplateColumns: 'repeat(6, minmax(0, 1fr))', gap: 4,
                paddingBottom: 4,
                flex: '0 1 auto', minHeight: 0, justifyItems: 'center', alignItems: 'start',
            }}>
                {[...RES_LIST, 'DEV'].map(r => (
                    <div key={r} title={`${r === 'DEV' ? '发展卡牌堆' : RES_LABEL_CH[r] || r}${bankTooltip(bank[r])}`} style={{
                        position: 'relative', width: '100%', maxWidth: 'var(--catan-bank-face-width, 30px)',
                    }}>
                        <div style={{
                            width: '100%', aspectRatio: '3 / 4',
                            filter: 'drop-shadow(0 1px 2px rgba(0,0,0,0.18))',
                        }}>
                            {r === 'DEV' ? <DevCardBack /> : <ResourceCardFace resource={r} showLabel={false} />}
                        </div>
                        <BankStockBadge value={bank[r]} max={r === 'DEV' ? BANK_PIPS_MAX_DEV : BANK_PIPS_MAX_RES} />
                    </div>
                ))}
            </div>
        </div>
    );
}

const fmtCountdown = (s) => (s >= 60 ? `${Math.floor(s / 60)}:${String(s % 60).padStart(2, '0')}` : `${s}s`);

function playerStatus(gameState, playerId, currentPlayerId) {
    if (gameState.phase === PHASES.END_GAME) return isWinningPlayer(gameState, playerId)
        ? (gameState.winnerIds?.length > 1 ? '共同获胜' : '获胜') : '';
    const gold = gameState.pendingGoldChoices?.[playerId];
    if (gold > 0) return `选择资源 ×${gold}`;
    if (gameState.phase === PHASES.WAIT_DISCARD) {
        const count = gameState.pendingDiscards?.[playerId];
        return count > 0 ? `需弃 ${count} 张` : '';
    }
    if (Object.values(gameState.pendingGoldChoices || {}).some(count => count > 0)) return '';
    if (gameState.players?.[gameState.currentPlayerIndex ?? 0]?.id !== playerId) return '';
    switch (gameState.phase) {
        case PHASES.SETUP_ROUND_1:
        case PHASES.SETUP_ROUND_2: return gameState.pendingSetupRoad ? '放置道路' : '放置村庄';
        case PHASES.TURN_START: return '等待掷骰';
        case PHASES.MAIN_PHASE: return '行动中';
        case PHASES.MOVE_ROBBER:
            if (gameState.pendingSteal) return '选择偷取对象';
            return playerId === currentPlayerId ? '拖动强盗到新的位置' : '移动强盗中';
        case PHASES.ROAD_BUILDING: {
            const pending = gameState.pendingRoadBuilding;
            const total = pending?.roadsTotal ?? 2;
            const left = pending?.roadsLeft ?? total;
            return `免费道路 (${Math.max(0, total - left)}/${total})`;
        }
        default: return '';
    }
}

/** Render one player's public information and role. */
function PlayerIntelCard({ gameState, player, isCurrent, you = false, seatNumber = 1 }) {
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
    const borderColor = isCurrent ? p.fill : HUD_PALETTE.rule;
    const lr = getPlayerRoadLength(gameState, player.color);
    // Hidden VP cards are only present on the viewer's own slot (Phase 9
    // redaction replaces opponent devCards with []). Surfacing the count
    // here is safe — opponents will always read 0.
    const vpDevCount = (player.devCards || []).filter(c => c.type === DEV_CARDS.VP).length;
    const buildings = (
        <div className="catan-player-buildings" style={{ display: 'grid', gridTemplateRows: '1fr 1fr', width: '100%', maxHeight: 56, gap: 2 }}>
            {[
                ['道路', Road, gameState.roads],
                ['村庄', Settlement, gameState.settlements],
                ['城市', City, gameState.cities],
            ].map(([label, Piece, pieces]) => {
                const count = (pieces || []).filter(building => building.color === player.color).length;
                return (
                    <div key={label} className={label === '道路' ? 'catan-built-road' : undefined} title={`已建${label}：${count}`} aria-label={`已建${label}：${count}`}
                        style={{ display: 'flex', alignItems: 'center', justifyContent: 'center', gap: 2, fontSize: 12, fontWeight: 800, color: HUD_PALETTE.ink }}>
                        <svg viewBox="-18 -18 36 36" width="22" height="22" aria-hidden="true"><Piece color={player.color} rotation={label === '道路' ? -45 : undefined} /></svg>
                        <span>{count}</span>
                    </div>
                );
            })}
        </div>
    );

    return (
        <div
            className="catan-player-card"
            role="group"
            data-current-turn={String(isCurrent)}
            aria-current={isCurrent ? 'true' : undefined}
            aria-label={`${player.name || `Player ${seatNumber}`}, ${vp} victory points${isCurrent ? ', current turn' : ''}`}
            style={{
                position: 'relative',
                '--catan-player': p.fill,
                '--catan-player-soft': p.soft,
                padding: '6px 8px',
                background: isCurrent ? HUD_PALETTE.paper : 'rgba(246, 241, 230, 0.92)',
                border: `2px solid ${borderColor}`,
                borderRadius: 'var(--catan-player-radius, 10px)',
                boxShadow: isCurrent
                    ? `0 6px 20px ${p.fill}33, 0 0 0 1px ${p.fill}55`
                    : '0 2px 8px rgba(0,0,0,0.12)',
                transition: 'background-color 0.2s ease, border-color 0.2s ease, box-shadow 0.2s ease, transform 0.2s ease',
            }}>
            <div className="catan-player-card-head" style={{ display: 'flex', alignItems: 'center', gap: 8 }}>
                <div className="catan-player-avatar" style={{
                    width: 30, height: 30, borderRadius: '50%',
                    background: p.soft, color: p.ink,
                    border: `2px solid ${p.fill}`,
                    display: 'flex', alignItems: 'center', justifyContent: 'center',
                    fontWeight: 800, fontSize: 11,
                    flex: '0 0 auto',
                }}>
                    <span className="catan-player-initial">{[...(player.name || '?')][0]}</span>
                    <span className="catan-player-seat">P{seatNumber}</span>
                </div>
                <div className="catan-player-meta" style={{ flex: 1, minWidth: 0 }}>
                    <div className="catan-player-identity" style={{
                        fontSize: 12, fontWeight: 700, color: HUD_PALETTE.ink,
                        display: 'flex', alignItems: 'center', gap: 5,
                    }}>
                        <span className="catan-player-name" title={player.name} tabIndex={0}>
                            {player.name}
                        </span>
                    </div>
                    {you && <div className="catan-player-role" style={{
                        fontSize: 9, color: HUD_PALETTE.inkSoft,
                        minHeight: '1.5em', lineHeight: 1.5,
                        letterSpacing: 0.4, textTransform: 'uppercase',
                    }}>
                        YOU
                    </div>}
                </div>
                <div className="catan-player-score" style={{ display: 'flex', alignItems: 'baseline', gap: 3 }}>
                    <div className="catan-player-vp" style={{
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

            <div className="catan-player-stats" style={{
                marginTop: 6,
                display: 'grid', gridTemplateColumns: 'repeat(5, minmax(0, 1fr))', gap: 4,
                justifyItems: 'center',
            }}>
                {/* Cards over the discard limit turns the count red — matches the
                    discard-on-7-roll rule (settings.discardLimit, default 7).
                    Visible for ALL players: lets you spot who's at risk.
                    Road / Knights take the player's color when this player
                    currently holds longest-road / largest-army. */}
                <IntelStat label="资源牌" value={cards} alert={cards > discardLimit}>
                    <ResourceCardBack />
                </IntelStat>
                <IntelStat label="发展卡" value={devs}>
                    <DevCardBack />
                </IntelStat>
                <IntelStat
                    label="最长道路长度"
                    value={lr}
                    holderColor={isLongestRoadHolder ? p.fill : null}
                    bonusKey={isLongestRoadHolder ? 'longest-road' : null}
                    bonusLabel={isLongestRoadHolder ? '最长道路' : null}
                >
                    <IntelAchievementFace kind="road" color={player.color} />
                </IntelStat>
                <IntelStat
                    label="已使用骑士"
                    value={knights}
                    holderColor={isLargestArmyHolder ? p.fill : null}
                    bonusKey={isLargestArmyHolder ? 'largest-army' : null}
                    bonusLabel={isLargestArmyHolder ? '最大军队' : null}
                >
                    <IntelAchievementFace kind="army" color={player.color} />
                </IntelStat>
                {buildings}
            </div>
            <div className="catan-player-piece-column">{buildings}</div>
        </div>
    );
}

/**
 * Compact value + label stat tile. Two optional emphasis modes:
 *   • `alert` — red value (for "cards > 7" risk signal)
 *   • `holderColor` — colored value and achievement crown, using the player's
 *     identity color. Used when this player holds longest-road / largest-army.
 *
 * Alert wins over holderColor if both happen to be set (they shouldn't be —
 * different stats).
 */
function IntelStat({ label, value, alert = false, holderColor = null, bonusKey = null, bonusLabel = null, children }) {
    const tone = alert
        ? HUD_PALETTE.accent
        : (holderColor || null);
    const valueColor = tone || HUD_PALETTE.ink;
    return (
        <div
            className="catan-intel-stat"
            data-player-bonus={bonusKey || undefined}
            title={`${label}: ${value}${bonusLabel ? ` · ${bonusLabel} +2 VP` : ''}`}
            aria-label={`${label}: ${value}${bonusLabel ? `, ${bonusLabel} +2 VP` : ''}`}
            style={{
                position: 'relative',
                width: '100%', maxWidth: 42, aspectRatio: '3 / 4',
                minWidth: 0,
                borderRadius: 6,
                padding: 2,
                boxSizing: 'border-box',
                marginBottom: 1,
            }}
        >
            <div aria-hidden="true" style={{ width: '100%', height: '100%' }}>{children}</div>
            <div className="catan-intel-count" style={{
                '--catan-count-digits': String(value).length,
                position: 'absolute', top: -2, right: -2,
                minWidth: 20, height: 20, padding: '0 4px', boxSizing: 'border-box',
                display: 'flex', alignItems: 'center', justifyContent: 'center',
                borderRadius: 6, background: HUD_PALETTE.cream,
                border: `1px solid ${HUD_PALETTE.rule}`,
                boxShadow: '0 1px 3px rgba(0,0,0,0.2)',
                fontSize: 12, fontWeight: 900,
                color: valueColor,
                lineHeight: 1,
                fontVariantNumeric: 'tabular-nums',
            }}>
                {bonusKey && (
                    <svg className="catan-stat-crown" aria-hidden="true" viewBox="0 0 16 12" width="14" height="10"
                        style={{ position: 'absolute', bottom: 'calc(50% + 6px)', left: '50%', transform: 'translateX(-50%)', color: holderColor, pointerEvents: 'none' }}>
                        <path d="M2 8 1 2l4 3 3-4 3 4 4-3-1 6Z M2 10h12" fill="currentColor" stroke="currentColor" strokeWidth="1.25" strokeLinejoin="round" />
                    </svg>
                )}
                {value}
            </div>
        </div>
    );
}

function IntelAchievementFace({ kind, color }) {
    const road = kind === 'road';
    return (
        <svg viewBox="0 0 60 80" width="100%" height="100%" style={{ display: 'block' }}>
            <rect x="1" y="1" width="58" height="78" rx="7" fill="#fbf6e9" stroke="#1f1b15" strokeWidth="1.5" />
            <rect x="4" y="4" width="52" height="72" rx="5" fill={road ? '#e8cf99' : '#b6c5cf'} />
            <circle cx="30" cy="37" r="20" fill="#fbf6e9" opacity="0.38" />
            {road ? (
                <g>
                    <g transform="translate(21 45)"><Road color={color} length={24} rotation={-35} /></g>
                    <g transform="translate(39 34)"><Road color={color} length={24} rotation={-35} /></g>
                </g>
            ) : (
                <g transform="translate(30 39)"><Robber scale={1.15} /></g>
            )}
        </svg>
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
const BANK_PIPS_MAX_DEV = 5;   // dev-deck badge — 5 pips at most

// Suffix for the `title` (native tooltip) — appended to "木"/"砖"/… so hover
// surfaces the exact range under range mode while staying empty otherwise.
function bankTooltip(value) {
    if (value && typeof value === 'object' && 'label' in value) return ` · ${value.label}`;
    if (value === null) return ' · ???';
    return '';
}

// Badge for the resource-card corner. Pips for range mode, '?' for full mode,
// numeral otherwise.
function BankStockBadge({ value, max = BANK_PIPS_MAX_RES }) {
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
            {isRange ? <PipsIndicator filled={value.bucket} max={max} />
                : isHidden ? '?'
                    : Math.max(0, value)}
        </span>
    );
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
