import { SERVER_EVENTS } from '../../../../shared/events.js';

const step = new URLSearchParams(location.search).get('marrakechReview');

async function waitFor(find) {
    const deadline = Date.now() + 10000;
    while (Date.now() < deadline) {
        const value = find();
        if (value) return value;
        await new Promise(resolve => setTimeout(resolve, 40));
    }
    throw new Error(`Marrakech review state unavailable: ${step}`);
}

async function closeRankings() {
    await waitFor(() => {
        const dialog = document.querySelector('dialog[open]');
        if (!dialog) return document.querySelector('#marrakech-ranking-trigger');
        dialog.querySelector('button')?.click();
        return null;
    });
}

async function open() {
    if (step === 'loading') {
        document.documentElement.dataset.marrakechReviewReady = step;
        return;
    }
    await waitFor(() => window.__dev?.getState() && document.querySelector('[data-board="marrakech"]'));
    if (step === 'direction') {
        await waitFor(() => {
            const button = document.querySelector('[data-marrakech-direction]:enabled');
            if (button?.getAttribute('aria-pressed') === 'true') return button;
            button?.click();
            return null;
        });
    } else if (step === 'roll') {
        (await waitFor(() => document.querySelector('[data-marrakech-confirm]:enabled'))).click();
        await waitFor(() => document.querySelector('[data-action-dock] [aria-busy="true"]'));
    } else if (step === 'rug-one' || step === 'rug-two') {
        const targetCount = step === 'rug-two' ? 2 : 1;
        await waitFor(() => {
            const selectedCount = document.querySelectorAll('[data-marrakech-cell][aria-pressed="true"]').length;
            if (selectedCount === targetCount) return true;
            // The initial scenario frame can clear a click made during mount.
            document.querySelector('[data-marrakech-cell]:enabled[aria-pressed="false"]')?.click();
            return false;
        });
    } else if (step === 'end') {
        await closeRankings();
    } else if (step === 'payment-shortfall' || step === 'rankings-empty') {
        const state = structuredClone(window.__dev.getState());
        if (step === 'payment-shortfall') state.players[state.turnIndex].dirhams = 1;
        else state.finalScores = [];
        window.__dev.inject(SERVER_EVENTS.GAME_STATE_UPDATED, state);
    } else if (step === 'long-name') {
        const state = structuredClone(window.__dev.getState());
        const name = 'W'.repeat(15);
        state.players[state.turnIndex].name = name;
        await waitFor(() => {
            if (document.querySelector('[data-dock-region="phase"]')?.textContent.includes(name)) return true;
            window.__dev.inject(SERVER_EVENTS.GAME_STATE_UPDATED, state);
            return false;
        });
    } else if (step === 'rank-states' || step === 'singular-score') {
        const state = structuredClone(window.__dev.getState());
        const bankrupt = state.finalScores.find(row => row.isBankrupt);
        bankrupt.name = 'Chi';
        state.players.find(player => player.id === bankrupt.playerId).name = bankrupt.name;
        if (step === 'singular-score') {
            const runnerUp = state.finalScores.find(row => !row.isWinner && !row.isBankrupt);
            Object.assign(runnerUp, { dirhams: 1, rugCells: 1, points: 2 });
            state.players.find(player => player.id === runnerUp.playerId).dirhams = 1;
            const rugCells = state.board.flatMap((row, r) => row.flatMap((cell, c) =>
                cell?.ownerId === runnerUp.playerId ? [[r, c]] : []));
            for (const [r, c] of rugCells.slice(1)) state.board[r][c] = null;
        }
        await waitFor(() => {
            if (document.querySelector('dialog[open] .marrakech-ranking-player-name[title="Chi"]')) return true;
            window.__dev.inject(SERVER_EVENTS.GAME_STATE_UPDATED, state);
            return false;
        });
        if (step === 'singular-score') await closeRankings();
    } else if (step === 'invalid') {
        // Empty game data drives the existing board fallback via the same preview
        // event used by other game review pages.
        window.__dev.inject(SERVER_EVENTS.GAME_STATE_UPDATED, {});
        await waitFor(() => !document.querySelector('[data-board="marrakech"]'));
    }
    document.documentElement.dataset.marrakechReviewReady = step;
}

if (step && location.pathname.startsWith('/dev/marrakech/')) {
    open().catch(error => {
        document.documentElement.dataset.marrakechReviewError = error.message;
        console.error(error);
    });
}
