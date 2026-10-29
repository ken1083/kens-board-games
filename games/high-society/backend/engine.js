import { PHASES, ACTIONS, ERRORS, PLAYER_LIMITS } from '../shared/constants.js';
import { buildStatusDeck, shuffle, makePlayer } from './deck.js';
import { revealNext, handleBid, handlePass } from './auction.js';
import { getPublicState } from './visibility.js';

class HighSocietyEngine {
    initializeGame(players, roomData = {}, { rng = Math.random } = {}) {
        if (!Array.isArray(players) || players.length < PLAYER_LIMITS.MIN || players.length > PLAYER_LIMITS.MAX) {
            throw new Error(ERRORS.INVALID_PLAYER_COUNT);
        }
        const gameState = {
            phase: PHASES.AUCTION,
            actionSeq: 0,
            players: players.map((p, i) => makePlayer(p.playerId, p.name, i)),
            deck: shuffle(buildStatusDeck(), rng),
            discard: [],
            current: null,
            mode: null,
            greenCount: 0,
            starter: Math.floor(rng() * players.length),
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
        if (gameState.phase !== PHASES.AUCTION) {
            return { error: ERRORS.WRONG_PHASE };
        }

        const player = gameState.players[gameState.active];
        if (!player || player.id !== playerId) return { error: ERRORS.NOT_YOUR_TURN };

        const payload = action.payload ?? {};
        // Required optimistic concurrency token: a duplicate cannot become an
        // action in the next auction, even when the same player starts it.
        const actionSeq = gameState.actionSeq ?? 0;
        if (!Number.isInteger(payload.actionSeq) || payload.actionSeq !== actionSeq) {
            return { error: ERRORS.STALE_ACTION };
        }
        const logStart = gameState.log.length;
        let result;
        switch (action.type) {
            case ACTIONS.BID:
                result = handleBid(gameState, player, Array.isArray(payload.cards) ? payload.cards : []);
                break;
            case ACTIONS.PASS:
                result = handlePass(gameState, player);
                break;
            default:
                return { error: ERRORS.INVALID_ACTION };
        }
        if (result.success) {
            gameState.actionSeq = actionSeq + 1;
            return { ...result, chatMessages: gameState.log.slice(logStart) };
        }
        return result;
    }

    getStateForPlayer(gameState, viewerPlayerId) {
        return getPublicState(gameState, viewerPlayerId);
    }
}

export { HighSocietyEngine };
export default new HighSocietyEngine();
