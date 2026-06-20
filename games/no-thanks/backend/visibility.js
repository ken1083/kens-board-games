import { CARD_SCORE_VISIBILITY, DISPLAY, GAME_PHASES } from '../shared/constants.js';
import { calculateCardScore, calculatePlayerScore } from './scoring.js';

export function getPublicState(gameState, viewerPlayerId) {
    if (!gameState) return gameState;

    const {
        deck,
        removedCards,
        ...publicState
    } = gameState;

    const hiddenTokens = gameState.settings?.hiddenTokens ?? true;
    const cardScoreVisibility = gameState.settings?.cardScoreVisibility
        ?? CARD_SCORE_VISIBILITY.HIDDEN;
    const isGameOver = gameState.phase === GAME_PHASES.GAME_OVER;

    const players = Array.isArray(gameState.players)
        ? gameState.players.map(player => redactPlayer(player, {
            viewerPlayerId,
            hiddenTokens,
            cardScoreVisibility,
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

// Per-player redaction of the three display fields (cardScore / chips / score).
// Cards themselves are always public (they sit face-up on the table, as in the
// physical game), so card-score hiding is only about NOT auto-summing them.
//
//   cardScore: number | '?'          ('?' = exists but hidden from this viewer)
//   chips    : number | '?'
//   score    : number | '-'          ('-' = not computable for this viewer)
function redactPlayer(player, { viewerPlayerId, hiddenTokens, cardScoreVisibility, isGameOver }) {
    const isSelf = player.id === viewerPlayerId;
    const out = { ...player };

    // Game over: reveal everything so the table can confirm the result.
    if (isGameOver) {
        out.cardScore = calculateCardScore(player.cards);
        out.chips = player.chips;
        out.score = calculatePlayerScore(player);
        return out;
    }

    const cardKnown = cardScoreVisibility === CARD_SCORE_VISIBILITY.PUBLIC
        || (cardScoreVisibility === CARD_SCORE_VISIBILITY.SELF && isSelf);
    const tokenKnown = !hiddenTokens || isSelf;

    out.cardScore = cardKnown ? calculateCardScore(player.cards) : DISPLAY.MASKED;
    out.chips = tokenKnown ? player.chips : DISPLAY.MASKED;
    // Total score needs BOTH halves known; otherwise there is nothing meaningful
    // to show (and showing a partial number would leak the hidden half).
    out.score = (cardKnown && tokenKnown)
        ? calculatePlayerScore(player)
        : DISPLAY.NOT_APPLICABLE;

    return out;
}
