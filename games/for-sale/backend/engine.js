import {
    ACTIONS,
    ERRORS,
    PHASES,
    PLAYER_LIMITS,
} from '../shared/constants.js';
import { handleBid, handlePass, revealProperties } from './buying.js';
import { buildDecks, makePlayer } from './setup.js';
import { handlePlayProperty } from './selling.js';
import { getPublicState } from './visibility.js';
import { failure, publicRecord } from './feedback.js';
import { FOR_SALE_RECORD_CODES as RECORDS } from '../shared/feedback.js';

class ForSaleEngine {
    initializeGame(players, _roomData = {}, { rng = Math.random } = {}) {
        if (!Array.isArray(players)
            || players.length < PLAYER_LIMITS.MIN
            || players.length > PLAYER_LIMITS.MAX) {
            throw new Error(ERRORS.INVALID_PLAYER_COUNT);
        }
        if (players.some(player => !player
            || typeof player.playerId !== 'string'
            || player.playerId.length === 0
            || typeof player.name !== 'string'
            || player.name.length === 0)) {
            throw new Error(ERRORS.INVALID_PLAYERS);
        }

        const { propertyDeck, checkDeck } = buildDecks(players.length, rng);
        const starterIndex = Math.floor(rng() * players.length);
        const gameState = {
            phase: PHASES.BUYING,
            players: players.map((player, index) => makePlayer(player, index, players.length)),
            propertyDeck,
            checkDeck,
            propertiesInPlay: [],
            checksInPlay: [],
            starterIndex,
            currentPlayerIndex: starterIndex,
            highestBid: 0,
            passedSeatIndexes: [],
            resolutionId: 0,
            lastResolution: null,
            lastSale: null,
            finalScores: null,
            winnerIds: [],
            log: [publicRecord('Game started.', RECORDS.GAME_STARTED)],
        };
        return revealProperties(gameState);
    }

    processAction(gameState, playerId, action) {
        if (gameState.phase === PHASES.GAME_OVER) return failure('GAME_OVER');
        if (!action || typeof action.type !== 'string') return failure('INVALID_ACTION');

        const player = gameState.players.find(candidate => candidate.id === playerId);
        if (!player) return failure('INVALID_ACTION');

        const logStart = gameState.log.length;
        let result;
        if (gameState.phase === PHASES.BUYING) {
            const current = gameState.players[gameState.currentPlayerIndex];
            if (current?.id !== playerId) return failure('NOT_YOUR_TURN');
            if (action.type === ACTIONS.BID) result = handleBid(gameState, player, action.payload?.amount);
            else if (action.type === ACTIONS.PASS) result = handlePass(gameState, player);
            else return failure('WRONG_PHASE');
        } else if (gameState.phase === PHASES.SELLING) {
            if (action.type !== ACTIONS.PLAY_PROPERTY) return failure('WRONG_PHASE');
            result = handlePlayProperty(gameState, player, action.payload?.property);
        } else {
            return failure('INVALID_ACTION');
        }

        if (!result?.success) return result;
        const chatMessages = gameState.log.slice(logStart);
        return chatMessages.length ? { ...result, chatMessages } : result;
    }

    getStateForPlayer(gameState, viewerPlayerId) {
        return getPublicState(gameState, viewerPlayerId);
    }
}

export { ForSaleEngine };
export default new ForSaleEngine();
