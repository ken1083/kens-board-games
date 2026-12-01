import { CLIENT_EVENTS } from '../../../../shared/events.js';

const params = new URLSearchParams(location.search);
const state = params.get('noThanksReview');
if (params.get('capture') === '1') {
    const style = document.createElement('style');
    style.textContent = 'details[class~="group/dev"] { visibility: hidden }';
    document.head.appendChild(style);
}

async function waitFor(find) {
    const deadline = Date.now() + 12000;
    while (Date.now() < deadline) {
        const element = find();
        if (element) return element;
        await new Promise(resolve => setTimeout(resolve, 40));
    }
    throw new Error(`No Thanks review state unavailable: ${state}`);
}

async function open() {
    if (state === 'summary') {
        await waitFor(() => {
            const close = document.querySelector('dialog[open] .nt-ranking header button');
            if (!close) return document.querySelector('.nt-results-trigger');
            close.click();
            return null;
        });
    } else if (['pending', 'timeout', 'disconnected'].includes(state)) {
        const { socket } = await import('../../src/core/services/socket.js');
        const button = await waitFor(() => socket.connected && document.querySelector('[data-nt-action="take"]:enabled'));
        if (state === 'disconnected') {
            socket.disconnect();
        } else {
            // Keep the real submission UI and timer, but do not send the action.
            const emit = socket.emit.bind(socket);
            socket.emit = (name, ...args) => name === CLIENT_EVENTS.GAME_ACTION ? socket : emit(name, ...args);
        }
        if (state === 'disconnected') {
            button.click();
        } else {
            await document.fonts.ready;
            // A late startup packet can unlock the button before capture.
            let disabledSince = null;
            await waitFor(() => {
                if (!button.disabled) {
                    disabledSince = null;
                    button.click();
                    return null;
                }
                disabledSince ??= performance.now();
                return performance.now() - disabledSince >= 160 && button;
            });
        }
        if (state !== 'pending') await waitFor(() => document.querySelector('[data-toast-type="error"]'));
    }
    document.documentElement.dataset.noThanksReviewReady = state;
}

if (state) open().catch(error => console.error(error));
