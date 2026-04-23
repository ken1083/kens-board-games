import { FORMATIONS } from './constants.js';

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

    if (isSameSuit && isSequence) return { type: FORMATIONS.WEDGE, sum: sumValues(values) }; // 同花顺
    if (isSameValue) return { type: FORMATIONS.PHALANX, sum: sumValues(values) }; // 三条
    if (isSameSuit) return { type: FORMATIONS.BATTALION, sum: sumValues(values) }; // 同花
    if (isSequence) return { type: FORMATIONS.SKIRMISH, sum: sumValues(values) }; // 顺子

    return { type: FORMATIONS.RUBBLE, sum: sumValues(values) }; // 杂牌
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
 * Simplified "Best Possible" for opponent
 */
export function getBestPossibleFormation(currentCards, unusableCards) {
    // Current simple version: assume best case if not 3 cards
    return { type: FORMATIONS.WEDGE, sum: 30 };
}

/**
 * Helper to sum values
 */
export function sumValues(arr) {
    return arr.reduce((a, b) => a + b, 0);
}
