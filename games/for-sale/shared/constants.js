import { PLAYER_COLORS } from '../../../shared/constants.js';

export { PLAYER_COLORS };

export const PLAYER_LIMITS = { MIN: 3, MAX: 6 };
export const INITIAL_BILLS = { 3: 28, 4: 21, 5: 16, 6: 14 };
export const REMOVED_CARD_COUNTS = { 3: 0, 4: 2, 5: 0, 6: 0 };
export const CHECK_VALUES = Object.freeze([0, 2, 3, 4, 5, 6, 7, 8, 9, 10, 11, 12, 13, 14, 15]);

export const PHASES = {
    BUYING: 'BUYING',
    SELLING: 'SELLING',
    GAME_OVER: 'GAME_OVER',
};

export const ACTIONS = {
    BID: 'BID',
    PASS: 'PASS',
    PLAY_PROPERTY: 'PLAY_PROPERTY',
};

export const RESOLUTION_KINDS = {
    PROPERTY_AWARDS: 'PROPERTY_AWARDS',
    SALE: 'SALE',
};

export const ERRORS = {
    INVALID_PLAYER_COUNT: 'For Sale requires 3-6 players',
    INVALID_PLAYERS: 'Players must have a playerId and name',
    INVALID_ACTION: 'Unknown action',
    WRONG_PHASE: 'That action is not allowed in the current phase',
    NOT_YOUR_TURN: 'It is not your turn',
    INVALID_BID: 'Bid must be a positive whole number of Bills',
    BID_NOT_HIGHER: 'Bid must be higher than the current bid',
    NOT_ENOUGH_BILLS: 'You do not have enough Bills for that bid',
    ALREADY_PLAYED: 'You already submitted a House this round',
    PROPERTY_NOT_OWNED: 'You do not own that House',
    GAME_OVER: 'The game is over',
};
