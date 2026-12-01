import { BOARD_SIZE, DIRECTIONS, GAME_PHASES, INITIAL_DIRHAMS, MOVE_DICE_FACES } from './constants.js';

export const MARRAKECH_ERROR_CODES = Object.freeze({
    gameOver: 'marrakech_game_over',
    notYourTurn: 'marrakech_not_your_turn',
    invalidPhase: 'marrakech_invalid_phase',
    directionFirst: 'marrakech_direction_first',
    invalidDirection: 'marrakech_invalid_direction',
    rollFirst: 'marrakech_roll_first',
    paymentFirst: 'marrakech_payment_first',
    noPayment: 'marrakech_no_payment',
    rugFirst: 'marrakech_rug_first',
    noRugAvailable: 'marrakech_no_rug_available',
    rugOutOfBounds: 'marrakech_rug_out_of_bounds',
    rugNotAdjacent: 'marrakech_rug_not_adjacent',
    rugOnAssam: 'marrakech_rug_on_assam',
    rugNotNearAssam: 'marrakech_rug_not_near_assam',
    rugFullyCovers: 'marrakech_rug_fully_covers',
});

export const MARRAKECH_ERROR_KEYS = Object.freeze(Object.fromEntries(
    Object.entries(MARRAKECH_ERROR_CODES).map(([id, code]) => [code, `marrakech:errors.${id}`]),
));

export const MARRAKECH_RECORD_CODES = Object.freeze({
    gameStarted: 'marrakechGameStarted',
    directionConfirmed: 'marrakechDirectionConfirmed',
    rolled: 'marrakechRolled',
    paymentDue: 'marrakechPaymentDue',
    paid: 'marrakechPaid',
    bankrupt: 'marrakechBankrupt',
    rugPlaced: 'marrakechRugPlaced',
    gameEnded: 'marrakechGameEnded',
});

export const MARRAKECH_RECORD_KEYS = Object.freeze(Object.fromEntries(
    Object.entries(MARRAKECH_RECORD_CODES).map(([id, code]) => [code, `marrakech:records.${id}`]),
));

const R = MARRAKECH_RECORD_CODES;
const isObject = value => value !== null && typeof value === 'object' && !Array.isArray(value);
const name = value => typeof value === 'string' && value.trim().length > 0;
const boundedInteger = (value, min, max) => Number.isInteger(value) && value >= min && value <= max;
const coordinate = value => boundedInteger(value, 1, BOARD_SIZE);
const fee = value => boundedInteger(value, 1, BOARD_SIZE ** 2);
const amount = value => boundedInteger(value, 0, INITIAL_DIRHAMS * 4);
const steps = value => MOVE_DICE_FACES.includes(value);
const direction = value => Object.values(DIRECTIONS).includes(value);
const playerList = value => Array.isArray(value) && boundedInteger(value.length, 1, 4)
    && Array.from(value).every(name);
const scores = value => Array.isArray(value) && boundedInteger(value.length, 1, 4)
    && Array.from(value).every(row => isObject(row) && name(row.name) && amount(row.dirhams)
        && boundedInteger(row.rugCells, 0, BOARD_SIZE ** 2) && row.points === row.dirhams + row.rugCells);
const schemas = {
    [R.gameStarted]: { name },
    [R.directionConfirmed]: { name, direction },
    [R.rolled]: { name, steps },
    [R.paymentDue]: { name, steps, recipient: name, fee },
    [R.paid]: { name, recipient: name, amount },
    [R.bankrupt]: { name, recipient: name, amount },
    [R.rugPlaced]: { name, row1: coordinate, column1: coordinate, row2: coordinate, column2: coordinate },
    [R.gameEnded]: { winners: playerList, scores, lastPlayerStanding: value => typeof value === 'boolean' },
};

export function readMarrakechRecord(value) {
    if (!isObject(value) || typeof value.code !== 'string' || !Object.hasOwn(schemas, value.code)
        || !isObject(value.params)) return null;

    const { code } = value;
    const params = {};
    for (const [key, validate] of Object.entries(schemas[code])) {
        if (!validate(value.params[key])) return null;
        params[key] = value.params[key];
    }
    if ((code === R.bankrupt || code === R.rugPlaced) && value.params.next !== undefined) {
        if (!name(value.params.next)) return null;
        params.next = value.params.next;
    }
    if (code === R.gameEnded) {
        if (params.lastPlayerStanding && (params.winners.length !== 1 || params.scores.length !== 1)) return null;
        params.winners = [...params.winners];
        params.scores = params.scores.map(({ name, dirhams, rugCells, points }) => ({ name, dirhams, rugCells, points }));
        if (value.params.lastAction !== undefined) {
            const last = value.params.lastAction;
            if (last?.code !== R.rugPlaced && last?.code !== R.bankrupt) return null;
            params.lastAction = readMarrakechRecord(last);
            if (!params.lastAction || params.lastAction.params.next) return null;
        }
    }
    return { code, params };
}

export function readMarrakechStateRecord(state) {
    const record = readMarrakechRecord(state?.messageDescriptor);
    if (!record || (record.code === R.gameEnded) !== (state.phase === GAME_PHASES.GAME_OVER)) return null;
    return record;
}
