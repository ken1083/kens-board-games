// ─────────────────────────────────────────────────────────────────────────
// Catan · StealPicker — after robber moves, the active player chooses
// which adjacent opponent to swipe a random card from.
// ─────────────────────────────────────────────────────────────────────────

import React from 'react';
import { useCopy } from '@/i18n/useCopy.js';
import { HUD_PALETTE, PLAYER_COLORS } from '../theme.js';
import { ACTIONS } from '../../../shared/constants.js';
import { totalResources } from './playerHelpers.js';
import { modalBox } from './modalStyles.js';
import CatanModal, { PanelError } from './CatanModal.jsx';
import { useDraggable } from '@hooks/useDraggable.js';

export default function StealPicker({ gameState, currentPlayerId, sendAction, onClose, busy = false, error, onClearError }) {
    const t = useCopy('catan');
    const { boxRef, transform, handleProps, handleStyle } = useDraggable();
    // Engine stores candidates in pendingSteal during MOVE_ROBBER phase.
    // Only the current player (the robber) should see this modal.
    const steal = gameState?.pendingSteal;
    if (!steal) return null;

    const current = gameState.players?.[gameState.currentPlayerIndex];
    if (!current || current.id !== currentPlayerId) return null;

    const victims = steal.candidates || [];
    if (victims.length === 0) return null;

    return (
        <CatanModal title={t('steal.title')} onClose={onClose} busy={busy} error={error} onClearError={onClearError} returnFocusSelector=".catan-end-turn" className="catan-action-overlay">
            <div ref={boxRef} className="catan-steal-modal" style={{
                ...modalBox('red'), padding: 12, width: 440, overflowX: 'hidden', transform,
            }}>
                <div style={{ display: 'flex', alignItems: 'center', gap: 8, marginBottom: 8 }}>
                    <div {...handleProps} title={t('common:roomPanel.drag')}
                        style={{ flex: 1, minWidth: 0, ...handleStyle }}>
                        <div data-dialog-title tabIndex={-1} style={{ fontSize: 16, fontWeight: 700 }}>{t('steal.title')}</div>
                        <div role="status" style={{ fontSize: 12, color: HUD_PALETTE.inkSoft }}>
                            {busy ? t('panel.waitingServer') : t('steal.hint')}
                        </div>
                    </div>
                    {onClose && (
                        <button className="catan-steal-close" type="button" onClick={onClose} disabled={busy} aria-label={t('steal.close')} title={t('steal.closeTitle')} style={{
                            padding: 0, width: 44, height: 44,
                            background: 'transparent', color: HUD_PALETTE.inkSoft,
                            border: 'none', borderRadius: 6,
                            fontSize: 18, fontWeight: 600, cursor: 'pointer',
                            fontFamily: 'inherit', flexShrink: 0,
                        }}>×</button>
                    )}
                </div>
                <PanelError error={error} />
                <div role="group" aria-label={t('steal.targets')} style={{ display: 'grid', gridTemplateColumns: 'minmax(0, 1fr)', gap: 6 }}>
                    {victims.map(victimId => {
                        const pl = gameState.players.find(p => p.id === victimId);
                        if (!pl) return null;
                        const p = PLAYER_COLORS[pl.color] || PLAYER_COLORS.red;
                        const cards = totalResources(pl);
                        return (
                            <button
                                key={victimId}
                                className="catan-steal-target"
                                type="button"
                                disabled={busy}
                                aria-label={t('steal.targetAria', { name: pl.name, count: cards })}
                                onClick={() => sendAction(ACTIONS.STEAL_FROM, { targetId: victimId })}
                                style={{
                                    display: 'flex', alignItems: 'center', gap: 8,
                                    width: '100%', minWidth: 0, minHeight: 44, boxSizing: 'border-box',
                                    padding: '6px 8px', textAlign: 'left',
                                    background: HUD_PALETTE.cream,
                                    border: `2px solid ${p.fill}`, borderRadius: 8,
                                    cursor: 'pointer',
                                    fontFamily: 'inherit',
                                }}
                            >
                                <div className="catan-steal-avatar" style={{
                                    width: 28, height: 28, flex: '0 0 28px', borderRadius: '50%',
                                    background: p.soft, color: p.ink,
                                    border: `2px solid ${p.fill}`,
                                    display: 'flex', alignItems: 'center', justifyContent: 'center',
                                    fontWeight: 800, fontSize: 12,
                                }} aria-hidden="true">{[...(pl.name || '?')][0]}</div>
                                <div className="catan-steal-name" style={{
                                    flex: 1, minWidth: 0, whiteSpace: 'nowrap',
                                    overflowX: 'auto', overflowY: 'hidden',
                                    fontSize: 12, fontWeight: 700,
                                }}>{pl.name}</div>
                                <div className="catan-steal-count" style={{
                                    flexShrink: 0, whiteSpace: 'nowrap',
                                    fontSize: 10, color: HUD_PALETTE.inkSoft,
                                }}>{t('steal.cards', { count: cards })}</div>
                            </button>
                        );
                    })}
                </div>
            </div>
        </CatanModal>
    );
}
