// Keep the synchronous fallback for LAN HTTP, where Clipboard API is unavailable.
export async function copyText(text, container = document.body) {
    if (navigator.clipboard?.writeText) {
        try {
            await navigator.clipboard.writeText(text);
            return;
        } catch {
            // Some browsers expose the API but deny the write.
        }
    }
    const previousFocus = document.activeElement;
    const input = document.createElement('textarea');
    input.value = text;
    input.readOnly = true;
    input.style.cssText = 'position:fixed;top:0;left:0;opacity:0;font-size:16px;pointer-events:none';
    // A popover's top layer must also contain the temporary selection control.
    container.appendChild(input);
    try {
        input.focus({ preventScroll: true });
        input.select();
        input.setSelectionRange(0, text.length);
        if (!document.execCommand('copy')) throw new Error('Copy unavailable');
    } finally {
        input.remove();
        previousFocus?.focus({ preventScroll: true });
    }
}
