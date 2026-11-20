import { SERVER_EVENTS } from '../../../../shared/events.js';
import { socket } from '../../src/core/services/socket.js';
import { reviewBoardState, tiedDeadlock } from './feedback-scenes.mjs';
import { cellSelector } from './board-scenes.mjs';

const query = new URLSearchParams(location.search);
const scene = query.get('treasureReview');

async function waitFor(find) {
    const deadline = Date.now() + 10000;
    while (Date.now() < deadline) {
        const element = find();
        if (element) return element;
        await new Promise(resolve => setTimeout(resolve, 50));
    }
    throw new Error('Treasure Hunt audit scene did not load: ' + scene);
}

async function open() {
    if (query.get('mode') !== 'view' || !location.pathname.startsWith('/dev/treasure-hunt/')) return;
    await waitFor(() => window.__dev?.getState() && document.querySelector('.th-board')
        && socket.listeners(SERVER_EVENTS.GAME_STATE_UPDATED).length);
    if (scene === 'tie') {
        const state = tiedDeadlock();
        window.__dev.inject(SERVER_EVENTS.GAME_STATE_UPDATED, reviewBoardState(state, window.__dev.getState()));
        await waitFor(() => document.querySelector('dialog[open] tbody')?.textContent.includes('Alice'));
    } else {
        if (scene === 'confirmed-treasure') window.__dev.seek(2);
        const coords = scene === 'confirmed-treasure' ? [[9, 9]] : [[1, 4], [5, 5]];
        const cells = coords.map(pos => document.querySelector(cellSelector(pos)));
        if (scene === 'confirmed-treasure') await waitFor(() => cells[0].querySelector('[title]'));
        const readback = document.createElement('aside');
        readback.style.cssText = 'position:fixed;z-index:10000;bottom:64px;left:16px;right:16px;margin:auto;max-width:440px;padding:12px;border:1px solid #d0b17d;border-radius:12px;background:#fffbec;color:#3a2a20;font:14px/1.5 system-ui;pointer-events:none';
        const show = () => {
            readback.replaceChildren(...cells.flatMap(cell => {
                const aria = document.createElement('div');
                aria.textContent = 'ARIA · ' + cell.getAttribute('aria-label');
                const title = cell.querySelector('[title]')?.title;
                if (!title) return [aria];
                const hover = document.createElement('div');
                hover.textContent = 'Hover · ' + title;
                return [aria, hover];
            }));
        };
        show();
        new MutationObserver(show).observe(document.querySelector('.th-board'), {
            subtree: true, attributes: true, attributeFilter: ['aria-label', 'title'],
        });
        document.body.append(readback);
    }
    document.documentElement.dataset.treasureReviewReady = scene;
}

open().catch(error => {
    document.documentElement.dataset.treasureReviewError = error.message;
    console.error(error);
});
