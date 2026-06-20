import { MONEY_DECK, CARD_TYPES, DISGRACES } from '../shared/constants.js';

// 16 张身份牌：10 奢侈(1-10) + 3 声望(绿) + 3 耻辱(其中丑闻为绿)。
export function buildStatusDeck() {
    const cards = [];
    for (let v = 1; v <= 10; v++) {
        cards.push({ id: `lux${v}`, type: CARD_TYPES.LUXURY, value: v, green: false });
    }
    for (let i = 1; i <= 3; i++) {
        cards.push({ id: `prestige${i}`, type: CARD_TYPES.PRESTIGE, green: true });
    }
    cards.push({ id: 'fauxpas', type: CARD_TYPES.DISGRACE, disgrace: DISGRACES.FAUX_PAS, green: false });
    cards.push({ id: 'passe', type: CARD_TYPES.DISGRACE, disgrace: DISGRACES.PASSE, green: false });
    cards.push({ id: 'scandale', type: CARD_TYPES.DISGRACE, disgrace: DISGRACES.SCANDALE, green: true });
    return cards;
}

// Fisher-Yates，走注入 rng；返回新数组，不改输入。
export function shuffle(arr, rng = Math.random) {
    const a = arr.slice();
    for (let i = a.length - 1; i > 0; i--) {
        const j = Math.floor(rng() * (i + 1));
        [a[i], a[j]] = [a[j], a[i]];
    }
    return a;
}

export function makePlayer(playerId, name, seatIndex) {
    return {
        id: playerId,
        name,
        seatIndex,
        money: MONEY_DECK.slice(),
        bid: [],
        tableau: [],
        pendingFauxPas: false,
        castOut: false,
    };
}
