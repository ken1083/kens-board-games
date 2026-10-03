// ─────────────────────────────────────────────────────────────────────────
// Catan · DiscardModal — robber penalty: when a 7 is rolled, each player
// with >7 cards must discard floor(hand/2). Renders only when YOU are in
// the pending-discard list.
// ─────────────────────────────────────────────────────────────────────────

import React, { useEffect, useState } from 'react';
import { HUD_PALETTE, PLAYER_COLORS } from '../theme.js';
import { RES_LIST } from '../resources.jsx';
import { ACTIONS } from '../../../shared/constants.js';
import { totalResources } from './playerHelpers.js';
import { modalBox, primaryBtn } from './modalStyles.js';
import CatanModal, { PanelError } from './CatanModal.jsx';
import { ResourceTrayBlock } from './TradeModal.jsx';
import { useDraggable } from './useDraggable.js';

export default function DiscardModal({ gameState, currentPlayerId, sendAction, onClose, busy = false, error, onClearError }) {
    // Engine stores pendingDiscards as { playerId: requiredCount } (or absent).
    const pending = gameState?.pendingDiscards;
    const mustDiscard = pending?.[currentPlayerId];
    const you = gameState?.players?.find(p => p.id === currentPlayerId);

    // Hooks must run before any early return (Rules of Hooks).
    const [picks, setPicks] = useState(() => Object.fromEntries(RES_LIST.map(r => [r, 0])));
    const { boxRef, transform, handleProps, handleStyle } = useDraggable();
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
        <CatanModal title="强盗惩罚" onClose={onClose} busy={busy} error={error} onClearError={onClearError} returnFocusSelector=".catan-end-turn">
            <div ref={boxRef} className="catan-discard-modal" style={{ ...modalBox(you.color), width: 440, padding: 12, transform }}>
                <div style={{ display: 'flex', alignItems: 'flex-start', gap: 10, marginBottom: 6 }}>
                    <div {...handleProps} title="拖拽移动"
                        style={{ display: 'flex', alignItems: 'center', gap: 10, flex: 1, minWidth: 0, ...handleStyle }}>
                        <div style={{
                            width: 36, height: 36, flexShrink: 0, borderRadius: '50%',
                            background: pColor.soft,
                            border: `2.5px solid ${pColor.fill}`,
                            color: pColor.ink,
                            display: 'flex', alignItems: 'center', justifyContent: 'center',
                            fontWeight: 800, fontSize: 14,
                        }}>{[...(you.name || '?')][0]}</div>
                        <div style={{ minWidth: 0 }}>
                            <div data-dialog-title tabIndex={-1} style={{ fontSize: 16, fontWeight: 700 }}>
                                强盗惩罚
                            </div>
                            <div style={{ fontSize: 12, color: HUD_PALETTE.inkSoft }}>
                                手牌 {handSize} 张，需弃掉 <strong>{mustDiscard}</strong> 张。
                            </div>
                        </div>
                    </div>
                    {onClose && (
                        <button type="button" onClick={onClose} disabled={busy} aria-label="暂时关闭弃牌面板" title="暂时关闭（可从回合区的弃牌按钮重开）" style={{
                            padding: 0, width: 44, height: 44,
                            background: 'transparent', color: HUD_PALETTE.inkSoft,
                            border: 'none', borderRadius: 6,
                            fontSize: 18, fontWeight: 600, cursor: 'pointer',
                            fontFamily: 'inherit', flexShrink: 0,
                        }}>×</button>
                    )}
                </div>

                <PanelError error={error} />
                <fieldset disabled={busy} style={{ border: 0, margin: 0, padding: 0, minWidth: 0 }}>
                <ResourceTrayBlock title="选择弃牌" values={picks} maxes={you.resources}
                    onAdd={inc} onRemove={dec} disableAdd={remaining === 0} />
                <div style={{ marginTop: 8, display: 'flex', alignItems: 'center', justifyContent: 'space-between', gap: 8 }}>
                    <span role="status" style={{ fontSize: 12, color: HUD_PALETTE.inkSoft }}>
                        {busy ? '等待服务器确认…' : remaining > 0 ? `还需选 ${remaining} 张` : `已选齐 ${picked} 张`}
                    </span>
                    <button type="button" onClick={submit} disabled={remaining !== 0} style={{ ...primaryBtn(remaining === 0), minHeight: 44, flexShrink: 0 }}>
                        弃牌
                    </button>
                </div>
                </fieldset>
            </div>
        </CatanModal>
    );
}
