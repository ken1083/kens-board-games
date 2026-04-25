import { FORMATIONS, TROOP_SUITS, TROOP_VALUES } from './constants.js';

/**
 * Evaluate a 3-card formation
 */
export function evaluateFormation(cards) {
    if (cards.length !== 3) return { type: FORMATIONS.RUBBLE, sum: 0 }; // 杂牌

    const values = cards.map(c => c.value).sort((a, b) => a - b);
    const suits = cards.map(c => c.suit);

    const isSameSuit = suits.every(s => s === suits[0]); // 同花
    const isSequence = (values[1] === values[0] + 1 && values[2] === values[1] + 1); // 顺子
    const isSameValue = (values[0] === values[1] && values[1] === values[2]); // 三条

    if (isSameSuit && isSequence) return { type: FORMATIONS.WEDGE, sum: sumValues(values), cards }; // 同花顺
    if (isSameValue) return { type: FORMATIONS.PHALANX, sum: sumValues(values), cards }; // 三条
    if (isSameSuit) return { type: FORMATIONS.BATTALION, sum: sumValues(values), cards }; // 同花
    if (isSequence) return { type: FORMATIONS.SKIRMISH, sum: sumValues(values), cards }; // 顺子

    return { type: FORMATIONS.RUBBLE, sum: sumValues(values), cards }; // 杂牌
}

/**
 * Compare two formations
 * Returns > 0 if f1 > f2, < 0 if f1 < f2, 0 if equal
 */
export function compareFormations(f1, f2, completedOrder) {
    if (f1.type.strength !== f2.type.strength) {
        return f1.type.strength - f2.type.strength;
    }
    if (f1.sum !== f2.sum) {
        return f1.sum - f2.sum;
    }

    // Tie-breaker: first to complete
    // In practice, this needs to be checked against the completedOrder array
    const f1Index = completedOrder.indexOf(f1.playerId);
    const f2Index = completedOrder.indexOf(f2.playerId);
    return f2Index - f1Index;
}

/**
 * Calculate the best possible formation an opponent can make
 * given their current cards and the pool of cards not in the deck.
 */
export function getBestPossibleFormation(currentCards, unusableCards) {
    if (currentCards.length >= 3) return evaluateFormation(currentCards);

    const allCards = getAllCards();

    const unusableIds = new Set(unusableCards.map(c => c.id));
    const currentIds = new Set(currentCards.map(c => c.id));
    const available = allCards.filter(c => !unusableIds.has(c.id) && !currentIds.has(c.id));

    // Internal helper to compare results
    let best = { type: FORMATIONS.RUBBLE, sum: 0 };
    const updateBest = (candidate) => {
        if (compareFormations(candidate, best, []) > 0) {
            best = candidate;
        }
    };

    // 2. Exhaustive search based on missing cards
    if (currentCards.length === 2) {
        for (const c1 of available) {
            updateBest(evaluateFormation([...currentCards, c1]));
        }
    } else if (currentCards.length === 1) {
        for (let i = 0; i < available.length; i++) {
            for (let j = i + 1; j < available.length; j++) {
                updateBest(evaluateFormation([...currentCards, available[i], available[j]]));
            }
        }
    } else if (currentCards.length === 0) {
        // Optimized check for empty slot:
        // Strength 5: Wedge
        for (let v = 10; v >= 3; v--) {
            for (const suit of TROOP_SUITS) {
                const id1 = `${suit}_${v}`, id2 = `${suit}_${v - 1}`, id3 = `${suit}_${v - 2}`;
                if (!unusableIds.has(id1) && !unusableIds.has(id2) && !unusableIds.has(id3)) {
                    return { 
                        type: FORMATIONS.WEDGE, 
                        sum: v + v - 1 + v - 2,
                        cards: [
                            { suit, value: v, id: id1 },
                            { suit, value: v - 1, id: id2 },
                            { suit, value: v - 2, id: id3 }
                        ]
                    };
                }
            }
        }
        // Strength 4: Phalanx
        for (let v = 10; v >= 1; v--) {
            const availableSuits = TROOP_SUITS.filter(suit => !unusableIds.has(`${suit}_${v}`));
            if (availableSuits.length >= 3) {
                return { 
                    type: FORMATIONS.PHALANX, 
                    sum: v * 3,
                    cards: availableSuits.slice(0, 3).map(suit => ({ suit, value: v, id: `${suit}_${v}` }))
                };
            }
        }
        // Strength 3: Battalion
        for (const suit of TROOP_SUITS) {
            const suitAvailable = available.filter(c => c.suit === suit).sort((a, b) => b.value - a.value);
            if (suitAvailable.length >= 3) {
                updateBest({ 
                    type: FORMATIONS.BATTALION, 
                    sum: suitAvailable[0].value + suitAvailable[1].value + suitAvailable[2].value,
                    cards: suitAvailable.slice(0, 3)
                });
            }
        }
        if (best.type.strength === FORMATIONS.BATTALION.strength) return best;

        // Strength 2: Skirmish
        for (let v = 10; v >= 3; v--) {
            const s1 = TROOP_SUITS.find(s => !unusableIds.has(`${s}_${v}`));
            const s2 = TROOP_SUITS.find(s => !unusableIds.has(`${s}_${v - 1}`));
            const s3 = TROOP_SUITS.find(s => !unusableIds.has(`${s}_${v - 2}`));
            
            if (s1 && s2 && s3) {
                return { 
                    type: FORMATIONS.SKIRMISH, 
                    sum: v + v - 1 + v - 2,
                    cards: [
                        { suit: s1, value: v, id: `${s1}_${v}` },
                        { suit: s2, value: v - 1, id: `${s2}_${v - 1}` },
                        { suit: s3, value: v - 2, id: `${s3}_${v - 2}` }
                    ]
                };
            }
        }
        // Strength 1: Rubble
        if (available.length >= 3) {
            available.sort((a, b) => b.value - a.value);
            return { 
                type: FORMATIONS.RUBBLE, 
                sum: available[0].value + available[1].value + available[2].value,
                cards: available.slice(0, 3)
            };
        }
    }

    return best;
}

/**
 * Helper to sum values
 */
export function sumValues(arr) {
    return arr.reduce((a, b) => a + b, 0);
}

/**
 * Generate all cards in a standard deck
 */
export function getAllCards() {
    const deck = [];
    TROOP_SUITS.forEach(suit => {
        TROOP_VALUES.forEach(value => {
            deck.push({ suit, value, id: `${suit}_${value}` });
        });
    });
    return deck;
}

/**
 * Format a single card for display
 */
export function formatCard(card) {
    if (!card) return "NULL";
    return `${card.suit} ${card.value}`;
}

/**
 * Format a list of cards for display
 */
export function formatCards(cards) {
    if (!cards || cards.length === 0) return "NOTHING";
    return cards.map(c => formatCard(c)).join(' & ');
}
