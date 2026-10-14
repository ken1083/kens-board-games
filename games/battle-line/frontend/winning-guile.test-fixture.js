import engine from '../backend/engine.js';
import { getAllCards } from '../shared/validators.js';
import { TACTICS_CARDS } from '../shared/constants.js';

// Conserved test fixture, not a complete-match replay.
export function winningGuileState(ids, guile) {
    const [A, B] = ids;
    const state = engine.initializeGame(ids.map(playerId => ({ playerId, name: playerId === A ? 'A' : 'B' })), { settings: { mode: 'TACTICS' } });
    const deck = getAllCards();
    const take = (suit, values) => values.map(value => deck.splice(deck.findIndex(card => card.suit === suit && card.value === value), 1)[0]);
    for (const [index, aSuit, aValues, bSuit, bValues] of [
        [0, 'Black', [7, 8, 9], 'Green', [1, 2, 3]],
        [2, 'Orange', [7, 8, 9], 'Green', [4, 5, 6]],
        [4, 'Purple', [7, 8, 9], 'Teal', [1, 2, 3]],
        [6, 'Teal', [7, 8, 9], 'Orange', [1, 2, 3]],
    ]) {
        Object.assign(state.flags[index], { status: 'P1_CLAIMED', claimedBy: A, completedOrder: [A, B], cards: { [A]: take(aSuit, aValues), [B]: take(bSuit, bValues) } });
    }
    state.flags[8].cards[A] = take('Black', [3, 4]);
    state.flags[8].cards[B] = take('Pink', [1, 2, 3]);
    state.flags[8].completedOrder = [B];
    state.flags[1].cards[guile === 'REDEPLOY' ? A : B] = take('Black', [5]);
    state.players[A].hand = [TACTICS_CARDS[guile], ...deck.splice(0, 6)];
    state.players[B].hand = deck.splice(0, 7);
    state.players[A].claimedCount = 4;
    state.troopDeck = deck;
    state.tacticsDeck = Object.values(TACTICS_CARDS).filter(card => card.id !== guile);
    state.turn = A;
    return state;
}
