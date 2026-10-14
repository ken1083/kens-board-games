import {
    ACTIONS,
    CHIP_COUNTS_BY_PLAYER_COUNT,
    ERRORS,
    GAME_PHASES,
    PLAYER_LIMITS,
} from '../shared/constants.js';
import { createRoundDeck, drawTopCard } from './deck.js';
import { buildFinalScores, getWinnerIds, refreshPlayerScores } from './scoring.js';
import { getPublicState } from './visibility.js';
import { defaultVariants } from '../shared/variants.js';

class NoThanksEngine {
    initializeGame(players, roomData = {}, { rng = Math.random } = {}) {
        this.assertValidPlayerCount(players);

        const settings = {
            ...defaultVariants(),
            ...(roomData?.settings?.['no-thanks'] ?? {}),
        };
        const { deck, removedCards } = createRoundDeck(rng);
        const startPlayerIndex = Math.floor(rng() * players.length);
        const chipsPerPlayer = CHIP_COUNTS_BY_PLAYER_COUNT[players.length];

        const gameState = {
            roundId: Array.from(crypto.getRandomValues(new Uint32Array(4)), value => value.toString(16)).join('-'),
            phase: GAME_PHASES.PLAYING,
            settings,
            players: players.map((player, index) => ({
                id: player.playerId,
                name: player.name,
                seatIndex: index,
                chips: chipsPerPlayer,
                cards: [],
                score: -chipsPerPlayer,
            })),
            deck,
            removedCards,
            currentCard: null,
            currentCardChips: 0,
            currentPlayerIndex: startPlayerIndex,
            startPlayerIndex,
            winnerId: null,
            winnerIds: [],
            finalScores: null,
            message: '游戏开始。请选择拿牌或拒绝。',
            // Authoritative "what just happened" record for client animations.
            // seq increments per action; kind ∈ deal|pass|take. All fields are
            // public info (current card, pot, actor), so it survives redaction.
            actionSeq: 1,
            lastAction: null,
        };

        gameState.currentCard = drawTopCard(gameState);
        gameState.lastAction = { seq: 1, kind: 'deal', actor: null, card: gameState.currentCard };
        return gameState;
    }

    processAction(gameState, playerId, action) {
        if (gameState.phase === GAME_PHASES.GAME_OVER) {
            return { error: ERRORS.GAME_OVER };
        }
        if (!action || typeof action.type !== 'string') {
            return { error: ERRORS.INVALID_ACTION };
        }

        const currentPlayer = gameState.players[gameState.currentPlayerIndex];
        if (!currentPlayer || currentPlayer.id !== playerId) {
            return { error: ERRORS.NOT_YOUR_TURN };
        }

        if (gameState.currentCard == null) {
            return { error: ERRORS.NO_CURRENT_CARD };
        }

        const payload = action.payload;
        if (!payload || typeof payload !== 'object' || Array.isArray(payload)
            || !Number.isSafeInteger(payload.actionSeq)
            || payload.actionSeq !== (gameState.actionSeq ?? 0)
            || payload.roundId !== (gameState.roundId ?? null)) {
            return { error: ERRORS.STALE_ACTION };
        }

        switch (action.type) {
            case ACTIONS.PASS_CARD:
                return this.handlePass(gameState, currentPlayer);
            case ACTIONS.TAKE_CARD:
                return this.handleTake(gameState, currentPlayer);
            default:
                return { error: ERRORS.INVALID_ACTION };
        }
    }

    getStateForPlayer(gameState, viewerPlayerId) {
        return getPublicState(gameState, viewerPlayerId);
    }

    assertValidPlayerCount(players) {
        if (!Array.isArray(players)
            || players.length < PLAYER_LIMITS.MIN
            || players.length > PLAYER_LIMITS.MAX) {
            throw new Error(ERRORS.INVALID_PLAYER_COUNT);
        }
    }

    handlePass(gameState, currentPlayer) {
        if (currentPlayer.chips <= 0) {
            return { error: ERRORS.OUT_OF_CHIPS };
        }

        const card = gameState.currentCard;
        currentPlayer.chips -= 1;
        gameState.currentCardChips += 1;
        this.advanceTurn(gameState);
        refreshPlayerScores(gameState.players);

        const nextPlayer = gameState.players[gameState.currentPlayerIndex];
        gameState.message = `${currentPlayer.name} 拒绝拿走 ${card}。轮到 ${nextPlayer.name}。`;
        const passSeq = (gameState.actionSeq ?? 0) + 1;
        gameState.actionSeq = passSeq;
        gameState.lastAction = { seq: passSeq, kind: 'pass', actor: currentPlayer.id, card };
        return {
            success: true,
            chatMessages: [
                `🙅 ${currentPlayer.name} 拒绝拿走 ${card} 并放下 1 个筹码`
                + `（牌上现有 ${gameState.currentCardChips} 个筹码）。`,
            ],
        };
    }

    handleTake(gameState, currentPlayer) {
        const takenCard = gameState.currentCard;
        const takenChips = gameState.currentCardChips;

        currentPlayer.cards.push(takenCard);
        currentPlayer.chips += takenChips;
        gameState.currentCardChips = 0;

        const chipSuffix = takenChips > 0 ? ` 和 ${takenChips} 个筹码` : '';
        const takeMessage = `🫳 ${currentPlayer.name} 拿走了 ${takenCard}${chipSuffix}。`;

        const nextCard = drawTopCard(gameState);
        const takeSeq = (gameState.actionSeq ?? 0) + 1;
        gameState.actionSeq = takeSeq;
        gameState.lastAction = {
            seq: takeSeq, kind: 'take', actor: currentPlayer.id,
            card: takenCard, chipsGained: takenChips, nextCard,
        };
        if (nextCard == null) {
            const overMessages = this.finishGame(gameState, currentPlayer, takenCard, takenChips);
            return { success: true, chatMessages: [takeMessage, ...overMessages] };
        }

        gameState.currentCard = nextCard;
        refreshPlayerScores(gameState.players);
        gameState.message = `${currentPlayer.name} 拿走了 ${takenCard}${chipSuffix}。请继续决定下一张牌。`;
        const flipMessage = `{{card}} 翻开新牌 ${nextCard}。`;
        return { success: true, chatMessages: [takeMessage, flipMessage] };
    }

    advanceTurn(gameState) {
        gameState.currentPlayerIndex = (gameState.currentPlayerIndex + 1) % gameState.players.length;
    }

    finishGame(gameState, currentPlayer, takenCard, takenChips) {
        gameState.phase = GAME_PHASES.GAME_OVER;
        gameState.currentCard = null;
        gameState.currentCardChips = 0;
        refreshPlayerScores(gameState.players);

        const finalScores = buildFinalScores(gameState.players);
        const winnerIds = getWinnerIds(finalScores);

        gameState.finalScores = finalScores;
        gameState.winnerIds = winnerIds;
        gameState.winnerId = winnerIds[0] || null;

        const winnerNames = finalScores
            .filter(row => winnerIds.includes(row.playerId))
            .map(row => row.name)
            .join('、');

        const chipSuffix = takenChips > 0 ? ` 和 ${takenChips} 个筹码` : '';
        gameState.message = `${currentPlayer.name} 拿走了 ${takenCard}${chipSuffix}。`
            + `游戏结束，获胜者：${winnerNames}。`;

        return [`🏁 牌库已空，游戏结束！获胜者：${winnerNames}。`];
    }
}

export { NoThanksEngine };
export default new NoThanksEngine();
