// ─────────────────────────────────────────────────────────────────────────
// Catan · DiscardModal — robber penalty: when a 7 is rolled, each player
// with >7 cards must discard floor(hand/2). Renders only when YOU are in
// the pending-discard list.
// ─────────────────────────────────────────────────────────────────────────

import React, { useEffect, useState } from 'react';
import { Trans } from 'react-i18next';
import { useCopy } from '@/i18n/useCopy.js';
import { HUD_PALETTE, PLAYER_COLORS } from '../theme.js';
import { RES_LIST } from '../resources.jsx';
import { ACTIONS } from '../../../shared/constants.js';
import { totalResources } from './playerHelpers.js';
import { modalBox, primaryBtn } from './modalStyles.js';
import CatanModal, { PanelError } from './CatanModal.jsx';
import { ResourceTrayBlock } from './TradeModal.jsx';
import { useDraggable } from '@hooks/useDraggable.js';

export default function DiscardModal({ gameState, currentPlayerId, sendAction, onClose, busy = false, error, onClearError }) {
    // Engine stores pendingDiscards as { playerId: requiredCount } (or absent).
    const t = useCopy('catan');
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
        <CatanModal title={t('discard.title')} onClose={onClose} busy={busy} error={error} onClearError={onClearError} returnFocusSelector=".catan-end-turn">
            <div ref={boxRef} className="catan-discard-modal" style={{ ...modalBox(you.color), width: 440, padding: 12, transform }}>
                <div style={{ display: 'flex', alignItems: 'flex-start', gap: 10, marginBottom: 6 }}>
                    <div {...handleProps} title={t('common:roomPanel.drag')}
                        style={{ display: 'flex', alignItems: 'center', gap: 10, flex: 1, minWidth: 0, ...handleStyle }}>
                        <div style={{
                            width: 36, height: 36, flexShrink: 0, borderRadius: '50%',
                            background: pColor.soft,
                            border: `2.5px solid ${pColor.fill}`,
                            color: pColor.ink,
                            display: 'flex', alignItems: 'center', justifyContent: 'center',
                            fontWeight: 800, fontSize: 14,
                        }} aria-hidden="true">{[...(you.name || '?')][0]}</div>
                        <div style={{ minWidth: 0 }}>
                            <div data-dialog-title tabIndex={-1} style={{ fontSize: 16, fontWeight: 700 }}>
                                {t('discard.title')}
                            </div>
                            <div style={{ fontSize: 12, color: HUD_PALETTE.inkSoft }}>
                                <Trans ns="catan" t={t} i18nKey="discard.summary" values={{ hand: handSize, count: mustDiscard }} components={{ b: <strong /> }} />
                            </div>
                        </div>
                    </div>
                    {onClose && (
                        <button type="button" onClick={onClose} disabled={busy} aria-label={t('discard.close')} title={t('discard.closeTitle')} style={{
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
                <ResourceTrayBlock title={t('discard.pick')} context={t('trade.discardContext')} values={picks} maxes={you.resources}
                    onAdd={inc} onRemove={dec} disableAdd={remaining === 0} />
                <div style={{ marginTop: 8, display: 'flex', alignItems: 'center', justifyContent: 'space-between', gap: 8 }}>
                    <span role="status" style={{ fontSize: 12, color: HUD_PALETTE.inkSoft }}>
                        {busy ? t('panel.waitingServer') : remaining > 0 ? t('discard.remaining', { count: remaining }) : t('discard.ready', { count: picked })}
                    </span>
                    <button type="button" onClick={submit} disabled={remaining !== 0} style={{ ...primaryBtn(remaining === 0), minHeight: 44, flexShrink: 0 }}>
                        {t('discard.submit')}
                    </button>
                </div>
                </fieldset>
            </div>
        </CatanModal>
    );
}
