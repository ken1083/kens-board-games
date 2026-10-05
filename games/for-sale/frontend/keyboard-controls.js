import { PHASES } from '../shared/constants.js';

const EDITABLE = 'input, textarea, select, [contenteditable]:not([contenteditable="false"])';
const INTERACTIVE = 'button, a[href], summary, [role], [tabindex], [popover]';

// Shortcuts activate the existing controls so phase, budget and busy limits stay identical.
export function handleForSaleKeyDown(event, { root, phase, locked, clearSelection }) {
    if (!root || event.defaultPrevented || event.isComposing || event.keyCode === 229
        || event.ctrlKey || event.altKey || event.metaKey
        || (event.shiftKey && event.key !== '+' && event.key !== '_')) return;
    const doc = root.ownerDocument;
    const target = event.target ?? doc.activeElement;
    if (target?.closest?.(EDITABLE) || doc.activeElement?.closest?.(EDITABLE)) return;
    if (target && !root.contains(target) && target !== doc.body && target !== doc.documentElement) return;
    if (event.repeat) {
        if ((event.key === 'Enter' || event.key === ' ')
            && target?.closest?.('.fs-controls button, .fs-property-button')) event.preventDefault();
        return;
    }
    const overlays = doc.querySelectorAll('dialog[open], [role="dialog"], [role="alertdialog"], [popover]:popover-open');
    if ([...overlays].some(element => element.getClientRects().length) || locked) return;
    const activate = action => {
        const button = root.querySelector(`[data-fs-action="${action}"]`);
        if (!button || button.disabled) return;
        event.preventDefault();
        button.click();
    };
    const nativeControl = target?.closest?.(INTERACTIVE);
    if (phase === PHASES.BUYING) {
        if (event.key === '=' || event.key === '+') activate('increase');
        else if (event.key === '-' || event.key === '_') activate('decrease');
        else if (event.key.toLowerCase() === 'p') activate('pass');
        else if (event.key === 'Enter' && !nativeControl) activate('bid');
        return;
    }
    if (phase !== PHASES.SELLING) return;
    const hand = root.querySelector('.fs-hand');
    const cards = [...(hand?.querySelectorAll('button:not(:disabled)') ?? [])];
    if (!cards.length) return;
    if (event.key === 'Escape' && hand.querySelector('[aria-pressed="true"]')) {
        event.preventDefault();
        clearSelection();
    } else if (event.key === 'Enter' && !nativeControl) {
        activate('play');
    } else if ((event.key === 'ArrowLeft' || event.key === 'ArrowRight')
        && (!nativeControl || hand.contains(doc.activeElement))) {
        const index = cards.indexOf(doc.activeElement);
        const next = index < 0 ? 0 : Math.max(0, Math.min(cards.length - 1, index + (event.key === 'ArrowRight' ? 1 : -1)));
        event.preventDefault();
        cards[next].focus({ preventScroll: true });
        cards[next].scrollIntoView({ block: 'nearest', inline: 'nearest' });
    }
}
