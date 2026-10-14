export function handleTreasureHuntKeyDown(event, { board, button, cancel }) {
    if (!board || event.defaultPrevented) return;
    const document = board.ownerDocument;
    const cell = event.target?.closest?.('[data-treasure-cell]');
    if (event.repeat || event.isComposing || event.keyCode === 229 ||
        event.ctrlKey || event.altKey || event.metaKey || event.shiftKey) {
        if ((cell || event.target === button) && ['Enter', ' ', 'ArrowUp', 'ArrowDown', 'ArrowLeft', 'ArrowRight'].includes(event.key)) event.preventDefault();
        return;
    }
    const editable = 'input, textarea, select, [contenteditable]:not([contenteditable="false"])';
    if (event.target?.closest?.(editable) || document.activeElement?.closest?.(editable)) return;
    const overlays = document.querySelectorAll('dialog[open], [role="dialog"], [role="alertdialog"], [aria-modal="true"], [popover]:popover-open');
    if ([...overlays].some(element => element.getClientRects().length)) return;
    const inBoard = cell && board.contains(cell);
    const background = event.target === document.body || event.target === document.documentElement;
    const direction = { ArrowUp: [-1, 0], ArrowDown: [1, 0], ArrowLeft: [0, -1], ArrowRight: [0, 1] }[event.key];
    if (inBoard && direction) {
        event.preventDefault();
        let r = Number(cell.dataset.r) + direction[0];
        let c = Number(cell.dataset.c) + direction[1];
        while (r >= 1 && r <= 9 && c >= 1 && c <= 9) {
            const next = board.querySelector(`[data-treasure-cell][data-r="${r}"][data-c="${c}"]`);
            if (next && !next.disabled) {
                next.focus();
                return;
            }
            r += direction[0];
            c += direction[1];
        }
        return;
    }
    if (!button || button.disabled) return;
    if (event.key === 'Enter' && (background || (inBoard && cell.getAttribute('aria-pressed') === 'true'))) {
        event.preventDefault();
        button.click();
    } else if (event.key === 'Escape' && (background || inBoard || event.target === button)) {
        event.preventDefault();
        cancel();
    }
}
