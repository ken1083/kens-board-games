import { mainActionEnter } from './mainActionEnter.js';

const overlaySelector = 'dialog[open], [role="dialog"], [role="alertdialog"], [aria-modal="true"], [popover]:popover-open';
const editableSelector = 'input, textarea, select, [contenteditable]:not([contenteditable="false"])';

export function battleLineOverlayOpen(document) {
    return [...document.querySelectorAll(overlaySelector)].some(element => element.getClientRects().length);
}

function availableControls(roots) {
    return roots.filter(Boolean).flatMap(root => [...root.querySelectorAll('[data-bl-group]')])
        .filter(control => !control.disabled && control.getClientRects().length);
}

export function syncBattleLineTabStops(roots) {
    const controls = availableControls(roots);
    const active = roots.find(Boolean)?.ownerDocument.activeElement;
    const groups = new Map();
    for (const control of controls) {
        const group = control.dataset.blGroup;
        if (!groups.has(group)) groups.set(group, []);
        groups.get(group).push(control);
    }
    for (const options of groups.values()) {
        const current = options.includes(active) ? active : options.find(control => control.tabIndex === 0) || options[0];
        for (const control of options) control.tabIndex = control === current ? 0 : -1;
    }
    for (const root of roots.filter(Boolean)) {
        for (const control of root.querySelectorAll('[data-bl-group]')) {
            if (control.disabled) control.tabIndex = -1;
        }
    }
    return controls;
}

export function focusBattleLineControl(control, roots) {
    control.focus({ preventScroll: true });
    syncBattleLineTabStops(roots);
    // Reveal the choice in local scroll containers without jumping the page.
    for (let parent = control.parentElement; parent; parent = parent.parentElement) {
        if (!parent.hasAttribute('data-bl-scroll')) continue;
        const box = parent.getBoundingClientRect(), item = control.getBoundingClientRect();
        const left = item.left < box.left ? item.left - box.left : item.right > box.right ? item.right - box.right : 0;
        const top = item.top < box.top ? item.top - box.top : item.bottom > box.bottom ? item.bottom - box.bottom : 0;
        parent.scrollBy({ left, top, behavior: 'instant' });
    }
}

export function handleBattleLineKeyDown(event, { board, actions, cancel }) {
    if (!board || !actions || event.defaultPrevented) return;
    const document = board.ownerDocument;
    const roots = [board, actions];
    const inGame = roots.some(root => root.contains(event.target));
    const control = inGame && event.target?.closest?.('[data-bl-group]');
    const button = actions.querySelector('[data-bl-confirm]');
    const suppressNative = () => {
        if ((control || event.target === button) && ['Enter', ' ', 'ArrowUp', 'ArrowDown', 'ArrowLeft', 'ArrowRight'].includes(event.key)) event.preventDefault();
    };
    if (event.repeat || event.isComposing || event.keyCode === 229 || event.ctrlKey || event.altKey || event.metaKey || event.shiftKey) {
        suppressNative();
        return;
    }
    if (event.target?.closest?.(editableSelector) || document.activeElement?.closest?.(editableSelector)) return;
    if (battleLineOverlayOpen(document)) {
        suppressNative();
        return;
    }
    const background = event.target === document.body || event.target === document.documentElement;
    if (event.key === 'Escape' && (inGame || background)) {
        event.preventDefault();
        cancel();
        return;
    }
    const step = { ArrowLeft: -1, ArrowRight: 1, ArrowUp: -1, ArrowDown: 1 }[event.key];
    if (control && !control.disabled && step) {
        event.preventDefault();
        const options = availableControls(roots).filter(option => option.dataset.blGroup === control.dataset.blGroup);
        let next;
        if (control.dataset.blGroup === 'targets') {
            const lane = Number(control.dataset.blLane), row = Number(control.dataset.blRow);
            if (event.key === 'ArrowLeft' || event.key === 'ArrowRight') {
                const lanes = options.map(option => Number(option.dataset.blLane)).filter(value => step * (value - lane) > 0);
                const nextLane = step > 0 ? Math.min(...lanes) : Math.max(...lanes);
                next = options.filter(option => Number(option.dataset.blLane) === nextLane)
                    .sort((a, b) => Math.abs(Number(a.dataset.blRow) - row) - Math.abs(Number(b.dataset.blRow) - row))[0];
            } else {
                const stack = options.filter(option => Number(option.dataset.blLane) === lane);
                next = stack[stack.indexOf(control) + step];
            }
        } else {
            next = options[options.indexOf(control) + step];
        }
        if (next) focusBattleLineControl(next, roots);
        return;
    }
    if (control) {
        if (event.key === 'Enter') {
            event.preventDefault();
            if (button && !button.disabled) button.click();
        }
        return;
    }
    mainActionEnter(event, button);
}
