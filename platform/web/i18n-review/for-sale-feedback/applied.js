// Isolated inbound fixtures. Text is rendered by the production dictionaries and components.
import draft from './copy-draft.json';
import { feedbackSample } from './samples.js';
import { SERVER_EVENTS } from '../../../../shared/events.js';
import { socket } from '../../src/core/services/socket.js';
import { translate } from '../../src/i18n/runtime.js';

const query = new URLSearchParams(location.search);
const followupEntries = [
    { id: 'player-passed-free', kind: 'record', key: 'records.playerPassed' },
    { id: 'player-passed-paid', kind: 'record', key: 'records.playerPassed' },
    { id: 'sale-zero-check', kind: 'record', key: 'records.saleResults' },
];
const entry = [...draft.entries, ...followupEntries].find(item => item.id === query.get('feedbackScene'));
const locale = query.get('locale') || 'en';
const visible = node => node?.getClientRects().length;
async function waitFor(find) {
    const deadline = Date.now() + 15000;
    while (Date.now() < deadline) {
        const node = find();
        if (node) return node;
        await new Promise(resolve => setTimeout(resolve, 50));
    }
    throw new Error('Applied For Sale feedback fixture did not become ready.');
}
async function show() {
    if (!entry || query.get('mode') !== 'view') return;
    await waitFor(() => window.__dev?.getState() && document.querySelector('.fs-shell'));
    document.querySelector('.fs-modal-backdrop[open] button[aria-label="' + translate('for-sale:rankings.closeRankings', locale) + '"]')?.click();
    const sample = feedbackSample(entry);
    if (entry.kind === 'error') {
        socket.listeners(SERVER_EVENTS.GAME_ERROR).forEach(listener => listener(sample.error, sample.code));
        await waitFor(() => document.querySelector('[data-toast-type="error"]'));
    } else {
        if (!visible(document.querySelector('.cp-root [data-chat-scroll]'))) {
            (await waitFor(() => [...document.querySelectorAll('[data-game-hub-trigger]')].find(visible))).click();
        }
        await waitFor(() => visible(document.querySelector('.cp-root [data-chat-scroll]')));
        socket.listeners(SERVER_EVENTS.NEW_CHAT_MESSAGE).forEach(listener => listener({
            ...sample, id: 'feedback-applied-' + entry.id, historyId: 'feedback-applied', seq: 1,
            roomId: 'DEV', gameId: 'for-sale', isSystem: true, sender: '系统', time: Date.UTC(2026, 10, 19, 10, 0),
        }));
        const row = await waitFor(() => document.querySelector(`[data-chat-entry="feedback-applied-${entry.id}"]`));
        row.scrollIntoView({ block: 'nearest' });
    }
    document.documentElement.dataset.forSaleFeedbackApplied = entry.id;
}
show().catch(error => {
    document.documentElement.dataset.forSaleFeedbackAppliedError = error.message;
    console.error(error);
});
