// ─────────────────────────────────────────────────────────────────────────
// Catan · StealPicker — after robber moves, the active player chooses
// which adjacent opponent to swipe a random card from.
// ─────────────────────────────────────────────────────────────────────────

import React from 'react';
import { HUD_PALETTE, PLAYER_COLORS } from '../theme.js';
import { ACTIONS, PHASES } from '../../../shared/constants.js';
import { totalResources } from './playerHelpers.js';
import { overlay, modalBox } from './modalStyles.js';
import { useDraggable } from './useDraggable.js';

export default function StealPicker({ gameState, currentPlayerId, sendAction, onClose }) {
    const { transform, handleProps, handleStyle } = useDraggable();
    // Engine stores candidates in pendingSteal during MOVE_ROBBER phase.
    // Only the current player (the robber) should see this modal.
    const steal = gameState?.pendingSteal;
    if (!steal) return null;

    const current = gameState.players?.[gameState.currentPlayerIndex];
    if (!current || current.id !== currentPlayerId) return null;

    const victims = steal.candidates || [];
    if (victims.length === 0) return null;

    return (
        <div style={overlay}>
            <div style={{ ...modalBox('red'), transform }}>
                <div style={{ display: 'flex', alignItems: 'flex-start', gap: 10, marginBottom: 14 }}>
                    <div {...handleProps} title="拖拽移动"
                        style={{ flex: 1, minWidth: 0, ...handleStyle }}>
                        <div style={{ fontSize: 16, fontWeight: 700, marginBottom: 6 }}>偷牌</div>
                        <div style={{ fontSize: 12, color: HUD_PALETTE.inkSoft }}>
                            强盗已就位 — 选一名相邻对手偷取一张随机手牌。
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
                <div style={{ display: 'flex', gap: 10, flexWrap: 'wrap' }}>
                    {victims.map(victimId => {
                        const pl = gameState.players.find(p => p.id === victimId);
                        if (!pl) return null;
                        const p = PLAYER_COLORS[pl.color] || PLAYER_COLORS.red;
                        const cards = totalResources(pl);
                        return (
                            <button
                                key={victimId}
                                type="button"
                                onClick={() => sendAction(ACTIONS.STEAL_FROM, { targetId: victimId })}
                                style={{
                                    display: 'flex', flexDirection: 'column', alignItems: 'center', gap: 4,
                                    padding: '10px 16px',
                                    background: HUD_PALETTE.cream,
                                    border: `2px solid ${p.fill}`,
                                    borderRadius: 12,
                                    cursor: 'pointer',
                                    fontFamily: 'inherit',
                                }}
                            >
                                <div style={{
                                    width: 36, height: 36, borderRadius: '50%',
                                    background: p.soft, color: p.ink,
                                    border: `2.5px solid ${p.fill}`,
                                    display: 'flex', alignItems: 'center', justifyContent: 'center',
                                    fontWeight: 800, fontSize: 14,
                                }}>{[...(pl.name || '?')][0]}</div>
                                <div style={{ fontSize: 12, fontWeight: 700 }}>{pl.name}</div>
                                <div style={{ fontSize: 10, color: HUD_PALETTE.inkSoft }}>{cards} 张牌</div>
                            </button>
                        );
                    })}
                </div>
            </div>
        </div>
    );
}
