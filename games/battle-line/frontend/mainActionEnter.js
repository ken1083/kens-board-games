// Battle Line's existing shortcut only; not a cross-game keybinding system.
export function mainActionEnter(event, button) {
    if (event.key !== 'Enter' || event.defaultPrevented || event.isComposing || event.repeat ||
        event.ctrlKey || event.metaKey || event.altKey || event.shiftKey || !button || button.disabled) return;
    if (event.target?.closest?.('input, textarea, select, button, a[href], summary, [contenteditable], [role], [tabindex], [popover]')) return;
    const overlays = button.ownerDocument.querySelectorAll('dialog[open], [role="dialog"], [role="alertdialog"], [aria-modal="true"], [popover]:popover-open');
    if ([...overlays].some(element => element.getClientRects().length)) return;
    event.preventDefault();
    button.click();
}
