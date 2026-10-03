import React, { useLayoutEffect, useRef } from 'react';
import { overlay } from './modalStyles.js';
import { HUD_PALETTE } from '../theme.js';

export function PanelError({ error }) {
    return error ? <div role="alert" className="catan-panel-error" style={{
        color: HUD_PALETTE.accent, background: HUD_PALETTE.paperDeep, borderRadius: 6,
        padding: '7px 9px', margin: '6px 0', fontSize: 12, lineHeight: 1.4,
        overflowWrap: 'anywhere',
    }}>{error}</div> : null;
}

// Native dialog owns modal stacking, background inertness and Tab containment.
export default function CatanModal({ title, onClose, busy = false, error, onClearError, returnFocusSelector, dismissOnBackdrop = false, className = '', children }) {
    const dialogRef = useRef(null);
    useLayoutEffect(() => {
        const dialog = dialogRef.current;
        const trigger = document.activeElement;
        dialog.showModal();
        (dialog.querySelector('[data-dialog-title]') || dialog).focus({ preventScroll: true });
        return () => {
            dialog.close();
            requestAnimationFrame(() => {
                if (document.querySelector('dialog[open]')) return;
                const usable = el => el?.isConnected && el !== document.body
                    && el.getClientRects().length > 0 && !el.matches(':disabled, [aria-disabled="true"]')
                    && !el.closest('[inert]');
                const entry = [...document.querySelectorAll(returnFocusSelector || '[data-game-focus]')].find(usable);
                const turn = document.querySelector('.catan-end-turn');
                const target = usable(trigger) ? trigger : entry || (usable(turn) ? turn : document.querySelector('[data-game-focus]'));
                target?.focus();
            });
        };
    }, [returnFocusSelector]);
    useLayoutEffect(() => {
        const dialog = dialogRef.current;
        if (dialog.open && (!dialog.contains(document.activeElement) || document.activeElement.matches(':disabled'))) {
            (dialog.querySelector('[data-dialog-title]') || dialog).focus({ preventScroll: true });
        }
    });
    return (
        <dialog ref={dialogRef} className={`catan-modal-overlay ${className}`} aria-label={title} aria-modal="true" aria-busy={busy || undefined}
            onClickCapture={event => {
                if (error && !busy && event.target.closest('button:not(:disabled), input, select')) onClearError?.();
            }}
            onCancel={event => {
                event.preventDefault();
                if (!busy) onClose?.();
            }}
            onKeyDownCapture={event => {
                if ((event.isComposing || event.nativeEvent.isComposing) && event.key === 'Escape') event.preventDefault();
                if (event.repeat && (event.key === 'Enter' || event.key === ' ')) event.preventDefault();
                if (event.key === 'Tab') {
                    const dialog = event.currentTarget;
                    const controls = [...dialog.querySelectorAll('button, [href], input, select, textarea, summary, [tabindex]')]
                        .filter(el => el.tabIndex >= 0 && !el.matches(':disabled') && el.getClientRects().length > 0);
                    const active = document.activeElement;
                    if (!controls.length || active.tabIndex < 0
                        || (event.shiftKey ? active === controls[0] : active === controls.at(-1))) {
                        event.preventDefault();
                        const target = (event.shiftKey ? controls.at(-1) : controls[0]) || dialog.querySelector('[data-dialog-title]');
                        target?.focus();
                    }
                }
            }}
            onClick={event => {
                if (dismissOnBackdrop && event.target === event.currentTarget && !busy) onClose?.();
            }}
            style={{ ...overlay, margin: 0, border: 0, width: '100%', height: '100%', maxWidth: 'none', maxHeight: 'none' }}>
            {children}
        </dialog>
    );
}
