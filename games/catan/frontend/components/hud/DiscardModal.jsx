// ─────────────────────────────────────────────────────────────────────────
// Catan · DiscardModal — robber penalty: when a 7 is rolled, each player
// with >7 cards must discard floor(hand/2). Renders only when YOU are in
// the pending-discard list.
// ─────────────────────────────────────────────────────────────────────────

import React, { useEffect, useState } from 'react';
import { HUD_PALETTE, PLAYER_COLORS } from '../theme.js';
import { RES_LIST, RES_COLORS, ResGlyph, RES_LABEL_CH } from '../resources.jsx';
import { ACTIONS } from '../../../shared/constants.js';
import { totalResources } from './playerHelpers.js';
import { overlay, modalBox, primaryBtn, miniBtn } from './modalStyles.js';
import { useDraggable } from './useDraggable.js';

export default function DiscardModal({ gameState, currentPlayerId, sendAction, onClose }) {
    // Engine stores pendingDiscards as { playerId: requiredCount } (or absent).
    const pending = gameState?.pendingDiscards;
    const mustDiscard = pending?.[currentPlayerId];
    const you = gameState?.players?.find(p => p.id === currentPlayerId);

    // Hooks must run before any early return (Rules of Hooks).
    const [picks, setPicks] = useState(() => Object.fromEntries(RES_LIST.map(r => [r, 0])));
    const { transform, handleProps, handleStyle } = useDraggable();
    // Reset the selection every time the panel (re)opens — i.e. when a new
    // discard requirement appears — so a previous discard's combination is never
    // carried over into a later robber event (the old hand counts are gone).
    const isActive = typeof mustDiscard === 'number';
    useEffect(() => {
        if (isActive) setPicks(Object.fromEntries(RES_LIST.map(r => [r, 0])));
    }, [isActive, you?.id]);

    if (typeof mustDiscard !== 'number') return null;
    if (!you) return null;

    const handSize = totalResources(you);
    const picked = Object.values(picks).reduce((a, b) => a + b, 0);
    const remaining = mustDiscard - picked;

    const inc = (r) => {
        if (picked >= mustDiscard) return;
        if (picks[r] >= (you.resources?.[r] || 0)) return;
        setPicks(p => ({ ...p, [r]: p[r] + 1 }));
    };
    const dec = (r) => {
        if (picks[r] <= 0) return;
        setPicks(p => ({ ...p, [r]: p[r] - 1 }));
    };
    const submit = () => {
        if (remaining !== 0) return;
        sendAction(ACTIONS.DISCARD_CARDS, { discards: picks });
    };

    const pColor = PLAYER_COLORS[you.color] || PLAYER_COLORS.red;

    return (
        <div style={overlay}>
            <div style={{ ...modalBox(you.color), transform }}>
                <div style={{ display: 'flex', alignItems: 'flex-start', gap: 10, marginBottom: 6 }}>
                    <div {...handleProps} title="拖拽移动"
                        style={{ display: 'flex', alignItems: 'center', gap: 10, flex: 1, minWidth: 0, ...handleStyle }}>
                        <div style={{
                            width: 36, height: 36, borderRadius: '50%',
                            background: pColor.soft,
                            border: `2.5px solid ${pColor.fill}`,
                            color: pColor.ink,
                            display: 'flex', alignItems: 'center', justifyContent: 'center',
                            fontWeight: 800, fontSize: 14,
                        }}>{[...(you.name || '?')][0]}</div>
                        <div>
                            <div style={{ fontSize: 16, fontWeight: 700 }}>
                                {you.name} · 强盗惩罚
                            </div>
                            <div style={{ fontSize: 12, color: HUD_PALETTE.inkSoft }}>
                                手牌 {handSize} 张，需弃掉 <strong>{mustDiscard}</strong> 张。
                            </div>
                        </div>
                    </div>
                    {onClose && (
                        <button type="button" onClick={onClose} title="暂时关闭（可从顶部红色徽章重开）" style={{
                            padding: 0, width: 28, height: 28,
                            background: 'transparent', color: HUD_PALETTE.inkSoft,
                            border: 'none', borderRadius: 6,
                            fontSize: 18, fontWeight: 600, cursor: 'pointer',
                            fontFamily: 'inherit', flexShrink: 0,
                        }}>×</button>
                    )}
                </div>

                <div style={{
                    margin: '14px 0 10px',
                    padding: '8px 10px',
                    background: remaining === 0 ? 'oklch(0.88 0.13 130)' : HUD_PALETTE.cream,
                    border: `1.5px solid ${HUD_PALETTE.rule}`,
                    borderRadius: 8,
                    fontSize: 12, fontWeight: 600, textAlign: 'center',
                    transition: 'background 0.2s',
                }}>
                    {remaining > 0
                        ? <>还需选 <strong style={{ color: HUD_PALETTE.ink }}>{remaining}</strong> 张</>
                        : <>已选齐 — 点确认弃牌</>}
                </div>

                <div style={{ display: 'grid', gridTemplateColumns: 'repeat(5, 1fr)', gap: 8 }}>
                    {RES_LIST.map(r => {
                        const have = you.resources?.[r] || 0;
                        const sel = picks[r];
                        return (
                            <div key={r} style={{
                                background: HUD_PALETTE.cream,
                                border: `1.5px solid ${HUD_PALETTE.rule}`,
                                borderRadius: 10,
                                padding: 8,
                                display: 'flex', flexDirection: 'column', alignItems: 'center', gap: 4,
                                opacity: have === 0 ? 0.4 : 1,
                            }}>
                                <svg viewBox="-10 -10 20 20" width="32" height="32">
                                    <ResGlyph resource={r} color={RES_COLORS[r]} size={1.4} />
                                </svg>
                                <div style={{ fontSize: 9, color: HUD_PALETTE.inkSoft }}>
                                    {RES_LABEL_CH[r]}
                                </div>
                                <div style={{ fontSize: 10, fontWeight: 600, color: HUD_PALETTE.inkSoft }}>
                                    {sel}/{have}
                                </div>
                                <div style={{ display: 'flex', gap: 4 }}>
                                    <button type="button" onClick={() => dec(r)} disabled={sel === 0} style={miniBtn()}>−</button>
                                    <button type="button" onClick={() => inc(r)} disabled={sel >= have || picked >= mustDiscard} style={miniBtn()}>+</button>
                                </div>
                            </div>
                        );
                    })}
                </div>

                <div style={{ marginTop: 16, textAlign: 'right' }}>
                    <button type="button" onClick={submit} disabled={remaining !== 0} style={primaryBtn(remaining === 0)}>
                        弃牌
                    </button>
                </div>
            </div>
        </div>
    );
}
