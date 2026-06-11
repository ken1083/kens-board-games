import { GAME_PHASES } from '../shared/constants.js';
import { calculateCardScore, calculatePlayerScore } from './scoring.js';

export function getPublicState(gameState, viewerPlayerId) {
    if (!gameState) return gameState;

    const {
        deck,
        removedCards,
        ...publicState
    } = gameState;

    const hiddenTokens = gameState.settings?.hiddenTokens ?? true;
    const liveScoring = gameState.settings?.liveScoring ?? false;
    const isGameOver = gameState.phase === GAME_PHASES.GAME_OVER;

    const players = Array.isArray(gameState.players)
        ? gameState.players.map(player => redactPlayer(player, {
            viewerPlayerId,
            hiddenTokens,
            liveScoring,
            isGameOver,
        }))
        : gameState.players;

    return {
        ...publicState,
        players,
        deckRemaining: Array.isArray(deck) ? deck.length : 0,
        removedCardCount: Array.isArray(removedCards) ? removedCards.length : 0,
    };
}

function redactPlayer(player, { viewerPlayerId, hiddenTokens, liveScoring, isGameOver }) {
    const isSelf = player.id === viewerPlayerId;
    const out = { ...player };

    if (hiddenTokens && !isSelf && !isGameOver) {
        out.chips = '?';
    }

    if (isGameOver) {
        out.score = calculatePlayerScore(player);
        return out;
    }

    if (!liveScoring) {
        delete out.score;
        return out;
    }

    out.score = hiddenTokens
        ? calculateCardScore(player.cards)
        : calculatePlayerScore(player);
    return out;
}
