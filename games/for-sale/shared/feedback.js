import { CHECK_VALUES } from './constants.js';

export const FOR_SALE_ERROR_CODES = {
    INVALID_ACTION: 'for_sale_invalid_action',
    WRONG_PHASE: 'for_sale_wrong_phase',
    NOT_YOUR_TURN: 'for_sale_not_your_turn',
    INVALID_BID: 'for_sale_invalid_bid',
    BID_NOT_HIGHER: 'for_sale_bid_not_higher',
    NOT_ENOUGH_BILLS: 'for_sale_not_enough_bills',
    ALREADY_PLAYED: 'for_sale_already_played',
    PROPERTY_NOT_OWNED: 'for_sale_property_not_owned',
    GAME_OVER: 'for_sale_game_over',
};

export const FOR_SALE_ERROR_KEYS = {
    for_sale_invalid_action: 'errors.invalidAction',
    for_sale_wrong_phase: 'errors.wrongPhase',
    for_sale_not_your_turn: 'errors.notYourTurn',
    for_sale_invalid_bid: 'errors.invalidBid',
    for_sale_bid_not_higher: 'errors.bidNotHigher',
    for_sale_not_enough_bills: 'errors.notEnoughBills',
    for_sale_already_played: 'errors.alreadyPlayed',
    for_sale_property_not_owned: 'errors.propertyNotOwned',
    for_sale_game_over: 'errors.gameOver',
};

export const FOR_SALE_RECORD_CODES = {
    GAME_STARTED: 'forSaleGameStarted',
    PROPERTIES_REVEALED: 'forSalePropertiesRevealed',
    BID_PLACED: 'forSaleBidPlaced',
    PLAYER_PASSED: 'forSalePlayerPassed',
    PROPERTY_WON: 'forSalePropertyWon',
    SELLING_STARTED: 'forSaleSellingStarted',
    CHECKS_REVEALED: 'forSaleChecksRevealed',
    SALE_RESULTS: 'forSaleSaleResults',
    WINNER: 'forSaleWinner',
    TIED_WINNERS: 'forSaleTiedWinners',
};

export const FOR_SALE_RECORD_KEYS = {
    forSaleGameStarted: 'records.gameStarted',
    forSalePropertiesRevealed: 'records.propertiesRevealed',
    forSaleBidPlaced: 'records.bidPlaced',
    forSalePlayerPassed: 'records.playerPassed',
    forSalePropertyWon: 'records.propertyWon',
    forSaleSellingStarted: 'records.sellingStarted',
    forSaleChecksRevealed: 'records.checksRevealed',
    forSaleSaleResults: 'records.saleResults',
    forSaleWinner: 'records.winner',
    forSaleTiedWinners: 'records.tiedWinners',
};

const isObject = value => value !== null && typeof value === 'object' && !Array.isArray(value);
const name = value => typeof value === 'string' && value.trim().length > 0;
const property = value => Number.isSafeInteger(value) && value >= 1 && value <= 30;
const money = value => Number.isSafeInteger(value) && value >= 0 && Number.isSafeInteger(value * 1000);
const checkValue = value => CHECK_VALUES.includes(value);
const list = (value, check, minimum = 1) => Array.isArray(value)
    && value.length >= minimum && value.length <= 6 && Array.from(value).every(check);
const saleRow = value => isObject(value) && name(value.name) && property(value.property) && checkValue(value.amount);

const schemas = {
    forSalePropertiesRevealed: { properties: value => list(value, property) },
    forSaleBidPlaced: { name, amount: money },
    forSalePlayerPassed: { name, property, refund: money, paid: money },
    forSalePropertyWon: { name, property, paid: money },
    forSaleChecksRevealed: { checks: value => list(value, checkValue) },
    forSaleSaleResults: { rows: value => list(value, saleRow) },
    forSaleWinner: { name },
    forSaleTiedWinners: { names: value => list(value, name, 2) },
};

// Only public fields cross this boundary; legacy text is never interpreted.
export function readForSaleRecord(value) {
    if (!isObject(value) || typeof value.code !== 'string' || !Object.hasOwn(FOR_SALE_RECORD_KEYS, value.code)) return null;
    const { code } = value;
    if (code === FOR_SALE_RECORD_CODES.GAME_STARTED || code === FOR_SALE_RECORD_CODES.SELLING_STARTED) return { code };
    if (!isObject(value.params)) return null;
    const params = {};
    for (const [key, validate] of Object.entries(schemas[code])) {
        const field = value.params[key];
        if (!validate(field)) return null;
        params[key] = Array.isArray(field) ? [...field] : field;
    }
    if (code === FOR_SALE_RECORD_CODES.SALE_RESULTS) {
        params.rows = params.rows.map(({ name: rowName, property: rowProperty, amount }) => ({ name: rowName, property: rowProperty, amount }));
    }
    return { code, params };
}
