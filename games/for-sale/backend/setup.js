import {
    INITIAL_BILLS,
    PLAYER_COLORS,
    REMOVED_CARD_COUNTS,
} from '../shared/constants.js';

export function shuffle(cards, rng = Math.random) {
    const result = [...cards];
    for (let i = result.length - 1; i > 0; i--) {
        const j = Math.floor(rng() * (i + 1));
        [result[i], result[j]] = [result[j], result[i]];
    }
    return result;
}

export function makePlayer({ playerId, name }, seatIndex, playerCount) {
    return {
        id: playerId,
        name,
        seatIndex,
        color: PLAYER_COLORS[seatIndex % PLAYER_COLORS.length],
        bills: INITIAL_BILLS[playerCount],
        bid: 0,
        properties: [],
        playedProperty: null,
        checks: [],
    };
}

export function buildDecks(playerCount, rng = Math.random) {
    const propertyDeck = shuffle(
        Array.from({ length: 30 }, (_, index) => index + 1),
        rng,
    );
    const checkDeck = shuffle([
        0, 0, 2, 2, 3, 3, 4, 4, 5, 5, 6, 6, 7, 7, 8, 8,
        9, 9, 10, 10, 11, 11, 12, 12, 13, 13, 14, 14, 15, 15,
    ], rng);
    const removeCount = REMOVED_CARD_COUNTS[playerCount];
    propertyDeck.splice(0, removeCount);
    checkDeck.splice(0, removeCount);
    return { propertyDeck, checkDeck };
}
