import { SERVER_EVENTS } from '../../../../shared/events.js';
import { socket } from '../../src/core/services/socket.js';
import { alignReviewState, bankruptcyFixScenes, feedbackSample, scenes } from './feedback-scenes.mjs';

const query = new URLSearchParams(location.search);
const scene = [...scenes, ...bankruptcyFixScenes].find(item => item.id === query.get('marrakechFeedback'));
const visible = node => node?.getClientRects().length > 0;

async function waitFor(find) {
    const deadline = Date.now() + 12000;
    while (Date.now() < deadline) {
        const value = find();
        if (value) return value;
        await new Promise(resolve => setTimeout(resolve, 50));
    }
    throw new Error(`Marrakech feedback scene unavailable: ${scene.id}`);
}

async function open() {
    await waitFor(() => window.__dev?.getState() && document.querySelector('[data-board="marrakech"]')
        && socket.listeners(SERVER_EVENTS.GAME_STATE_UPDATED).length);
    let sample = feedbackSample(scene);
    if (query.has('legacyFeedback')) {
        const folder = bankruptcyFixScenes.includes(scene) ? 'marrakech-bankruptcy-fix-before' : 'marrakech-feedback-before';
        const path = new URL(`../../../../.browser-check/${folder}/samples.json`, import.meta.url);
        const response = await fetch(path);
        if (!response.ok) throw new Error('The previous Marrakech messages are unavailable.');
        sample = (await response.json())[scene.id];
    }
    const seed = window.__dev.getState();
    if (sample.state) {
        const state = alignReviewState(sample.state, seed);
        await waitFor(() => {
            if ([...document.querySelectorAll('.marrakech-player-name, .marrakech-desktop-player-name')]
                .some(node => node.textContent.trim() === state.players[0].name)) return true;
            window.__dev.inject(SERVER_EVENTS.GAME_STATE_UPDATED, state);
            return false;
        });
    }
    if (scene.kind === 'error' && sample.error) {
        if (scene.scenario.startsWith('game-over')) {
            (await waitFor(() => document.querySelector('dialog[open] button'))).click();
        }
        const listeners = await waitFor(() => {
            const handlers = socket.listeners(SERVER_EVENTS.GAME_ERROR);
            return handlers.length > 0 && handlers;
        });
        listeners.forEach(listener => listener(sample.error, sample.code));
        await waitFor(() => document.querySelector('[data-toast-type="error"]'));
    } else if (scene.kind === 'record') {
        const chat = () => visible(document.querySelector('.cp-root [data-chat-scroll]'));
        await waitFor(() => {
            const close = document.querySelector('dialog[open] button');
            if (close) { close.click(); return false; }
            if (chat()) return true;
            [...document.querySelectorAll('[data-game-hub-trigger]')].find(visible)?.click();
            return false;
        });
        const id = `marrakech-feedback-${scene.id}`;
        const historyId = 'marrakech-feedback-review';
        const roomId = seed.roomId?.toUpperCase();
        const { text, message } = sample;
        window.__dev.inject(SERVER_EVENTS.CHAT_HISTORY, {
            roomId, gameId: 'marrakech', historyId, firstSeq: 1, latestSeq: 1,
            messages: [{ text, message, id, historyId, seq: 1, gameId: 'marrakech', isSystem: true }],
        });
        const entry = await waitFor(() => document.querySelector(`[data-chat-entry="${id}"]`));
        entry.scrollIntoView({ block: 'nearest' });
    }
    document.documentElement.dataset.marrakechFeedbackReady = scene.id;
}

if (scene && query.get('mode') === 'view' && location.pathname.startsWith('/dev/marrakech/')) {
    open().catch(error => {
        document.documentElement.dataset.marrakechFeedbackError = error.message;
        console.error(error);
    });
}
