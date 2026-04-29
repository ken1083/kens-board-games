import { FORMATIONS, TROOP_SUITS, TROOP_VALUES, GAME_CONFIG } from './constants.js';

/**
 * Evaluate a formation (3 or 4 cards depending on Mud)
 * @param {Array} cards - Current cards at the flag
 * @param {string} flagEnv - Environment (FOG, MUD, etc.)
 */
export function evaluateFormation(cards, flagEnv = 'NONE') {
    const requiredSize = flagEnv === 'MUD' ? 4 : 3;

    // If not full, it's garbage
    if (cards.length < requiredSize) {
        return { type: FORMATIONS.RUBBLE, sum: sumValues(cards.map(c => c.value || 0)), cards };
    }

    // Handle Wildcards (Morale Cards) — must resolve before any evaluation, including FOG
    const wildcards = cards.filter(c => c.type === 'MORALE');
    if (wildcards.length > 0) {
        return getBestWildcardCombo(cards, flagEnv);
    }

    // Fog: Only sum matters (no wildcards at this point)
    if (flagEnv === 'FOG') {
        const sum = sumValues(cards.map(c => c.value || 0));
        return { type: FORMATIONS.RUBBLE, sum, cards, isFog: true };
    }

    // Standard logic
    return calculateBasicType(cards);
}

/**
 * Get the strongest combination by recursively assigning values to wildcards
 */
function getBestWildcardCombo(cards, flagEnv) {
    const troops = cards.filter(c => !c.type);
    const wildcards = cards.filter(c => c.type === 'MORALE');

    // FOG fast-path: just assign max value each wild can take
    if (flagEnv === 'FOG') {
        const maxedCards = cards.map(c => {
            if (!c.type) return c;
            if (c.id === 'COMPANION_CAVALRY') return { ...c, value: 8 };
            if (c.id === 'SHIELD_BEARERS') return { ...c, value: 3 };
            return { ...c, value: 10 }; // Alexander / Darius
        });
        const sum = sumValues(maxedCards.map(c => c.value));
        return { type: FORMATIONS.RUBBLE, sum, cards: maxedCards, isFog: true };
    }

    let best = { type: FORMATIONS.RUBBLE, sum: 0, cards };

    const solve = (remainingWilds, currentAssignments) => {
        if (remainingWilds.length === 0) {
            const finalCards = [...troops, ...currentAssignments];

            // FOG: only sum matters, skip formation calculation
            let result;
            if (flagEnv === 'FOG') {
                const sum = sumValues(finalCards.map(c => c.value));
                result = { type: FORMATIONS.RUBBLE, sum, cards: finalCards, isFog: true };
            } else {
                result = calculateBasicType(finalCards);
            }

            if (result.type.strength > best.type.strength || (result.type.strength === best.type.strength && result.sum > best.sum)) {
                best = { ...result, cards: finalCards };
            }
            return;
        }

        const wild = remainingWilds[0];
        const nextWilds = remainingWilds.slice(1);

        // Define valid options for this wildcard type
        let validValues = TROOP_VALUES;
        let validSuits = TROOP_SUITS;

        if (wild.id === 'COMPANION_CAVALRY') {
            validValues = [8]; // companion cavalry can only be 8
        } else if (wild.id === 'SHIELD_BEARERS') {
            validValues = [1, 2, 3]; // shield bearers can only be 1, 2, 3
        }

        // Wildcards may represent any valid troop identity, including
        // one that duplicates an existing card (per official rules).
        for (const v of validValues) {
            for (const s of validSuits) {
                solve(nextWilds, [...currentAssignments, { ...wild, value: v, suit: s }]);
            }
        }
    };

    solve(wildcards, []);
    return best;
}


/**
 * Basic non-wildcard formation calculation
 */
function calculateBasicType(cards) {
    const values = cards.map(c => c.value).sort((a, b) => a - b);
    const suits = cards.map(c => c.suit);

    const isSameSuit = suits.every(s => s === suits[0]); // 同花

    // Sequence check (supports 3 or 4 cards)
    let isSequence = true; // 顺子
    for (let i = 0; i < values.length - 1; i++) {
        if (values[i + 1] !== values[i] + 1) {
            isSequence = false;
            break;
        }
    }

    const isSameValue = values.every(v => v === values[0]); // 三条/四条

    if (isSameSuit && isSequence) return { type: FORMATIONS.WEDGE, sum: sumValues(values), cards }; // 同花顺
    if (isSameValue) return { type: FORMATIONS.PHALANX, sum: sumValues(values), cards }; // 三条/四条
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
    // if f1 complete first, f1Index is smaller than f2Index
    const f1Index = completedOrder.indexOf(f1.playerId);
    const f2Index = completedOrder.indexOf(f2.playerId);
    if (f1Index === -1 && f2Index === -1) return 0;
    if (f1Index === -1) return -1; // f1 not completed, f2 wins
    if (f2Index === -1) return 1;  // f2 not completed, f1 wins
    return f2Index - f1Index;
}

/**
 * Calculate the best possible formation an opponent can make
 * given their current cards and the pool of cards not in the deck.
 * NOTE: Unplayed Tactic cards are ignored for proof logic per user request.
 * 
 * @param {Array} currentCards - The cards currently held by the opponent
 * @param {Array} unusableCards - The cards that are not in the deck (played or discarded)
 * @param {string} flagEnv - The environment of the flag
 * @returns {Object} The best possible formation the opponent can make
 */
export function getBestPossibleFormation(currentCards, unusableCards, flagEnv = 'NONE') {
    const requiredSize = flagEnv === 'MUD' ? GAME_CONFIG.CARDS_PER_FLAG_MUD : GAME_CONFIG.CARDS_PER_FLAG;
    if (currentCards.length >= requiredSize) return evaluateFormation(currentCards, flagEnv);

    // Filter out any Tactics cards from unusable pool to get pure Troop pool
    const visibleTroops = unusableCards.filter(c => !c.type);

    const allTroops = getAllCards(); // generate all troops
    const unusableIds = new Set(visibleTroops.map(c => c.id));
    const currentIds = new Set(currentCards.map(c => c.id));

    // Only Troops can be used for simulation
    const availableTroops = allTroops.filter(c => !unusableIds.has(c.id) && !currentIds.has(c.id));

    const needed = requiredSize - currentCards.length;

    // needed === 1 or 2: brute-force is fast enough
    if (needed <= 2) {
        let best = { type: FORMATIONS.RUBBLE, sum: 0 };
        const updateBest = (candidate) => {
            if (!best.type || compareFormations(candidate, best, []) > 0) best = candidate;
        };

        if (needed === 1) {
            for (const c of availableTroops) {
                updateBest(evaluateFormation([...currentCards, c], flagEnv));
            }
        } else {
            for (let i = 0; i < availableTroops.length; i++) {
                for (let j = i + 1; j < availableTroops.length; j++) {
                    updateBest(evaluateFormation([...currentCards, availableTroops[i], availableTroops[j]], flagEnv));
                }
            }
        }
        return best;
    }

    // needed >= 3 (normal empty flag, or MUD with 0-1 cards): use smart search
    return findBestFromPool(currentCards, availableTroops, requiredSize, flagEnv);
}

/**
 * Smart formation-priority search for large `needed` values (>= 3).
 * Checks from strongest to weakest formation type, avoiding O(n^3+) brute-force.
 *
 * @param {Array} currentCards - Existing cards at the flag (may include wildcards)
 * @param {Array} available - Pool of available troop cards to pick from
 * @param {number} size - Required formation size (3 or 4)
 * @param {string} env - Flag environment
 */
function findBestFromPool(currentCards, available, size, env) {
    const needed = size - currentCards.length;

    if (available.length < needed) {
        return { type: FORMATIONS.RUBBLE, sum: 0, cards: [] };
    }

    // FOG: only sum matters — just pick highest values
    if (env === 'FOG') {
        const sorted = [...available].sort((a, b) => b.value - a.value);
        const picked = sorted.slice(0, needed);
        const all = [...currentCards, ...picked];
        return { type: FORMATIONS.RUBBLE, sum: sumValues(all.map(c => c.value || 0)), cards: all, isFog: true };
    }

    // Separate existing troop cards from wildcards (morale cards)
    const existingTroops = currentCards.filter(c => !c.type);
    const wildcards = currentCards.filter(c => c.type === 'MORALE');

    // Build indexes
    const availBySuit = {};
    for (const s of TROOP_SUITS) availBySuit[s] = new Set();
    for (const c of available) availBySuit[c.suit].add(c.value);

    // 1. WEDGE (straight flush) — check highest sum first
    const wedge = findBestTypedFormation('WEDGE', existingTroops, wildcards, needed, availBySuit, size);
    if (wedge) return wedge;

    // 2. PHALANX (N of a kind)
    const phalanx = findBestPhalanx(existingTroops, wildcards, needed, available, size);
    if (phalanx) return phalanx;

    // 3. BATTALION (flush)
    const battalion = findBestTypedFormation('BATTALION', existingTroops, wildcards, needed, availBySuit, size);
    if (battalion) return battalion;

    // 4. SKIRMISH (straight)
    const skirmish = findBestTypedFormation('SKIRMISH', existingTroops, wildcards, needed, availBySuit, size);
    if (skirmish) return skirmish;

    // 5. RUBBLE — pick highest value cards
    const sorted = [...available].sort((a, b) => b.value - a.value);
    const picked = sorted.slice(0, needed);
    const all = [...currentCards, ...picked];
    return { type: FORMATIONS.RUBBLE, sum: sumValues(all.map(c => c.value)), cards: all };
}

/**
 * Get valid values for a wildcard based on its identity.
 */
function getWildValidValues(wild) {
    if (wild.id === 'COMPANION_CAVALRY') return [8];
    if (wild.id === 'SHIELD_BEARERS') return [1, 2, 3];
    return TROOP_VALUES; // Alexander, Darius — any value 1-10
}

/**
 * Check if wildcards can cover all mandatory values (bipartite matching).
 * With max 2 wildcards this is trivially small.
 */
function canWildsCoverAll(wildcards, values) {
    if (values.length === 0) return true;
    if (values.length > wildcards.length) return false;
    // Try assigning first value to each capable wild, recurse
    const [first, ...rest] = values;
    for (let i = 0; i < wildcards.length; i++) {
        // try to use i-th wild to cover the first value
        if (getWildValidValues(wildcards[i]).includes(first)) {
            // try to use remaining wilds to cover the rest of the values
            const remaining = [...wildcards.slice(0, i), ...wildcards.slice(i + 1)];
            if (canWildsCoverAll(remaining, rest)) return true;
        }
    }
    return false;
}

/**
 * Max number of gap values wildcards can cover (bipartite max-matching).
 */
function maxWildcardCoverage(wildcards, gapValues) {
    if (wildcards.length === 0 || gapValues.length === 0) return 0;
    const [wild, ...restWilds] = wildcards;
    const validVals = getWildValidValues(wild);
    // Option: skip this wild
    let best = maxWildcardCoverage(restWilds, gapValues);
    // Option: assign to each coverable gap
    for (let i = 0; i < gapValues.length; i++) {
        if (validVals.includes(gapValues[i])) {
            const remaining = [...gapValues.slice(0, i), ...gapValues.slice(i + 1)];
            best = Math.max(best, 1 + maxWildcardCoverage(restWilds, remaining));
        }
    }
    return best;
}

/**
 * Check if a WEDGE, BATTALION, or SKIRMISH can be formed.
 * - WEDGE: same suit + consecutive values
 * - BATTALION: same suit + any values (maximize sum)
 * - SKIRMISH: any suits + consecutive values
 */
function findBestTypedFormation(type, existingTroops, wildcards, needed, availBySuit, size) {
    const needSameSuit = (type === 'WEDGE' || type === 'BATTALION');
    const needConsecutive = (type === 'WEDGE' || type === 'SKIRMISH');

    // If same-suit required and existing troops have mixed suits → impossible
    if (needSameSuit && existingTroops.length > 1) {
        const s = existingTroops[0].suit;
        if (existingTroops.some(c => c.suit !== s)) return null;
    }

    // Determine which suits to try
    const suitsToTry = (needSameSuit && existingTroops.length > 0)
        ? [existingTroops[0].suit]
        : TROOP_SUITS;

    const existingVals = existingTroops.map(c => c.value);
    let bestSum = -1;
    let bestCards = null;

    if (needConsecutive) {
        // Try every consecutive window of `size` values
        for (let start = 1; start <= 11 - size; start++) {
            const window = [];
            for (let v = start; v < start + size; v++) window.push(v);

            // All existing troop values must fall within this window
            if (existingVals.some(v => v < start || v >= start + size)) continue;

            const existingSet = new Set(existingVals);
            const gaps = window.filter(v => !existingSet.has(v));
            // gaps.length = values we need to fill with wildcards + picks to fulfill the formation

            if (needSameSuit) {
                // WEDGE: each suit independently
                for (const suit of suitsToTry) {
                    const unavailGaps = gaps.filter(v => !availBySuit[suit].has(v));
                    const availGaps = gaps.filter(v => availBySuit[suit].has(v));
                    // All unavailable gaps must be coverable by wildcards
                    if (!canWildsCoverAll(wildcards, unavailGaps)) continue;
                    // Max gaps wildcards can cover (including avail ones)
                    const wildsCovered = maxWildcardCoverage(wildcards, gaps);
                    const picksNeeded = gaps.length - wildsCovered;
                    if (picksNeeded > needed) continue;
                    if (picksNeeded > availGaps.length) continue;

                    const sum = window.reduce((a, b) => a + b, 0);
                    if (sum > bestSum) {
                        bestSum = sum;
                        bestCards = window.map(v => ({ suit, value: v }));
                    }
                }
            } else {
                // SKIRMISH: any suit per value, just need the values to exist somewhere
                const unavailGaps = gaps.filter(v => !TROOP_SUITS.some(s => availBySuit[s].has(v)));
                const fillableGaps = gaps.filter(v => TROOP_SUITS.some(s => availBySuit[s].has(v)));
                if (!canWildsCoverAll(wildcards, unavailGaps)) continue;
                const wildsCovered = maxWildcardCoverage(wildcards, gaps);
                const picksNeeded = gaps.length - wildsCovered;
                if (picksNeeded > needed || picksNeeded > fillableGaps.length) continue;

                const sum = window.reduce((a, b) => a + b, 0);
                if (sum > bestSum) {
                    bestSum = sum;
                    bestCards = window.map(v => {
                        const existing = existingTroops.find(c => c.value === v);
                        if (existing) return existing;
                        // Try to find any suit that has this value in availBySuit
                        for (const s of TROOP_SUITS) {
                            if (availBySuit[s].has(v)) return { suit: s, value: v };
                        }
                        // Fallback to first suit if it's covered by a wildcard
                        return { suit: TROOP_SUITS[0], value: v };
                    });
                }
            }
        }
    } else {
        // BATTALION: same suit, any values — maximize sum
        for (const suit of suitsToTry) {
            // Existing troops of wrong suit can't be overridden
            if (existingTroops.some(c => c.suit !== suit)) continue;

            // Collect all values we can use in this suit: existing + available
            const existValsInSuit = existingTroops.filter(c => c.suit === suit).map(c => c.value);
            const availValsInSuit = [...availBySuit[suit]];

            // Total cards of this suit we can place = existing troops + available picks + wildcards
            const totalAvailValues = [...new Set([...existValsInSuit, ...availValsInSuit])];
            totalAvailValues.sort((a, b) => b - a); // descending

            // Wildcards fill remaining slots with their max possible values
            const wildMaxVals = wildcards.map(w => {
                const vals = getWildValidValues(w);
                return vals[vals.length - 1]; // max value this wild can take
            }).sort((a, b) => b - a);

            if (totalAvailValues.length + wildMaxVals.length < size) continue;
            const topVals = totalAvailValues.slice(0, size);
            // Fill remaining with actual wildcard max values
            let wildIdx = 0;
            while (topVals.length < size && wildIdx < wildMaxVals.length) {
                topVals.push(wildMaxVals[wildIdx++]);
            }
            if (topVals.length < size) continue;
            topVals.sort((a, b) => b - a);

            // Verify: picks from available ≤ needed
            const picksUsed = topVals.filter(v => !existValsInSuit.includes(v) && availValsInSuit.includes(v)).length;
            if (picksUsed > needed) continue;

            const sum = topVals.reduce((a, b) => a + b, 0);
            if (sum > bestSum) {
                bestSum = sum;
                bestCards = topVals.map(v => ({ suit, value: v }));
            }
        }
    }

    if (bestCards) {
        const formationType = type === 'WEDGE' ? FORMATIONS.WEDGE
            : type === 'BATTALION' ? FORMATIONS.BATTALION
                : FORMATIONS.SKIRMISH;
        return { type: formationType, sum: bestSum, cards: bestCards };
    }
    return null;
}

/**
 * Check if PHALANX (N of a kind) can be formed.
 */
function findBestPhalanx(existingTroops, wildcards, needed, available, size) {
    // All existing troops must have the same value
    if (existingTroops.length > 1) {
        const v = existingTroops[0].value;
        if (existingTroops.some(c => c.value !== v)) return null;
    }

    const lockedValue = existingTroops.length > 0 ? existingTroops[0].value : null;
    const valuesToTry = lockedValue !== null ? [lockedValue] : TROOP_VALUES;

    let bestSum = -1;
    let bestCards = null;

    for (const val of valuesToTry) {
        const matchingAvailable = available.filter(c => c.value === val);
        const matchingExisting = existingTroops.filter(c => c.value === val);
        const matchingUsableWilds = wildcards.filter(w => getWildValidValues(w).includes(val));
        
        const totalPossible = matchingExisting.length + matchingAvailable.length + matchingUsableWilds.length;
        if (totalPossible < size) continue;

        // How many we MUST take from available pool to reach 'size' (accounting for wildcards)
        const neededFromAvail = Math.max(0, size - matchingExisting.length - matchingUsableWilds.length);
        if (neededFromAvail > needed || neededFromAvail > matchingAvailable.length) continue;

        const sum = val * size;
        if (sum > bestSum) {
            bestSum = sum;
            // Build real cards for display
            bestCards = [...matchingExisting];
            for (let i = 0; i < neededFromAvail; i++) {
                bestCards.push(matchingAvailable[i]);
            }
            // Fill remaining with assignment-mocked wildcards
            let wildIdx = 0;
            while (bestCards.length < size && wildIdx < matchingUsableWilds.length) {
                const wild = matchingUsableWilds[wildIdx++];
                const usedSuits = new Set(bestCards.map(c => c.suit));
                const freeSuit = TROOP_SUITS.find(s => !usedSuits.has(s)) || TROOP_SUITS[0];
                bestCards.push({ ...wild, value: val, suit: freeSuit });
            }
        }
    }

    if (bestCards) {
        return { type: FORMATIONS.PHALANX, sum: bestSum, cards: bestCards };
    }
    return null;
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
    // Tactics cards have .name but no .suit/.value
    if (card.type) return card.name || card.id;
    return `${card.suit} ${card.value}`;
}

/**
 * Format a list of cards for display
 */
export function formatCards(cards) {
    if (!cards || cards.length === 0) return "NOTHING";
    return cards.map(c => formatCard(c)).join(' & ');
}
