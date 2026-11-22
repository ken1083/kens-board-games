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
import { NO_THANKS_ERROR_CODES, NO_THANKS_RECORD_CODES as R } from '../shared/feedback.js';

const reject = id => ({ error: ERRORS[id], code: NO_THANKS_ERROR_CODES[id] });
const record = (code, params, text) => ({ text, message: { code, params } });

function saveStateRecord(gameState, entry) {
    gameState.message = entry.text;
    gameState.messageDescriptor = entry.message;
}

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
            // Authoritative "what just happened" record for client animations.
            // seq increments per action; kind ∈ deal|pass|take. All fields are
            // public info (current card, pot, actor), so it survives redaction.
            actionSeq: 1,
            lastAction: null,
        };

        gameState.currentCard = drawTopCard(gameState);
        gameState.lastAction = { seq: 1, kind: 'deal', actor: null, card: gameState.currentCard };
        const { name } = gameState.players[startPlayerIndex];
        saveStateRecord(gameState, record(R.started, { name }, `游戏开始，${name} 率先行动。`));
        return gameState;
    }

    processAction(gameState, playerId, action) {
        if (gameState.phase === GAME_PHASES.GAME_OVER) {
            return reject('GAME_OVER');
        }
        if (!action || typeof action.type !== 'string') {
            return reject('INVALID_ACTION');
        }

        const currentPlayer = gameState.players[gameState.currentPlayerIndex];
        if (!currentPlayer || currentPlayer.id !== playerId) {
            return reject('NOT_YOUR_TURN');
        }

        if (gameState.currentCard == null) {
            return reject('NO_CURRENT_CARD');
        }

        const payload = action.payload;
        if (!payload || typeof payload !== 'object' || Array.isArray(payload)
            || !Number.isSafeInteger(payload.actionSeq)
            || payload.actionSeq !== (gameState.actionSeq ?? 0)
            || payload.roundId !== (gameState.roundId ?? null)) {
            return reject('STALE_ACTION');
        }

        switch (action.type) {
            case ACTIONS.PASS_CARD:
                return this.handlePass(gameState, currentPlayer);
            case ACTIONS.TAKE_CARD:
                return this.handleTake(gameState, currentPlayer);
            default:
                return reject('INVALID_ACTION');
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
            return reject('OUT_OF_CHIPS');
        }

        const card = gameState.currentCard;
        currentPlayer.chips -= 1;
        gameState.currentCardChips += 1;
        this.advanceTurn(gameState);
        refreshPlayerScores(gameState.players);

        const { name } = currentPlayer;
        const count = gameState.currentCardChips;
        const entry = record(R.passed, { name, card, count },
            `🙅 ${name} 拒绝拿走 ${card} 号牌，放上 1 枚筹码。牌上现有 ${count} 枚筹码。`);
        saveStateRecord(gameState, entry);
        const passSeq = (gameState.actionSeq ?? 0) + 1;
        gameState.actionSeq = passSeq;
        gameState.lastAction = { seq: passSeq, kind: 'pass', actor: currentPlayer.id, card };
        return { success: true, chatMessages: [entry] };
    }

    handleTake(gameState, currentPlayer) {
        const takenCard = gameState.currentCard;
        const takenChips = gameState.currentCardChips;

        currentPlayer.cards.push(takenCard);
        currentPlayer.chips += takenChips;
        gameState.currentCardChips = 0;

        const { name } = currentPlayer;
        const chipSuffix = takenChips > 0 ? `和 ${takenChips} 枚筹码` : '';
        const taken = record(R.took, { name, card: takenCard, count: takenChips },
            `🫳 ${name} 拿走了 ${takenCard} 号牌${chipSuffix}。`);

        const nextCard = drawTopCard(gameState);
        const takeSeq = (gameState.actionSeq ?? 0) + 1;
        gameState.actionSeq = takeSeq;
        gameState.lastAction = {
            seq: takeSeq, kind: 'take', actor: currentPlayer.id,
            card: takenCard, chipsGained: takenChips, nextCard,
        };
        if (nextCard == null) {
            return { success: true, chatMessages: [taken, this.finishGame(gameState)] };
        }

        gameState.currentCard = nextCard;
        refreshPlayerScores(gameState.players);
        saveStateRecord(gameState, taken);
        const revealed = record(R.revealed, { card: nextCard }, `翻出了 ${nextCard} 号牌。`);
        return { success: true, chatMessages: [taken, revealed] };
    }

    advanceTurn(gameState) {
        gameState.currentPlayerIndex = (gameState.currentPlayerIndex + 1) % gameState.players.length;
    }

    finishGame(gameState) {
        gameState.phase = GAME_PHASES.GAME_OVER;
        gameState.currentCard = null;
        gameState.currentCardChips = 0;
        refreshPlayerScores(gameState.players);

        const finalScores = buildFinalScores(gameState.players);
        const winnerIds = getWinnerIds(finalScores);

        gameState.finalScores = finalScores;
        gameState.winnerIds = winnerIds;
        gameState.winnerId = winnerIds[0] || null;

        const names = finalScores
            .filter(row => winnerIds.includes(row.playerId))
            .map(row => row.name);
        const score = finalScores[0].score;
        const winners = names.length > 1 ? `${names.slice(0, -1).join('、')} 和 ${names.at(-1)}` : names[0];
        const outcome = names.length > 1 ? '并列获胜' : '获胜';
        const entry = record(R.ended, { names, score }, `🏁 牌堆已空，游戏结束。${winners} 以 ${score} 分${outcome}。`);
        saveStateRecord(gameState, entry);
        return entry;
    }
}

export { NoThanksEngine };
export default new NoThanksEngine();
