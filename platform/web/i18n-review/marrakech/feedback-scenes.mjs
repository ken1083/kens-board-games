import engine from '../../../../games/marrakech/backend/engine.js';
import { DIRECTIONS, GAME_PHASES } from '../../../../games/marrakech/shared/constants.js';

const names = ['Alice', 'Bob', 'Charlie'];
const start = (source, count = 3) => source.initializeGame(
    names.slice(0, count).map((name, index) => ({ playerId: String(index), name })),
    {}, { rng: () => 0 },
);
const take = (source, state, type, payload, seat = '0') => source.processAction(state, seat, { type, payload }, { rng: () => 0 });
const confirmed = (source, count) => {
    const state = start(source, count);
    take(source, state, 'TURN_ASSAM', { direction: DIRECTIONS.UP });
    return state;
};
const rolled = source => {
    const state = confirmed(source);
    take(source, state, 'ROLL_DICE');
    return state;
};
function addRug(state, player, id, cells) {
    const data = { id, ownerId: player.id, color: player.color, cells: cells.map(([r, c], index) => ({ r, c, pos: index ? 'right' : 'left' })) };
    for (const [r, c] of cells) state.board[r][c] = data;
}
const pending = (source, cash = 30, count = 3) => {
    const state = confirmed(source, count);
    state.players[0].dirhams = cash;
    addRug(state, state.players[1], 'rent-a', [[2, 3], [2, 4]]);
    addRug(state, state.players[1], 'rent-b', [[1, 3], [1, 4]]);
    take(source, state, 'ROLL_DICE');
    return state;
};
const paid = (source, cash, count) => {
    const state = pending(source, cash, count);
    take(source, state, 'CONFIRM_PAYMENT');
    return state;
};
const place = (source, state, r1, c1, r2, c2) =>
    take(source, state, 'PLACE_RUG', { rugC1: { r: r1, c: c1 }, rugC2: { r: r2, c: c2 } });
function useLastRug(player, remaining) {
    player.rugInventory = [];
    for (const color of player.assignedColors) player.rugCountsRemaining[color] = 0;
    player.rugsRemaining = remaining;
    if (!remaining) player.currentRugColor = null;
}

const error = (id, title, sample, scenario = 'opening') => ({ id, title, key: `errors.${id}`, sample, scenario, kind: 'error', count: 3 });
const record = (id, title, key, sample, scenario = 'opening', count = 3) =>
    ({ id, title, key: `records.${key}`, sample, scenario, kind: 'record', count });

export const scenes = [
    error('gameOver', '对局已结束', source => {
        const state = start(source);
        source.calculateFinalScoresAndWin(state);
        return take(source, state, 'ROLL_DICE');
    }, 'game-over-winner-bankrupt'),
    error('notYourTurn', '还没轮到你', source => take(source, start(source), 'TURN_ASSAM', { direction: DIRECTIONS.LEFT }, '1')),
    error('invalidPhase', '无法处理的游戏阶段', source => take(source, { ...start(source), phase: 'UNKNOWN' }, 'ROLL_DICE')),
    error('directionFirst', '须先确认方向', source => take(source, start(source), 'ROLL_DICE')),
    error('invalidDirection', '不允许反向转身', source => take(source, start(source), 'TURN_ASSAM', { direction: DIRECTIONS.DOWN })),
    error('rollFirst', '须先掷骰', source => place(source, confirmed(source), 2, 2, 2, 3), 'ready-to-roll'),
    error('paymentFirst', '须先确认支付', source => place(source, pending(source), 2, 2, 2, 3), 'payment-phase'),
    error('noPayment', '没有待支付款项', source => take(source, { ...pending(source), pendingTax: null }, 'CONFIRM_PAYMENT'), 'payment-phase'),
    error('rugFirst', '须先铺毯', source => take(source, rolled(source), 'ROLL_DICE'), 'mid-game-bankrupt'),
    error('rugOutOfBounds', '地毯超出棋盘', source => place(source, rolled(source), 0, 3, -1, 3), 'mid-game-bankrupt'),
    error('rugNotAdjacent', '两格不共边', source => place(source, rolled(source), 2, 2, 3, 3), 'mid-game-bankrupt'),
    error('rugOnAssam', '地毯会盖住阿萨姆', source => place(source, rolled(source), 2, 3, 2, 2), 'mid-game-bankrupt'),
    error('rugNotNearAssam', '地毯两格都未靠近阿萨姆', source => place(source, rolled(source), 0, 0, 0, 1), 'mid-game-bankrupt'),
    error('rugFullyCovers', '完全盖住整张已有地毯', source => {
        const state = rolled(source);
        addRug(state, state.players[1], 'covered', [[2, 1], [2, 2]]);
        return place(source, state, 2, 1, 2, 2);
    }, 'mid-game-bankrupt'),
    record('gameStarted', '游戏开始', 'gameStarted', start),
    record('directionConfirmed', '已确认方向', 'directionConfirmed', confirmed, 'ready-to-roll'),
    record('rolled', '掷骰后铺毯', 'rolled', rolled, 'mid-game-bankrupt'),
    record('paymentDue', '掷骰后产生费用', 'paymentDue', pending, 'payment-phase'),
    record('paid', '已支付全额', 'paid', paid, 'mid-game-bankrupt'),
    record('bankrupt', '余额不足 · 实付 1 并破产', 'bankrupt', source => paid(source, 1)),
    record('bankruptUnpaid', '零余额 · 无款可付并破产', 'bankruptUnpaid', source => paid(source, 0)),
    record('rugPlaced', '完成铺毯并换人', 'rugPlaced', source => {
        const state = rolled(source);
        place(source, state, 2, 2, 2, 1);
        return state;
    }),
    record('gameEnded', '最后一张地毯与结算', 'gameEnded', source => {
        const state = rolled(source);
        state.players.forEach((player, index) => useLastRug(player, index === 0 ? 1 : 0));
        place(source, state, 2, 2, 2, 1);
        return state;
    }, 'game-over-winner-bankrupt'),
    record('lastPlayerStanding', '付款破产 · 只剩一人', 'allOthersBankrupt', source => paid(source, 1, 2), 'game-over', 2),
    record('sharedWin', '并列获胜', 'sharedWin', source => {
        const state = start(source, 2);
        state.players.forEach((player, index) => {
            useLastRug(player, 0);
            addRug(state, player, `final-${index}`, [[index, 0], [index, 1]]);
        });
        source.calculateFinalScoresAndWin(state);
        return state;
    }, 'game-over', 2),
];

export const bankruptcyFixScenes = [
    record('finalTurnBankruptcy', '最后一轮 · 破产后立即结算', 'gameEnded', source => {
        const state = start(source);
        const [alice, bob, charlie] = state.players;
        state.players.forEach((player, index) => useLastRug(player, index === 2 ? 1 : 0));
        alice.dirhams = 50;
        bob.dirhams = 39;
        charlie.dirhams = 1;
        state.turnIndex = 2;
        addRug(state, alice, 'rent-a', [[2, 3], [2, 4]]);
        addRug(state, alice, 'rent-b', [[1, 3], [1, 4]]);
        take(source, state, 'TURN_ASSAM', { direction: DIRECTIONS.UP }, charlie.id);
        take(source, state, 'ROLL_DICE', undefined, charlie.id);
        take(source, state, 'CONFIRM_PAYMENT', undefined, charlie.id);
        return state;
    }),
    error('noRugAvailable', '零库存 · 拒绝铺毯', source => {
        const state = rolled(source);
        useLastRug(state.players[0], 0);
        const result = place(source, state, 2, 2, 2, 1);
        return { ...result, state: source.getStateForPlayer(state, '0') };
    }, 'mid-game-bankrupt'),
];

export function feedbackSample(scene, source = engine) {
    const result = scene.sample(source);
    if (scene.kind === 'error' && (result.error || result.state)) return result;
    if (scene.kind === 'record' && result.message) {
        const { message: text, messageDescriptor: message, ...state } = source.getStateForPlayer(result, '0');
        return { text, message, state };
    }
    throw new Error(`No Marrakech review copy for ${scene.id}`);
}

export function feedbackUrl(base, scene, locale, legacy = false) {
    const query = new URLSearchParams({
        mode: 'view', seat: '0', players: String(scene.count), locale, capture: '1', marrakechFeedback: scene.id,
    });
    if (legacy) query.set('legacyFeedback', '1');
    return `${base}/dev/marrakech/${scene.scenario}?${query}`;
}

export function alignReviewState(state, seed) {
    const ids = new Map(state.players.map((player, index) => [player.id, seed.players[index].id]));
    return {
        ...state,
        roomId: seed.roomId,
        // The review opens a completed snapshot, so do not replay its die animation.
        diceRollSeq: seed.diceRollSeq,
        players: state.players.map(player => ({ ...player, id: ids.get(player.id) })),
        board: state.board.map(row => row.map(cell => cell && { ...cell, ownerId: ids.get(cell.ownerId) })),
        finalScores: state.finalScores.map(score => ({ ...score, playerId: ids.get(score.playerId) })),
        pendingTax: state.pendingTax && { ...state.pendingTax, receiverId: ids.get(state.pendingTax.receiverId) },
    };
}
