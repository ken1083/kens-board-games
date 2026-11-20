import { SERVER_EVENTS } from '../../../../shared/events.js';
import { translate } from '../../src/i18n/runtime.js';
import { socket } from '../../src/core/services/socket.js';
import { feedbackSample, reviewBoardState, scenes } from './feedback-scenes.mjs';

const query = new URLSearchParams(location.search);
const scene = scenes.find(entry => entry.id === query.get('treasureFeedback'));
const locale = query.get('locale') || 'zh-CN';
const visible = node => node?.getClientRects().length > 0;

async function waitFor(find) {
    const deadline = Date.now() + 10000;
    while (Date.now() < deadline) {
        const value = find();
        if (value) return value;
        await new Promise(resolve => setTimeout(resolve, 50));
    }
    throw new Error(`Treasure Hunt feedback scenario did not become ready: ${scene?.id}`);
}

async function open() {
    if (!scene || query.get('mode') !== 'view' || !location.pathname.startsWith('/dev/treasure-hunt/')) return;
    await waitFor(() => window.__dev?.getState() && document.querySelector('.th-board')
        && socket.listeners(SERVER_EVENTS.GAME_STATE_UPDATED).length);
    const result = scene.sample();
    const sample = feedbackSample(scene, result);
    if (scene.kind === 'record') {
        window.__dev.inject(SERVER_EVENTS.GAME_STATE_UPDATED, reviewBoardState(result, window.__dev.getState()));
    }
    if (scene.scenario === 'game-over') {
        const label = translate('treasure-hunt:rankings.close', locale);
        const close = await waitFor(() => {
            if (scene.kind === 'record' && !document.querySelector('dialog[open] tbody')?.textContent.includes(result.winner)) return null;
            return [...document.querySelectorAll('dialog[open] button')].find(button => button.getAttribute('aria-label') === label);
        });
        close.click();
    }
    if (scene.kind === 'error') {
        const listeners = await waitFor(() => {
            const handlers = socket.listeners(SERVER_EVENTS.GAME_ERROR);
            return handlers.length > 0 && handlers;
        });
        listeners.forEach(listener => listener(sample.error, sample.code));
        await waitFor(() => document.querySelector('[data-toast-type="error"]'));
    } else {
        if (!visible(document.querySelector('.cp-root [data-chat-scroll]'))) {
            (await waitFor(() => [...document.querySelectorAll('[data-game-hub-trigger]')].find(visible))).click();
        }
        await waitFor(() => visible(document.querySelector('.cp-root [data-chat-scroll]')));
        window.__dev.inject(SERVER_EVENTS.NEW_CHAT_MESSAGE, {
            ...sample, id: `treasure-review-${scene.id}`, historyId: 'treasure-feedback-review',
            seq: 1, gameId: 'treasure-hunt', isSystem: true,
        });
        const row = await waitFor(() => document.querySelector(`[data-chat-entry="treasure-review-${scene.id}"]`));
        row.scrollIntoView({ block: 'nearest' });
    }
    document.documentElement.dataset.treasureFeedbackReady = scene.id;
}

open().catch(error => {
    document.documentElement.dataset.treasureFeedbackError = error.message;
    console.error(error);
});
