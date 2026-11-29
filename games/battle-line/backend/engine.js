import { TROOP_SUITS, TROOP_VALUES, FORMATIONS, ACTION_TYPES, GAME_CONFIG, FLAG_STATUS, PLAYER_COLORS, GAME_MODES, TACTICS_CARDS, FLAG_ENVIRONMENT, TACTICS_TYPES } from '../shared/constants.js';
import { evaluateFormation, compareFormations, getBestPossibleFormation, getAllCards, formatCards } from '../shared/validators.js';
import { battleLineLogEntry, battleLinePublicCard, battleLinePublicFormation, rejectBattleLineAction } from '../shared/feedback.js';

const isPayloadObject = value => value !== null && typeof value === 'object' && !Array.isArray(value);
const isValidIndex = (index, cards) => Number.isInteger(index) && index >= 0 && index < cards.length;

function recordBattleLine(state, entries = []) {
    return (key, params, text) => {
        const entry = battleLineLogEntry(key, params, text);
        state.message = text;
        state.messageDescriptor = entry.message;
        entries.push(entry);
    };
}

function claimComparison(name, opponent, index, own, other, proof = false) {
    return { name, opponent, lane: index + 1, own: battleLinePublicFormation(own), other: battleLinePublicFormation(other), proof };
}

class BattleLineEngine {
    /**
     * Initialize the game state
     */
    initializeGame(players, roomData, { rng = Math.random } = {}) {
        const mode = roomData?.settings?.mode || GAME_MODES.CLASSIC;

        // Create decks
        const troopDeck = getAllCards();
        this.shuffle(troopDeck, rng);

        let tacticsDeck = [];
        if (mode === GAME_MODES.TACTICS) {
            tacticsDeck = Object.values(TACTICS_CARDS);
            this.shuffle(tacticsDeck, rng);
        }

        // Deal cards
        const gameStatePlayers = {};
        players.forEach((p, index) => {
            gameStatePlayers[p.playerId] = {
                id: p.playerId,
                name: p.name,
                color: PLAYER_COLORS[index % PLAYER_COLORS.length],
                hand: troopDeck.splice(0, GAME_CONFIG.HAND_SIZE),
                claimedCount: 0,
                claimChances: GAME_CONFIG.CLAIM_CHANCES,
                tacticsPlayed: 0,
                usedLeader: false
            };
        });

        // Initialize flags
        const flags = Array.from({ length: GAME_CONFIG.NUM_FLAGS }, () => ({
            status: FLAG_STATUS.UNCLAIMED,
            environment: FLAG_ENVIRONMENT.NONE,
            cards: {
                [players[0].playerId]: [],
                [players[1].playerId]: []
            },
            claimedBy: null,
            completedOrder: [] // Tracks who finished their formation first (3 or 4 cards)
        }));

        // Random starting player
        const startingPlayerIndex = Math.floor(rng() * players.length);
        const start = battleLineLogEntry('started', { name: players[startingPlayerIndex].name }, '游戏开始！');

        return {
            mode,
            phase: 'PLAYING',
            subPhase: 'PLAYING',
            turn: players[startingPlayerIndex].playerId,
            troopDeck,
            tacticsDeck,
            flags,
            players: gameStatePlayers,
            discardPile: [],
            winner: null,
            message: start.text,
            messageDescriptor: start.message,
        };
    }

    /**
     * Process player actions
     */
    processAction(gameState, playerId, action) {
        if (!isPayloadObject(action) || typeof action.type !== 'string' ||
            (action.payload !== undefined && !isPayloadObject(action.payload))) {
            return rejectBattleLineAction('invalidAction');
        }
        if (gameState.phase !== 'PLAYING') return rejectBattleLineAction('gameOver');

        // Strict turn check as requested: "if isMyTurn ... else wait"
        if (gameState.turn !== playerId) {
            return rejectBattleLineAction('notYourTurn');
        }

        const previousTurn = gameState.turn;
        const previousSubPhase = gameState.subPhase;
        const chatMessages = [];
        const record = recordBattleLine(gameState, chatMessages);
        let result;
        switch (action.type) {
            case ACTION_TYPES.PLAY_CARD:
                if (gameState.subPhase !== 'PLAYING') return rejectBattleLineAction('cannotPlayNow');
                result = this.handlePlayCard(gameState, playerId, action.payload, record);
                break;
            case ACTION_TYPES.DISCARD_CARD:
                if (gameState.subPhase !== 'PLAYING') return rejectBattleLineAction('cannotPlayNow');
                result = this.handleDiscardCard(gameState, playerId, action.payload, record);
                break;
            case ACTION_TYPES.DRAW_CARD:
                if (gameState.subPhase !== 'DRAWING') return rejectBattleLineAction('cannotDrawNow');
                result = this.handleDrawCard(gameState, playerId, action.payload, record);
                break;
            case ACTION_TYPES.CLAIM_FLAG:
                if (gameState.subPhase !== 'CLAIMING') return rejectBattleLineAction('cannotClaimNow');
                result = this.handleClaimFlag(gameState, playerId, action.payload, record);
                break;
            case ACTION_TYPES.PLAY_GUILE:
                if (gameState.subPhase !== 'PLAYING') return rejectBattleLineAction('cannotPlayNow');
                result = this.handlePlayGuile(gameState, playerId, action.payload, record);
                break;
            case ACTION_TYPES.RESOLVE_GUILE:
                result = this.handleResolveGuile(gameState, playerId, action.payload, record);
                break;
            case ACTION_TYPES.END_TURN:
                if (gameState.subPhase !== 'CLAIMING') return rejectBattleLineAction('cannotEndTurn');
                result = this.handleEndTurn(gameState, playerId);
                break;
            default:
                return rejectBattleLineAction('invalidAction');
        }
        if (!result.success) return result;
        if (gameState.phase === 'FINISHED' || this.settleExhaustion(gameState, record)) {
            return { ...result, ...(chatMessages.length && { chatMessages }) };
        }

        if (action.type === ACTION_TYPES.END_TURN) {
            const name = gameState.players[gameState.turn].name;
            record('turnStarted', { name }, `轮到 ${name} 行动。`);
        }
        if (chatMessages.length) result = { ...result, chatMessages };

        const currentPlayer = gameState.players[gameState.turn];
        if (gameState.troopDeck.length === 0 && gameState.tacticsDeck.length === 0 && currentPlayer.hand.length === 0) {
            if (gameState.subPhase === 'PLAYING') gameState.subPhase = 'CLAIMING';
            if (gameState.subPhase === 'CLAIMING' &&
                (previousSubPhase !== 'CLAIMING' || previousTurn !== gameState.turn)) {
                return { ...result, privateMessages: [...(result.privateMessages || []), {
                    playerIds: [gameState.turn],
                    ...battleLineLogEntry('emptyHand', {}, `${currentPlayer.name} 手牌已空且牌库也已空，因此进入申领阶段。`),
                }] };
            }
        }
        return result;
    }

    /**
     * Handle playing a card
     * payload: { cardIndex, flagIndex }
     */
    handlePlayCard(gameState, playerId, payload, record = recordBattleLine(gameState)) {
        if (!isPayloadObject(payload)) return rejectBattleLineAction('invalidAction');
        const { cardIndex, flagIndex } = payload;
        const player = gameState.players[playerId];
        if (!isValidIndex(cardIndex, player.hand)) return rejectBattleLineAction('invalidCard');
        if (!isValidIndex(flagIndex, gameState.flags)) return rejectBattleLineAction('invalidFlag');
        const playedCard = player.hand[cardIndex];
        const flag = gameState.flags[flagIndex];

        if (!playedCard) return rejectBattleLineAction('invalidCard');
        if (!flag || flag.status !== FLAG_STATUS.UNCLAIMED) return rejectBattleLineAction('invalidFlag');

        // 1. Validations for Tactics Cards
        const isTactics = !!playedCard.type;
        const isLeader = playedCard.id === 'ALEXANDER' || playedCard.id === 'DARIUS';
        const isEnvironment = playedCard.type === TACTICS_TYPES.ENVIRONMENT;
        const isGuile = playedCard.type === TACTICS_TYPES.GUILE;

        if (isGuile) return rejectBattleLineAction('invalidAction');

        const currentLimit = this.getEffectiveEnv(flag) === FLAG_ENVIRONMENT.MUD ? GAME_CONFIG.CARDS_PER_FLAG_MUD : GAME_CONFIG.CARDS_PER_FLAG;
        if (!isEnvironment && flag.cards[playerId].length >= currentLimit) {
            return rejectBattleLineAction('fullLane');
        }

        // Tactics Limitation Rule: Count cards in hand vs opponent
        const opponentId = Object.keys(gameState.players).find(id => id !== playerId);
        const opponent = gameState.players[opponentId];
        if (isTactics && player.tacticsPlayed > opponent.tacticsPlayed) {
            return rejectBattleLineAction('tacticsLimit');
        }

        // Leader Limit
        if (isLeader && player.usedLeader) {
            return rejectBattleLineAction('leaderUsed');
        }

        // Environment placement rule
        if (isEnvironment && this.getEffectiveEnv(flag) !== FLAG_ENVIRONMENT.NONE) {
            return rejectBattleLineAction('environmentActive');
        }

        // 2. Play the card
        player.hand.splice(cardIndex, 1);

        if (isEnvironment) {
            flag.environment = playedCard.id;
            gameState.discardPile.push(playedCard);
            // If MUD is played, existing 3-card completions are no longer valid
            if (this.getEffectiveEnv(flag) === FLAG_ENVIRONMENT.MUD) {
                flag.completedOrder = [];
            }
        } else {
            flag.cards[playerId].push(playedCard);
        }

        if (isLeader) player.usedLeader = true;
        if (isTactics) player.tacticsPlayed++;

        // Sort cards (only for formations)
        if (!isEnvironment) {
            this.sortFlagCards(gameState, flagIndex, playerId);
        }

        // 2. Track completion order
        const completionSize = this.getEffectiveEnv(flag) === FLAG_ENVIRONMENT.MUD ? GAME_CONFIG.CARDS_PER_FLAG_MUD : GAME_CONFIG.CARDS_PER_FLAG;
        if (flag.cards[playerId].length === completionSize && !flag.completedOrder.includes(playerId)) {
            flag.completedOrder.push(playerId);
        }

        const deployMsg = `${player.name} 在战场 ${flagIndex + 1} 部署了 ${playedCard.suit ? playedCard.suit + ' ' + playedCard.value : playedCard.name}。`;
        record(isEnvironment ? 'tacticAtLane' : 'deployed', { name: player.name, lane: flagIndex + 1, card: battleLinePublicCard(playedCard) }, deployMsg);
        if (!isEnvironment) this.tryAutoClaim(gameState, flagIndex, record);
        this.finalizeTurnPhase(gameState, playerId, record);

        return { success: true };
    }

    handleDrawCard(gameState, playerId, payload, record = recordBattleLine(gameState)) {
        if (!isPayloadObject(payload)) return rejectBattleLineAction('invalidAction');
        const { deckType } = payload;
        const player = gameState.players[playerId];
        let drawnCard = null;

        if (deckType === 'TROOP' && gameState.troopDeck && gameState.troopDeck.length > 0) {
            drawnCard = gameState.troopDeck.pop();
        } else if (deckType === 'TACTICS' && gameState.tacticsDeck && gameState.tacticsDeck.length > 0) {
            drawnCard = gameState.tacticsDeck.pop();
        } else {
            return rejectBattleLineAction('deckUnavailable');
        }

        player.hand.push(drawnCard);

        const deckName = deckType === 'TROOP' ? '部队牌库' : '技能牌库';

        gameState.subPhase = 'CLAIMING';
        record('drew', { name: player.name, deck: deckType }, `${player.name} 从${deckName}补充了手牌。现在可申领旗帜或结束回合。`);
        return { success: true };
    }

    /**
     * Check if a player has any legal moves to play a card
     */
    sortFlagCards(gameState, flagIndex, playerId) {
        const flag = gameState.flags[flagIndex];
        const romanMap = { 'I': 1, 'II': 2, 'III': 3, 'IV': 4, 'V': 5, 'VI': 6, 'VII': 7, 'VIII': 8, 'IX': 9, 'X': 10 };

        flag.cards[playerId].sort((a, b) => {
            const isATactics = !!a.type;
            const isBTactics = !!b.type;

            if (isATactics && !isBTactics) return 1;
            if (!isATactics && isBTactics) return -1;

            if (isATactics && isBTactics) {
                const aVal = romanMap[a.roman] || 0;
                const bVal = romanMap[b.roman] || 0;
                return aVal - bVal;
            }

            // Among troops, value ascending, then suit ascending
            if (a.value && b.value) {
                if (a.value !== b.value) return a.value - b.value;
                return TROOP_SUITS.indexOf(a.suit) - TROOP_SUITS.indexOf(b.suit);
            }
            return 0;
        });
    }

    /**
     * H2: Returns true if the given Guile card can actually be played right now
     * — i.e., a valid target exists on the board. Without this check, the player
     * may be stuck: canPlayerPlay reports true but every Guile placement gets
     * rejected, so the game cannot advance.
     *
     * Per card:
     *   - SCOUT:    needs at least one card remaining across both draw decks.
     *   - REDEPLOY: needs ≥1 of the player's OWN cards on an UNCLAIMED flag.
     *   - DESERTER: needs ≥1 OPPONENT card on an UNCLAIMED flag.
     *   - TRAITOR:  needs ≥1 OPPONENT TROOP (no .type field) on an UNCLAIMED flag.
     *               Morale / tactics cards on the field do not count.
     */
    canPlayGuileCard(gameState, playerId, card) {
        if (card.id === 'SCOUT') {
            return (gameState.troopDeck?.length || 0) + (gameState.tacticsDeck?.length || 0) > 0;
        }

        const opponentId = Object.keys(gameState.players).find(id => id !== playerId);
        const unclaimedFlags = gameState.flags.filter(f => f.status === FLAG_STATUS.UNCLAIMED);

        if (card.id === 'REDEPLOY') {
            return unclaimedFlags.some(f => (f.cards[playerId]?.length || 0) > 0);
        }
        if (card.id === 'DESERTER') {
            return unclaimedFlags.some(f => (f.cards[opponentId]?.length || 0) > 0);
        }
        if (card.id === 'TRAITOR') {
            const hasSource = unclaimedFlags.some(f =>
                (f.cards[opponentId] || []).some(c => !c.type) // troops have no .type field
            );
            if (!hasSource) return false;
            // Also need a destination: player's side of some unclaimed flag with room
            return unclaimedFlags.some(f => {
                const limit = this.getEffectiveEnv(f) === FLAG_ENVIRONMENT.MUD
                    ? GAME_CONFIG.CARDS_PER_FLAG_MUD
                    : GAME_CONFIG.CARDS_PER_FLAG;
                return (f.cards[playerId]?.length || 0) < limit;
            });
        }
        // Unknown Guile — fail closed so we don't unstick a misconfigured card.
        return false;
    }

    canPlayerPlay(gameState, playerId) {
        const player = gameState.players[playerId];
        const opponentId = Object.keys(gameState.players).find(id => id !== playerId);
        const opponent = gameState.players[opponentId];

        const hasEnvCard = player.hand.some(c => c.type === TACTICS_TYPES.ENVIRONMENT);
        const hasTroopOrMorale = player.hand.some(c => !c.type || c.type === TACTICS_TYPES.MORALE);
        const canPlayTactics = player.tacticsPlayed <= opponent.tacticsPlayed;

        // 1. Can play any Guile card? (H2: each one must also have a valid target)
        if (canPlayTactics) {
            const hasPlayableGuile = player.hand.some(c =>
                c.type === TACTICS_TYPES.GUILE && this.canPlayGuileCard(gameState, playerId, c)
            );
            if (hasPlayableGuile) return true;
        }

        // 2. Can play placement cards?
        return gameState.flags.some((flag) => {
            if (flag.status !== FLAG_STATUS.UNCLAIMED) return false;

            const env = this.getEffectiveEnv(flag);
            const limit = env === FLAG_ENVIRONMENT.MUD ? GAME_CONFIG.CARDS_PER_FLAG_MUD : GAME_CONFIG.CARDS_PER_FLAG;

            // Room for troop/morale
            if (hasTroopOrMorale) {
                // If the troop-forming cards are wildcards, they must follow tactics limit and single-leader rule
                const hasNormalTroop = player.hand.some(c => !c.type);
                const playableMorale = player.hand.some(c => {
                    if (c.type !== TACTICS_TYPES.MORALE) return false;
                    const isLeader = c.id === 'ALEXANDER' || c.id === 'DARIUS';
                    return canPlayTactics && !(isLeader && player.usedLeader);
                });

                if (flag.cards[playerId].length < limit) {
                    if (hasNormalTroop || playableMorale) return true;
                }
            }

            // Room for environment
            if (canPlayTactics && hasEnvCard && env === FLAG_ENVIRONMENT.NONE) return true;

            return false;
        });
    }

    /**
     * Handle playing a guile tactic card
     */
    finalizeTurnPhase(gameState, playerId, record) {
        if (gameState.phase === 'FINISHED') return;
        const player = gameState.players[playerId];
        const troopCount = gameState.troopDeck?.length || 0;
        const tacticsCount = gameState.tacticsDeck?.length || 0;

        if (gameState.mode === GAME_MODES.CLASSIC && troopCount > 0) {
            // Auto-draw for Classic mode
            const drawnCard = gameState.troopDeck.pop();
            player.hand.push(drawnCard);
            gameState.subPhase = 'CLAIMING';
        } else if (troopCount > 0 && tacticsCount > 0) {
            // Both decks available, let player choose
            gameState.subPhase = 'DRAWING';
        } else if (troopCount > 0 || tacticsCount > 0) {
            // Only one deck available, auto-draw
            const deck = troopCount > 0 ? gameState.troopDeck : gameState.tacticsDeck;
            const deckName = troopCount > 0 ? '部队牌库' : '技能牌库';
            player.hand.push(deck.pop());
            gameState.subPhase = 'CLAIMING';
            record('drewAutomatically', { name: player.name, deck: troopCount > 0 ? 'TROOP' : 'TACTICS' },
                `${player.name} 从${deckName}自动补充了手牌。`);
        } else {
            // Both decks empty
            gameState.subPhase = 'CLAIMING';
        }
    }

    handlePlayGuile(gameState, playerId, payload, record = recordBattleLine(gameState)) {
        if (!isPayloadObject(payload)) return rejectBattleLineAction('invalidAction');
        const { cardIndex } = payload;
        const player = gameState.players[playerId];
        if (!isValidIndex(cardIndex, player.hand)) return rejectBattleLineAction('invalidCard');
        const playedCard = player.hand[cardIndex];

        // 1. Generic Validations
        if (!playedCard || playedCard.type !== TACTICS_TYPES.GUILE) {
            return rejectBattleLineAction('invalidCard');
        }

        const opponentId = Object.keys(gameState.players).find(id => id !== playerId);
        const opponent = gameState.players[opponentId];
        if (player.tacticsPlayed > opponent.tacticsPlayed) {
            return rejectBattleLineAction('tacticsLimit');
        }

        // 2. Card Specific Validations
        if (playedCard.id === 'SCOUT') {
            if (!this.canPlayGuileCard(gameState, playerId, playedCard)) {
                return rejectBattleLineAction('scoutEmpty');
            }
        } else if (playedCard.id === 'REDEPLOY') {
            const hasCardsOnField = gameState.flags.some(f =>
                f.status === FLAG_STATUS.UNCLAIMED && f.cards[playerId].length > 0
            );
            if (!hasCardsOnField) return rejectBattleLineAction('noRedeploySource');
        } else if (playedCard.id === 'DESERTER') {
            const hasOpponentCards = gameState.flags.some(f =>
                f.status === FLAG_STATUS.UNCLAIMED && f.cards[opponentId].length > 0
            );
            if (!hasOpponentCards) return rejectBattleLineAction('noDeserterTarget');
        } else if (playedCard.id === 'TRAITOR') {
            const hasOpponentTroopCards = gameState.flags.some(f =>
                f.status === FLAG_STATUS.UNCLAIMED &&
                f.cards[opponentId].some(c => c.type === undefined)
            );
            if (!hasOpponentTroopCards) return rejectBattleLineAction('noTraitorSource');
            const hasDestination = gameState.flags.some(f => {
                if (f.status !== FLAG_STATUS.UNCLAIMED) return false;
                const limit = this.getEffectiveEnv(f) === FLAG_ENVIRONMENT.MUD
                    ? GAME_CONFIG.CARDS_PER_FLAG_MUD
                    : GAME_CONFIG.CARDS_PER_FLAG;
                return (f.cards[playerId]?.length || 0) < limit;
            });
            if (!hasDestination) return rejectBattleLineAction('noTraitorDestination');
        } else {
            return rejectBattleLineAction('cannotResolveTactic');
        }

        // 3. State Mutation (All validations passed)
        player.hand.splice(cardIndex, 1);
        gameState.discardPile.push(playedCard);
        player.tacticsPlayed++;

        const deployMsg = `${player.name} 使用了诡计卡：${playedCard.name}。`;
        let legacyText = deployMsg;
        gameState.subPhase = 'RESOLVING_GUILE';

        if (playedCard.id === 'SCOUT') {
            gameState.guileAction = {
                type: 'SCOUT',
                step: 'DRAWING'
            };
            const drawCount = Math.min(3, gameState.troopDeck.length + gameState.tacticsDeck.length);
            legacyText = `${deployMsg} 请从任意牌库中抽取共 ${drawCount} 张牌。`;
        } else if (playedCard.id === 'REDEPLOY') {
            gameState.guileAction = {
                type: 'REDEPLOY',
                step: 'SELECT_SOURCE'
            };
        } else if (playedCard.id === 'DESERTER') {
            gameState.guileAction = {
                type: 'DESERTER',
                step: 'SELECT_TARGET'
            };
        } else if (playedCard.id === 'TRAITOR') {
            gameState.guileAction = {
                type: 'TRAITOR',
                step: 'SELECT_SOURCE'
            };
        }

        record('tacticPlayed', { name: player.name, card: battleLinePublicCard(playedCard) }, legacyText);
        return { success: true };
    }

    /**
     * Handle resolution steps for guile cards (e.g. Scout drawing/returning)
     */
    handleResolveGuile(gameState, playerId, payload, record = recordBattleLine(gameState)) {
        if (!isPayloadObject(payload)) return rejectBattleLineAction('invalidAction');
        if (gameState.subPhase !== 'RESOLVING_GUILE') return rejectBattleLineAction('cannotResolveTactic');
        if (gameState.turn !== playerId) return rejectBattleLineAction('notYourTurn');

        const action = gameState.guileAction;
        if (!action) return rejectBattleLineAction('cannotResolveTactic');

        if (action.type === 'SCOUT') {
            return this.handleScoutResolution(gameState, playerId, payload, record);
        }

        if (action.type === 'REDEPLOY') {
            return this.handleRedeployResolution(gameState, playerId, payload, record);
        }

        if (action.type === 'DESERTER') {
            return this.handleDeserterResolution(gameState, playerId, payload, record);
        }

        if (action.type === 'TRAITOR') {
            return this.handleTraitorResolution(gameState, playerId, payload, record);
        }

        return rejectBattleLineAction('cannotResolveTactic');
    }

    handleDeserterResolution(gameState, playerId, payload, record = recordBattleLine(gameState)) {
        if (!isPayloadObject(payload)) return rejectBattleLineAction('invalidAction');
        const player = gameState.players[playerId];
        const opponentId = Object.keys(gameState.players).find(id => id !== playerId);
        const { flagIndex, cardIndex } = payload;

        if (!isValidIndex(flagIndex, gameState.flags)) return rejectBattleLineAction('invalidFlag');
        const flag = gameState.flags[flagIndex];
        if (!flag || flag.status !== FLAG_STATUS.UNCLAIMED) {
            return rejectBattleLineAction('chooseOpponentCard');
        }

        if (!isValidIndex(cardIndex, flag.cards[opponentId])) return rejectBattleLineAction('invalidCard');
        const card = flag.cards[opponentId][cardIndex];
        if (!card) return rejectBattleLineAction('invalidCard');

        const cardName = card.suit ? `${card.suit} ${card.value}` : card.name;

        // Remove card from opponent's side and add to discard pile
        flag.cards[opponentId].splice(cardIndex, 1);
        this.invalidateCompletion(flag, opponentId);
        gameState.discardPile.push(card);

        record('deserterDiscarded', {
            name: player.name, opponent: gameState.players[opponentId].name, lane: flagIndex + 1, card: battleLinePublicCard(card),
        }, `${player.name} 弃置了对手在旗帜 ${flagIndex + 1} 上的 ${cardName}。`);

        delete gameState.guileAction;
        this.finalizeTurnPhase(gameState, playerId, record);
        return { success: true };
    }

    handleTraitorResolution(gameState, playerId, payload, record = recordBattleLine(gameState)) {
        if (!isPayloadObject(payload)) return rejectBattleLineAction('invalidAction');
        const player = gameState.players[playerId];
        const opponentId = Object.keys(gameState.players).find(id => id !== playerId);
        const action = gameState.guileAction;

        if (action.step === 'SELECT_SOURCE') {
            const { flagIndex, cardIndex } = payload;
            if (!isValidIndex(flagIndex, gameState.flags)) return rejectBattleLineAction('invalidFlag');
            const flag = gameState.flags[flagIndex];

            if (!flag || flag.status !== FLAG_STATUS.UNCLAIMED) {
                return rejectBattleLineAction('chooseOpponentTroop');
            }

            if (!isValidIndex(cardIndex, flag.cards[opponentId])) return rejectBattleLineAction('invalidCard');
            const card = flag.cards[opponentId][cardIndex];
            if (!card) return rejectBattleLineAction('invalidCard');
            if (card.type !== undefined) return rejectBattleLineAction('chooseOpponentTroop');

            action.source = { flagIndex, cardIndex, card };
            action.step = 'SELECT_DESTINATION';
            return { success: true };
        }

        if (action.step === 'SELECT_DESTINATION') {
            const { destinationFlagIndex } = payload;
            if (!isValidIndex(destinationFlagIndex, gameState.flags)) return rejectBattleLineAction('invalidFlag');
            const { flagIndex: sourceFlagIndex, cardIndex: sourceCardIndex, card } = action.source;
            const cardName = card.suit ? card.suit + ' ' + card.value : card.name;

            const destFlag = gameState.flags[destinationFlagIndex];
            if (!destFlag || destFlag.status !== FLAG_STATUS.UNCLAIMED) {
                return rejectBattleLineAction('claimedFlag');
            }

            const limit = this.getEffectiveEnv(destFlag) === FLAG_ENVIRONMENT.MUD ? GAME_CONFIG.CARDS_PER_FLAG_MUD : GAME_CONFIG.CARDS_PER_FLAG;
            if (destFlag.cards[playerId].length >= limit) {
                return rejectBattleLineAction('fullLane');
            }

            // Remove from source and add to destination
            gameState.flags[sourceFlagIndex].cards[opponentId].splice(sourceCardIndex, 1);
            this.invalidateCompletion(gameState.flags[sourceFlagIndex], opponentId);
            destFlag.cards[playerId].push(card);

            // Sort and check completion for the destination flag
            this.sortFlagCards(gameState, destinationFlagIndex, playerId);
            const completionSize = this.getEffectiveEnv(destFlag) === FLAG_ENVIRONMENT.MUD ? GAME_CONFIG.CARDS_PER_FLAG_MUD : GAME_CONFIG.CARDS_PER_FLAG;
            if (destFlag.cards[playerId].length === completionSize && !destFlag.completedOrder.includes(playerId)) {
                destFlag.completedOrder.push(playerId);
            }

            const traitorMsg = `${player.name} 策反了对手第${sourceFlagIndex + 1}面旗帜上的 ${cardName} 并加入到己方第${destinationFlagIndex + 1}面旗帜。`;
            record('traitorMoved', {
                name: player.name, opponent: gameState.players[opponentId].name, card: battleLinePublicCard(card),
                from: sourceFlagIndex + 1, lane: destinationFlagIndex + 1,
            }, traitorMsg);
            this.tryAutoClaim(gameState, destinationFlagIndex, record);

            delete gameState.guileAction;
            this.finalizeTurnPhase(gameState, playerId, record);
            return { success: true };
        }

        return rejectBattleLineAction('cannotResolveTactic');
    }

    handleRedeployResolution(gameState, playerId, payload, record = recordBattleLine(gameState)) {
        if (!isPayloadObject(payload) ||
            (payload.isDiscard !== undefined && typeof payload.isDiscard !== 'boolean')) {
            return rejectBattleLineAction('invalidAction');
        }
        const player = gameState.players[playerId];
        const action = gameState.guileAction;

        if (action.step === 'SELECT_SOURCE') {
            const { flagIndex, cardIndex } = payload;
            if (!isValidIndex(flagIndex, gameState.flags)) return rejectBattleLineAction('invalidFlag');
            const flag = gameState.flags[flagIndex];

            if (!flag || flag.status !== FLAG_STATUS.UNCLAIMED) {
                return rejectBattleLineAction('chooseOwnCard');
            }

            if (!isValidIndex(cardIndex, flag.cards[playerId])) return rejectBattleLineAction('invalidCard');
            const card = flag.cards[playerId][cardIndex];
            if (!card) return rejectBattleLineAction('invalidCard');

            action.source = { flagIndex, cardIndex, card };
            action.step = 'SELECT_DESTINATION';
            return { success: true };
        }

        if (action.step === 'SELECT_DESTINATION') {
            const { destinationFlagIndex, isDiscard } = payload;
            if (!isDiscard && !isValidIndex(destinationFlagIndex, gameState.flags)) return rejectBattleLineAction('invalidFlag');
            const { flagIndex: sourceFlagIndex, cardIndex: sourceCardIndex, card } = action.source;
            const cardName = card.suit ? card.suit + ' ' + card.value : card.name;

            if (isDiscard) {
                // Remove from source and add to discard pile
                gameState.flags[sourceFlagIndex].cards[playerId].splice(sourceCardIndex, 1);
                this.invalidateCompletion(gameState.flags[sourceFlagIndex], playerId);
                gameState.discardPile.push(card);
                record('redeployDiscarded', { name: player.name, card: battleLinePublicCard(card), lane: sourceFlagIndex + 1 },
                    `${player.name} 弃置了 ${cardName} 并完成了重新部署。`);
            } else {
                if (destinationFlagIndex === sourceFlagIndex) {
                    return rejectBattleLineAction('sameLane');
                }

                const destFlag = gameState.flags[destinationFlagIndex];
                if (!destFlag || destFlag.status !== FLAG_STATUS.UNCLAIMED) {
                    return rejectBattleLineAction('claimedFlag');
                }

                const env = this.getEffectiveEnv(destFlag);
                const limit = env === FLAG_ENVIRONMENT.MUD ? GAME_CONFIG.CARDS_PER_FLAG_MUD : GAME_CONFIG.CARDS_PER_FLAG;

                if (destFlag.cards[playerId].length >= limit) {
                    return rejectBattleLineAction('fullLane');
                }

                // Move card
                gameState.flags[sourceFlagIndex].cards[playerId].splice(sourceCardIndex, 1);
                this.invalidateCompletion(gameState.flags[sourceFlagIndex], playerId);
                destFlag.cards[playerId].push(card);

                // Sort and check completion for the destination flag
                this.sortFlagCards(gameState, destinationFlagIndex, playerId);
                const completionSize = this.getEffectiveEnv(destFlag) === FLAG_ENVIRONMENT.MUD ? GAME_CONFIG.CARDS_PER_FLAG_MUD : GAME_CONFIG.CARDS_PER_FLAG;
                if (destFlag.cards[playerId].length === completionSize && !destFlag.completedOrder.includes(playerId)) {
                    destFlag.completedOrder.push(playerId);
                }

                record('redeployed', { name: player.name, card: battleLinePublicCard(card), from: sourceFlagIndex + 1, lane: destinationFlagIndex + 1 },
                    `${player.name} 将 ${cardName} 移动到旗帜 ${destinationFlagIndex + 1} 并完成了重新部署。`);
                this.tryAutoClaim(gameState, destinationFlagIndex, record);
            }

            // Finish resolution
            delete gameState.guileAction;
            this.finalizeTurnPhase(gameState, playerId, record);
            return { success: true };
        }

        return rejectBattleLineAction('cannotResolveTactic');
    }

    handleScoutResolution(gameState, playerId, payload, record = recordBattleLine(gameState)) {
        if (!isPayloadObject(payload)) return rejectBattleLineAction('invalidAction');
        const player = gameState.players[playerId];
        const action = gameState.guileAction;

        if (action.step === 'DRAWING') {
            if (!isPayloadObject(payload.drawSet)) return rejectBattleLineAction('invalidScoutDraw');
            const { troop: troopCount, tactics: tacticsCount } = payload?.drawSet || {};
            const troopAvailable = gameState.troopDeck?.length || 0;
            const tacticsAvailable = gameState.tacticsDeck?.length || 0;
            const requiredDraw = Math.min(3, troopAvailable + tacticsAvailable);

            if (!Number.isInteger(troopCount) || !Number.isInteger(tacticsCount) ||
                troopCount < 0 || tacticsCount < 0 || requiredDraw === 0 ||
                troopCount + tacticsCount !== requiredDraw ||
                troopCount > troopAvailable || tacticsCount > tacticsAvailable) {
                return rejectBattleLineAction('invalidScoutDraw');
            }

            let actualTroop = 0;
            for (let i = 0; i < troopCount; i++) {
                if (gameState.troopDeck.length > 0) {
                    player.hand.push(gameState.troopDeck.pop());
                    actualTroop++;
                }
            }

            let actualTactics = 0;
            for (let i = 0; i < tacticsCount; i++) {
                if (gameState.tacticsDeck && gameState.tacticsDeck.length > 0) {
                    player.hand.push(gameState.tacticsDeck.pop());
                    actualTactics++;
                }
            }

            const breakdownParts = [];
            if (actualTroop > 0) breakdownParts.push(`${actualTroop} 张部队牌`);
            if (actualTactics > 0) breakdownParts.push(`${actualTactics} 张技能牌`);
            const breakdown = breakdownParts.join(' + ');

            action.step = 'RETURNING_FIRST';
            record('scoutDrew', { name: player.name, troop: actualTroop, tactics: actualTactics },
                `${player.name} 通过侦查抽取了 ${breakdown} 进入手牌。请从手牌中选择第 1 张放回牌库顶。`);
            return { success: true };
        }

        if (action.step === 'RETURNING_FIRST' || action.step === 'RETURNING_SECOND') {
            const { handIndex } = payload;
            if (!isValidIndex(handIndex, player.hand)) return rejectBattleLineAction('invalidCard');
            const card = player.hand[handIndex];
            if (!card) return rejectBattleLineAction('invalidCard');

            const isTactics = !!card.type;
            const deck = isTactics ? gameState.tacticsDeck : gameState.troopDeck;
            const deckType = isTactics ? 'TACTICS' : 'TROOP';
            const deckName = isTactics ? '技能牌库' : '部队牌库';

            player.hand.splice(handIndex, 1);
            deck.push(card);

            if (action.step === 'RETURNING_FIRST') {
                if (player.hand.length === 0) {
                    delete gameState.guileAction;
                    gameState.subPhase = 'CLAIMING';
                    record('scoutFinished', { name: player.name, deck: deckType }, `${player.name} 完成了侦察。现在可以申领旗帜或结束回合。`);
                    return { success: true };
                }
                action.step = 'RETURNING_SECOND';
                record('scoutReturned', { name: player.name, deck: deckType }, `${player.name} 已将1张手牌放回${deckName}顶。请选择第 2 张放回牌库顶。`);
                return { success: true };
            }

            delete gameState.guileAction;
            gameState.subPhase = 'CLAIMING';
            record('scoutFinished', { name: player.name, deck: deckType },
                `${player.name} 将另1张手牌放回${deckName}顶，完成了侦察。现在可以申领旗帜或结束回合。`);
            return { success: true };
        }

        return rejectBattleLineAction('cannotResolveTactic');
    }

    getEffectiveEnv(flag) {
        if (!flag.environment || flag.environment === FLAG_ENVIRONMENT.NONE) return FLAG_ENVIRONMENT.NONE;
        if (flag.environment.includes(FLAG_ENVIRONMENT.FOG)) return FLAG_ENVIRONMENT.FOG;
        if (flag.environment.includes(FLAG_ENVIRONMENT.MUD)) return FLAG_ENVIRONMENT.MUD;
        return FLAG_ENVIRONMENT.NONE;
    }

    invalidateCompletion(flag, playerId) {
        flag.completedOrder = flag.completedOrder.filter(id => id !== playerId);
    }

    /**
     * Handle discarding a card (only allowed if no legal moves)
     * payload: { cardIndex }
     */
    handleDiscardCard(gameState, playerId, payload, record = recordBattleLine(gameState)) {
        if (!isPayloadObject(payload)) return rejectBattleLineAction('invalidAction');
        const { cardIndex } = payload;
        const player = gameState.players[playerId];

        // 1. Validation
        if (!player || !isValidIndex(cardIndex, player.hand)) return rejectBattleLineAction('invalidCard');
        if (!player || !player.hand[cardIndex]) return rejectBattleLineAction('invalidCard');

        // Only allowed if NO legal moves available on flags
        if (this.canPlayerPlay(gameState, playerId)) {
            return rejectBattleLineAction('canStillPlay');
        }

        // 2. Move card to discard pile
        const discardedCard = player.hand.splice(cardIndex, 1)[0];
        gameState.discardPile.push(discardedCard);

        const discardMsg = `${player.name} 因无法放牌，丢弃了 ${discardedCard.suit ? discardedCard.suit + ' ' + discardedCard.value : discardedCard.name} 到弃牌堆。`;
        record('discarded', { name: player.name, card: battleLinePublicCard(discardedCard) }, discardMsg);
        this.finalizeTurnPhase(gameState, playerId, record);

        return { success: true };
    }

    /**
     * Handle ending the turn
     */
    handleEndTurn(gameState, playerId) {
        const playerIds = Object.keys(gameState.players);
        gameState.turn = playerIds.find(id => id !== playerId);
        gameState.subPhase = 'PLAYING';

        return { success: true };
    }

    settleExhaustion(gameState, record) {
        if (gameState.subPhase === 'RESOLVING_GUILE' || gameState.troopDeck.length || gameState.tacticsDeck.length ||
            Object.values(gameState.players).some(player => player.hand.length)) return null;

        const [A, B] = Object.keys(gameState.players);
        record('exhaustion', {}, '双方手牌与牌库均已耗尽，开始自动结算未决旗帜。');
        for (let index = 0; index < gameState.flags.length; index++) {
            const flag = gameState.flags[index];
            if (flag.status !== FLAG_STATUS.UNCLAIMED) continue;
            const size = this.getEffectiveEnv(flag) === FLAG_ENVIRONMENT.MUD ? 4 : 3;
            const aFull = flag.cards[A].length === size;
            const bFull = flag.cards[B].length === size;
            if (aFull && bFull) {
                if (!this.tryAutoClaim(gameState, index, record)) {
                    record('exhaustedTied', { lane: index + 1 }, `旗帜 ${index + 1}：双方阵型仍无法分出胜负，旗帜保持未决。`);
                }
            } else if (aFull || bFull) {
                const winnerId = aFull ? A : B;
                const loserId = aFull ? B : A;
                const text = `旗帜 ${index + 1}：${gameState.players[winnerId].name} 已满员（${size} 张），${gameState.players[loserId].name} 未满员（${flag.cards[loserId].length} 张）且无法再补牌，由 ${gameState.players[winnerId].name} 自动夺旗。`;
                record('exhaustedPartial', {
                    name: gameState.players[winnerId].name, opponent: gameState.players[loserId].name,
                    lane: index + 1, full: size, partial: flag.cards[loserId].length,
                }, text);
                this.applyClaim(gameState, index, winnerId, 'exhaustion', record);
            } else {
                record('exhaustedNeitherFull', { lane: index + 1 }, `旗帜 ${index + 1}：双方均未满员且无法再补牌，旗帜保持未决。`);
            }
            // Preserve the usual immediate victory once a player reaches the goal.
            if (gameState.phase === 'FINISHED') break;
        }
        if (gameState.phase !== 'FINISHED') this.checkWinCondition(gameState, record);
        if (gameState.phase !== 'FINISHED') {
            gameState.phase = 'FINISHED';
            gameState.winner = null;
            gameState.isDraw = true;
            gameState.result = { reason: 'draw' };
            record('draw', {}, '游戏结束：无人达到五面旗帜或连续三面旗帜的胜利条件，本局为和局。');
        }
        return true;
    }

    /**
     * Handle claiming a flag
     * payload: { flagIndex }
     */
    handleClaimFlag(gameState, playerId, payload, record = recordBattleLine(gameState)) {
        if (!isPayloadObject(payload)) return rejectBattleLineAction('invalidAction');
        const { flagIndex } = payload;
        const player = gameState.players[playerId];
        if (!player || player.claimChances <= 0) return rejectBattleLineAction('noClaimAttempts');

        if (!isValidIndex(flagIndex, gameState.flags)) return rejectBattleLineAction('invalidFlag');
        const flag = gameState.flags[flagIndex];
        if (!flag || flag.status !== FLAG_STATUS.UNCLAIMED) return rejectBattleLineAction('claimedFlag');

        const opponentId = Object.keys(gameState.players).find(id => id !== playerId);

        const flagEnv = this.getEffectiveEnv(flag);

        const myCards = flag.cards[playerId];
        const oppCards = flag.cards[opponentId];

        const requiredSize = flagEnv === 'MUD' ? GAME_CONFIG.CARDS_PER_FLAG_MUD : GAME_CONFIG.CARDS_PER_FLAG;
        if (myCards.length < requiredSize) return rejectBattleLineAction('incompleteFormation');

        const myFormation = evaluateFormation(myCards, flagEnv);
        myFormation.playerId = playerId; // Add for tie-breaker
        const me = gameState.players[playerId];
        const opp = gameState.players[opponentId];
        let claimMsg = "";
        let canClaim = false;

        let oppFormationToShow = null;
        let isProof = false;

        if (oppCards.length >= requiredSize) {
            // Both full, direct comparison
            oppFormationToShow = evaluateFormation(oppCards, flagEnv);
            oppFormationToShow.playerId = opponentId; // Add playerId for tie-breaker
            const result = compareFormations(myFormation, oppFormationToShow, flag.completedOrder);
            if (result > 0) {
                canClaim = true;
                claimMsg = `${me.name} 拥有 ${formatCards(myFormation.cards)} (${myFormation.type.name})，而 ${opp.name} 拥有 ${formatCards(oppFormationToShow.cards)} (${oppFormationToShow.type.name})。${me.name} 成功申领了旗帜 ${flagIndex + 1}！`;
            }
        } else {
            // Proof logic
            const unusableCards = this.getVisibleCards(gameState);
            oppFormationToShow = getBestPossibleFormation(oppCards, unusableCards, flagEnv);
            oppFormationToShow.playerId = opponentId; // Add playerId for tie-breaker
            isProof = true;

            // Result > 0 means myFormation beats bestPossibleOpp
            const result = compareFormations(myFormation, oppFormationToShow, [...flag.completedOrder, opponentId]);
            if (result > 0) {
                canClaim = true;
                claimMsg = `${me.name} 拥有 ${formatCards(myFormation.cards)} (${myFormation.type.name})，而 ${opp.name} 最佳可能阵型为 ${formatCards(oppFormationToShow.cards)} (${oppFormationToShow.type.name})。${me.name} 成功申领了旗帜 ${flagIndex + 1}！`;
            }
        }

        const comparison = claimComparison(me.name, opp.name, flagIndex, myFormation, oppFormationToShow, isProof);
        if (canClaim) {
            record('claimWon', comparison, claimMsg);
            this.applyClaim(gameState, flagIndex, playerId, isProof ? 'proof' : 'formation', record);
            return { success: true };
        }

        // Punishment for wrong claim
        player.claimChances--;
        const oppDesc = isProof ? "最佳可能阵型" : "阵型";
        const formationMsg = `${me.name} 拥有 ${formatCards(myFormation.cards)} (${myFormation.type.name})，而 ${opp.name} ${oppDesc}为 ${formatCards(oppFormationToShow.cards)} (${oppFormationToShow.type.name})。`;
        const failMsg = `${player.name} 试图申领旗帜 ${flagIndex + 1} 失败并损失了一次机会。剩余机会: ${player.claimChances} `;
        record('claimFailed', { ...comparison, attempts: player.claimChances }, formationMsg + failMsg);

        return { success: true }; // Return success to ensure state broadcast (punishment and chat message)
    }

    /**
     * Auto-claim a flag when both players have full formations.
     * Returns true if the flag was claimed, false otherwise.
     */
    tryAutoClaim(gameState, flagIndex, record = recordBattleLine(gameState)) {
        const flag = gameState.flags[flagIndex];
        if (!flag || flag.status !== FLAG_STATUS.UNCLAIMED) return false;

        const playerIds = Object.keys(gameState.players);
        const [p1, p2] = playerIds;
        const flagEnv = this.getEffectiveEnv(flag);
        const completionSize = flagEnv === FLAG_ENVIRONMENT.MUD ? GAME_CONFIG.CARDS_PER_FLAG_MUD : GAME_CONFIG.CARDS_PER_FLAG;

        if (flag.cards[p1].length !== completionSize || flag.cards[p2].length !== completionSize) {
            return false;
        }

        const f1 = evaluateFormation(flag.cards[p1], flagEnv);
        const f2 = evaluateFormation(flag.cards[p2], flagEnv);
        f1.playerId = p1;
        f2.playerId = p2;

        const result = compareFormations(f1, f2, flag.completedOrder);
        // M4: ties are unreachable in normal play (both players are in
        // completedOrder once both formations are full, so compareFormations
        // tie-breaks on completion order). Refuse to act on result === 0
        // instead of silently awarding the flag to p2 — surfaces any future
        // regression in compareFormations or in completedOrder tracking.
        if (result === 0) return false;
        const winnerId = result > 0 ? p1 : p2;
        const loserId = winnerId === p1 ? p2 : p1;
        const winnerForm = winnerId === p1 ? f1 : f2;
        const loserForm = winnerId === p1 ? f2 : f1;
        const winner = gameState.players[winnerId];
        const loser = gameState.players[loserId];

        const detailMsg = `${winner.name} 拥有 ${formatCards(winnerForm.cards)} (${winnerForm.type.name})，而 ${loser.name} 拥有 ${formatCards(loserForm.cards)} (${loserForm.type.name})。${winner.name} 成功夺取旗帜 ${flagIndex + 1}！`;

        record('autoClaimed', claimComparison(winner.name, loser.name, flagIndex, winnerForm, loserForm), detailMsg);
        this.applyClaim(gameState, flagIndex, winnerId, 'formation', record);
        return true;
    }

    /**
     * Internal helper to apply flag claim state updates
     */
    applyClaim(gameState, flagIndex, winnerId, claimMethod, record) {
        const flag = gameState.flags[flagIndex];
        const playerIds = Object.keys(gameState.players);

        flag.status = winnerId === playerIds[0] ? FLAG_STATUS.P1_CLAIMED : FLAG_STATUS.P2_CLAIMED;
        flag.claimedBy = winnerId;
        flag.claimMethod = claimMethod;
        gameState.players[winnerId].claimedCount++;
        this.checkWinCondition(gameState, record, flagIndex);
    }

    getVisibleCards(gameState) {
        const visible = [...(gameState.discardPile || [])];
        gameState.flags.forEach(f => {
            Object.values(f.cards).forEach(clist => visible.push(...clist));
        });
        return visible;
    }

    checkWinCondition(gameState, record = recordBattleLine(gameState), flagIndex) {
        const playerIds = Object.keys(gameState.players);

        for (const pid of playerIds) {
            const decisive = gameState.flags[flagIndex]?.claimedBy === pid ? { decidingFlag: flagIndex + 1 } : {};
            // Condition 1: 5 total flags
            if (gameState.players[pid].claimedCount >= GAME_CONFIG.WIN_FLAGS_TOTAL) {
                this.setWinner(gameState, pid, { reason: 'fiveFlags', ...decisive }, record);
                return;
            }

            // Condition 2: 3 adjacent flags
            let adjacent = 0;
            for (let i = 0; i < gameState.flags.length; i++) {
                if (gameState.flags[i].claimedBy === pid) {
                    adjacent++;
                    if (adjacent === GAME_CONFIG.WIN_FLAGS_ADJACENT) {
                        this.setWinner(gameState, pid, { reason: 'threeAdjacent', ...decisive }, record);
                        return;
                    }
                } else {
                    adjacent = 0;
                }
            }
        }
    }

    setWinner(gameState, playerId, result, record) {
        gameState.phase = 'FINISHED';
        gameState.winner = playerId;
        gameState.result = result;
        const name = gameState.players[playerId].name;
        record('won', { name }, `游戏结束！${name} 获得了最终胜利！`);
    }

    shuffle(array, rng = Math.random) {
        for (let i = array.length - 1; i > 0; i--) {
            const j = Math.floor(rng() * (i + 1));
            [array[i], array[j]] = [array[j], array[i]];
        }
    }

    /**
     * getStateForPlayer (C1: hidden-info redaction)
     * ─────────────────────────────────────────────────────────────────────────
     * Returns a per-player view of gameState. Opponents' hand contents and the
     * troop/tactics deck contents are replaced with `{ hidden: true }` placeholders
     * — lengths preserved so the UI can still render card-count indicators.
     *
     * Why mask but keep length:
     *   - hand length: leaks to UI as "opponent has N cards" — already public info
     *     by game design (you can count them on the table mentally).
     *   - deck length: same — both decks have publicly-known counts.
     *   - card identity (suit/value): private; that's what we hide.
     *
     * The returned state is a shallow-cloned wrapper around fresh players/deck
     * arrays — original gameState is not mutated. Non-secret top-level fields
     * (flags, turn, phase, message, …) are passed through unchanged via spread.
     */
    getStateForPlayer(state, viewerPlayerId) {
        if (!state || !state.players) return state;

        const playersOut = {};
        for (const [pid, p] of Object.entries(state.players)) {
            const handLen = Array.isArray(p.hand) ? p.hand.length : 0;
            playersOut[pid] = {
                ...p,
                hand: pid === viewerPlayerId
                    ? p.hand
                    : Array.from({ length: handLen }, () => ({ hidden: true })),
            };
        }

        const troopLen = Array.isArray(state.troopDeck) ? state.troopDeck.length : 0;
        const tacticsLen = Array.isArray(state.tacticsDeck) ? state.tacticsDeck.length : 0;

        return {
            ...state,
            players: playersOut,
            troopDeck: Array.from({ length: troopLen }, () => ({ hidden: true })),
            tacticsDeck: Array.from({ length: tacticsLen }, () => ({ hidden: true })),
        };
    }
}

export default new BattleLineEngine();
