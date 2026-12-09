// ─────────────────────────────────────────────────────────────────────────
// Catan · EndGameStats overlay (tabbed)
// ─────────────────────────────────────────────────────────────────────────
// Persistent winner header + 3 tabs:
//   总览 — VP breakdown / dice histogram / production-by-resource (unchanged)
//   经济 — income by source / expense by sink / trade counts
//   冲突 — robber (blocked / knights / steals) / dev-card usage
//
// All values come from gameState.endGameStats (engine-computed at victory).
// New blocks (income/expense/trade/robber/dev) default to {} so older
// snapshots without them still render the 总览 tab cleanly.

import React, { useEffect, useLayoutEffect, useRef, useState } from 'react';
import { useCopy } from '@/i18n/useCopy.js';
import { HUD_PALETTE, PLAYER_COLORS } from '../theme.js';
import { ResourceCardBack } from '../ResourceCard.jsx';
import { GoldBarsGlyph as GoldGlyph } from '../RecordGlyphs.jsx';
import { RES_LIST, RES_COLORS, ResGlyph, resourceName } from '../resources.jsx';
import { PHASES, DEV_CARDS } from '../../../shared/constants.js';
import { modalBox, overlay } from './modalStyles.js';
import { RankingDialog } from '@/components/game/RankingDialog.jsx';
import { useDraggable } from '@hooks/useDraggable.js';
import { InlineGlyph } from '@/components/game/InlineGlyph.jsx';
import { DevCardFace, DevCardBack, KnightGlyph } from '../DevCard.jsx';
import { isWinningPlayer } from './playerHelpers.js';
import { useHorizontalOverflow } from './useHorizontalOverflow.js';

const TABS = ['overview', 'economy', 'conflict'];
// --player-column-width (CSS: 120px, 150px on wider screens) sizes the player column; names get 36px less.
const PLAYER_COLUMN = 'var(--player-column-width)';
// Economy (9 columns) at the 48px minimum equals the 6-column tabs at the 72px maximum: tabs keep one width.
const MAX_DATA_WIDTH = 9 * 48;

export function EndGamePlayerName({ name, label, style }) {
    const t = useCopy('catan');
    const [ref, overflow] = useHorizontalOverflow();
    const timer = useRef(null);
    useEffect(() => () => clearTimeout(timer.current), []);

    const handleScroll = (event) => {
        const node = event.currentTarget;
        node.dataset.scrolling = 'true';
        clearTimeout(timer.current);
        timer.current = setTimeout(() => delete node.dataset.scrolling, 800);
    };

    return (
        <span ref={ref} className="catan-endgame-player-name" title={name} role="group" tabIndex={overflow ? 0 : undefined}
            aria-label={label && overflow ? t('stats.scrollRegion', { title: label }) : label}
            onScroll={handleScroll}
            style={{ minWidth: 0, overflowX: 'auto', overflowY: 'hidden', whiteSpace: 'nowrap', ...style }}>
            {name}
        </span>
    );
}

function TableScroller({ title, children }) {
    const t = useCopy('catan');
    const frameRef = useRef(null);
    const scrollerRef = useRef(null);
    const [scrollable, setScrollable] = useState(false);

    useLayoutEffect(() => {
        const frame = frameRef.current;
        const scroller = scrollerRef.current;
        if (!frame || !scroller) return undefined;

        let idle = null;
        const updateHints = () => {
            frame.dataset.scrollLeft = String(scroller.scrollLeft > 1);
            frame.dataset.scrollRight = String(scroller.scrollLeft + scroller.clientWidth < scroller.scrollWidth - 1);
            setScrollable(scroller.scrollWidth > scroller.clientWidth + 1);
        };
        updateHints();
        // Reveal the (normally hidden) scrollbar while the table scrolls.
        const onScroll = () => {
            updateHints();
            scroller.dataset.scrolling = 'true';
            clearTimeout(idle);
            idle = setTimeout(() => delete scroller.dataset.scrolling, 800);
        };
        scroller.addEventListener('scroll', onScroll, { passive: true });
        const observer = typeof ResizeObserver === 'undefined' ? null : new ResizeObserver(updateHints);
        observer?.observe(scroller);
        if (scroller.firstElementChild) observer?.observe(scroller.firstElementChild);

        return () => {
            scroller.removeEventListener('scroll', onScroll);
            clearTimeout(idle);
            observer?.disconnect();
        };
    }, []);

    return (
        <div ref={frameRef} className="catan-endgame-table-frame" data-scroll-left="false" data-scroll-right="false">
            <SectionHeader>
                {title}
                <span className="catan-endgame-scroll-hints" aria-hidden="true" />
            </SectionHeader>
            <div className="catan-endgame-table-viewport">
                {/* Only an overflowing table needs a keyboard stop and the "scrollable" name. */}
                <div ref={scrollerRef} className="catan-endgame-table-scroll"
                    {...(scrollable && { role: 'region', 'aria-label': t('stats.scrollRegion', { title }), tabIndex: 0 })}>
                    {children}
                </div>
            </div>
        </div>
    );
}

export default function EndGameStats({ gameState, onClose }) {
    const t = useCopy('catan');
    const [tab, setTab] = useState('overview');
    const { boxRef, transform, handleProps, handleStyle } = useDraggable();
    if (gameState?.phase !== PHASES.END_GAME) return null;
    const stats = gameState.endGameStats;
    if (!stats) return null;

    const winners = gameState.players.filter(p => isWinningPlayer(gameState, p.id));
    const winner = winners[0];
    const wColor = winners.length === 1 ? PLAYER_COLORS[winner.color] : { fill: HUD_PALETTE.ink, ink: HUD_PALETTE.ink, soft: HUD_PALETTE.paperDeep };

    return (
        <RankingDialog titleId="catan-endgame-title" onClose={onClose} returnFocusSelector=".catan-end-turn"
            className="catan-modal-overlay"
            style={{ ...overlay, margin: 0, border: 0, width: '100%', height: '100%', maxWidth: 'none', maxHeight: 'none' }}>
            <div ref={boxRef} className="catan-endgame-modal" style={{
                ...modalBox(winners.length === 1 ? winner.color : undefined),
                '--endgame-padding': 'clamp(12px, calc(8px + 1vw), 20px)',
                width: 'calc(100vw - 16px)', minWidth: 0,
                maxWidth: `calc(${PLAYER_COLUMN} + ${MAX_DATA_WIDTH}px + 2 * var(--endgame-padding) + 4px)`,
                height: 'min(800px, calc(100dvh - 16px))',
                maxHeight: 'calc(100dvh - 16px)',
                display: 'flex', flexDirection: 'column',
                padding: 'var(--endgame-padding)',
                overflow: 'hidden',
                transform,
            }}>
                <WinnerHeader winners={winners} wColor={wColor} onClose={onClose} handleProps={handleProps} handleStyle={handleStyle} />

                <div style={tabBarStyle}>
                    {TABS.map(key => (
                        <button key={key} type="button" aria-pressed={key === tab} onClick={() => setTab(key)} style={tabBtn(key === tab)}>
                            {t(`stats.tabs.${key}`)}
                        </button>
                    ))}
                </div>

                <div className="catan-endgame-content" style={{
                    '--tab-data-columns': tab === 'economy' ? 9 : 6,
                    flex: 1, minHeight: 0,
                    overflowX: 'hidden', overflowY: 'auto',
                    padding: '12px 0',
                }}>
                    {tab === 'overview' && <OverviewTab gameState={gameState} stats={stats} />}
                    {tab === 'economy' && <EconomyTab gameState={gameState} stats={stats} />}
                    {tab === 'conflict' && <ConflictTab gameState={gameState} stats={stats} />}
                </div>
            </div>
        </RankingDialog>
    );
}

// ─── Header + tabs ───────────────────────────────────────────────────────

function WinnerHeader({ winners, wColor, onClose, handleProps, handleStyle }) {
    const t = useCopy('catan');
    const list = winners.map(player => player.name);
    const names = list.length > 1
        ? `${list.slice(0, -1).join(t('stats.nameSeparator'))}${t('stats.nameLastSeparator')}${list.at(-1)}`
        : list[0];
    const drag = t('common:roomPanel.drag');
    return (
        <div
            style={{
                display: 'flex', alignItems: 'center', gap: 12,
                paddingBottom: 12, borderBottom: `2px solid ${HUD_PALETTE.rule}`,
            }}
        >
            <div {...handleProps} title={drag} aria-hidden="true" style={{
                width: 40, height: 40, borderRadius: '50%',
                background: wColor.soft, border: `3px solid ${wColor.fill}`, color: wColor.ink,
                display: 'flex', alignItems: 'center', justifyContent: 'center',
                fontWeight: 800, fontSize: 16, flexShrink: 0,
                ...handleStyle,
            }}>{winners.length > 1 ? '🏆' : [...(names || '?')][0]}</div>
            <div style={{ minWidth: 0, flex: 1 }}>
                <div {...handleProps} id="catan-endgame-title" data-dialog-title tabIndex={-1} title={drag} style={{
                    fontSize: 11, letterSpacing: 0.8, textTransform: 'uppercase',
                    color: HUD_PALETTE.inkSoft, fontWeight: 700,
                    ...handleStyle,
                }}>{t('stats.title')}</div>
                <div style={{ display: 'flex', alignItems: 'baseline', gap: 6, minWidth: 0, fontSize: 20, fontWeight: 800, color: wColor.fill }}>
                    <EndGamePlayerName name={names} label={t('stats.winnerAria', { names, count: winners.length })}
                        style={{ flex: '0 1 auto' }} />
                    <span {...handleProps} title={drag} style={{ flexShrink: 0, ...handleStyle }}>{t(winners.length > 1 ? 'stats.coWins' : 'stats.wins')}</span>
                </div>
            </div>
            {onClose && (
                <button type="button" onClick={onClose}
                    onPointerDown={(e) => e.stopPropagation()}
                    aria-label={t('stats.close')} style={{
                        marginLeft: 'auto', background: 'transparent', border: 'none',
                        fontSize: 22, color: HUD_PALETTE.inkSoft, cursor: 'pointer',
                        lineHeight: 1, padding: 4, minWidth: 44, minHeight: 44,
                    }}>×</button>
            )}
        </div>
    );
}

// ─── Tabs ──────────────────────────────────────────────────────────────────

function OverviewTab({ gameState, stats }) {
    const t = useCopy('catan');
    const diceCounts = stats.diceCounts || {};
    const totalRolls = Object.values(diceCounts).reduce((a, b) => a + b, 0);
    const maxRollCount = Math.max(1, ...Object.values(diceCounts));
    return (
        <>
            <VpTable gameState={gameState} stats={stats} />
            <SectionHeader style={{ marginTop: 12 }}>
                <InlineGlyph token="dice" size={14} title={t('stats.diceLabel')} />{t('stats.dice')} <Faint>{t('stats.diceRolls', { count: totalRolls })}</Faint>
            </SectionHeader>
            <DiceHistogram diceCounts={diceCounts} max={maxRollCount} />
            <ProductionTable gameState={gameState} stats={stats} />
        </>
    );
}

function EconomyTab({ gameState, stats }) {
    const t = useCopy('catan');
    return (
        <>
            <CountTable title={t('stats.section.income')} gameState={gameState} data={stats.income || {}}
                cols={[
                    ['dice', <GlyphLabel token="dice" title={t('stats.col.dice')} />],
                    ['setup', <FlagGlyph title={t('stats.col.setup')} />],
                    ['yop', <DevGlyph type={DEV_CARDS.YEAR_OF_PLENTY} title={t('stats.col.yop')} />],
                    ['mono', <Flow title={t('stats.col.monoGain')}><DevGlyph type={DEV_CARDS.MONOPOLY} title={t('stats.col.monoGain')} /><FlowArrow gain /></Flow>],
                    ['steal', <Flow title={t('stats.col.stealGain')}><InlineGlyph token="robber" size={16} title={t('stats.col.stealGain')} /><FlowArrow gain /></Flow>],
                    ['trade', <Flow title={t('stats.col.tradeIn')}><InlineGlyph token="trade" size={16} title={t('stats.col.tradeIn')} /><FlowArrow gain /></Flow>],
                ]}
                totalKey="total" />
            <CountTable title={t('stats.section.expense')} gameState={gameState} data={stats.expense || {}}
                cols={[
                    ['road', <GlyphLabel token="road" color="red" title={t('action.road')} />],
                    ['settlement', <GlyphLabel token="settlement" title={t('action.settlement')} />],
                    ['city', <GlyphLabel token="city" title={t('action.city')} />],
                    ['devCard', <DevBackGlyph title={t('stats.col.devBought')} />],
                    ['discard', <Flow title={t('stats.col.discard')}><CardGlyph /><FlowArrow gain={false} /></Flow>],
                    ['mono', <Flow title={t('stats.col.monoLoss')}><DevGlyph type={DEV_CARDS.MONOPOLY} title={t('stats.col.monoLoss')} /><FlowArrow gain={false} /></Flow>],
                    ['stolen', <Flow title={t('stats.col.stolenLoss')}><InlineGlyph token="robber" size={16} title={t('stats.col.stolenLoss')} /><FlowArrow gain={false} /></Flow>],
                    ['trade', <Flow title={t('stats.col.tradeOut')}><InlineGlyph token="trade" size={16} title={t('stats.col.tradeOut')} /><FlowArrow gain={false} /></Flow>],
                ]}
                totalKey="total" />
            <CountTable title={t('stats.section.trade')} gameState={gameState} data={stats.trade || {}}
                cols={[['player', <GlyphLabel token="trade" title={t('stats.col.tradePlayer')} />], ['bank', <GlyphLabel token="bank" title={t('stats.col.tradeBank')} />]]}
                computedTotal={row => (row.player || 0) + (row.bank || 0)} />
        </>
    );
}

function ConflictTab({ gameState, stats }) {
    const t = useCopy('catan');
    return (
        <>
            <RobberTable gameState={gameState} robber={stats.robber || {}}
                largestArmyId={gameState.largestArmy?.holderId} />
            <CountTable title={t('stats.section.dev')} gameState={gameState} data={stats.dev || {}}
                cols={[
                    ['bought', <DevBackGlyph title={t('stats.col.devBoughtTotal')} />],
                    ...[['knight', DEV_CARDS.KNIGHT], ['road', DEV_CARDS.ROAD_BUILDING], ['yop', DEV_CARDS.YEAR_OF_PLENTY], ['mono', DEV_CARDS.MONOPOLY]]
                        .map(([key, type]) => [key, <DevGlyph type={type} title={t('stats.col.played', { card: t(`devCard.${type}`) })} />]),
                    ['vp', <DevGlyph type={DEV_CARDS.VP} title={t('stats.col.vpHeld')} />],
                ]}
                strongFirst />
        </>
    );
}

// ─── Generic count table ─────────────────────────────────────────────────
// cols: [key, label][]. Optional total via totalKey (read from row) or
// computedTotal(row). strongFirst bolds the first numeric column (e.g. 购买).

function CountTable({ title, gameState, data, cols, totalKey, computedTotal, strongFirst }) {
    const t = useCopy('catan');
    const showTotal = !!totalKey || !!computedTotal;
    return (
        <TableScroller title={title}>
        <table style={tableStyle(cols.length + Number(showTotal))}>
            <thead>
                <tr>
                    <th style={{ ...thStyle, width: PLAYER_COLUMN }}>{t('stats.player')}</th>
                    {cols.map(([k, label]) => (
                        <th key={k} style={{ ...thStyle, textAlign: 'center' }}>{label}</th>
                    ))}
                    {showTotal && <th style={{ ...thStyle, textAlign: 'center' }}>{t('stats.total')}</th>}
                </tr>
            </thead>
            <tbody>
                {gameState.players.map(p => {
                    const row = data[p.id] || {};
                    const total = computedTotal ? computedTotal(row) : row[totalKey];
                    return (
                        <tr key={p.id}>
                            <td style={tdStyle}><PlayerPill player={p} /></td>
                            {cols.map(([k], i) => (
                                <td key={k} style={{ ...numTd, fontWeight: (strongFirst && i === 0) ? 800 : 500 }}>
                                    {row[k] || 0}
                                </td>
                            ))}
                            {showTotal && <td style={{ ...numTd, fontWeight: 800 }}>{total || 0}</td>}
                        </tr>
                    );
                })}
            </tbody>
        </table>
        </TableScroller>
    );
}

function RobberTable({ gameState, robber, largestArmyId }) {
    const t = useCopy('catan');
    return (
        <TableScroller title={t('stats.section.robber')}>
        <table style={tableStyle(6)}>
            {/* Same player + 6-column grid as the 发展卡 table, so the two 冲突
                sections line up. 被挡产出 merges the last 3 columns (colSpan) for
                enough room to show the total + up to 5 resource glyphs. */}
            <colgroup>
                <col style={{ width: PLAYER_COLUMN }} />
                <col /><col /><col />
                <col /><col /><col />
            </colgroup>
            <thead>
                <tr>
                    <th style={thStyle}>{t('stats.player')}</th>
                    <th style={{ ...thStyle, textAlign: 'center' }}><DevGlyph type={DEV_CARDS.KNIGHT} title={t('stats.col.knights')} /></th>
                    <th style={{ ...thStyle, textAlign: 'center' }}><Flow title={t('stats.col.stealFrom')}><InlineGlyph token="robber" size={16} title={t('stats.col.stealFrom')} /><FlowArrow gain /></Flow></th>
                    <th style={{ ...thStyle, textAlign: 'center' }}><Flow title={t('stats.col.stolenBy')}><InlineGlyph token="robber" size={16} title={t('stats.col.stolenBy')} /><FlowArrow gain={false} /></Flow></th>
                    <th colSpan={3} style={thStyle}>
                        <span style={blockedCountStyle}><BlockedGlyph /></span>
                    </th>
                </tr>
            </thead>
            <tbody>
                {gameState.players.map(p => {
                    const b = robber[p.id] || {};
                    const blk = b.blocked || {};
                    const blockedRes = RES_LIST.filter(r => (blk[r] || 0) > 0);
                    return (
                        <tr key={p.id}>
                            <td style={tdStyle}><PlayerPill player={p} /></td>
                            <td title={p.id === largestArmyId ? t('intel.largestArmy') : undefined}
                                style={{ ...tdStyle, fontVariantNumeric: 'tabular-nums', textAlign: 'center', textDecoration: p.id === largestArmyId ? 'underline' : 'none' }}>
                                {b.knights || 0}
                                {p.id === largestArmyId && <span className="sr-only">{t('stats.parenOpen')}{t('intel.largestArmy')}{t('stats.parenClose')}</span>}
                            </td>
                            <td style={{ ...tdStyle, fontVariantNumeric: 'tabular-nums', textAlign: 'center' }}>{b.took || 0}</td>
                            <td style={{ ...tdStyle, fontVariantNumeric: 'tabular-nums', textAlign: 'center' }}>{b.lost || 0}</td>
                            <td colSpan={3} style={{ ...tdStyle, fontVariantNumeric: 'tabular-nums' }}>
                                <div style={{ display: 'grid', gridTemplateColumns: 'calc(var(--data-column-width) - 16px) minmax(0, 1fr)', columnGap: 8, alignItems: 'center' }}>
                                <span style={{ ...blockedCountStyle, fontWeight: 800 }}>{b.blockedTotal || 0}</span>
                                {(blockedRes.length > 0 || (b.blockedGold || 0) > 0) && (
                                    <span style={{ color: HUD_PALETTE.inkSoft, fontWeight: 500 }}>
                                        {t('stats.parenOpen')}{blockedRes.map((r, idx) => (
                                            <span key={r} style={{ display: 'inline-flex', alignItems: 'center', marginLeft: idx ? 4 : 0, verticalAlign: 'middle' }}>
                                                <InlineGlyph token={r.toLowerCase()} size={13} title={resourceName(t, r)} />{blk[r]}
                                            </span>
                                        ))}
                                        {(b.blockedGold || 0) > 0 && (
                                            <span style={{ display: 'inline-flex', alignItems: 'center', marginLeft: blockedRes.length ? 4 : 0, verticalAlign: 'middle' }}>
                                                <GoldGlyph title={t('stats.col.gold')} />{b.blockedGold}
                                            </span>
                                        )}{t('stats.parenClose')}
                                    </span>
                                )}
                                </div>
                            </td>
                        </tr>
                    );
                })}
            </tbody>
        </table>
        </TableScroller>
    );
}

// ─── Overview sub-components (unchanged behaviour) ─────────────────────────

function SectionHeader({ children, style }) {
    return (
        <div className="catan-endgame-section-heading" style={{
            fontSize: 11, letterSpacing: 0.8, textTransform: 'uppercase',
            color: HUD_PALETTE.inkSoft, fontWeight: 700,
            borderBottom: `1.5px solid ${HUD_PALETTE.rule}`,
            paddingBottom: 4, marginBottom: 6,
            ...style,
        }}>{children}</div>
    );
}

function Faint({ children }) {
    return (
        <span style={{ color: HUD_PALETTE.inkSoft, fontWeight: 500, textTransform: 'none' }}>
            {children}
        </span>
    );
}

// Icon-only column label: an InlineGlyph (settlement / city / road / knight /
// vp / dice…) wrapped in a title-tooltip span so the column name stays
// discoverable on hover.
function GlyphLabel({ token, title, size = 16, color }) {
    return (
        <span title={title} style={{ display: 'inline-block', lineHeight: 0 }}>
            <InlineGlyph token={token} color={color} title={title} size={size} />
        </span>
    );
}

// The knight stands for the Largest Army bonus here; its own tooltip must say so, not "Knight".
function KnightCardLabel({ title }) {
    return (
        <span title={title} style={{ display: 'inline-block', lineHeight: 0 }}>
            <KnightGlyph size={16} title={title} />
        </span>
    );
}

// Pennant on a pole: the free setup-round cards.
function FlagGlyph({ title }) {
    return (
        <span title={title} style={{ display: 'inline-block', lineHeight: 0 }}>
            <svg role="img" aria-label={title} viewBox="0 0 16 16" width="16" height="16">
                <path d="M4 2v13" stroke={HUD_PALETTE.ink} strokeWidth="1.6" strokeLinecap="round" />
                <path d="M4.8 2.5 13 5.5 4.8 8.5Z" fill="oklch(0.55 0.20 25)" stroke={HUD_PALETTE.ink} strokeWidth="0.8" strokeLinejoin="round" />
            </svg>
        </span>
    );
}

// The resource card back (as in the player rail), for cards given up (discard). Same 16×21 as the dev-card icons.
function CardGlyph() {
    return (
        <span aria-hidden="true" style={{ display: 'inline-block', width: 16, height: 21, verticalAlign: 'middle', lineHeight: 0 }}>
            <ResourceCardBack />
        </span>
    );
}


// Illustrated dev-card mini-icon (the same face as the BottomDock) + tooltip.
function DevGlyph({ type, title }) {
    const t = useCopy('catan');
    const label = title || t(`devCard.${type}`);
    return (
        <span title={label} role="img" aria-label={label}
            style={{ display: 'inline-block', width: 16, height: 21, verticalAlign: 'middle', lineHeight: 0 }}>
            <DevCardFace type={type} />
        </span>
    );
}

// Generic dev-card back — for "bought a dev card" counts.
function DevBackGlyph({ title }) {
    return (
        <span title={title} role="img" aria-label={title}
            style={{ display: 'inline-block', width: 16, height: 21, verticalAlign: 'middle', lineHeight: 0 }}>
            <DevCardBack />
        </span>
    );
}

// Direction marker for the gain/loss variants of the same icon (robber /
// monopoly): green ▲ = the player gained, red ▼ = the player lost.
function FlowArrow({ gain }) {
    return (
        <span aria-hidden="true" style={{ fontSize: 9, fontWeight: 900, lineHeight: 1, marginLeft: 1, color: gain ? '#2c7a2c' : '#b8341d' }}>
            {gain ? '▲' : '▼'}
        </span>
    );
}

// Icon + direction arrow sharing one descriptive tooltip.
function Flow({ title, children }) {
    return (
        <span title={title} style={{ display: 'inline-flex', alignItems: 'center', lineHeight: 0 }}>
            {children}
        </span>
    );
}

// Robber with a red ✕ — "production the robber blocked / denied". The ✕ sits
// inline beside the robber (vertically centred), matching the ▲▼ flow arrows.
function BlockedGlyph() {
    const t = useCopy('catan');
    return (
        <span title={t('stats.col.blocked')}
            style={{ display: 'inline-flex', alignItems: 'center', lineHeight: 0 }}>
            <InlineGlyph token="robber" size={16} title={t('stats.col.blocked')} />
            <span aria-hidden="true" style={{ fontSize: 11, fontWeight: 900, color: '#b8341d', marginLeft: 1, lineHeight: 1 }}>✕</span>
        </span>
    );
}

function PlayerPill({ player }) {
    const t = useCopy('catan');
    const p = PLAYER_COLORS[player.color] || PLAYER_COLORS.red;
    return (
        <div style={{ display: 'flex', alignItems: 'center', gap: 6, width: '100%', minWidth: 0 }}>
            <div style={{
                width: 14, height: 14, flexShrink: 0, boxSizing: 'border-box', borderRadius: '50%',
                background: p.fill, border: `1.5px solid ${p.ink}`,
            }} />
            <EndGamePlayerName name={player.name} label={t('trade.playerNameAria', { name: player.name })}
                style={{ maxWidth: `calc(${PLAYER_COLUMN} - 36px)`, flex: '1 1 auto', fontWeight: 700, color: HUD_PALETTE.ink }} />
        </div>
    );
}

function VpTable({ gameState, stats }) {
    const t = useCopy('catan');
    const cols = [
        { key: 'settlements', label: <GlyphLabel token="settlement" title={t('action.settlement')} /> },
        { key: 'cities', label: <GlyphLabel token="city" title={t('action.city')} /> },
        { key: 'longestRoad', label: <GlyphLabel token="road" color="red" title={t('intel.longestRoad')} /> },
        { key: 'largestArmy', label: <KnightCardLabel title={t('intel.largestArmy')} /> },
        { key: 'devCardVp', label: <GlyphLabel token="vp" title={t('stats.col.devCardVp')} /> },
        { key: 'total', label: t('stats.total'), strong: true },
    ];
    return (
        <TableScroller title={t('stats.section.vp')}>
        <table style={tableStyle(cols.length)}>
            <thead>
                <tr>
                    <th style={{ ...thStyle, width: PLAYER_COLUMN }}>{t('stats.player')}</th>
                    {cols.map(c => (
                        <th key={c.key} style={{ ...thStyle, textAlign: 'center' }}>{c.label}</th>
                    ))}
                </tr>
            </thead>
            <tbody>
                {gameState.players.map(p => {
                    const b = stats.vpBreakdown[p.id] || {};
                    const isWinner = isWinningPlayer(gameState, p.id);
                    return (
                        <tr key={p.id} style={isWinner ? winnerRowStyle : null}>
                            <td style={tdStyle}><PlayerPill player={p} /></td>
                            {cols.map(c => (
                                <td key={c.key} style={{
                                    ...tdStyle, textAlign: 'center',
                                    fontWeight: c.strong ? 800 : 500,
                                    fontVariantNumeric: 'tabular-nums',
                                }}>
                                    {b[c.key] || 0}
                                </td>
                            ))}
                        </tr>
                    );
                })}
            </tbody>
        </table>
        </TableScroller>
    );
}

function DiceHistogram({ diceCounts, max }) {
    const t = useCopy('catan');
    const values = [];
    for (let n = 2; n <= 12; n++) values.push(n);
    return (
        <div className="catan-endgame-dice-histogram" style={{ display: 'flex', alignItems: 'flex-end', gap: 6, marginTop: 6 }}>
            {values.map(n => {
                const count = diceCounts[n] || 0;
                const height = max > 0 ? Math.max(2, (count / max) * 64) : 2;
                const isCommon = n === 6 || n === 8;
                return (
                    <div key={n} role="img" aria-label={t('stats.diceBarAria', { value: n, count })} style={{
                        flex: 1, display: 'flex', flexDirection: 'column',
                        alignItems: 'center', gap: 4,
                    }}>
                        <div style={{
                            fontSize: 11, fontWeight: 700,
                            color: isCommon ? HUD_PALETTE.accent : HUD_PALETTE.ink,
                            fontVariantNumeric: 'tabular-nums',
                        }}>{count}</div>
                        <div style={{
                            width: '100%', height,
                            background: isCommon ? HUD_PALETTE.accent : HUD_PALETTE.ink,
                            borderRadius: '3px 3px 0 0', transition: 'height 0.3s',
                        }} />
                        <div style={{
                            fontSize: 11, fontWeight: 700,
                            color: isCommon ? HUD_PALETTE.accent : HUD_PALETTE.inkSoft,
                            fontVariantNumeric: 'tabular-nums',
                        }}>{n}</div>
                    </div>
                );
            })}
        </div>
    );
}

function ProductionTable({ gameState, stats }) {
    const t = useCopy('catan');
    return (
        <TableScroller title={t('stats.section.production')}>
        <table style={tableStyle(RES_LIST.length + 1)}>
            <thead>
                <tr>
                    <th style={{ ...thStyle, width: PLAYER_COLUMN }}>{t('stats.player')}</th>
                    {RES_LIST.map(r => (
                        <th key={r} style={{ ...thStyle, textAlign: 'center' }}>
                            <ResHeaderCell resource={r} />
                        </th>
                    ))}
                    <th style={{ ...thStyle, textAlign: 'center' }}>{t('stats.total')}</th>
                </tr>
            </thead>
            <tbody>
                {gameState.players.map(p => {
                    const bag = stats.production[p.id] || {};
                    const total = RES_LIST.reduce((a, r) => a + (bag[r] || 0), 0);
                    return (
                        <tr key={p.id}>
                            <td style={tdStyle}><PlayerPill player={p} /></td>
                            {RES_LIST.map(r => (
                                <td key={r} style={{ ...tdStyle, textAlign: 'center', fontVariantNumeric: 'tabular-nums' }}>
                                    {bag[r] || 0}
                                </td>
                            ))}
                            <td style={{ ...tdStyle, textAlign: 'center', fontWeight: 800, fontVariantNumeric: 'tabular-nums' }}>
                                {total}
                            </td>
                        </tr>
                    );
                })}
            </tbody>
        </table>
        </TableScroller>
    );
}

function ResHeaderCell({ resource }) {
    const t = useCopy('catan');
    const c = RES_COLORS[resource];
    return (
        <div title={resourceName(t, resource)} role="img" aria-label={resourceName(t, resource)} style={{
            display: 'inline-flex', alignItems: 'center', justifyContent: 'center',
            width: 24, height: 24, borderRadius: 5,
            background: HUD_PALETTE.cream, border: `1.5px solid ${HUD_PALETTE.rule}`,
        }}>
            <svg viewBox={resource === 'WOOD' ? '-8 -7 16 14' : '-7 -7 14 14'} width="16" height="16">
                <ResGlyph resource={resource} color={c} size={1.1} />
            </svg>
        </div>
    );
}

// ─── Shared styles ─────────────────────────────────────────────────────────

const tabBarStyle = {
    display: 'flex', gap: 4,
    borderBottom: `2px solid ${HUD_PALETTE.rule}`, marginTop: 4,
};
function tabBtn(active) {
    return {
        cursor: 'pointer', border: 'none', background: 'transparent', fontFamily: 'inherit',
        padding: '8px 16px', minWidth: 44, minHeight: 44, fontSize: 13, fontWeight: 700,
        color: active ? HUD_PALETTE.ink : HUD_PALETTE.inkSoft,
        borderBottom: active ? `2px solid ${HUD_PALETTE.accent}` : '2px solid transparent',
        marginBottom: -2,
    };
}

const tableStyle = columns => ({
    width: `calc(var(--player-column-width) + ${columns} * var(--data-column-width))`,
    tableLayout: 'fixed', borderCollapse: 'separate', borderSpacing: 0,
    fontSize: 13, color: HUD_PALETTE.ink,
});
const thStyle = {
    padding: '4px 8px', fontSize: 10, fontWeight: 700, letterSpacing: 0.5, textTransform: 'uppercase',
    color: HUD_PALETTE.inkSoft, borderBottom: `1px solid ${HUD_PALETTE.rule}`, textAlign: 'left',
};
const tdStyle = { padding: '6px 8px', borderBottom: `1px solid ${HUD_PALETTE.paperDeep}` };
const numTd = { ...tdStyle, textAlign: 'center', fontVariantNumeric: 'tabular-nums' };
const blockedCountStyle = { display: 'inline-block', width: 'calc(var(--data-column-width) - 16px)', textAlign: 'center' };
const winnerRowStyle = { background: '#f8edcf', '--endgame-cell-background': '#f8edcf' };
