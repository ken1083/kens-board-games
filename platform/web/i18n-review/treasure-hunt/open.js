import { SERVER_EVENTS } from '../../../../shared/events.js';
import { translate } from '../../src/i18n/runtime.js';
import { cellSelector, scenes } from './board-scenes.mjs';

const query = new URLSearchParams(location.search);
const scene = scenes.find(entry => entry.id === query.get('treasureBoardScene'));

async function waitFor(description, find) {
    const deadline = Date.now() + 10000;
    while (Date.now() < deadline) {
        const value = find();
        if (value) return value;
        await new Promise(resolve => setTimeout(resolve, 50));
    }
    throw new Error(`Treasure Hunt review scenario did not reach ${description}.`);
}

async function open() {
    if (!scene || query.get('mode') !== 'view' || !location.pathname.startsWith('/dev/treasure-hunt/')) return;
    await waitFor('the board', () => window.__dev?.getState() && document.querySelector('.th-board'));
    if (scene.select) {
        await waitFor('the cell confirmation', () => {
            const button = document.querySelector('[data-treasure-confirm]');
            if (button) return button;
            // The scenario's first authoritative frame can clear a just-made preview.
            document.querySelector(`${cellSelector(scene.select)}:enabled`)?.click();
            return null;
        });
    } else if (scene.closeRankings) {
        const label = translate('treasure-hunt:rankings.close', query.get('locale'));
        const close = await waitFor('the rankings dialog', () => [...document.querySelectorAll('dialog[open] button')]
            .find(button => button.getAttribute('aria-label') === label));
        close.click();
        await waitFor('the rankings trigger', () => document.querySelector('[data-treasure-rankings]'));
    } else if (scene.invalid) {
        await waitFor('the invalid-data message', () => {
            const alert = document.querySelector('[role="alert"]');
            if (alert) return alert;
            window.__dev.inject(SERVER_EVENTS.GAME_STATE_UPDATED, {});
            return null;
        });
    }
    document.documentElement.dataset.treasureBoardReady = scene.id;
}

open().catch(error => {
    document.documentElement.dataset.treasureBoardError = error.message;
    console.error(error);
});
