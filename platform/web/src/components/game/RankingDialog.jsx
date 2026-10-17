import { useLayoutEffect, useRef } from 'react';

export function RankingDialog({ titleId, descriptionId, className, style, returnFocusSelector, onClose, children }) {
    const ref = useRef(null);
    const backdropPress = useRef(false);
    useLayoutEffect(() => {
        const dialog = ref.current;
        dialog.showModal();
        dialog.querySelector('[data-dialog-title], button')?.focus({ preventScroll: true });
        return () => {
            dialog.close();
            requestAnimationFrame(() => {
                if (document.querySelector('dialog[open]')) return;
                const trigger = document.querySelector(returnFocusSelector);
                if (trigger?.isConnected && trigger.getClientRects().length
                    && !trigger.matches(':disabled') && !trigger.closest('[inert]')) {
                    trigger.focus({ preventScroll: true });
                }
            });
        };
    }, [returnFocusSelector]);

    return <dialog ref={ref} role="dialog" aria-modal="true" aria-labelledby={titleId} aria-describedby={descriptionId}
        className={className} style={style}
        onCancel={event => { event.preventDefault(); onClose(); }}
        onPointerDown={event => { backdropPress.current = event.target === event.currentTarget; }}
        onPointerUp={event => { backdropPress.current &&= event.target === event.currentTarget; }}
        onPointerCancel={() => { backdropPress.current = false; }}
        onClick={event => {
            const dismiss = backdropPress.current && event.target === event.currentTarget;
            backdropPress.current = false;
            if (dismiss) onClose();
        }}
        onKeyDownCapture={event => {
            if (event.key === 'Escape' && (event.isComposing || event.nativeEvent.isComposing)) event.preventDefault();
            if (event.repeat && (event.key === 'Enter' || event.key === ' ')) event.preventDefault();
            if (event.key !== 'Tab') return;
            const controls = [...event.currentTarget.querySelectorAll('button, [href], input, select, textarea, summary, [tabindex]')]
                .filter(node => node.tabIndex >= 0 && !node.matches(':disabled') && node.getClientRects().length);
            const active = document.activeElement;
            if (!controls.includes(active) || (event.shiftKey ? active === controls[0] : active === controls.at(-1))) {
                event.preventDefault();
                (event.shiftKey ? controls.at(-1) : controls[0])?.focus();
            }
        }}>{children}</dialog>;
}
