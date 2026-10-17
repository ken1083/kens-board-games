import { useEffect } from 'react';

export function handleRankingEnter(event, button) {
    if (event.key !== 'Enter' || event.defaultPrevented || event.repeat || event.isComposing || event.keyCode === 229
        || event.ctrlKey || event.altKey || event.metaKey || event.shiftKey || !button || button.disabled
        || !button.getClientRects().length) return;
    const doc = button.ownerDocument;
    const target = event.target ?? doc.activeElement;
    // The game canvas is a focus fallback, not a control with its own Enter action.
    const controls = 'input, textarea, select, button, a[href], summary, [contenteditable]:not([contenteditable="false"]), [role], [tabindex]:not([data-game-focus]), [popover]';
    if (target?.closest?.(controls) || doc.activeElement?.closest?.(controls)) return;
    const root = button.closest('[data-chrome]');
    if (!root || (target && !root.contains(target) && target !== doc.body && target !== doc.documentElement)) return;
    const overlays = doc.querySelectorAll('dialog[open], [role="dialog"], [role="alertdialog"], [aria-modal="true"], [popover]:popover-open');
    if ([...overlays].some(node => node.getClientRects().length)) return;
    event.preventDefault();
    button.click();
}

export function useRankingShortcut(enabled, triggerSelector) {
    useEffect(() => {
        if (!enabled || typeof document === 'undefined') return undefined;
        const handleKeyDown = event => handleRankingEnter(event, document.querySelector(triggerSelector));
        document.addEventListener('keydown', handleKeyDown);
        return () => document.removeEventListener('keydown', handleKeyDown);
    }, [enabled, triggerSelector]);
}
