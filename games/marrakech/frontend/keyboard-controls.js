export function handleMarrakechKeyDown(event, { board, actions, cancel }) {
    if (!board || !actions || event.defaultPrevented) return;
    const document = board.ownerDocument;
    const cell = event.target?.closest?.('[data-marrakech-cell]');
    const direction = event.target?.closest?.('[data-marrakech-direction]');
    const inBoard = cell && board.contains(cell);
    const inActions = actions.contains(event.target);
    const suppressNative = () => {
        if ((inBoard || inActions) && ['Enter', ' ', 'ArrowUp', 'ArrowDown', 'ArrowLeft', 'ArrowRight'].includes(event.key)) event.preventDefault();
    };
    if (event.repeat || event.isComposing || event.keyCode === 229 ||
        event.ctrlKey || event.altKey || event.metaKey || event.shiftKey ||
        actions.querySelector('[aria-busy="true"]')) {
        suppressNative();
        return;
    }
    const editable = 'input, textarea, select, [contenteditable]:not([contenteditable="false"])';
    if (event.target?.closest?.(editable) || document.activeElement?.closest?.(editable)) return;
    const overlays = document.querySelectorAll('dialog[open], [role="dialog"], [role="alertdialog"], [aria-modal="true"], [popover]:popover-open');
    if ([...overlays].some(element => element.getClientRects().length)) {
        suppressNative();
        return;
    }
    const offset = { ArrowUp: [-1, 0], ArrowDown: [1, 0], ArrowLeft: [0, -1], ArrowRight: [0, 1] }[event.key];
    if (inBoard && offset) {
        event.preventDefault();
        const position = cell.dataset.marrakechCell.split('-').map(Number);
        let r = position[0] + offset[0], c = position[1] + offset[1];
        while (r >= 0 && r < 7 && c >= 0 && c < 7) {
            const next = board.querySelector(`[data-marrakech-cell="${r}-${c}"]`);
            if (next && !next.disabled) {
                next.focus();
                return;
            }
            r += offset[0];
            c += offset[1];
        }
        return;
    }
    if (direction && inActions && offset) {
        event.preventDefault();
        const options = [...actions.querySelectorAll('[data-marrakech-direction]')];
        const step = offset[0] || offset[1];
        for (let index = options.indexOf(direction) + step; index >= 0 && index < options.length; index += step) {
            if (!options[index].disabled) {
                options[index].focus();
                break;
            }
        }
        return;
    }
    const background = event.target === document.body || event.target === document.documentElement;
    if (event.key === 'Escape' && (inBoard || inActions || background)) {
        event.preventDefault();
        cancel();
        return;
    }
    const button = actions.querySelector('[data-marrakech-confirm]');
    const selected = (inBoard && cell.getAttribute('aria-pressed') === 'true') ||
        (direction && inActions && direction.getAttribute('aria-pressed') === 'true');
    if (event.key === 'Enter' && button && !button.disabled && (background || selected)) {
        event.preventDefault();
        button.click();
    }
}
