import { TROOP_SUITS, TROOP_VALUES, FORMATIONS, ACTION_TYPES, GAME_CONFIG, FLAG_STATUS, PLAYER_COLORS } from '../shared/constants.js';
import { evaluateFormation, compareFormations, getBestPossibleFormation, getAllCards, formatCards } from '../shared/validators.js';

class BattleLineEngine {
    /**
     * Initialize the game state
     */
    initializeGame(players) {
        // Create deck
        const deck = getAllCards();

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
                claimedCount: 0,
                claimChances: GAME_CONFIG.CLAIM_CHANCES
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
            subPhase: 'PLAYING',
            turn: players[startingPlayerIndex].playerId,
            deck,
            flags,
            players: gameStatePlayers,
            discardPile: [],
            winner: null,
            message: "游戏开始！"
        };
    }

    /**
     * Process player actions
     */
    processAction(gameState, socketId, action) {
        if (gameState.phase !== 'PLAYING') return { error: '游戏已结束' };

        // Strict turn check as requested: "if isMyTurn ... else wait"
        if (gameState.turn !== socketId) {
            return { error: '不是你的回合' };
        }

        switch (action.type) {
            case ACTION_TYPES.PLAY_CARD:
                if (gameState.subPhase !== 'PLAYING') return { error: '本回合已出牌' };
                return this.handlePlayCard(gameState, socketId, action.payload);
            case ACTION_TYPES.DISCARD_CARD:
                if (gameState.subPhase !== 'PLAYING') return { error: '本回合已出牌' };
                return this.handleDiscardCard(gameState, socketId, action.payload);
            case ACTION_TYPES.CLAIM_FLAG:
                if (gameState.subPhase !== 'CLAIMING') return { error: '请先出牌后再申领旗帜' };
                return this.handleClaimFlag(gameState, socketId, action.payload);
            case ACTION_TYPES.END_TURN:
                if (gameState.subPhase !== 'CLAIMING') return { error: '请先出牌后再结束回合' };
                return this.handleEndTurn(gameState, socketId);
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

        // Sort cards: value first, then suit (alphabetical: Black, Green, Orange, Pink, Purple, Teal)
        flag.cards[socketId].sort((a, b) => {
            if (a.value !== b.value) return a.value - b.value;
            return TROOP_SUITS.indexOf(a.suit) - TROOP_SUITS.indexOf(b.suit);
        });

        // 2. Track completion order
        if (flag.cards[socketId].length === GAME_CONFIG.CARDS_PER_FLAG) {
            flag.completedOrder.push(socketId);
        }

        // 3. Draw a card if available
        if (gameState.deck.length > 0) {
            const drawnCard = gameState.deck.pop();
            player.hand.push(drawnCard);
        }

        // 4. Check for automatic claim if both sides are full
        const opponentId = Object.keys(gameState.players).find(id => id !== socketId);
        let autoClaimed = false;
        if (flag.cards[socketId].length === GAME_CONFIG.CARDS_PER_FLAG &&
            flag.cards[opponentId].length === GAME_CONFIG.CARDS_PER_FLAG) {

            const myFormation = evaluateFormation(flag.cards[socketId]);
            const oppFormation = evaluateFormation(flag.cards[opponentId]);

            // Add playerId for tie-breaking
            myFormation.playerId = socketId;
            oppFormation.playerId = opponentId;

            const result = compareFormations(myFormation, oppFormation, flag.completedOrder);
            const winnerId = result > 0 ? socketId : opponentId;

            const winner = gameState.players[winnerId];
            const loserId = winnerId === socketId ? opponentId : socketId;
            const loser = gameState.players[loserId];
            const winnerForm = winnerId === socketId ? myFormation : oppFormation;
            const loserForm = winnerId === socketId ? oppFormation : myFormation;

            const detailMsg = `${winner.name} 拥有 ${formatCards(winnerForm.cards)} (${winnerForm.type.name})，而 ${loser.name} 拥有 ${formatCards(loserForm.cards)} (${loserForm.type.name})。${winner.name} 成功夺取旗帜 ${flagIndex + 1}！`;

            this.applyClaim(gameState, flagIndex, winnerId, detailMsg);
            autoClaimed = true;
        }

        // 5. Transition to claiming phase
        gameState.subPhase = 'CLAIMING';
        const deployMsg = `${player.name} 在战场 ${flagIndex + 1} 部署了 ${playedCard.suit} ${playedCard.value}。`;
        if (!autoClaimed) {
            gameState.message = `${player.name} 在战场 ${flagIndex + 1} 部署了 ${playedCard.suit} ${playedCard.value}。现在可以申领旗帜或结束回合。`;
        }

        return { success: true };
    }

    /**
     * Check if a player has any legal moves to play a card
     */
    canPlayerPlay(gameState, socketId) {
        return gameState.flags.some((flag, index) => {
            return flag.status === FLAG_STATUS.UNCLAIMED &&
                flag.cards[socketId].length < GAME_CONFIG.CARDS_PER_FLAG;
        });
    }

    /**
     * Handle discarding a card (only allowed if no legal moves)
     * payload: { cardIndex }
     */
    handleDiscardCard(gameState, socketId, { cardIndex }) {
        const player = gameState.players[socketId];

        // 1. Validation
        if (!player || !player.hand[cardIndex]) return { error: '无效卡牌' };

        // Only allowed if NO legal moves available on flags
        if (this.canPlayerPlay(gameState, socketId)) {
            return { error: '你还有合法的战场可以放牌，不能丢弃。' };
        }

        // 2. Move card to discard pile
        const discardedCard = player.hand.splice(cardIndex, 1)[0];
        gameState.discardPile.push(discardedCard);

        // 3. Draw a card if available
        if (gameState.deck.length > 0) {
            const drawnCard = gameState.deck.pop();
            player.hand.push(drawnCard);
        }

        // 4. Transition to claiming phase
        gameState.subPhase = 'CLAIMING';
        gameState.message = `${player.name} 因无法放牌，丢弃了 ${discardedCard.suit} ${discardedCard.value} 到弃牌堆。现在可以申领旗帜或结束回合。`;

        return { success: true };
    }

    /**
     * Handle ending the turn
     */
    handleEndTurn(gameState, socketId) {
        const playerIds = Object.keys(gameState.players);
        gameState.turn = playerIds.find(id => id !== socketId);
        gameState.subPhase = 'PLAYING';
        gameState.message = `轮到 ${gameState.players[gameState.turn].name} 行动。`;

        return { success: true };
    }

    /**
     * Handle claiming a flag
     * payload: { flagIndex }
     */
    handleClaimFlag(gameState, socketId, { flagIndex }) {
        const player = gameState.players[socketId];
        if (!player || player.claimChances <= 0) return { error: '你的申领机会已用完' };

        const flag = gameState.flags[flagIndex];
        if (!flag || flag.status !== FLAG_STATUS.UNCLAIMED) return { error: '旗帜已申领' };

        const opponentId = Object.keys(gameState.players).find(id => id !== socketId);

        const myCards = flag.cards[socketId];
        const oppCards = flag.cards[opponentId];

        if (myCards.length < GAME_CONFIG.CARDS_PER_FLAG) return { error: '未完成阵型，无法申领' };

        const myFormation = evaluateFormation(myCards);
        myFormation.playerId = socketId; // Add for tie-breaker
        const me = gameState.players[socketId];
        const opp = gameState.players[opponentId];
        let claimMsg = "";
        let canClaim = false;

        if (oppCards.length === GAME_CONFIG.CARDS_PER_FLAG) {
            // Both full, direct comparison
            const oppFormation = evaluateFormation(oppCards);
            oppFormation.playerId = opponentId; // Fix: Add playerId for tie-breaker
            const result = compareFormations(myFormation, oppFormation, flag.completedOrder);
            if (result > 0) {
                canClaim = true;
                claimMsg = `${me.name} 拥有 ${formatCards(myFormation.cards)} (${myFormation.type.name})，而 ${opp.name} 拥有 ${formatCards(oppFormation.cards)} (${oppFormation.type.name})。${me.name} 成功申领了旗帜 ${flagIndex + 1}！`;
            }
        } else {
            // Proof logic
            const unusableCards = this.getVisibleCards(gameState);
            const bestPossibleOpp = getBestPossibleFormation(oppCards, unusableCards);
            bestPossibleOpp.playerId = opponentId; // Fix: Add playerId for tie-breaker

            // Result > 0 means myFormation beats bestPossibleOpp
            const result = compareFormations(myFormation, bestPossibleOpp, [...flag.completedOrder, opponentId]);
            if (result > 0) {
                canClaim = true;
                claimMsg = `${me.name} 拥有 ${formatCards(myFormation.cards)} (${myFormation.type.name})，而 ${opp.name} 最佳可能阵型为 ${formatCards(bestPossibleOpp.cards)} (${bestPossibleOpp.type.name})。${me.name} 成功申领了旗帜 ${flagIndex + 1}！`;
            }
        }

        if (canClaim) {
            this.applyClaim(gameState, flagIndex, socketId, claimMsg);
            return { success: true };
        }

        // Punishment for wrong claim
        player.claimChances--;
        const failMsg = `申领失败！${player.name} 试图申领旗帜 ${flagIndex + 1} 失败并损失了一次机会。剩余机会: ${player.claimChances}`;
        gameState.message = failMsg;

        return { success: true }; // Return success to ensure state broadcast (punishment and chat message)
    }

    /**
     * Internal helper to apply flag claim state updates
     */
    applyClaim(gameState, flagIndex, winnerId, customMessage) {
        const flag = gameState.flags[flagIndex];
        const playerIds = Object.keys(gameState.players);

        flag.status = winnerId === playerIds[0] ? FLAG_STATUS.P1_CLAIMED : FLAG_STATUS.P2_CLAIMED;
        flag.claimedBy = winnerId;
        gameState.players[winnerId].claimedCount++;
        gameState.message = customMessage || `${gameState.players[winnerId].name} 成功夺取旗帜 ${flagIndex + 1}！`;

        this.checkWinCondition(gameState);
    }

    getVisibleCards(gameState) {
        const visible = [...(gameState.discardPile || [])];
        gameState.flags.forEach(f => {
            Object.values(f.cards).forEach(clist => visible.push(...clist));
        });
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
