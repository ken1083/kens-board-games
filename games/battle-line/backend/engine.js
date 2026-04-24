import { TROOP_SUITS, TROOP_VALUES, FORMATIONS, ACTION_TYPES, GAME_CONFIG, FLAG_STATUS, PLAYER_COLORS } from '../shared/constants.js';
import { evaluateFormation, compareFormations, getBestPossibleFormation } from '../shared/validators.js';

class BattleLineEngine {
    /**
     * Initialize the game state
     */
    initializeGame(players) {
        // Create deck
        const deck = [];
        TROOP_SUITS.forEach(suit => {
            TROOP_VALUES.forEach(value => {
                deck.push({ suit, value, id: `${suit}_${value}` });
            });
        });

        // Shuffle deck
        this.shuffle(deck);

        // Deal cards
        const gameStatePlayers = {};
        players.forEach((p, index) => {
            gameStatePlayers[p.playerId] = {
                id: p.playerId,
                name: p.name,
                color: PLAYER_COLORS[index % PLAYER_COLORS.length],
                hand: deck.splice(0, GAME_CONFIG.HAND_SIZE),
                claimedCount: 0
            };
        });

        // Initialize flags
        const flags = Array.from({ length: GAME_CONFIG.NUM_FLAGS }, () => ({
            status: FLAG_STATUS.UNCLAIMED,
            cards: {
                [players[0].playerId]: [],
                [players[1].playerId]: []
            },
            claimedBy: null,
            completedOrder: [] // Tracks who finished their 3-card formation first
        }));

        // Random starting player
        const startingPlayerIndex = Math.floor(Math.random() * players.length);

        return {
            phase: 'PLAYING',
            turn: players[startingPlayerIndex].playerId,
            deck,
            flags,
            players: gameStatePlayers,
            winner: null,
            message: "游戏开始！"
        };
    }

    /**
     * Process player actions
     */
    processAction(gameState, socketId, action) {
        if (gameState.phase !== 'PLAYING') return { error: '游戏已结束' };
        if (gameState.turn !== socketId && action.type !== ACTION_TYPES.CLAIM_FLAG) {
            return { error: '不是你的回合' };
        }

        switch (action.type) {
            case ACTION_TYPES.PLAY_CARD:
                return this.handlePlayCard(gameState, socketId, action.payload);
            case ACTION_TYPES.CLAIM_FLAG:
                return this.handleClaimFlag(gameState, socketId, action.payload);
            default:
                return { error: '未知操作' };
        }
    }

    /**
     * Handle playing a card
     * payload: { cardIndex, flagIndex }
     */
    handlePlayCard(gameState, socketId, { cardIndex, flagIndex }) {
        const player = gameState.players[socketId];
        const flag = gameState.flags[flagIndex];

        // Validations
        if (!player || !player.hand[cardIndex]) return { error: '无效卡牌' };
        if (!flag || flag.status !== FLAG_STATUS.UNCLAIMED) return { error: '无效旗帜或已申领' };
        if (flag.cards[socketId].length >= GAME_CONFIG.CARDS_PER_FLAG) return { error: '该旗帜已满' };

        // 1. Move card from hand to flag
        const playedCard = player.hand.splice(cardIndex, 1)[0];
        flag.cards[socketId].push(playedCard);

        // 2. Track completion order
        if (flag.cards[socketId].length === GAME_CONFIG.CARDS_PER_FLAG) {
            flag.completedOrder.push(socketId);
        }

        // 3. Draw a card if available
        if (gameState.deck.length > 0) {
            const drawnCard = gameState.deck.pop();
            player.hand.push(drawnCard);
        }

        // 4. Switch turn
        const playerIds = Object.keys(gameState.players);
        gameState.turn = playerIds.find(id => id !== socketId);
        gameState.message = `${player.name} 在旗帜 ${flagIndex + 1} 部署了 ${playedCard.suit} ${playedCard.value}。`;

        return { success: true };
    }

    /**
     * Handle claiming a flag
     * payload: { flagIndex }
     */
    handleClaimFlag(gameState, socketId, { flagIndex }) {
        const flag = gameState.flags[flagIndex];
        if (!flag || flag.status !== FLAG_STATUS.UNCLAIMED) return { error: '旗帜已申领' };

        const opponentId = Object.keys(gameState.players).find(id => id !== socketId);

        // Simple claim check:
        // Case 1: Both sides have 3 cards.
        // Case 2: One side has 3, the other doesn't, but can't win even with best potential.

        const myCards = flag.cards[socketId];
        const oppCards = flag.cards[opponentId];

        if (myCards.length < GAME_CONFIG.CARDS_PER_FLAG) return { error: '未完成阵型，无法申领' };

        const myFormation = evaluateFormation(myCards);
        let canClaim = false;

        if (oppCards.length === GAME_CONFIG.CARDS_PER_FLAG) {
            // Both full, direct comparison
            const oppFormation = evaluateFormation(oppCards);
            const result = compareFormations(myFormation, oppFormation, flag.completedOrder);
            if (result > 0) canClaim = true;
        } else {
            // Proof logic (Simplified):
            // Check if opponent can ever form a 3-card set that beats myFormation.
            // We consider cards on the board and in current player's hand as "unusable" for opponent.
            const unusableCards = this.getVisibleCards(gameState, socketId);
            const bestPossibleOpp = getBestPossibleFormation(oppCards, unusableCards);

            // To be safe, if we can't beat their *best* possible, we can't claim yet.
            // Note: in proof logic, the tie-breaker "first-to-complete" favors the claimant if the opponent 
            // hasn't finished, because even if they reach the same strength/sum, the claimant finished first.
            const result = compareFormations(myFormation, bestPossibleOpp, [...flag.completedOrder, opponentId]);
            if (result > 0) canClaim = true;
        }

        if (canClaim) {
            flag.status = socketId === Object.keys(gameState.players)[0] ? FLAG_STATUS.P1_CLAIMED : FLAG_STATUS.P2_CLAIMED;
            flag.claimedBy = socketId;
            gameState.players[socketId].claimedCount++;
            gameState.message = `${gameState.players[socketId].name} 成功夺取旗帜 ${flagIndex + 1}！`;

            this.checkWinCondition(gameState);
            return { success: true };
        }

        return { error: '无法证明已获胜，请继续博弈' };
    }

    getVisibleCards(gameState, socketId) {
        const visible = [];
        gameState.flags.forEach(f => {
            Object.values(f.cards).forEach(clist => visible.push(...clist));
        });
        visible.push(...gameState.players[socketId].hand);
        return visible;
    }

    checkWinCondition(gameState) {
        const playerIds = Object.keys(gameState.players);

        for (const pid of playerIds) {
            // Condition 1: 5 total flags
            if (gameState.players[pid].claimedCount >= GAME_CONFIG.WIN_FLAGS_TOTAL) {
                this.setWinner(gameState, pid);
                return;
            }

            // Condition 2: 3 adjacent flags
            let adjacent = 0;
            for (let i = 0; i < gameState.flags.length; i++) {
                if (gameState.flags[i].claimedBy === pid) {
                    adjacent++;
                    if (adjacent === GAME_CONFIG.WIN_FLAGS_ADJACENT) {
                        this.setWinner(gameState, pid);
                        return;
                    }
                } else {
                    adjacent = 0;
                }
            }
        }
    }

    setWinner(gameState, playerId) {
        gameState.phase = 'FINISHED';
        gameState.winner = playerId;
        gameState.message = `游戏结束！${gameState.players[playerId].name} 获得了最终胜利！`;
    }

    shuffle(array) {
        for (let i = array.length - 1; i > 0; i--) {
            const j = Math.floor(Math.random() * (i + 1));
            [array[i], array[j]] = [array[j], array[i]];
        }
    }
}

export default new BattleLineEngine();
