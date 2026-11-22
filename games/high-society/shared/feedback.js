import { ERRORS, MONEY_DECK } from './constants.js';

const errorSlugs = {
    GAME_OVER: 'gameOver',
    INVALID_ACTION: 'invalidAction',
    WRONG_PHASE: 'wrongPhase',
    NOT_YOUR_TURN: 'notYourTurn',
    STALE_ACTION: 'staleAction',
    CARD_NOT_IN_HAND: 'cardNotInHand',
    BID_NOT_HIGHER: 'bidNotHigher',
};

const errorCode = key => `high_society_${key.toLowerCase()}`;
export const HIGH_SOCIETY_ERROR_KEYS = Object.freeze(Object.fromEntries(
    Object.entries(errorSlugs).map(([key, slug]) => [errorCode(key), `high-society:errors.${slug}`]),
));

export function rejectHighSocietyAction(key) {
    return { error: ERRORS[key], code: errorCode(key) };
}

const name = value => typeof value === 'string' && value.trim().length > 0;
const integer = (value, min, max) => Number.isInteger(value) && value >= min && value <= max;
const maxAmount = MONEY_DECK.reduce((total, value) => total + value, 0);
const amount = value => integer(value, 0, maxAmount);
const value = number => integer(number, 1, 10);
const schemas = {
    started: {},
    bid: { name, amount },
    passed: { name, amount },
    tookDisgrace: { name, amount },
    paid: { name, amount },
    wonLuxury: { name, value },
    wonPrestige: { name },
    tookPasse: { name },
    tookScandale: { name },
    fauxPasDiscarded: { name, value },
    fauxPasPending: { name },
    fauxPasVoided: { name, value },
    luxuryWon: { name, amount, value },
    prestigeWon: { name, amount },
    luxuryDiscarded: { name, amount, value },
    luxuryDiscardedByFauxPas: { name, value },
    passeTaken: { name, amount },
    scandaleTaken: { name, amount },
    fauxPasTakenDiscarded: { name, amount, value },
    fauxPasTakenPending: { name, amount },
    fourthGreen: {},
};

export const HIGH_SOCIETY_RECORD_CODES = Object.freeze(Object.fromEntries(
    Object.keys(schemas).map(key => [`highSociety.${key}`, key]),
));

export function highSocietyLogEntry(text, key, params = {}) {
    return { text, message: { code: `highSociety.${key}`, params } };
}

export function readHighSocietyRecord(entry) {
    if (typeof entry?.code !== 'string' || !Object.hasOwn(HIGH_SOCIETY_RECORD_CODES, entry.code)
        || !entry.params || typeof entry.params !== 'object' || Array.isArray(entry.params)) return null;
    const params = {};
    for (const [key, validate] of Object.entries(schemas[HIGH_SOCIETY_RECORD_CODES[entry.code]])) {
        if (!Object.hasOwn(entry.params, key) || !validate(entry.params[key])) return null;
        params[key] = entry.params[key];
    }
    return { code: entry.code, params };
}

export function highSocietyPreviewLog(log) {
    return log.map((entry, index) => ({
        ...(typeof entry === 'string' ? { text: entry } : entry),
        id: `auction-${index}`, isSystem: true, gameId: 'high-society',
    }));
}
