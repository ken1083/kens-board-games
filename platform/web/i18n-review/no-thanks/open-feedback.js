import { SERVER_EVENTS } from '../../../../shared/events.js';
import { socket } from '../../src/core/services/socket.js';
import { feedbackSample, feedbackScenes } from './feedback-scenes.mjs';

const query = new URLSearchParams(location.search);
const scene = feedbackScenes.find(candidate => candidate.id === query.get('noThanksFeedback'));
const legacy = query.has('legacyFeedback');
const visible = element => element?.getClientRects().length > 0;

async function waitFor(find) {
    const deadline = Date.now() + 12000;
    while (Date.now() < deadline) {
        const value = find();
        if (value) return value;
        await new Promise(resolve => setTimeout(resolve, 50));
    }
    throw new Error(`No Thanks feedback scene unavailable: ${scene.id}`);
}

async function open() {
    const seed = await waitFor(() => document.querySelector('.nt-shell')
        && socket.listeners(SERVER_EVENTS.GAME_STATE_UPDATED).length && window.__dev?.getState());
    const sample = feedbackSample(scene, seed.players.map(player => player.id));
    await waitFor(() => {
        if (document.querySelector('.nt-who')?.textContent === sample.state.players[0].name) return true;
        window.__dev.inject(SERVER_EVENTS.GAME_STATE_UPDATED, sample.state);
        return false;
    });
    if (sample.state.phase === 'GAME_OVER') {
        await waitFor(() => {
            const close = document.querySelector('dialog[open] .nt-ranking header button');
            if (close) { close.click(); return false; }
            return document.querySelector('.nt-results-trigger');
        });
    }
    if (scene.error) {
        const { error, code } = sample.failure;
        const handlers = await waitFor(() => {
            const listeners = socket.listeners(SERVER_EVENTS.GAME_ERROR);
            return listeners.length && listeners;
        });
        handlers.forEach(handler => handler(error, legacy ? undefined : code));
        await waitFor(() => document.querySelector('[data-toast-type="error"]'));
    } else {
        await waitFor(() => {
            if (visible(document.querySelector('.cp-root [data-chat-scroll]'))) return true;
            [...document.querySelectorAll('[data-game-hub-trigger]')].find(visible)?.click();
            return false;
        });
        const historyId = 'no-thanks-feedback-review';
        const entries = legacy ? sample.legacy.map(text => ({ text })) : sample.entries;
        const messages = entries.map((entry, index) => ({
            ...entry, id: `${scene.id}-${index + 1}`, historyId, seq: index + 1, isSystem: true, gameId: 'no-thanks',
        }));
        window.__dev.inject(SERVER_EVENTS.CHAT_HISTORY, {
            roomId: seed.roomId?.toUpperCase(), gameId: 'no-thanks', historyId, firstSeq: 1, latestSeq: messages.length, messages,
        });
        const target = await waitFor(() => document.querySelector(`[data-chat-entry="${scene.id}-1"]`));
        target.scrollIntoView({ block: 'nearest' });
    }
    document.documentElement.dataset.noThanksFeedbackReady = scene.id;
}

if (scene && query.get('mode') === 'view') open().catch(error => console.error(error));
