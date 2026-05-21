// ─────────────────────────────────────────────────────────────────────────
// Catan · StealPicker — after robber moves, the active player chooses
// which adjacent opponent to swipe a random card from.
// ─────────────────────────────────────────────────────────────────────────

import React from 'react';
import { HUD_PALETTE, PLAYER_COLORS } from '../theme.js';
import { ACTIONS } from '../../../shared/constants.js';
import { totalResources } from './playerHelpers.js';
import { overlay, modalBox, secondaryBtn } from './modalStyles.js';

export default function StealPicker({ gameState, currentPlayerId, sendAction }) {
    const steal = gameState?.robberSteal;
    if (!steal || steal.thief !== currentPlayerId) return null;

    const victims = steal.candidates || [];
    if (victims.length === 0) return null;

    return (
        <div style={overlay}>
            <div style={modalBox('red')}>
                <div style={{ fontSize: 16, fontWeight: 700, marginBottom: 6 }}>偷牌</div>
                <div style={{ fontSize: 12, color: HUD_PALETTE.inkSoft, marginBottom: 14 }}>
                    强盗已就位 — 选一名相邻对手偷取一张随机手牌。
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
                                onClick={() => sendAction(ACTIONS.STEAL_RESOURCE, { from: victimId })}
                                disabled={cards === 0}
                                style={{
                                    display: 'flex', flexDirection: 'column', alignItems: 'center', gap: 4,
                                    padding: '10px 16px',
                                    background: HUD_PALETTE.cream,
                                    border: `2px solid ${p.fill}`,
                                    borderRadius: 12,
                                    cursor: cards === 0 ? 'not-allowed' : 'pointer',
                                    opacity: cards === 0 ? 0.5 : 1,
                                    fontFamily: 'inherit',
                                }}
                            >
                                <div style={{
                                    width: 36, height: 36, borderRadius: '50%',
                                    background: p.soft, color: p.ink,
                                    border: `2.5px solid ${p.fill}`,
                                    display: 'flex', alignItems: 'center', justifyContent: 'center',
                                    fontWeight: 800, fontSize: 14,
                                }}>{(pl.name || '?')[0]}</div>
                                <div style={{ fontSize: 12, fontWeight: 700 }}>{pl.name}</div>
                                <div style={{ fontSize: 10, color: HUD_PALETTE.inkSoft }}>{cards} 张牌</div>
                            </button>
                        );
                    })}
                </div>
                <div style={{ marginTop: 16, textAlign: 'right' }}>
                    <button type="button" onClick={() => sendAction(ACTIONS.STEAL_RESOURCE, { from: null })} style={secondaryBtn()}>
                        跳过
                    </button>
                </div>
            </div>
        </div>
    );
}
