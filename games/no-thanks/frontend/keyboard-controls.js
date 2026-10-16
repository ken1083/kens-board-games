const OWN_CONTROL = 'input, textarea, select, [contenteditable]:not([contenteditable="false"]), button:not([data-nt-action]), a[href], summary, [role="tab"]';

export function handleNoThanksKeyDown(event, { root, locked }) {
    if (!root || event.defaultPrevented || event.isComposing || event.keyCode === 229
        || event.ctrlKey || event.altKey || event.metaKey || event.shiftKey) return;
    const doc = root.ownerDocument;
    const target = event.target ?? doc.activeElement;
    if (target?.closest?.(OWN_CONTROL) || doc.activeElement?.closest?.(OWN_CONTROL)) return;
    if (target && !root.contains(target) && target !== doc.body && target !== doc.documentElement) return;
    if (event.repeat) {
        if ((event.key === 'Enter' || event.key === ' ') && target?.closest?.('[data-nt-action]')) event.preventDefault();
        return;
    }
    const action = { n: 'pass', t: 'take' }[event.key.toLowerCase()];
    if (!action || locked) return;
    const overlays = doc.querySelectorAll('dialog[open], [role="dialog"], [role="alertdialog"], [aria-modal="true"], [popover]:popover-open');
    if ([...overlays].some(element => element.getClientRects().length)) return;
    const button = root.querySelector(`[data-nt-action="${action}"]`);
    if (!button || button.disabled) return;
    event.preventDefault();
    button.click();
}
