import { useLayoutEffect, useRef } from 'react';

export function ForSaleDialog({ titleId, onClose, returnFocusSelector, children }) {
    const ref = useRef(null);
    useLayoutEffect(() => {
        const dialog = ref.current;
        const trigger = document.activeElement;
        dialog.showModal();
        dialog.querySelector('[data-dialog-title]')?.focus({ preventScroll: true });
        return () => {
            dialog.close();
            requestAnimationFrame(() => {
                if (document.querySelector('dialog[open]')) return;
                const target = [trigger, ...document.querySelectorAll(returnFocusSelector)]
                    .find(element => element?.isConnected && element.getClientRects().length
                        && !element.matches(':disabled') && !element.closest('[inert]'));
                target?.focus({ preventScroll: true });
            });
        };
    }, [returnFocusSelector]);

    return (
        <dialog ref={ref} className="fs-modal-backdrop" role="dialog" aria-modal="true" aria-labelledby={titleId}
            onCancel={event => { event.preventDefault(); onClose(); }}
            onKeyDownCapture={event => {
                if ((event.isComposing || event.nativeEvent.isComposing) && event.key === 'Escape') event.preventDefault();
                if (event.repeat && (event.key === 'Enter' || event.key === ' ')) event.preventDefault();
                if (event.key !== 'Tab') return;
                const controls = [...event.currentTarget.querySelectorAll('button, [href], input, select, textarea, summary, [tabindex]')]
                    .filter(element => element.tabIndex >= 0 && !element.matches(':disabled') && element.getClientRects().length);
                const active = document.activeElement;
                if (active.tabIndex < 0 || (event.shiftKey ? active === controls[0] : active === controls.at(-1))) {
                    event.preventDefault();
                    (event.shiftKey ? controls.at(-1) : controls[0])?.focus();
                }
            }}>
            {children}
        </dialog>
    );
}
