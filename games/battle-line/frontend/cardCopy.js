import { TACTICS_CARDS, TROOP_SUITS } from '../shared/constants.js';

export function getBattleLineCardName(card, t) {
    if (Object.hasOwn(TACTICS_CARDS, card?.id)) {
        return t(`tactics.${card.id}`);
    }
    if (TROOP_SUITS.includes(card?.suit)) {
        return t('cards.troop', { suit: t(`suits.${card.suit}`), value: card.value });
    }
    return t('cards.unknown');
}
