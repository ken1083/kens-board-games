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

import React, { useRef, useState } from 'react';
import { HUD_PALETTE, PLAYER_COLORS } from '../theme.js';
import { RES_LIST, RES_COLORS, ResGlyph, RES_LABEL_CH } from '../resources.jsx';
import { PHASES, DEV_CARDS } from '../../../shared/constants.js';
import { overlay, modalBox } from './modalStyles.js';
import { InlineGlyph } from '@/components/game/InlineGlyph.jsx';
import { DevCardFace, DevCardBack } from '../DevCard.jsx';

const TABS = [
    { key: 'overview', label: '总览' },
    { key: 'economy', label: '经济' },
    { key: 'conflict', label: '冲突' },
];

export default function EndGameStats({ gameState, onClose }) {
    const [tab, setTab] = useState('overview');
    const [drag, setDrag] = useState({ x: 0, y: 0 });
    const dragRef = useRef(null);
    if (gameState?.phase !== PHASES.END_GAME) return null;
    const stats = gameState.endGameStats;
    if (!stats) return null;

    const winner = gameState.players.find(p => p.id === gameState.winnerId);
    const wColor = winner ? PLAYER_COLORS[winner.color] : PLAYER_COLORS.red;

    // Drag the panel by its header. Pointer capture keeps move/up events flowing
    // even when the cursor outruns the header; the offset is applied via transform
    // so the modal's flex-centred position stays the drag origin.
    const dragHandlers = {
        onPointerDown: (e) => {
            if (e.button !== 0) return;
            dragRef.current = { sx: e.clientX, sy: e.clientY, bx: drag.x, by: drag.y };
            e.currentTarget.setPointerCapture(e.pointerId);
        },
        onPointerMove: (e) => {
            const d = dragRef.current;
            if (!d) return;
            setDrag({ x: d.bx + e.clientX - d.sx, y: d.by + e.clientY - d.sy });
        },
        onPointerUp: (e) => {
            dragRef.current = null;
            try { e.currentTarget.releasePointerCapture(e.pointerId); } catch { /* noop */ }
        },
    };

    return (
        <div style={overlay}>
            <div style={{
                ...modalBox(winner?.color),
                minWidth: 560, maxWidth: 760, maxHeight: '88vh',
                display: 'flex', flexDirection: 'column',
                transform: `translate(${drag.x}px, ${drag.y}px)`,
            }}>
                <WinnerHeader winner={winner} wColor={wColor} onClose={onClose} dragHandlers={dragHandlers} />

                <div style={tabBarStyle}>
                    {TABS.map(t => (
                        <button key={t.key} type="button" onClick={() => setTab(t.key)} style={tabBtn(t.key === tab)}>
                            {t.label}
                        </button>
                    ))}
                </div>

                <div style={{ overflowY: 'auto', paddingTop: 12, paddingBottom: 12 }}>
                    {tab === 'overview' && <OverviewTab gameState={gameState} stats={stats} />}
                    {tab === 'economy' && <EconomyTab gameState={gameState} stats={stats} />}
                    {tab === 'conflict' && <ConflictTab gameState={gameState} stats={stats} />}
                </div>
            </div>
        </div>
    );
}

// ─── Header + tabs ───────────────────────────────────────────────────────

function WinnerHeader({ winner, wColor, onClose, dragHandlers }) {
    return (
        <div
            {...dragHandlers}
            title="拖拽移动"
            style={{
                display: 'flex', alignItems: 'center', gap: 12,
                paddingBottom: 12, borderBottom: `2px solid ${HUD_PALETTE.rule}`,
                cursor: 'move', touchAction: 'none', userSelect: 'none',
            }}
        >
            <div style={{
                width: 40, height: 40, borderRadius: '50%',
                background: wColor.soft, border: `3px solid ${wColor.fill}`, color: wColor.ink,
                display: 'flex', alignItems: 'center', justifyContent: 'center',
                fontWeight: 800, fontSize: 16, flexShrink: 0,
            }}>{(winner?.name || '?')[0]}</div>
            <div>
                <div style={{
                    fontSize: 11, letterSpacing: 0.8, textTransform: 'uppercase',
                    color: HUD_PALETTE.inkSoft, fontWeight: 700,
                }}>游戏结束</div>
                <div style={{ fontSize: 20, fontWeight: 800, color: wColor.fill }}>
                    {winner?.name} 获胜
                </div>
            </div>
            {onClose && (
                <button type="button" onClick={onClose}
                    onPointerDown={(e) => e.stopPropagation()}
                    aria-label="Close" style={{
                        marginLeft: 'auto', background: 'transparent', border: 'none',
                        fontSize: 22, color: HUD_PALETTE.inkSoft, cursor: 'pointer',
                        lineHeight: 1, padding: 4,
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
            <SectionHeader>分数构成</SectionHeader>
            <VpTable gameState={gameState} stats={stats} />
            <SectionHeader style={{ marginTop: 12 }}>
                <InlineGlyph token="dice" size={14} />分布 <Faint>(共 {totalRolls} 次)</Faint>
            </SectionHeader>
            <DiceHistogram diceCounts={diceCounts} max={maxRollCount} />
            <SectionHeader style={{ marginTop: 12 }}>资源产出统计</SectionHeader>
            <ProductionTable gameState={gameState} stats={stats} />
        </>
    );
}

function EconomyTab({ gameState, stats }) {
    return (
        <>
            <SectionHeader>进账 · 卡牌来源</SectionHeader>
            <CountTable gameState={gameState} data={stats.income || {}}
                cols={[
                    ['dice', <GlyphLabel token="dice" title="骰子产出" />],
                    ['setup', '开局'],
                    ['yop', <DevGlyph type={DEV_CARDS.YEAR_OF_PLENTY} title="丰收卡" />],
                    ['mono', <Flow title="垄断掠取（获得）"><DevGlyph type={DEV_CARDS.MONOPOLY} /><FlowArrow gain /></Flow>],
                    ['steal', <Flow title="强盗偷取（获得）"><InlineGlyph token="robber" size={16} /><FlowArrow gain /></Flow>],
                    ['trade', <GlyphLabel token="trade" title="交易换入" />],
                ]}
                totalKey="total" rightAlignTo={8} />
            <SectionHeader style={{ marginTop: 12 }}>出账 · 卡牌去向</SectionHeader>
            <CountTable gameState={gameState} data={stats.expense || {}}
                cols={[
                    ['road', <GlyphLabel token="road" title="道路" />],
                    ['settlement', <GlyphLabel token="settlement" title="村庄" />],
                    ['city', <GlyphLabel token="city" title="城市" />],
                    ['devCard', <DevBackGlyph title="购买发展卡" />],
                    ['discard', '弃牌'],
                    ['mono', <Flow title="被垄断夺走（失去）"><DevGlyph type={DEV_CARDS.MONOPOLY} /><FlowArrow gain={false} /></Flow>],
                    ['stolen', <Flow title="被强盗偷走（失去）"><InlineGlyph token="robber" size={16} /><FlowArrow gain={false} /></Flow>],
                ]}
                totalKey="total" rightAlignTo={8} />
            <SectionHeader style={{ marginTop: 12 }}>交易</SectionHeader>
            <CountTable gameState={gameState} data={stats.trade || {}}
                cols={[['player', <GlyphLabel token="trade" title="交易（与玩家）" />], ['bank', <GlyphLabel token="bank" title="交易（与银行/港口）" />]]}
                computedTotal={row => (row.player || 0) + (row.bank || 0)} rightAlignTo={8} />
        </>
    );
}

function ConflictTab({ gameState, stats }) {
    return (
        <>
            <SectionHeader>强盗与军团</SectionHeader>
            <RobberTable gameState={gameState} robber={stats.robber || {}}
                largestArmyId={gameState.largestArmy?.holderId} />
            <SectionHeader style={{ marginTop: 12 }}>发展卡</SectionHeader>
            <CountTable gameState={gameState} data={stats.dev || {}}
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

function CountTable({ gameState, data, cols, totalKey, computedTotal, strongFirst, rightAlignTo }) {
    const showTotal = !!totalKey || !!computedTotal;
    const dataCount = cols.length + (showTotal ? 1 : 0);
    // Player column is a fixed share; the remaining columns split the rest
    // evenly (table-layout: fixed). The 经济 tab passes rightAlignTo (= the
    // widest section's data-column count) so shorter sections get empty leading
    // slots — their data right-aligns onto one shared grid. 发展卡 omits it, so
    // its columns simply distribute evenly with no gap.
    const emptyLead = rightAlignTo ? Math.max(0, rightAlignTo - dataCount) : 0;
    const empties = Array.from({ length: emptyLead });
    return (
        <table style={{ ...tableStyle, tableLayout: 'fixed' }}>
            <thead>
                <tr>
                    <th style={{ ...thStyle, width: '24%' }}>玩家</th>
                    {empties.map((_, i) => <th key={`eh${i}`} style={thStyle} aria-hidden="true" />)}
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
                            {empties.map((_, i) => <td key={`ed${i}`} style={tdStyle} />)}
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
    );
}

function RobberTable({ gameState, robber, largestArmyId }) {
    return (
        <table style={{ ...tableStyle, tableLayout: 'fixed' }}>
            {/* Same player + 6-column grid as the 发展卡 table, so the two 冲突
                sections line up. 被挡产出 merges the last 3 columns (colSpan) for
                enough room to show the total + up to 5 resource glyphs. */}
            <colgroup>
                <col style={{ width: '24%' }} />
                <col /><col /><col />
                <col /><col /><col />
            </colgroup>
            <thead>
                <tr>
                    <th style={thStyle}>玩家</th>
                    <th style={thStyle}><DevGlyph type={DEV_CARDS.KNIGHT} title="出骑士" /></th>
                    <th style={thStyle}><Flow title="从他人偷取（获得）"><InlineGlyph token="robber" size={16} /><FlowArrow gain /></Flow></th>
                    <th style={thStyle}><Flow title="被他人偷走（失去）"><InlineGlyph token="robber" size={16} /><FlowArrow gain={false} /></Flow></th>
                    <th colSpan={3} style={thStyle}><BlockedGlyph /></th>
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
                            <td style={{ ...tdStyle, fontVariantNumeric: 'tabular-nums' }}>
                                {b.knights || 0}
                                {largestArmyId === p.id && (
                                    <span style={{ ...chipStyle, lineHeight: 0 }} title="最大军团">
                                        <InlineGlyph token="knight" size={12} />
                                    </span>
                                )}
                            </td>
                            <td style={{ ...tdStyle, fontVariantNumeric: 'tabular-nums' }}>{b.took || 0}</td>
                            <td style={{ ...tdStyle, fontVariantNumeric: 'tabular-nums' }}>{b.lost || 0}</td>
                            <td colSpan={3} style={{ ...tdStyle, fontVariantNumeric: 'tabular-nums' }}>
                                <span style={{ fontWeight: 800 }}>{b.blockedTotal || 0}</span>
                                {blockedRes.length > 0 && (
                                    <span style={{ color: HUD_PALETTE.inkSoft, fontWeight: 500, marginLeft: 3 }}>
                                        （{blockedRes.map((r, idx) => (
                                            <span key={r} style={{ display: 'inline-flex', alignItems: 'center', marginLeft: idx ? 4 : 0, verticalAlign: 'middle' }}>
                                                <InlineGlyph token={r.toLowerCase()} size={13} />{blk[r]}
                                            </span>
                                        ))}）
                                    </span>
                                )}
                            </td>
                        </tr>
                    );
                })}
            </tbody>
        </table>
    );
}

// ─── Overview sub-components (unchanged behaviour) ─────────────────────────

function SectionHeader({ children, style }) {
    return (
        <div style={{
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
function GlyphLabel({ token, title, size = 16 }) {
    return (
        <span title={title} style={{ display: 'inline-block', lineHeight: 0 }}>
            <InlineGlyph token={token} size={size} />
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
        <div style={{ display: 'inline-flex', alignItems: 'center', gap: 6 }}>
            <div style={{
                width: 14, height: 14, borderRadius: '50%',
                background: p.fill, border: `1.5px solid ${p.ink}`,
            }} />
            <span style={{ fontWeight: 700, color: HUD_PALETTE.ink }}>{player.name}</span>
        </div>
    );
}

function VpTable({ gameState, stats }) {
    const cols = [
        { key: 'settlements', label: <GlyphLabel token="settlement" title="村庄" /> },
        { key: 'cities', label: <GlyphLabel token="city" title="城市" /> },
        { key: 'longestRoad', label: <GlyphLabel token="road" title="最长路" /> },
        { key: 'largestArmy', label: <GlyphLabel token="knight" title="最大军团" /> },
        { key: 'devCardVp', label: <GlyphLabel token="vp" title="发展卡 VP" /> },
        { key: 'total', label: '总计', strong: true },
    ];
    return (
        <table style={tableStyle}>
            <thead>
                <tr>
                    <th style={thStyle}>玩家</th>
                    {cols.map(c => (
                        <th key={c.key} style={{ ...thStyle, textAlign: 'center' }}>{c.label}</th>
                    ))}
                </tr>
            </thead>
            <tbody>
                {gameState.players.map(p => {
                    const b = stats.vpBreakdown[p.id] || {};
                    const isWinner = p.id === gameState.winnerId;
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
    );
}

function DiceHistogram({ diceCounts, max }) {
    const values = [];
    for (let n = 2; n <= 12; n++) values.push(n);
    return (
        <div style={{ display: 'flex', alignItems: 'flex-end', gap: 6, marginTop: 6 }}>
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
        <table style={tableStyle}>
            <thead>
                <tr>
                    <th style={thStyle}>玩家</th>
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
            <svg viewBox="-7 -7 14 14" width="16" height="16">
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
        padding: '8px 16px', fontSize: 13, fontWeight: 700,
        color: active ? HUD_PALETTE.ink : HUD_PALETTE.inkSoft,
        borderBottom: active ? `2px solid ${HUD_PALETTE.accent}` : '2px solid transparent',
        marginBottom: -2,
    };
}

const tableStyle = { width: '100%', borderCollapse: 'collapse', fontSize: 13, color: HUD_PALETTE.ink };
const thStyle = {
    padding: '4px 8px', fontSize: 10, fontWeight: 700, letterSpacing: 0.5, textTransform: 'uppercase',
    color: HUD_PALETTE.inkSoft, borderBottom: `1px solid ${HUD_PALETTE.rule}`, textAlign: 'left',
};
const tdStyle = { padding: '6px 8px', borderBottom: `1px solid ${HUD_PALETTE.paperDeep}` };
const numTd = { ...tdStyle, textAlign: 'center', fontVariantNumeric: 'tabular-nums' };
const winnerRowStyle = { background: 'rgba(255, 220, 130, 0.18)' };
const chipStyle = {
    display: 'inline-block', marginLeft: 6, padding: '1px 6px', borderRadius: 5,
    background: HUD_PALETTE.cream, border: `1px solid ${HUD_PALETTE.rule}`,
    fontSize: 10, fontWeight: 700,
};
