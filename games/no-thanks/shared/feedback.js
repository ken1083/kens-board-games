import { CARD_RANGE, CHIP_COUNTS_BY_PLAYER_COUNT, GAME_PHASES, PLAYER_LIMITS } from './constants.js';

export const NO_THANKS_ERROR_CODES = Object.freeze({
    GAME_OVER: 'no_thanks_game_over',
    INVALID_ACTION: 'no_thanks_invalid_action',
    NOT_YOUR_TURN: 'no_thanks_not_your_turn',
    NO_CURRENT_CARD: 'no_thanks_no_current_card',
    STALE_ACTION: 'no_thanks_stale_action',
    OUT_OF_CHIPS: 'no_thanks_out_of_chips',
});

const E = NO_THANKS_ERROR_CODES;
export const NO_THANKS_ERROR_KEYS = Object.freeze({
    [E.GAME_OVER]: 'no-thanks:errors.gameOver',
    [E.INVALID_ACTION]: 'no-thanks:errors.invalidAction',
    [E.NOT_YOUR_TURN]: 'no-thanks:errors.notYourTurn',
    [E.NO_CURRENT_CARD]: 'no-thanks:errors.noCurrentCard',
    [E.STALE_ACTION]: 'no-thanks:errors.staleAction',
    [E.OUT_OF_CHIPS]: 'no-thanks:errors.outOfChips',
});

export const NO_THANKS_RECORD_CODES = Object.freeze({
    started: 'noThanksStarted',
    passed: 'noThanksPassed',
    took: 'noThanksTook',
    revealed: 'noThanksRevealed',
    ended: 'noThanksEnded',
});

const R = NO_THANKS_RECORD_CODES;
const maxTokens = Math.max(...Object.entries(CHIP_COUNTS_BY_PLAYER_COUNT).map(([players, chips]) => Number(players) * chips));
const maxCardSum = (CARD_RANGE.MIN + CARD_RANGE.MAX) * (CARD_RANGE.MAX - CARD_RANGE.MIN + 1) / 2;
const object = value => value !== null && typeof value === 'object' && !Array.isArray(value);
const name = value => typeof value === 'string' && value.trim().length > 0;
const integer = (value, min, max) => Number.isInteger(value) && value >= min && value <= max;
const card = value => integer(value, CARD_RANGE.MIN, CARD_RANGE.MAX);
const schemas = {
    [R.started]: { name },
    [R.passed]: { name, card, count: value => integer(value, 1, maxTokens) },
    [R.took]: { name, card, count: value => integer(value, 0, maxTokens) },
    [R.revealed]: { card },
    [R.ended]: {
        names: value => Array.isArray(value) && integer(value.length, 1, PLAYER_LIMITS.MAX)
            && Array.from(value).every(name),
        score: value => integer(value, -maxTokens, maxCardSum),
    },
};

export function readNoThanksRecord(value) {
    if (!object(value) || typeof value.code !== 'string' || !Object.hasOwn(schemas, value.code)
        || !object(value.params)) return null;

    const { code } = value;
    const params = {};
    for (const [key, validate] of Object.entries(schemas[code])) {
        const field = value.params[key];
        if (!validate(field)) return null;
        params[key] = Array.isArray(field) ? [...field] : field;
    }
    return { code, params };
}

export function readNoThanksStateRecord(state) {
    const record = readNoThanksRecord(state?.messageDescriptor);
    return record && (record.code === R.ended) === (state.phase === GAME_PHASES.GAME_OVER) ? record : null;
}
