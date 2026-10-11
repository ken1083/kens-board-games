/**
 * Marrakech (地毯商人) 常量定义
 */

// 棋盘大小7x7
const BOARD_SIZE = 7;

// 阿萨姆的朝向 (0: 上, 1: 右, 2: 下, 3: 左)
const DIRECTIONS = {
    UP: 0,
    RIGHT: 1,
    DOWN: 2,
    LEFT: 3
};

// 预计算的边缘回绕映射表 (7x7 棋盘)
const EDGE_MAPPING = {
    // 顶部出界 (向 UP, r = -1)
    '-1,0': { r: 0, c: 1, dir: DIRECTIONS.DOWN },
    '-1,1': { r: 0, c: 0, dir: DIRECTIONS.DOWN },
    '-1,2': { r: 0, c: 3, dir: DIRECTIONS.DOWN },
    '-1,3': { r: 0, c: 2, dir: DIRECTIONS.DOWN },
    '-1,4': { r: 0, c: 5, dir: DIRECTIONS.DOWN },
    '-1,5': { r: 0, c: 4, dir: DIRECTIONS.DOWN },
    '-1,6': { r: 0, c: 6, dir: DIRECTIONS.LEFT },

    // 底部出界 (向 DOWN, r = 7)
    '7,6': { r: 6, c: 5, dir: DIRECTIONS.UP },
    '7,5': { r: 6, c: 6, dir: DIRECTIONS.UP },
    '7,4': { r: 6, c: 3, dir: DIRECTIONS.UP },
    '7,3': { r: 6, c: 4, dir: DIRECTIONS.UP },
    '7,2': { r: 6, c: 1, dir: DIRECTIONS.UP },
    '7,1': { r: 6, c: 2, dir: DIRECTIONS.UP },
    '7,0': { r: 6, c: 0, dir: DIRECTIONS.RIGHT },

    // 右侧出界 (向 RIGHT, c = 7)
    '0,7': { r: 0, c: 6, dir: DIRECTIONS.DOWN },
    '1,7': { r: 2, c: 6, dir: DIRECTIONS.LEFT },
    '2,7': { r: 1, c: 6, dir: DIRECTIONS.LEFT },
    '3,7': { r: 4, c: 6, dir: DIRECTIONS.LEFT },
    '4,7': { r: 3, c: 6, dir: DIRECTIONS.LEFT },
    '5,7': { r: 6, c: 6, dir: DIRECTIONS.LEFT },
    '6,7': { r: 5, c: 6, dir: DIRECTIONS.LEFT },

    // 左侧出界 (向 LEFT, c = -1)
    '6,-1': { r: 6, c: 0, dir: DIRECTIONS.UP },
    '5,-1': { r: 4, c: 0, dir: DIRECTIONS.RIGHT },
    '4,-1': { r: 5, c: 0, dir: DIRECTIONS.RIGHT },
    '3,-1': { r: 2, c: 0, dir: DIRECTIONS.RIGHT },
    '2,-1': { r: 3, c: 0, dir: DIRECTIONS.RIGHT },
    '1,-1': { r: 0, c: 0, dir: DIRECTIONS.RIGHT },
    '0,-1': { r: 1, c: 0, dir: DIRECTIONS.RIGHT }
};

// 初始金币
const INITIAL_DIRHAMS = 30;

// 移动投子的面值
const MOVE_DICE_FACES = [1, 2, 2, 3, 3, 4];

// 根据玩家人数初始化的地毯数量 (两人游戏为24, 三人15, 四人12)
const RUG_COUNTS = {
    2: 24,
    3: 15,
    4: 12
};

// 游戏阶段
const GAME_PHASES = {
    MOVE_ASSAM_TURN: 'MOVE_ASSAM_TURN', // 转向阿萨姆
    MOVE_ASSAM_ROLL: 'MOVE_ASSAM_ROLL', // 掷骰并移动
    PAY_TAX: 'PAY_TAX',                 // 缴纳过路费 (可能是自动跳过，如果有足够钱且非自己的地毯)
    PLACE_RUG: 'PLACE_RUG',             // 铺设地毯
    GAME_OVER: 'GAME_OVER'              // 游戏结束
};

// These IDs match the four illustrated rug assets; shared avatar palettes must not change them.
const MARRAKECH_COLORS = ['#ff3b30', '#007aff', '#8d30ff', '#34c759'];

export {
    BOARD_SIZE,
    EDGE_MAPPING,
    INITIAL_DIRHAMS,
    DIRECTIONS,
    MOVE_DICE_FACES,
    RUG_COUNTS,
    GAME_PHASES,
    MARRAKECH_COLORS
};
