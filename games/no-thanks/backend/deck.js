import { CARD_RANGE, SETUP } from '../shared/constants.js';

export function buildFullDeck() {
    return Array.from(
        { length: CARD_RANGE.MAX - CARD_RANGE.MIN + 1 },
        (_, index) => CARD_RANGE.MIN + index
    );
}

export function shuffleInPlace(cards, rng = Math.random) {
    for (let i = cards.length - 1; i > 0; i--) {
        const j = Math.floor(rng() * (i + 1));
        [cards[i], cards[j]] = [cards[j], cards[i]];
    }
    return cards;
}

export function createRoundDeck(rng = Math.random) {
    const cards = shuffleInPlace(buildFullDeck(), rng);
    const removedCards = cards.splice(0, SETUP.REMOVED_CARDS);

    return {
        deck: cards,
        removedCards,
    };
}

export function drawTopCard(gameState) {
    if (!Array.isArray(gameState.deck) || gameState.deck.length === 0) {
        return null;
    }
    return gameState.deck.shift();
}
