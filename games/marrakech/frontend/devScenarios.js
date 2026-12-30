// Marrakech dev scenarios for deterministic UI inspection.
import engine from '../backend/engine.js';
import { BOARD_SIZE, DIRECTIONS, GAME_PHASES } from '../shared/constants.js';

const seats = names => names.map(name => ({ name }));
const initialize = ({ ids, seats }) => engine.initializeGame(
    seats.map((seat, index) => ({ playerId: ids[index], name: seat.name })),
    {}, { rng: () => 0.5 },
);

// Keep the actual private pile and public counters synchronized in seeded midgames.
const keepRugs = (player, remaining) => {
    player.rugInventory = player.rugInventory.slice(0, Math.max(0, remaining - 1));
    if (remaining === 0) player.currentRugColor = null;
    player.rugCountsRemaining = Object.fromEntries(player.assignedColors.map(color => [
        color, player.rugInventory.filter(rug => rug === color).length,
    ]));
    player.rugsRemaining = remaining;
};

const placeRug = (board, id, player, cells) => {
    const rug = { id, ownerId: player.id, color: player.color, cells };
    for (const cell of cells) board[cell.r][cell.c] = rug;
};

const playerIntelSeats = playerCount => seats(Array.from({ length: playerCount }, (_, index) =>
    index === 0 ? 'You' : index === playerCount - 1 ? 'Bankrupt Player' : `Player ${index + 1}`));

const makePlayerIntelScenario = playerCount => ({
    id: `player-intel-${playerCount}p-bankrupt`,
    label: { en: `Player Intel · ${playerCount}P + bankrupt`, 'zh-CN': `玩家情报 · ${playerCount} 人 + 破产`, 'zh-TW': `玩家情報 · ${playerCount} 人 + 破產` },
    description: {
        en: `Responsive Player Intel with ${playerCount} players and a bankrupt final seat.`,
        'zh-CN': `响应式玩家情报：${playerCount} 名玩家，最后一位已破产。`,
        'zh-TW': `響應式玩家情報：${playerCount} 名玩家，最後一位已破產。`,
    },
    stage: 'mid',
    topics: ['layout'],
    playerCount: {
        min: playerCount, max: playerCount, default: playerCount,
        reason: `Fixed ${playerCount}-player Player Intel layout regression with a bankrupt final seat.`,
    },
    seats: playerIntelSeats(playerCount),
    seed: {
        state: context => {
            const state = initialize({ ...context, seats: context.seats ?? playerIntelSeats(playerCount) });
            state.players.forEach((player, index) => {
                keepRugs(player, playerCount === 2 && index === 1 ? 10 : 11);
                player.isBankrupt = index === playerCount - 1;
                player.dirhams = player.isBankrupt ? 0 : 30 - index * 4;
            });
            state.phase = GAME_PHASES.PLACE_RUG;
            state.message = 'Player Intel responsive layout inspection.';
            return state;
        },
    },
});

const makeFinishedBoard = players => Array.from({ length: BOARD_SIZE }, (_, r) =>
    Array.from({ length: BOARD_SIZE }, (_, c) => {
        const isSingleCell = c === BOARD_SIZE - 1;
        const pairStart = isSingleCell ? c : c - (c % 2);
        const ownerIndex = (isSingleCell ? 3 : Math.floor(c / 2)) % players.length;
        return {
            id: `finished-rug-${r}-${pairStart}`,
            color: players[ownerIndex].color,
            ownerId: players[ownerIndex].id,
            cells: isSingleCell ? [{ r, c, pos: 'up' }] : [
                { r, c: pairStart, pos: 'left' }, { r, c: pairStart + 1, pos: 'right' },
            ],
        };
    })
);

const bankruptSeats = winner => seats([winner ? 'You · Winner' : 'You', 'Normal Player', 'Bankrupt Player', 'Other Player']);
const bankruptRange = {
    min: 3, max: 4, default: 3,
    reason: {
        en: 'Needs you, a normal opponent and a bankrupt opponent to compare all three roles.',
        'zh-CN': '需要自己、一名普通对手和一名破产对手，才能比较三种角色。',
        'zh-TW': '需要自己、一名一般對手和一名破產對手，才能比較三種角色。',
    },
};

const makeBankruptState = (context, finished) => {
    const state = initialize(context);
    const [you, normal, bankrupt] = state.players;
    placeRug(state.board, 'normal-rug', normal, finished ? [
        { r: 4, c: 4, pos: 'left' }, { r: 4, c: 5, pos: 'right' },
    ] : [{ r: 1, c: 1, pos: 'left' }, { r: 1, c: 2, pos: 'right' }]);
    placeRug(state.board, 'you-rug', you, finished ? [
        { r: 2, c: 1, pos: 'left' }, { r: 2, c: 2, pos: 'right' },
    ] : [{ r: 5, c: 4, pos: 'up' }, { r: 6, c: 4, pos: 'down' }]);
    bankrupt.dirhams = 0;
    bankrupt.isBankrupt = true;
    keepRugs(bankrupt, finished ? 4 : 5);
    you.dirhams = finished ? 54 : 24;
    normal.dirhams = finished ? 21 : 36;
    state.players.filter(player => !player.isBankrupt).forEach((player, index) => keepRugs(player, finished ? 0 : 8 - index));
    if (finished) {
        placeRug(state.board, 'bankrupt-rug', bankrupt, [
            { r: 6, c: 0, pos: 'left' }, { r: 6, c: 1, pos: 'right' },
        ]);
        engine.calculateFinalScoresAndWin(state);
    } else {
        state.phase = GAME_PHASES.PLACE_RUG;
        state.message = 'Your turn: choose two adjacent cells for a rug.';
    }
    return state;
};

export const presets = {};

export const scenarios = [
    {
        id: 'opening',
        label: { en: 'Opening · board', 'zh-CN': '开局 · 棋盘', 'zh-TW': '開局 · 棋盤' },
        description: {
            en: 'A deterministic opening for checking the board, rugs, and turn status.',
            'zh-CN': '固定的开局，用于检查棋盘、地毯和回合状态。',
            'zh-TW': '固定的開局，用於檢查棋盤、地毯和回合狀態。',
        },
        stage: 'opening',
        topics: ['layout'],
        playerCount: { min: 2, max: 4, default: 2 },
        seats: seats(['You', 'Mira', 'Theo', 'Lina']),
        seed: { rngSeed: 42, replay: { settings: {}, actions: [] } },
    },
    {
        id: 'game-over',
        label: { en: 'Game over · final scores', 'zh-CN': '终局 · 最终得分', 'zh-TW': '終局 · 最終得分' },
        description: {
            en: 'A completed board with the winner banner and final score totals visible.',
            'zh-CN': '已铺满的棋盘，显示获胜横幅和最终得分。',
            'zh-TW': '已鋪滿的棋盤，顯示獲勝橫幅和最終得分。',
        },
        stage: 'end',
        topics: ['layout'],
        playerCount: { min: 2, max: 4, default: 4 },
        seats: seats(['Amina (You)', 'Basil', 'Celine', 'Dario']),
        seed: {
            state: context => {
                const state = initialize(context);
                state.board = makeFinishedBoard(state.players);
                state.players.forEach((player, index) => {
                    keepRugs(player, 0);
                    player.dirhams = [25, 20, 18, 30][index];
                });
                state.assam.direction = DIRECTIONS.RIGHT;
                state.latestDiceRoll = 3;
                state.pendingTax = null;
                engine.calculateFinalScoresAndWin(state);
                return state;
            },
        },
    },
    ...[2, 3, 4].map(makePlayerIntelScenario),
    {
        id: 'ready-to-roll',
        label: { en: 'Dice · ready to roll', 'zh-CN': '掷骰 · 准备掷骰', 'zh-TW': '擲骰 · 準備擲骰' },
        description: {
            en: 'The direction is confirmed; check participant and spectator views before rolling.',
            'zh-CN': '方向已确认；掷骰前检查参与者和观战者视角。',
            'zh-TW': '方向已確認；擲骰前檢查參與者和觀戰者視角。',
        },
        stage: 'opening',
        topics: ['shared'],
        playerCount: { min: 2, max: 4, default: 2 },
        seats: seats(['You', 'Other Player', 'Theo', 'Lina']),
        seed: { rngSeed: 7, replay: { actions: [
            { seat: 0, type: 'TURN_ASSAM', payload: { direction: DIRECTIONS.UP } },
        ] } },
    },
    {
        id: 'dice-roll-animation',
        seedable: true,
        label: { en: 'Dice · all-player roll animation', 'zh-CN': '掷骰 · 所有玩家的掷骰动画', 'zh-TW': '擲骰 · 所有玩家的擲骰動畫' },
        description: {
            en: 'Replay the authoritative roll, then switch viewer seats to verify the same animation for every player.',
            'zh-CN': '回放服务器的掷骰结果，再切换视角座位，确认每位玩家看到同样的动画。',
            'zh-TW': '重播伺服器的擲骰結果，再切換視角座位，確認每位玩家看到同樣的動畫。',
        },
        stage: 'opening',
        topics: ['motion'],
        playerCount: { min: 2, max: 4, default: 2 },
        seats: seats(['You', 'Other Player', 'Theo', 'Lina']),
        seed: { rngSeed: 7, replay: { actions: [
            { seat: 0, type: 'TURN_ASSAM', payload: { direction: DIRECTIONS.UP } },
            { seat: 0, type: 'ROLL_DICE' },
        ] } },
    },
    {
        id: 'game-over-winner-bankrupt',
        label: { en: 'Game over · winner + bankrupt player', 'zh-CN': '终局 · 赢家与破产玩家', 'zh-TW': '終局 · 贏家與破產玩家' },
        description: {
            en: 'End-game action panel with a winner, a normal player, and a bankrupt player in Compact Intel.',
            'zh-CN': '终局操作面板，紧凑情报里有赢家、普通玩家和破产玩家。',
            'zh-TW': '終局操作面板，精簡情報裡有贏家、普通玩家和破產玩家。',
        },
        stage: 'end',
        topics: ['layout'],
        playerCount: { ...bankruptRange },
        seats: bankruptSeats(true),
        seed: { state: context => makeBankruptState(context, true) },
    },
    {
        id: 'mid-game-bankrupt',
        label: { en: 'Mid game · bankrupt player', 'zh-CN': '中局 · 破产玩家', 'zh-TW': '中局 · 破產玩家' },
        description: {
            en: 'An active rug-placement turn while one opponent is already bankrupt.',
            'zh-CN': '一名对手已破产，轮到你铺地毯。',
            'zh-TW': '一名對手已破產，輪到你鋪地毯。',
        },
        stage: 'mid',
        topics: ['rules'],
        playerCount: { ...bankruptRange },
        seats: bankruptSeats(false),
        seed: { state: context => makeBankruptState(context, false) },
    },
    {
        id: 'payment-phase',
        label: { en: 'Payment · pay button', 'zh-CN': '付款 · 付款按钮', 'zh-TW': '付款 · 付款按鈕' },
        description: {
            en: 'The active player has landed on an opponent rug and must confirm tax payment.',
            'zh-CN': '当前玩家停在对手的地毯上，必须确认付款。',
            'zh-TW': '目前玩家停在對手的地毯上，必須確認付款。',
        },
        stage: 'mid',
        topics: ['rules'],
        playerCount: { min: 2, max: 4, default: 2 },
        seats: seats(['You', 'Normal Player', 'Theo', 'Lina']),
        seed: {
            state: context => {
                const state = initialize(context);
                const [you, normal] = state.players;
                keepRugs(you, 8);
                keepRugs(normal, 8);
                you.dirhams = 6;
                normal.dirhams = 38;
                placeRug(state.board, 'tax-rug', normal, [
                    { r: 2, c: 2, pos: 'left' }, { r: 2, c: 3, pos: 'right' },
                ]);
                placeRug(state.board, 'tax-rug-adjacent', normal, [
                    { r: 1, c: 2, pos: 'left' }, { r: 1, c: 3, pos: 'right' },
                ]);
                state.phase = GAME_PHASES.PAY_TAX;
                state.assam = { r: 2, c: 2, direction: DIRECTIONS.RIGHT };
                state.latestDiceRoll = 3;
                state.pendingTax = { amount: engine.calculateTaxBFS(state.board, 2, 2), receiverId: normal.id };
                state.message = "You landed on Normal Player's rug.\nPay 4 Dirhams.";
                return state;
            },
        },
    },
];
