import { CARD_TYPES, DISGRACES } from './constants.js';

export function scorePlayer(player) {
    let base = player.tableau.filter(card => card.type === CARD_TYPES.LUXURY)
        .reduce((total, card) => total + card.value, 0);
    base -= 5 * player.tableau.filter(card => card.disgrace === DISGRACES.PASSE).length;
    base *= 2 ** player.tableau.filter(card => card.type === CARD_TYPES.PRESTIGE).length;
    if (player.tableau.some(card => card.disgrace === DISGRACES.SCANDALE)) base *= 0.5;
    return base;
}
