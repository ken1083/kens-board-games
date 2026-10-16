import { PHASES } from '../shared/constants.js';

const EDITABLE = 'input, textarea, select, [contenteditable]:not([contenteditable="false"])';
const INTERACTIVE = 'button, a[href], summary, [role], [tabindex], [popover]';

// Shortcuts activate the existing controls so phase, budget and busy limits stay identical.
export function handleForSaleKeyDown(event, { root, phase, locked, clearSelection }) {
    if (!root || event.defaultPrevented) return;
    const doc = root.ownerDocument;
    const target = event.target ?? doc.activeElement;
    if (target?.closest?.(EDITABLE) || doc.activeElement?.closest?.(EDITABLE)) return;
    if (target && !root.contains(target) && target !== doc.body && target !== doc.documentElement) return;
    const gameControl = target?.closest?.('.fs-controls [data-fs-action], .fs-property-button');
    const suppressNative = () => {
        if ((event.key === 'Enter' || event.key === ' ')
            && gameControl) event.preventDefault();
    };
    if (event.repeat || event.isComposing || event.keyCode === 229
        || event.ctrlKey || event.altKey || event.metaKey
        || (event.shiftKey && event.key !== '+' && event.key !== '_')) {
        suppressNative();
        return;
    }
    const overlays = doc.querySelectorAll('dialog[open], [role="dialog"], [role="alertdialog"], [aria-modal="true"], [popover]:popover-open');
    if ([...overlays].some(element => element.getClientRects().length)) {
        suppressNative();
        return;
    }
    const nativeControl = target?.closest?.(INTERACTIVE);
    if (phase === PHASES.GAME_OVER && event.key === 'Enter' && !nativeControl) {
        event.preventDefault();
        root.querySelector('.fs-rankings-button')?.click();
        return;
    }
    if (locked) {
        suppressNative();
        return;
    }
    const activate = action => {
        event.preventDefault();
        const button = root.querySelector(`[data-fs-action="${action}"]`);
        if (!button || button.disabled) return;
        button.click();
    };
    const mainAction = phase === PHASES.BUYING ? 'bid' : phase === PHASES.SELLING ? 'play' : null;
    if (event.key === 'Enter' && mainAction && (!nativeControl || gameControl)) {
        activate(mainAction);
        return;
    }
    if (phase === PHASES.BUYING) {
        if (event.key === '=' || event.key === '+') activate('increase');
        else if (event.key === '-' || event.key === '_') activate('decrease');
        else if (event.key.toLowerCase() === 'p') activate('pass');
        return;
    }
    if (phase !== PHASES.SELLING) return;
    const hand = root.querySelector('.fs-hand');
    const cards = [...(hand?.querySelectorAll('button:not(:disabled)') ?? [])];
    if (!cards.length) return;
    if (event.key === 'Escape' && hand.querySelector('[aria-pressed="true"]')) {
        event.preventDefault();
        clearSelection();
    } else if ((event.key === 'ArrowLeft' || event.key === 'ArrowRight')
        && (!nativeControl || hand.contains(doc.activeElement))) {
        const index = cards.indexOf(doc.activeElement);
        const next = index < 0 ? 0 : Math.max(0, Math.min(cards.length - 1, index + (event.key === 'ArrowRight' ? 1 : -1)));
        event.preventDefault();
        cards[next].focus({ preventScroll: true });
        cards[next].scrollIntoView({ block: 'nearest', inline: 'nearest' });
    }
}
