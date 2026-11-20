import engine from '../../../../games/treasure-hunt/backend/engine.js';

const names = ['Alice', 'Bob'];
const start = () => engine.initializeGame(names.map((name, index) => ({ playerId: String(index), name })));
const take = (state, player, type, r, c) => engine.processAction(state, String(player), { type, payload: { r, c } });
const select = (state, player, r, c) => take(state, player, undefined, r, c);
const confirm = (state, player) => take(state, player, 'CONFIRM_SETUP_SELECTION');
const prepared = () => {
    const state = start();
    select(state, 0, 9, 9); confirm(state, 0);
    return state;
};
const partial = () => {
    const state = prepared();
    select(state, 0, 9, 5); confirm(state, 0);
    return state;
};
const playing = () => {
    const state = partial();
    select(state, 1, 1, 1); confirm(state, 1);
    select(state, 1, 1, 5); confirm(state, 1);
    return state;
};
const moving = () => {
    const state = playing();
    take(state, 0, 'PLACE_X', 5, 5);
    return state;
};
const terminal = (reached, tied = false) => {
    const state = moving();
    if (reached) {
        state.players[0].currentPos = { r: 2, c: 2 };
        take(state, 0, 'MOVE', 1, 1);
    } else {
        for (let row = 1; row <= 9; row++) for (let column = 1; column <= 9; column++) state.board[row][column] = 'x';
        const route = tied ? ['D', '', '', 'x', 'x', 'x', '', '', 'E'] : ['D', '', '', '', '', '', 'x', '', 'E'];
        state.board[5].splice(1, 9, ...route);
        Object.assign(state.players[0], { currentPos: { r: 5, c: tied ? 2 : 5 }, targetPos: { r: 5, c: 1 }, targetName: 'D' });
        Object.assign(state.players[1], { currentPos: { r: 5, c: tied ? 7 : 8 }, targetPos: { r: 5, c: 9 }, targetName: 'E' });
        take(state, 0, 'MOVE', 5, tied ? 3 : 6);
    }
    if (!state.winner) throw new Error('Treasure Hunt terminal fixture did not finish');
    return state;
};
const deadGate = () => {
    const state = playing();
    state.board[2][4] = 'x';
    state.board[2][6] = 'x';
    take(state, 0, 'PLACE_X', 2, 5);
    if (state.board[2][5] || state.turnIndex !== 1) throw new Error('Expected dead gate fixture');
    return state;
};

const error = (id, title, sample, scenario = 'playing') => ({ id, title, key: `errors.${id}`, sample, scenario, kind: 'error' });
const record = (id, title, sample, scenario = 'playing') => ({ id, title, key: `records.${id}`, sample, scenario, kind: 'record' });

export const scenes = [
    error('gameOver', '游戏已结束', () => take({ ...playing(), winner: 'Alice' }, 0, 'PLACE_X', 5, 5), 'game-over'),
    error('invalidPhase', '无法处理的游戏阶段', () => take({ ...playing(), phase: 'UNKNOWN' }, 0, 'PLACE_X', 5, 5)),
    error('notParticipant', '不是本局玩家', () => select(start(), 'observer', 1, 1), 'opening'),
    error('treasureLetter', '藏宝点须选字母格', () => select(start(), 0, 1, 2), 'opening'),
    error('startLetter', '出发点须选字母格', () => select(prepared(), 0, 1, 2), 'opening'),
    error('sameCell', '出发点与藏宝点重复', () => select(prepared(), 0, 9, 9), 'opening'),
    error('setupComplete', '准备已完成', () => select(partial(), 0, 1, 1), 'partial-setup'),
    error('noSelection', '尚未选格', () => confirm(start(), 0), 'opening'),
    error('notYourTurn', '还没轮到你', () => take(playing(), 1, 'PLACE_X', 5, 5)),
    error('placeFirst', '应该放障碍', () => take(playing(), 0, 'MOVE', 5, 5)),
    error('placeOutOfBounds', '障碍格在棋盘外', () => take(playing(), 0, 'PLACE_X', 0, 5)),
    error('placeEmpty', '障碍必须放在空白格', () => take(playing(), 0, 'PLACE_X', 1, 1)),
    error('placeOccupied', '障碍格已有棋子', () => {
        const state = playing(); state.players[0].currentPos = { r: 5, c: 5 };
        return take(state, 0, 'PLACE_X', 5, 5);
    }),
    error('moveFirst', '应该移动', () => take(moving(), 0, 'PLACE_X', 5, 4), 'moving'),
    error('moveOutOfBounds', '目标格在棋盘外', () => take(moving(), 0, 'MOVE', 0, 5), 'moving'),
    error('moveAdjacent', '必须移动一格', () => take(moving(), 0, 'MOVE', 5, 4), 'moving'),
    error('moveBlocked', '目标格有障碍', () => take(moving(), 0, 'MOVE', 1, 4), 'moving'),
    record('setupStarted', '开始准备', start, 'opening'),
    record('treasureConfirmed', '已确认藏宝点', prepared, 'opening'),
    record('setupFinished', '玩家已完成准备', partial, 'partial-setup'),
    record('gameStarted', '所有人准备完毕', playing),
    record('deadGate', '死门：跳过本回合', deadGate),
    record('obstaclePlaced', '已放置障碍', moving, 'moving'),
    record('playerMoved', '已移动，轮到下一位', () => {
        const state = moving(); take(state, 0, 'MOVE', 2, 4); return state;
    }),
    record('foundTreasure', '找到宝藏并获胜', () => terminal(true), 'game-over'),
    record('deadlock', '死锁：按步数结算', () => terminal(false), 'game-over'),
];

export function feedbackSample(scene, result = scene.sample()) {
    if (scene.kind === 'error' && result.error) return result;
    if (scene.kind === 'record' && result.message) return { text: result.message, message: result.messageDescriptor };
    throw new Error(`Treasure Hunt review fixture failed: ${scene.id}`);
}

export function feedbackUrl(base, scene, locale) {
    return `${base}/dev/treasure-hunt/${scene.scenario}?mode=view&seat=0&locale=${locale}&capture=1&treasureFeedback=${scene.id}`;
}

export function reviewBoardState(state, view) {
    const ids = Object.fromEntries(state.players.map((player, index) => [player.id, view.players[index].id]));
    const indexById = entries => Object.fromEntries(Object.entries(entries).map(([id, value]) => [ids[id], value]));
    const projected = engine.getStateForPlayer(state, state.players[0].id);
    return {
        ...projected,
        roomId: view.roomId,
        players: projected.players.map(player => ({ ...player, id: ids[player.id] })),
        playerConfigCount: indexById(projected.playerConfigCount),
        setupTempSelection: indexById(projected.setupTempSelection),
    };
}

export const tiedDeadlock = () => terminal(false, true);
