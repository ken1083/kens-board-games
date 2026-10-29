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
import { HUD_PALETTE, PLAYER_COLORS } from '../theme.js';
import { RES_LIST, RES_COLORS, ResGlyph, RES_LABEL_CH } from '../resources.jsx';
import { PHASES, DEV_CARDS } from '../../../shared/constants.js';
import { modalBox, overlay } from './modalStyles.js';
import { RankingDialog } from '@/components/game/RankingDialog.jsx';
import { useDraggable } from './useDraggable.js';
import { InlineGlyph } from '@/components/game/InlineGlyph.jsx';
import { DevCardFace, DevCardBack, KnightGlyph } from '../DevCard.jsx';
import { isWinningPlayer } from './playerHelpers.js';

const TABS = [
    { key: 'overview', label: '总览' },
    { key: 'economy', label: '经济' },
    { key: 'conflict', label: '冲突' },
];
const PLAYER_COLUMN_WIDTH = 120;
const PLAYER_NAME_WIDTH = 84;
const MAX_CONTENT_WIDTH = PLAYER_COLUMN_WIDTH + 8 * 48;

export function EndGamePlayerName({ name, label, style }) {
    const timer = useRef(null);
    useEffect(() => () => clearTimeout(timer.current), []);

    const handleScroll = (event) => {
        const node = event.currentTarget;
        node.dataset.scrolling = 'true';
        clearTimeout(timer.current);
        timer.current = setTimeout(() => delete node.dataset.scrolling, 800);
    };

    return (
        <span className="catan-endgame-player-name" title={name} aria-label={label} tabIndex={0}
            onScroll={handleScroll}
            style={{ minWidth: 0, overflowX: 'auto', overflowY: 'hidden', whiteSpace: 'nowrap', ...style }}>
            {name}
        </span>
    );
}

function TableScroller({ title, children }) {
    const frameRef = useRef(null);
    const scrollerRef = useRef(null);

    useLayoutEffect(() => {
        const frame = frameRef.current;
        const scroller = scrollerRef.current;
        if (!frame || !scroller) return undefined;

        const updateHints = () => {
            frame.dataset.scrollLeft = String(scroller.scrollLeft > 1);
            frame.dataset.scrollRight = String(scroller.scrollLeft + scroller.clientWidth < scroller.scrollWidth - 1);
        };
        updateHints();
        scroller.addEventListener('scroll', updateHints, { passive: true });
        const observer = typeof ResizeObserver === 'undefined' ? null : new ResizeObserver(updateHints);
        observer?.observe(scroller);
        if (scroller.firstElementChild) observer?.observe(scroller.firstElementChild);

        return () => {
            scroller.removeEventListener('scroll', updateHints);
            observer?.disconnect();
        };
    }, []);

    return (
        <div ref={frameRef} className="catan-endgame-table-frame" data-scroll-left="false" data-scroll-right="false">
            <SectionHeader>
                {title}
                <span className="catan-endgame-scroll-hints" aria-hidden="true" />
            </SectionHeader>
            <div ref={scrollerRef} className="catan-endgame-table-scroll" role="region" aria-label={title + '，可横向滚动'} tabIndex={0}>
                {children}
            </div>
        </div>
    );
}

export default function EndGameStats({ gameState, onClose }) {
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
                maxWidth: `calc(${MAX_CONTENT_WIDTH}px + 2 * var(--endgame-padding) + 4px)`,
                height: 'min(800px, calc(100dvh - 16px))',
                maxHeight: 'calc(100dvh - 16px)',
                display: 'flex', flexDirection: 'column',
                padding: 'var(--endgame-padding)',
                overflow: 'hidden',
                transform,
            }}>
                <WinnerHeader winners={winners} wColor={wColor} onClose={onClose} handleProps={handleProps} handleStyle={handleStyle} />

                <div style={tabBarStyle}>
                    {TABS.map(t => (
                        <button key={t.key} type="button" onClick={() => setTab(t.key)} style={tabBtn(t.key === tab)}>
                            {t.label}
                        </button>
                    ))}
                </div>

                <div className="catan-endgame-content" style={{
                    '--player-column-width': PLAYER_COLUMN_WIDTH + 'px',
                    '--tab-data-columns': tab === 'economy' ? 8 : 6,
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
    const names = winners.map(player => player.name).join('、');
    return (
        <div
            style={{
                display: 'flex', alignItems: 'center', gap: 12,
                paddingBottom: 12, borderBottom: `2px solid ${HUD_PALETTE.rule}`,
            }}
        >
            <div {...handleProps} title="拖拽移动" style={{
                width: 40, height: 40, borderRadius: '50%',
                background: wColor.soft, border: `3px solid ${wColor.fill}`, color: wColor.ink,
                display: 'flex', alignItems: 'center', justifyContent: 'center',
                fontWeight: 800, fontSize: 16, flexShrink: 0,
                ...handleStyle,
            }}>{winners.length > 1 ? '🏆' : [...(names || '?')][0]}</div>
            <div style={{ minWidth: 0, flex: 1 }}>
                <div {...handleProps} id="catan-endgame-title" data-dialog-title tabIndex={-1} title="拖拽移动" style={{
                    fontSize: 11, letterSpacing: 0.8, textTransform: 'uppercase',
                    color: HUD_PALETTE.inkSoft, fontWeight: 700,
                    ...handleStyle,
                }}>游戏结束</div>
                <div style={{ display: 'flex', alignItems: 'baseline', gap: 6, minWidth: 0, fontSize: 20, fontWeight: 800, color: wColor.fill }}>
                    <EndGamePlayerName name={names} label={`获胜者：${names}`}
                        style={{ maxWidth: 'min(180px, 40vw)', flex: '0 1 auto' }} />
                    <span {...handleProps} title="拖拽移动" style={{ flexShrink: 0, ...handleStyle }}>{winners.length > 1 ? '共同获胜' : '获胜'}</span>
                </div>
            </div>
            {onClose && (
                <button type="button" onClick={onClose}
                    onPointerDown={(e) => e.stopPropagation()}
                    aria-label="Close" style={{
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
    const diceCounts = stats.diceCounts || {};
    const totalRolls = Object.values(diceCounts).reduce((a, b) => a + b, 0);
    const maxRollCount = Math.max(1, ...Object.values(diceCounts));
    return (
        <>
            <VpTable gameState={gameState} stats={stats} />
            <SectionHeader style={{ marginTop: 12 }}>
                <InlineGlyph token="dice" size={14} />分布 <Faint>(共 {totalRolls} 次)</Faint>
            </SectionHeader>
            <DiceHistogram diceCounts={diceCounts} max={maxRollCount} />
            <ProductionTable gameState={gameState} stats={stats} />
        </>
    );
}

function EconomyTab({ gameState, stats }) {
    return (
        <>
            <CountTable title="进账 · 卡牌来源" gameState={gameState} data={stats.income || {}}
                cols={[
                    ['dice', <GlyphLabel token="dice" title="骰子产出" />],
                    ['setup', '开局'],
                    ['yop', <DevGlyph type={DEV_CARDS.YEAR_OF_PLENTY} title="丰收卡" />],
                    ['mono', <Flow title="垄断掠取（获得）"><DevGlyph type={DEV_CARDS.MONOPOLY} /><FlowArrow gain /></Flow>],
                    ['steal', <Flow title="强盗偷取（获得）"><InlineGlyph token="robber" size={16} /><FlowArrow gain /></Flow>],
                    ['trade', <GlyphLabel token="trade" title="交易换入" />],
                ]}
                totalKey="total" />
            <CountTable title="出账 · 卡牌去向" gameState={gameState} data={stats.expense || {}}
                cols={[
                    ['road', <GlyphLabel token="road" color="red" title="道路" />],
                    ['settlement', <GlyphLabel token="settlement" title="村庄" />],
                    ['city', <GlyphLabel token="city" title="城市" />],
                    ['devCard', <DevBackGlyph title="购买发展卡" />],
                    ['discard', '弃牌'],
                    ['mono', <Flow title="被垄断夺走（失去）"><DevGlyph type={DEV_CARDS.MONOPOLY} /><FlowArrow gain={false} /></Flow>],
                    ['stolen', <Flow title="被强盗偷走（失去）"><InlineGlyph token="robber" size={16} /><FlowArrow gain={false} /></Flow>],
                ]}
                totalKey="total" />
            <CountTable title="交易" gameState={gameState} data={stats.trade || {}}
                cols={[['player', <GlyphLabel token="trade" title="交易（与玩家）" />], ['bank', <GlyphLabel token="bank" title="交易（与银行/港口）" />]]}
                computedTotal={row => (row.player || 0) + (row.bank || 0)} />
        </>
    );
}

function ConflictTab({ gameState, stats }) {
    return (
        <>
            <RobberTable gameState={gameState} robber={stats.robber || {}}
                largestArmyId={gameState.largestArmy?.holderId} />
            <CountTable title="发展卡" gameState={gameState} data={stats.dev || {}}
                cols={[
                    ['bought', <DevBackGlyph title="购买总数" />],
                    ['knight', <DevGlyph type={DEV_CARDS.KNIGHT} />],
                    ['road', <DevGlyph type={DEV_CARDS.ROAD_BUILDING} />],
                    ['yop', <DevGlyph type={DEV_CARDS.YEAR_OF_PLENTY} />],
                    ['mono', <DevGlyph type={DEV_CARDS.MONOPOLY} />],
                    ['vp', <DevGlyph type={DEV_CARDS.VP} />],
                ]}
                strongFirst />
        </>
    );
}

// ─── Generic count table ─────────────────────────────────────────────────
// cols: [key, label][]. Optional total via totalKey (read from row) or
// computedTotal(row). strongFirst bolds the first numeric column (e.g. 购买).

function CountTable({ title, gameState, data, cols, totalKey, computedTotal, strongFirst }) {
    const showTotal = !!totalKey || !!computedTotal;
    return (
        <TableScroller title={title}>
        <table style={tableStyle(cols.length + Number(showTotal))}>
            <thead>
                <tr>
                    <th style={{ ...thStyle, width: PLAYER_COLUMN_WIDTH }}>玩家</th>
                    {cols.map(([k, label]) => (
                        <th key={k} style={{ ...thStyle, textAlign: 'center' }}>{label}</th>
                    ))}
                    {showTotal && <th style={{ ...thStyle, textAlign: 'center' }}>合计</th>}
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
    return (
        <TableScroller title="强盗与军团">
        <table style={tableStyle(6)}>
            {/* Same player + 6-column grid as the 发展卡 table, so the two 冲突
                sections line up. 被挡产出 merges the last 3 columns (colSpan) for
                enough room to show the total + up to 5 resource glyphs. */}
            <colgroup>
                <col style={{ width: PLAYER_COLUMN_WIDTH }} />
                <col /><col /><col />
                <col /><col /><col />
            </colgroup>
            <thead>
                <tr>
                    <th style={thStyle}>玩家</th>
                    <th style={{ ...thStyle, textAlign: 'center' }}><DevGlyph type={DEV_CARDS.KNIGHT} title="出骑士" /></th>
                    <th style={{ ...thStyle, textAlign: 'center' }}><Flow title="从他人偷取（获得）"><InlineGlyph token="robber" size={16} /><FlowArrow gain /></Flow></th>
                    <th style={{ ...thStyle, textAlign: 'center' }}><Flow title="被他人偷走（失去）"><InlineGlyph token="robber" size={16} /><FlowArrow gain={false} /></Flow></th>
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
                            <td style={{ ...tdStyle, fontVariantNumeric: 'tabular-nums', textAlign: 'center', textDecoration: p.id === largestArmyId ? 'underline' : 'none' }}>
                                {b.knights || 0}
                            </td>
                            <td style={{ ...tdStyle, fontVariantNumeric: 'tabular-nums', textAlign: 'center' }}>{b.took || 0}</td>
                            <td style={{ ...tdStyle, fontVariantNumeric: 'tabular-nums', textAlign: 'center' }}>{b.lost || 0}</td>
                            <td colSpan={3} style={{ ...tdStyle, fontVariantNumeric: 'tabular-nums' }}>
                                <div style={{ display: 'grid', gridTemplateColumns: 'calc(var(--data-column-width) - 16px) minmax(0, 1fr)', columnGap: 8, alignItems: 'center' }}>
                                <span style={{ ...blockedCountStyle, fontWeight: 800 }}>{b.blockedTotal || 0}</span>
                                {(blockedRes.length > 0 || (b.blockedGold || 0) > 0) && (
                                    <span style={{ color: HUD_PALETTE.inkSoft, fontWeight: 500 }}>
                                        （{blockedRes.map((r, idx) => (
                                            <span key={r} style={{ display: 'inline-flex', alignItems: 'center', marginLeft: idx ? 4 : 0, verticalAlign: 'middle' }}>
                                                <InlineGlyph token={r.toLowerCase()} size={13} />{blk[r]}
                                            </span>
                                        ))}
                                        {(b.blockedGold || 0) > 0 && (
                                            <span style={{ display: 'inline-flex', alignItems: 'center', marginLeft: blockedRes.length ? 4 : 0, verticalAlign: 'middle' }}>
                                                金矿{b.blockedGold}
                                            </span>
                                        )}）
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

function KnightCardLabel({ title }) {
    return (
        <span title={title} style={{ display: 'inline-block', lineHeight: 0 }}>
            <KnightGlyph size={16} />
        </span>
    );
}

const DEV_CARD_LABEL = {
    [DEV_CARDS.KNIGHT]: '骑士',
    [DEV_CARDS.VP]: '胜利点',
    [DEV_CARDS.ROAD_BUILDING]: '修路',
    [DEV_CARDS.YEAR_OF_PLENTY]: '丰收',
    [DEV_CARDS.MONOPOLY]: '垄断',
};

// Illustrated dev-card mini-icon (the same face as the BottomDock) + tooltip.
function DevGlyph({ type, title }) {
    return (
        <span title={title || DEV_CARD_LABEL[type]}
            style={{ display: 'inline-block', width: 16, height: 21, verticalAlign: 'middle', lineHeight: 0 }}>
            <DevCardFace type={type} showLabel={false} />
        </span>
    );
}

// Generic dev-card back — for "bought a dev card" counts.
function DevBackGlyph({ title }) {
    return (
        <span title={title}
            style={{ display: 'inline-block', width: 16, height: 21, verticalAlign: 'middle', lineHeight: 0 }}>
            <DevCardBack />
        </span>
    );
}

// Direction marker for the gain/loss variants of the same icon (robber /
// monopoly): green ▲ = the player gained, red ▼ = the player lost.
function FlowArrow({ gain }) {
    return (
        <span style={{ fontSize: 9, fontWeight: 900, lineHeight: 1, marginLeft: 1, color: gain ? '#2c7a2c' : '#b8341d' }}>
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
    return (
        <span title="被强盗挡掉的产出"
            style={{ display: 'inline-flex', alignItems: 'center', lineHeight: 0 }}>
            <InlineGlyph token="robber" size={16} />
            <span style={{ fontSize: 11, fontWeight: 900, color: '#b8341d', marginLeft: 1, lineHeight: 1 }}>✕</span>
        </span>
    );
}

function PlayerPill({ player }) {
    const p = PLAYER_COLORS[player.color] || PLAYER_COLORS.red;
    return (
        <div style={{ display: 'flex', alignItems: 'center', gap: 6, width: '100%', minWidth: 0 }}>
            <div style={{
                width: 14, height: 14, flexShrink: 0, boxSizing: 'border-box', borderRadius: '50%',
                background: p.fill, border: `1.5px solid ${p.ink}`,
            }} />
            <EndGamePlayerName name={player.name} label={`玩家名称：${player.name}，可横向滚动`}
                style={{ maxWidth: PLAYER_NAME_WIDTH, flex: '1 1 auto', fontWeight: 700, color: HUD_PALETTE.ink }} />
        </div>
    );
}

function VpTable({ gameState, stats }) {
    const cols = [
        { key: 'settlements', label: <GlyphLabel token="settlement" title="村庄" /> },
        { key: 'cities', label: <GlyphLabel token="city" title="城市" /> },
        { key: 'longestRoad', label: <GlyphLabel token="road" color="red" title="最长路" /> },
        { key: 'largestArmy', label: <KnightCardLabel title="最大军团" /> },
        { key: 'devCardVp', label: <GlyphLabel token="vp" title="发展卡 VP" /> },
        { key: 'total', label: '总计', strong: true },
    ];
    return (
        <TableScroller title="分数构成">
        <table style={tableStyle(cols.length)}>
            <thead>
                <tr>
                    <th style={{ ...thStyle, width: PLAYER_COLUMN_WIDTH }}>玩家</th>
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
    const values = [];
    for (let n = 2; n <= 12; n++) values.push(n);
    return (
        <div className="catan-endgame-dice-histogram" style={{ display: 'flex', alignItems: 'flex-end', gap: 6, marginTop: 6 }}>
            {values.map(n => {
                const count = diceCounts[n] || 0;
                const height = max > 0 ? Math.max(2, (count / max) * 64) : 2;
                const isCommon = n === 6 || n === 8;
                return (
                    <div key={n} style={{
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
    return (
        <TableScroller title="资源产出统计">
        <table style={tableStyle(RES_LIST.length + 1)}>
            <thead>
                <tr>
                    <th style={{ ...thStyle, width: PLAYER_COLUMN_WIDTH }}>玩家</th>
                    {RES_LIST.map(r => (
                        <th key={r} style={{ ...thStyle, textAlign: 'center' }}>
                            <ResHeaderCell resource={r} />
                        </th>
                    ))}
                    <th style={{ ...thStyle, textAlign: 'center' }}>总计</th>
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
    const c = RES_COLORS[resource];
    return (
        <div title={RES_LABEL_CH[resource]} style={{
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
