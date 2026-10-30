const EDITABLE = 'input, textarea, select, [contenteditable]:not([contenteditable="false"])';
const INTERACTIVE = 'button, a[href], summary, [role], [tabindex], [popover]';

export function handleHighSocietyKeyDown(event, { root, locked, clearSelection }) {
    if (!root || event.defaultPrevented) return;
    const doc = root.ownerDocument;
    const target = event.target ?? doc.activeElement;
    if (target?.closest?.(EDITABLE) || doc.activeElement?.closest?.(EDITABLE)) return;
    if (target && !root.contains(target) && target !== doc.body && target !== doc.documentElement) return;
    const gameControl = target?.closest?.('.hsm-money button, .hsm-actions [data-hs-action]');
    const suppressNative = () => {
        if (gameControl && (event.key === 'Enter' || event.key === ' ')) event.preventDefault();
    };
    if (event.repeat || event.isComposing || event.keyCode === 229
        || event.ctrlKey || event.altKey || event.metaKey || event.shiftKey) {
        suppressNative();
        return;
    }
    const overlays = doc.querySelectorAll('dialog[open], [role="dialog"], [role="alertdialog"], [aria-modal="true"], [popover]:popover-open');
    if ([...overlays].some(node => node.getClientRects().length) || locked) {
        suppressNative();
        return;
    }
    const nativeControl = target?.closest?.(INTERACTIVE);
    const activate = action => {
        event.preventDefault();
        const button = root.querySelector(`[data-hs-action="${action}"]`);
        if (button && !button.disabled) button.click();
    };
    if (event.key === 'Enter' && (!nativeControl || gameControl)) {
        activate('bid');
        return;
    }
    if (nativeControl && !gameControl) return;
    if (event.key.toLowerCase() === 'p') {
        activate('pass');
        return;
    }
    const wallet = root.querySelector('.hsm-money');
    if (event.key === 'Escape' && wallet?.querySelector('[aria-pressed="true"]')) {
        event.preventDefault();
        clearSelection?.();
    } else if ((event.key === 'ArrowLeft' || event.key === 'ArrowRight')
        && (!nativeControl || wallet?.contains(doc.activeElement))) {
        const chips = [...(wallet?.querySelectorAll('button:not(:disabled)') ?? [])];
        if (!chips.length) return;
        const index = chips.indexOf(doc.activeElement);
        const next = index < 0 ? 0 : Math.max(0, Math.min(chips.length - 1, index + (event.key === 'ArrowRight' ? 1 : -1)));
        event.preventDefault();
        chips[next].focus({ preventScroll: true });
        chips[next].scrollIntoView({ block: 'nearest', inline: 'nearest' });
    }
}
