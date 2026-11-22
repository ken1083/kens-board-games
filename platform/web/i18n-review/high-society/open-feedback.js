import { CLIENT_EVENTS, SERVER_EVENTS } from '../../../../shared/events.js';
import { socket, SOCKET_ACK_TIMEOUT_MS } from '../../src/core/services/socket.js';
import { translate } from '../../src/i18n/runtime.js';
import { scenes } from './feedback-scenes.mjs';
import engine from '../../../../games/high-society/backend/engine.js';

const query = new URLSearchParams(location.search);
const scene = scenes.find(item => item.id === query.get('highSocietyFeedback'));
const legacy = query.has('legacyFeedback');
const visible = element => element?.getClientRects().length > 0;

async function waitFor(find, limit = 15000) {
    const deadline = Date.now() + limit;
    while (Date.now() < deadline) {
        const value = find();
        if (value) return value;
        await new Promise(resolve => setTimeout(resolve, 60));
    }
    throw new Error(`High Society feedback scene unavailable: ${scene.id}`);
}

async function open() {
    await waitFor(() => document.querySelector('.hsm-shell [data-hs-action], .hsm-rankings-trigger')
        && socket.listeners(SERVER_EVENTS.GAME_ERROR).length);
    // On terminal review fixtures, dismiss the automatic ranking dialog.
    if (document.querySelector('.hsm-rankings-trigger')) {
        const dialog = await waitFor(() => document.querySelector('dialog[open]'));
        dialog.dispatchEvent(new Event('cancel', { cancelable: true }));
        await waitFor(() => !document.querySelector('dialog[open]'));
    }

    if (scene.error) {
        socket.emitEvent([SERVER_EVENTS.GAME_ERROR, scene.error.error, legacy ? undefined : scene.error.code]);
    } else if (scene.timeout) {
        if (legacy) {
            socket.emitEvent([SERVER_EVENTS.GAME_ERROR, '未能确认操作，请检查连接后重试。']);
        } else {
            await waitFor(() => socket.connected);
            // Let the initial live-room sync settle before withholding an action.
            await new Promise(resolve => setTimeout(resolve, 750));
            const pass = await waitFor(() => document.querySelector('[data-hs-action="pass"]:not(:disabled)'));
            const emit = socket.emit;
            socket.emit = function holdReviewAction(event, ...args) {
                if (event !== CLIENT_EVENTS.GAME_ACTION) return emit.call(this, event, ...args);
                this.flags = {};
                return this;
            };
            try {
                pass.click();
                await waitFor(() => document.querySelector('[data-toast-type="error"]'), SOCKET_ACK_TIMEOUT_MS + 3500);
            } finally {
                socket.emit = emit;
            }
        }
    } else if (scene.offline) {
        await waitFor(() => socket.connected && document.querySelector('[data-hs-action="pass"]:not(:disabled)'));
        if (scene.offline === 'automatic') {
            // Leave time to review the live notice before the next retry.
            socket.io.reconnectionDelay(30000);
            socket.io.reconnectionDelayMax(30000);
            socket.io.engine.close();
        } else {
            socket.disconnect();
        }
        await waitFor(() => document.querySelector('[data-offline-notice]'));
    } else {
        const frame = await waitFor(() => window.__dev?.getState());
        let records = frame.log;
        if (scene.finishReverse) {
            const replay = structuredClone(frame);
            // The view already contains exactly the public bid data used by PASS.
            // Use a tiny synthetic deck and empty wallets in this detached replay.
            replay.deck = [{ id: 'review-lux1', type: 'LUXURY', value: 1 }];
            replay.players.forEach(player => { player.money = []; });
            records = engine.processAction(replay, replay.players[replay.active].id, {
                type: 'PASS', payload: { actionSeq: replay.actionSeq },
            }).chatMessages;
        }
        const picked = scene.lastRecords ? records.slice(-scene.lastRecords)
            : scene.keys.map(key => records.findLast(entry => entry.message?.code === `highSociety.${key}`));
        if (picked.some(entry => !entry)) throw new Error(`Missing public record in ${scene.id}`);
        const locale = document.documentElement.lang;
        const findButton = () => [...document.querySelectorAll('.hsm-shell button')].find(button => visible(button)
            && (button.hasAttribute('data-game-hub-trigger') || button.getAttribute('aria-label') === translate('common:gameHub.openChat', locale)));
        if (!visible(document.querySelector('.cp-root [data-chat-scroll]'))) (await waitFor(findButton)).click();
        await waitFor(() => visible(document.querySelector('.cp-root [data-chat-scroll]')));
        const log = legacy ? picked.map(entry => entry.text) : picked;
        window.__dev.inject(SERVER_EVENTS.GAME_STATE_UPDATED, { ...frame, log });
        await waitFor(() => document.querySelectorAll('[data-chat-entry^="auction-"]').length === picked.length);
        document.querySelector('[data-chat-entry="auction-0"]').scrollIntoView({ block: 'start' });
        document.documentElement.dataset.highSocietyEntries = JSON.stringify(picked);
    }
    if (scene.error || scene.timeout) await waitFor(() => document.querySelector('[data-toast-type="error"].opacity-100'));
    document.documentElement.dataset.highSocietyFeedbackReady = scene.id;
}

if (scene && (query.get('mode') === 'view' || ((scene.timeout || scene.offline) && query.get('mode') === 'live'))) open().catch(error => {
    document.documentElement.dataset.highSocietyFeedbackError = error.message;
    console.error(error);
});
