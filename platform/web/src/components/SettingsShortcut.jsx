import { useEffect } from 'react';

// One listener for the app: menu layouts can contain two settings buttons.
export default function SettingsShortcut() {
    useEffect(() => {
        const editable = 'input, textarea, select, [contenteditable]:not([contenteditable="false"]), [role="textbox"]';
        function openSettings(event) {
            if (event.key?.toLowerCase() !== 's' || event.defaultPrevented || event.repeat || event.isComposing
                || event.keyCode === 229 || event.ctrlKey || event.altKey || event.metaKey || event.shiftKey) return;
            if (event.target?.closest?.(editable) || document.activeElement?.closest?.(editable)) return;
            const overlays = document.querySelectorAll('dialog[open], [role="dialog"], [role="alertdialog"], [aria-modal="true"], [popover]:popover-open');
            if ([...overlays].some(element => element.getClientRects().length)) return;
            const trigger = [...document.querySelectorAll('button.settings-trigger')].find(element => !element.disabled && element.getClientRects().length);
            const entry = trigger || document.querySelector('button[data-open-settings]');
            if (!entry || entry.disabled) return;
            const anchor = trigger || [...document.querySelectorAll('button[popovertarget="game-more-menu"]')].find(element => element.getClientRects().length);
            anchor?.focus({ preventScroll: true });
            event.preventDefault();
            entry.click();
        }
        document.addEventListener('keydown', openSettings);
        return () => document.removeEventListener('keydown', openSettings);
    }, []);
    return null;
}
