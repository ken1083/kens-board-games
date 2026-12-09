// ─────────────────────────────────────────────────────────────────────────
// Catan · ResourcePickerModal — generic 1- or 2-resource chooser
// ─────────────────────────────────────────────────────────────────────────
// Year of Plenty takes up to 2; Gold takes 1; empty bank takes 0. Monopoly picks a type.

import React, { useEffect, useState } from 'react';
import { useCopy } from '@/i18n/useCopy.js';
import { HUD_PALETTE } from '../theme.js';
import { RES_LIST, resourceName } from '../resources.jsx';
import { ResourceCardFace } from '../ResourceCard.jsx';
import { modalBox, secondaryBtn } from './modalStyles.js';
import CatanModal, { PanelError } from './CatanModal.jsx';
import { useDraggable } from '@hooks/useDraggable.js';
import { SelectedResourceCards } from './TradeModal.jsx';

export default function ResourcePickerModal({
    title,
    context = title,
    sub,
    count = 1,
    onPick,
    onCancel,
    cancelLabel,
    stock,
    stockMode = 'off',
    received,
    busy = false,
    error,
    onClearError,
    returnFocusSelector,
}) {
    const t = useCopy('catan');
    const [picks, setPicks] = useState([]);
    const { boxRef, transform, handleProps, handleStyle } = useDraggable();
    const stockKey = JSON.stringify(stock);
    useEffect(() => { setPicks([]); }, [stockKey]);
    const remainingFor = r => {
        if (!stock) return null;
        const value = stock[r];
        if (value === null) return null; // Hidden positive stock.
        if (typeof value === 'object') return value.available ? null : 0;
        return Math.max(0, (value || 0) - picks.filter(p => p === r).length);
    };
    const click = (r) => {
        if (busy || count <= 0 || remainingFor(r) === 0) return;
        const next = [...picks, r];
        if (next.length >= count) {
            onPick?.(next);
            setPicks([]);
        } else {
            setPicks(next);
        }
    };

    return (
        <CatanModal title={title} onClose={onCancel} busy={busy} error={error} onClearError={onClearError} returnFocusSelector={returnFocusSelector || '.catan-end-turn'}>
            <div ref={boxRef} className="catan-resource-picker" style={{ ...modalBox(), transform }}>
                <div {...handleProps} title={t('common:roomPanel.drag')} style={{ marginBottom: 14, ...handleStyle }}>
                    <div data-dialog-title tabIndex={-1} style={{ fontSize: 16, fontWeight: 700, marginBottom: 4 }}>{title}</div>
                    <div style={{ fontSize: 12, color: HUD_PALETTE.inkSoft }}>{sub}</div>
                </div>
                <PanelError error={error ? t('picker.retry', { error }) : ''} />
                <div role="status" style={{ fontSize: 12, color: HUD_PALETTE.inkSoft, marginBottom: busy || count === 0 ? 10 : 0 }}>
                    {busy ? t('panel.waitingServer') : count === 0 ? t('picker.bankEmpty') : null}
                </div>
                {received && Object.values(received).some(n => n > 0) && (
                    <div className="catan-resource-received" style={{ display: 'flex', flexWrap: 'wrap', gap: '4px 10px', fontSize: 11, marginBottom: 10 }}>
                        <span>{t('picker.received')}</span>
                        {RES_LIST.filter(r => received[r] > 0).map(r => <strong key={r}>{t('picker.takenItem', { resource: resourceName(t, r), count: received[r] })}</strong>)}
                    </div>
                )}
                <div style={{ display: 'flex', flexWrap: 'wrap', gap: 'clamp(4px, 1vw, 8px)', justifyContent: 'center', marginBottom: 14 }}>
                    {RES_LIST.map(r => {
                        const remaining = remainingFor(r);
                        // Same bank-stock form in every mode: exact count, range, or "?" when hidden.
                        const stockLabel = !stock ? null : t('picker.stock', {
                            stock: stockMode === 'half-hidden' ? (stock[r]?.available ? stock[r].label : 0)
                                : stockMode === 'fully-hidden' ? (remaining === 0 ? 0 : '?') : remaining,
                        });
                        const disabled = busy || count <= 0 || remaining === 0;
                        return (
                        <button
                            key={r}
                            type="button"
                            aria-label={resourceName(t, r)}
                            aria-description={stockLabel ?? undefined}
                            disabled={disabled}
                            onClick={() => click(r)}
                            style={{
                                flex: '1 1 44px', minWidth: 44, maxWidth: 76,
                                padding: 0,
                                border: `2px solid ${HUD_PALETTE.rule}`,
                                borderRadius: 10,
                                background: HUD_PALETTE.cream,
                                cursor: disabled ? 'not-allowed' : 'pointer', opacity: disabled ? 0.4 : 1,
                                fontFamily: 'inherit',
                            }}
                        >
                            <div style={{
                                padding: 'clamp(2px, 1vw, 6px)',
                                display: 'flex', flexDirection: 'column', alignItems: 'center',
                                minWidth: 0,
                            }}>
                                <div style={{ width: 'clamp(34px, 10vw, 48px)', height: 'clamp(45px, 13.33vw, 64px)' }}>
                                    <ResourceCardFace resource={r} />
                                </div>
                                {stockLabel !== null && <div className="catan-resource-stock" style={{ fontSize: 10, color: HUD_PALETTE.inkSoft }}>{stockLabel}</div>}
                                <div style={{ fontSize: 10, marginTop: 4, fontWeight: 600 }}>
                                    {resourceName(t, r)}
                                </div>
                            </div>
                        </button>
                        );
                    })}
                </div>
                {(onCancel || picks.length > 0) && (
                    <div style={{ display: 'flex', alignItems: 'center', justifyContent: picks.length ? 'space-between' : 'flex-end', gap: 8 }}>
                        {picks.length > 0 && <div style={{ display: 'flex', alignItems: 'center', gap: 4, minWidth: 0 }}>
                            <span style={{ fontSize: 11, whiteSpace: 'nowrap' }}>{t('picker.picked')}</span>
                            <SelectedResourceCards context={context}
                                values={Object.fromEntries(RES_LIST.map(r => [r, picks.filter(p => p === r).length]))}
                                onRemove={r => { if (!busy) setPicks(prev => prev.filter((_, i) => i !== prev.indexOf(r))); }} />
                        </div>}
                        {onCancel && <button type="button" onClick={onCancel} disabled={busy} style={{ ...secondaryBtn(), minHeight: 44, flexShrink: 0 }}>{cancelLabel ?? t('common:cancel')}</button>}
                    </div>
                )}
            </div>
        </CatanModal>
    );
}
