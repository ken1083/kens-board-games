import { PHASES, ACTIONS, ERRORS, PLAYER_LIMITS } from '../shared/constants.js';
import { buildStatusDeck, shuffle, makePlayer } from './deck.js';
import { revealNext, handleBid, handlePass } from './auction.js';
import { getPublicState } from './visibility.js';

class HighSocietyEngine {
    initializeGame(players, _roomData = {}, { rng = Math.random } = {}) {
        if (!Array.isArray(players) || players.length < PLAYER_LIMITS.MIN || players.length > PLAYER_LIMITS.MAX) {
            throw new Error(ERRORS.INVALID_PLAYER_COUNT);
        }
        const gameState = {
            phase: PHASES.AUCTION,
            players: players.map((p, i) => makePlayer(p.playerId, p.name, i)),
            deck: shuffle(buildStatusDeck(), rng),
            discard: [],
            current: null,
            mode: null,
            greenCount: 0,
            starter: 0,
            active: 0,
            highBid: 0,
            highBidder: null,
            passed: [],
            winnerIds: null,
            allCastOut: false,
            log: ['牌局开始。'],
        };
        revealNext(gameState); // 自动翻第一张身份牌
        return gameState;
    }

    processAction(gameState, playerId, action) {
        if (gameState.phase === PHASES.ENDED) return { error: ERRORS.GAME_OVER };
        if (!action || typeof action.type !== 'string') return { error: ERRORS.INVALID_ACTION };
        if (gameState.phase !== PHASES.AUCTION) return { error: ERRORS.WRONG_PHASE };

        const player = gameState.players[gameState.active];
        if (!player || player.id !== playerId) return { error: ERRORS.NOT_YOUR_TURN };

        const payload = action.payload ?? {};
        switch (action.type) {
            case ACTIONS.BID:
                return handleBid(gameState, player, Array.isArray(payload.cards) ? payload.cards : []);
            case ACTIONS.PASS:
                return handlePass(gameState, player);
            default:
                return { error: ERRORS.INVALID_ACTION };
        }
    }

    getStateForPlayer(gameState, viewerPlayerId) {
        return getPublicState(gameState, viewerPlayerId);
    }
}

export { HighSocietyEngine };
export default new HighSocietyEngine();
