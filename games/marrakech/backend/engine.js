import {
    BOARD_SIZE,
    EDGE_MAPPING,
    INITIAL_DIRHAMS,
    DIRECTIONS,
    MOVE_DICE_FACES,
    RUG_COUNTS,
    GAME_PHASES,
    MARRAKECH_COLORS
} from '../shared/constants.js';
import { isValidAssamTurn, isValidRugPlacement, isOutOfBounds } from '../shared/validator.js';
import { MARRAKECH_ERROR_CODES as E, MARRAKECH_RECORD_CODES as R } from '../shared/feedback.js';

function setRecord(state, code, params) {
    state.messageDescriptor = { code, params };
}

/**
 * Fisher-Yates (Knuth) Shuffle algorithm for unbiased O(n) shuffling.
 * Routes through the injected rng so dev-scenario replays are deterministic.
 */
function shuffle(array, rng = Math.random) {
    for (let i = array.length - 1; i > 0; i--) {
        const j = Math.floor(rng() * (i + 1));
        [array[i], array[j]] = [array[j], array[i]];
    }
    return array;
}

class Marrakech {
    /**
     * @param {Array<{playerId:string, name:string}>} players
     * @param {object} [_roomData]       unused (kept for the engine contract)
     * @param {object} [opts]
     * @param {() => number} [opts.rng]  Injectable RNG (defaults to Math.random).
     *   Seedable-RNG invariant: ALL randomness (rug-pile shuffles, movement
     *   dice) must go through this rng — never Math.random directly.
     */
    initializeGame(players, _roomData = {}, { rng = Math.random } = {}) {
        // 创建 7x7 棋盘
        const board = Array(BOARD_SIZE).fill(null).map(() => Array(BOARD_SIZE).fill(null));

        const numPlayers = players.length;
        const rugsPerPlayer = RUG_COUNTS[numPlayers] || 15;

        let availableColors = [...MARRAKECH_COLORS];

        const gamePlayers = players.map((p, index) => {
            let playerRugs = [];
            let displayColor = availableColors[0]; // primary color for UI

            let assignedColors = [];
            if (numPlayers === 2) {
                // 2-player mode: split the configured total evenly across 2 colors.
                let color1 = availableColors.shift() || MARRAKECH_COLORS[0];
                let color2 = availableColors.shift() || MARRAKECH_COLORS[1];
                displayColor = color1;
                assignedColors = [color1, color2];
            } else {
                // 3/4-player mode: each gets 1 color
                let color = availableColors.shift() || MARRAKECH_COLORS[index];
                displayColor = color;
                assignedColors = [color];
            }
            const rugsPerColor = rugsPerPlayer / assignedColors.length;
            for (const color of assignedColors) {
                for (let i = 0; i < rugsPerColor; i++) playerRugs.push(color);
            }

            // Shuffle their draw pile
            shuffle(playerRugs, rng);
            let firstRugColor = playerRugs.pop();

            // C5: Public per-color counter mirroring what's left in rugInventory.
            // The shuffled inventory order is private (it would let opponents
            // see your future rug colors), but the count per color is public —
            // PlayerIntel UI reads from here instead of filtering the array.
            // Invariant: sum(rugCountsRemaining) === rugInventory.length
            const rugCountsRemaining = {};
            for (const c of assignedColors) rugCountsRemaining[c] = 0;
            for (const c of playerRugs) rugCountsRemaining[c] = (rugCountsRemaining[c] || 0) + 1;

            return {
                id: p.playerId,
                name: p.name,
                color: displayColor,
                assignedColors,
                dirhams: INITIAL_DIRHAMS,
                rugInventory: playerRugs,           // private — redacted on the wire (C5)
                rugCountsRemaining,                  // public — replaces the count-by-filtering pattern
                currentRugColor: firstRugColor,
                rugsRemaining: playerRugs.length + 1,
                isBankrupt: false
            };
        });

        // 阿萨姆初始在中央 (3,3)，朝上
        const center = Math.floor(BOARD_SIZE / 2);
        const assam = {
            r: center,
            c: center,
            direction: DIRECTIONS.UP,
            moveSeq: 0,
        };

        return {
            board,
            players: gamePlayers,
            assam,
            phase: GAME_PHASES.MOVE_ASSAM_TURN,
            turnIndex: 0,
            winner: null,
            finalScores: [],
            latestDiceRoll: null, // 记录刚才掷出的色子点数
            diceRollSeq: 0,
            message: `游戏开始。${gamePlayers[0].name} 先行动。`,
            messageDescriptor: { code: R.gameStarted, params: { name: gamePlayers[0].name } },
        };
    }

    processAction(gameState, socketId, action, { rng = Math.random } = {}) {
        if (gameState.winner) return { error: "游戏已结束！", code: E.gameOver };

        const currentPlayer = gameState.players[gameState.turnIndex];
        if (currentPlayer.id !== socketId) {
            return { error: "现在不是你的回合！", code: E.notYourTurn };
        }

        switch (gameState.phase) {
            case GAME_PHASES.MOVE_ASSAM_TURN:
                return this.handleAssamTurn(gameState, action, currentPlayer);
            case GAME_PHASES.MOVE_ASSAM_ROLL:
                return this.handleAssamRollAndMove(gameState, action, currentPlayer, rng);
            case GAME_PHASES.PAY_TAX:
                return this.handlePayTax(gameState, action, currentPlayer);
            case GAME_PHASES.PLACE_RUG:
                return this.handlePlaceRug(gameState, action, currentPlayer);
            default:
                return { error: `未知的游戏阶段: ${gameState.phase}`, code: E.invalidPhase };
        }
    }

    handleAssamTurn(gameState, action, currentPlayer) {
        if (action.type !== 'TURN_ASSAM') return { error: "当前应该选择阿萨姆的转向", code: E.directionFirst };

        const newDirection = action.payload.direction;

        if (!isValidAssamTurn(gameState.assam.direction, newDirection)) {
            return { error: "不能 180 度调头。", code: E.invalidDirection };
        }

        gameState.assam.direction = newDirection;
        gameState.phase = GAME_PHASES.MOVE_ASSAM_ROLL;
        gameState.message = `${currentPlayer.name} 已确认阿萨姆的朝向。`;
        setRecord(gameState, R.directionConfirmed, { name: currentPlayer.name, direction: newDirection });

        return { success: true };
    }

    handleAssamRollAndMove(gameState, action, currentPlayer, rng = Math.random) {
        if (action.type !== 'ROLL_DICE') return { error: "当前应该掷骰子", code: E.rollFirst };

        // 1. 掷骰子
        const steps = MOVE_DICE_FACES[Math.floor(rng() * MOVE_DICE_FACES.length)];
        gameState.latestDiceRoll = steps;
        gameState.diceRollSeq = (gameState.diceRollSeq ?? 0) + 1;

        // 2. 移动与出界处理
        const path = [{ r: gameState.assam.r, c: gameState.assam.c, direction: gameState.assam.direction }];

        for (let i = 0; i < steps; i++) {
            let nr = gameState.assam.r;
            let nc = gameState.assam.c;

            if (gameState.assam.direction === DIRECTIONS.UP) nr--;
            else if (gameState.assam.direction === DIRECTIONS.DOWN) nr++;
            else if (gameState.assam.direction === DIRECTIONS.LEFT) nc--;
            else if (gameState.assam.direction === DIRECTIONS.RIGHT) nc++;

            if (isOutOfBounds(nr, nc)) {
                // 出界回绕路由映射
                const wrap = EDGE_MAPPING[`${nr},${nc}`];
                gameState.assam.r = wrap.r;
                gameState.assam.c = wrap.c;
                gameState.assam.direction = wrap.dir;
            } else {
                gameState.assam.r = nr;
                gameState.assam.c = nc;
            }
            path.push({ r: gameState.assam.r, c: gameState.assam.c, direction: gameState.assam.direction });
        }

        gameState.assam.lastPath = path;
        gameState.assam.moveSeq = (gameState.assam.moveSeq ?? 0) + 1;
        gameState.message = `${currentPlayer.name} 掷出了 ${steps} 点。`;
        setRecord(gameState, R.rolled, { name: currentPlayer.name, steps });

        // 3. 结算税金
        const currentCell = gameState.board[gameState.assam.r][gameState.assam.c];

        // 踩到了别人的地毯
        if (currentCell !== null && currentCell.ownerId !== currentPlayer.id) {
            const ownerId = currentCell.ownerId;
            const ownerPlayer = gameState.players.find(p => p.id === ownerId);

            // 对方未破产且地毯非中立
            if (ownerPlayer && !ownerPlayer.isBankrupt) {
                const taxAmount = this.calculateTaxBFS(gameState.board, gameState.assam.r, gameState.assam.c);
                if (taxAmount > 0) {
                    gameState.phase = GAME_PHASES.PAY_TAX;
                    gameState.pendingTax = {
                        amount: taxAmount,
                        receiverId: ownerId
                    };
                    gameState.message += `踩到了 ${ownerPlayer.name} 的地毯，需要支付 ${taxAmount} 迪拉姆！`;
                    setRecord(gameState, R.paymentDue, {
                        name: currentPlayer.name, steps, recipient: ownerPlayer.name, fee: taxAmount,
                    });
                    return { success: true };
                }
            }
        }

        // 如果没有踩到别人的地毯，或者不需要交税，直接进入铺地毯阶段
        this.proceedToPlaceRugOrNextTurn(gameState, currentPlayer);
        return { success: true };
    }

    handlePayTax(gameState, action, currentPlayer) {
        if (action.type !== 'CONFIRM_PAYMENT') return { error: "当前应该完成支付", code: E.paymentFirst };

        const pending = gameState.pendingTax;
        if (!pending) return { error: "没有待支付的税金", code: E.noPayment };

        const ownerPlayer = gameState.players.find(p => p.id === pending.receiverId);
        gameState.messageDescriptor = undefined;

        if (ownerPlayer) {
            const taxAmount = pending.amount;
            const actualPaid = Math.min(currentPlayer.dirhams, taxAmount);

            currentPlayer.dirhams -= actualPaid;
            ownerPlayer.dirhams += actualPaid;

            if (currentPlayer.dirhams === 0 && actualPaid < taxAmount) {
                currentPlayer.isBankrupt = true;
                gameState.message = `${currentPlayer.name} 支付了 ${actualPaid} 迪拉姆给 ${ownerPlayer.name}，但现金不足而破产！其地毯沦为中立区。`;
            } else {
                gameState.message = `${currentPlayer.name} 支付了 ${actualPaid} 迪拉姆给 ${ownerPlayer.name}。`;
            }
            setRecord(gameState, currentPlayer.isBankrupt ? R.bankrupt : R.paid, {
                name: currentPlayer.name, recipient: ownerPlayer.name, amount: actualPaid,
            });
        }

        gameState.pendingTax = null;
        this.proceedToPlaceRugOrNextTurn(gameState, currentPlayer);

        return { success: true };
    }

    proceedToPlaceRugOrNextTurn(gameState, currentPlayer) {
        const activePlayers = gameState.players.filter(p => !p.isBankrupt);
        const bankruptcy = gameState.messageDescriptor?.code === R.bankrupt ? gameState.messageDescriptor : undefined;
        const paymentText = bankruptcy ? gameState.message : '';
        const lastPlayerStanding = activePlayers.length === 1;
        const allActiveRugsPlaced = currentPlayer.isBankrupt
            && activePlayers.every(player => player.rugsRemaining === 0);
        if (lastPlayerStanding || allActiveRugsPlaced) {
            this.calculateFinalScoresAndWin(gameState, { lastPlayerStanding, lastAction: bankruptcy });
            if (paymentText) gameState.message = `${paymentText} ${gameState.message}`;
            return;
        }

        // 如果轮到当前玩家破产了，跳过铺地毯，直接下一回合
        if (currentPlayer.isBankrupt) {
            const next = this.nextTurn(gameState);
            if (bankruptcy) {
                setRecord(gameState, R.bankrupt, { ...bankruptcy.params, next: next.name });
                gameState.message = `${paymentText} ${gameState.message}`;
            }
            return;
        }

        // 如果游戏继续，进入铺设地毯阶段
        gameState.phase = GAME_PHASES.PLACE_RUG;
    }

    handlePlaceRug(gameState, action, currentPlayer) {
        if (action.type !== 'PLACE_RUG') return { error: "当前应该铺设地毯", code: E.rugFirst };
        if (!Number.isInteger(currentPlayer.rugsRemaining) || currentPlayer.rugsRemaining <= 0 || !currentPlayer.currentRugColor) {
            return { error: '当前没有可铺设的地毯。', code: E.noRugAvailable };
        }

        const { rugC1, rugC2 } = action.payload;

        const validation = isValidRugPlacement(gameState.board, gameState.assam, rugC1, rugC2);
        if (!validation.valid) {
            return { error: validation.error, code: validation.code };
        }

        // 进行铺设
        const rugId = `${currentPlayer.id}-rug-${currentPlayer.rugsRemaining}`;
        // Determine orientation labels for both cells
        let pos1, pos2;
        if (rugC1.r === rugC2.r) {
            // Horizontal
            if (rugC1.c < rugC2.c) { pos1 = 'left'; pos2 = 'right'; }
            else { pos1 = 'right'; pos2 = 'left'; }
        } else {
            // Vertical
            if (rugC1.r < rugC2.r) { pos1 = 'up'; pos2 = 'down'; }
            else { pos1 = 'down'; pos2 = 'up'; }
        }

        const rugData = {
            id: rugId,
            color: currentPlayer.currentRugColor,
            ownerId: currentPlayer.id,
            cells: [
                { r: rugC1.r, c: rugC1.c, pos: pos1 },
                { r: rugC2.r, c: rugC2.c, pos: pos2 }
            ]
        };

        gameState.board[rugC1.r][rugC1.c] = rugData;
        gameState.board[rugC2.r][rugC2.c] = rugData;

        currentPlayer.rugsRemaining--;
        // Pop next color from the private inventory AND keep the public counter in sync (C5).
        if (currentPlayer.rugInventory.length > 0) {
            const next = currentPlayer.rugInventory.pop();
            currentPlayer.currentRugColor = next;
            currentPlayer.rugCountsRemaining[next] = (currentPlayer.rugCountsRemaining[next] || 0) - 1;
        } else {
            currentPlayer.currentRugColor = null;
        }

        // 检查是否所有人的地毯都铺设完毕（即游戏结束）
        const placement = {
            name: currentPlayer.name, row1: rugC1.r + 1, column1: rugC1.c + 1,
            row2: rugC2.r + 1, column2: rugC2.c + 1,
        };
        const placementText = `${currentPlayer.name} 铺设了一张地毯。`;
        const allFinished = gameState.players.filter(p => !p.isBankrupt).every(p => p.rugsRemaining === 0);
        if (allFinished) {
            this.calculateFinalScoresAndWin(gameState, { lastAction: { code: R.rugPlaced, params: placement } });
            gameState.message = `${placementText} ${gameState.message}`;
            return { success: true };
        }

        const next = this.nextTurn(gameState);
        setRecord(gameState, R.rugPlaced, { ...placement, next: next.name });
        gameState.message = `${placementText} ${gameState.message}`;
        return { success: true };
    }

    // BFS 查找所有相连的同色连续块
    calculateTaxBFS(board, startR, startC) {
        const targetColor = board[startR][startC].color;
        const queue = [{ r: startR, c: startC }];
        const visited = new Set();
        visited.add(`${startR},${startC}`);

        let count = 0;

        const dirs = [[-1, 0], [1, 0], [0, -1], [0, 1]];

        while (queue.length > 0) {
            const { r, c } = queue.shift();
            count++;

            for (let [dr, dc] of dirs) {
                const nr = r + dr;
                const nc = c + dc;

                if (!isOutOfBounds(nr, nc) && !visited.has(`${nr},${nc}`)) {
                    const cell = board[nr][nc];
                    if (cell !== null && cell.color === targetColor) {
                        visited.add(`${nr},${nc}`);
                        queue.push({ r: nr, c: nc });
                    }
                }
            }
        }

        return count;
    }

    nextTurn(gameState) {
        do {
            gameState.turnIndex = (gameState.turnIndex + 1) % gameState.players.length;
        } while (gameState.players[gameState.turnIndex].isBankrupt);

        const nextPlayer = gameState.players[gameState.turnIndex];
        gameState.phase = GAME_PHASES.MOVE_ASSAM_TURN;
        gameState.message = `接下来是 ${nextPlayer.name} 的回合。`;
        return nextPlayer;
    }

    // 终局计分结算
    calculateFinalScoresAndWin(gameState, { lastPlayerStanding = false, lastAction } = {}) {
        // 计算每个玩家的版面地毯格子数
        const rugCellsCount = {};
        gameState.players.forEach(p => rugCellsCount[p.id] = 0);

        for (let r = 0; r < BOARD_SIZE; r++) {
            for (let c = 0; c < BOARD_SIZE; c++) {
                const cell = gameState.board[r][c];
                if (cell && cell.ownerId) {
                    rugCellsCount[cell.ownerId]++;
                }
            }
        }

        // 整理每个玩家的最终分数
        const scores = gameState.players.filter(p => !p.isBankrupt).map(p => {
            const points = p.dirhams + rugCellsCount[p.id];
            return {
                player: p,
                points: points,
                dirhams: p.dirhams,
                rugCells: rugCellsCount[p.id]
            };
        });

        // 排序规则: points降序 -> dirhams降序
        scores.sort((a, b) => {
            if (b.points !== a.points) return b.points - a.points;
            return b.dirhams - a.dirhams;
        });

        const topScore = scores[0];

        // 检查平局
        const winners = scores.filter(s => s.points === topScore.points && s.dirhams === topScore.dirhams);
        const winnerIds = new Set(winners.map(score => score.player.id));
        let previousScoreKey;
        let rank = 0;
        const rankedScores = scores.map((score, index) => {
            const scoreKey = `${score.points}:${score.dirhams}`;
            if (scoreKey !== previousScoreKey) rank = index + 1;
            previousScoreKey = scoreKey;
            return {
                playerId: score.player.id,
                name: score.player.name,
                color: score.player.color,
                rank,
                dirhams: score.dirhams,
                rugCells: score.rugCells,
                points: score.points,
                isWinner: winnerIds.has(score.player.id),
                isBankrupt: false,
            };
        });
        const bankruptScores = gameState.players.filter(player => player.isBankrupt).map(player => ({
            playerId: player.id,
            name: player.name,
            color: player.color,
            rank: null,
            dirhams: player.dirhams,
            rugCells: rugCellsCount[player.id],
            points: 0,
            isWinner: false,
            isBankrupt: true,
        }));
        gameState.finalScores = [...rankedScores, ...bankruptScores];
        setRecord(gameState, R.gameEnded, {
            winners: winners.map(({ player }) => player.name),
            scores: rankedScores.map(({ name, points, dirhams, rugCells }) => ({ name, points, dirhams, rugCells })),
            lastPlayerStanding,
            ...(lastAction && { lastAction }),
        });

        let finalMsgs = scores.map(s => `${s.player.name}: ${s.points}分 (${s.dirhams}钱+${s.rugCells}地毯)`).join(' \n ');

        if (winners.length === 1) {
            const extraDesc = lastPlayerStanding ? '其他所有人均已破产！' : '';
            this.setWinner(gameState, winners[0].player, `${extraDesc ? `${extraDesc} ` : ''}最终得分：\n${finalMsgs}`);
        } else {
            const winnerNames = winners.map(w => w.player.name).join(' 和 ');
            gameState.winner = winnerNames;
            gameState.phase = GAME_PHASES.GAME_OVER;
            gameState.message = `共同胜利者是 ${winnerNames}！最终得分：\n${finalMsgs}`;
        }
    }

    setWinner(gameState, player, extraDesc) {
        gameState.winner = player.name;
        gameState.phase = GAME_PHASES.GAME_OVER;
        gameState.message = `🏆 恭喜 ${player.name} 获得了胜利！ ${extraDesc}`;
    }

    /**
     * getStateForPlayer (C5: rugInventory redaction)
     * ─────────────────────────────────────────────────────────────────────────
     * Strips every player's `rugInventory` (the shuffled future-draw order)
     * from every player record — including the viewer's own. The inventory
     * order is privileged info that should never travel the wire (it would let
     * opponents see your future colors via DevTools → WS frames).
     *
     * `rugCountsRemaining` (public per-color counter) carries everything the
     * UI needs to render "X red, Y blue left". Symmetric for all viewers.
     *
     * Note: `rugInventory` is OMITTED (not placeholdered to []) because no
     * frontend reads it after the C5 fix — leaving the key absent is cleaner
     * than shipping an empty array that no one consumes.
     */
    getStateForPlayer(state, viewerPlayerId) {
        if (!state) return state;
        if (!Array.isArray(state.players)) return state;

        const players = state.players.map(p => {
            const { rugInventory, ...publicFields } = p;
            return publicFields;
        });

        return { ...state, players };
    }
}

export default new Marrakech();
