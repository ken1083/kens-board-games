// 地形类型与对应的资源产出
export const TERRAINS = {
    FOREST: 'FOREST',       // 森林 -> 木
    HILLS: 'HILLS',         // 丘陵 -> 砖
    PASTURE: 'PASTURE',     // 牧场 -> 羊
    FIELDS: 'FIELDS',       // 农田 -> 麦
    MOUNTAINS: 'MOUNTAINS', // 山脉 -> 矿
    DESERT: 'DESERT',       // 沙漠 -> 无产出
    OCEAN: 'OCEAN'          // 海洋/边界
};

// 资源类型
export const RESOURCES = {
    WOOD: 'WOOD',           // 木头
    BRICK: 'BRICK',         // 砖头
    SHEEP: 'SHEEP',         // 羊毛
    WHEAT: 'WHEAT',         // 麦子
    ORE: 'ORE'              // 矿石
};

// 建筑类型与消耗
export const BUILD_COSTS = {
    ROAD: { WOOD: 1, BRICK: 1 },
    SETTLEMENT: { WOOD: 1, BRICK: 1, SHEEP: 1, WHEAT: 1 }, // 村庄
    CITY: { WHEAT: 2, ORE: 3 },                            // 城市
    DEV_CARD: { SHEEP: 1, WHEAT: 1, ORE: 1 }               // 发展卡
};

// 发展卡类型
export const DEV_CARDS = {
    KNIGHT: 'KNIGHT',                   // 骑士
    VP: 'VP',                           // 胜利点卡 (Victory Point)
    ROAD_BUILDING: 'ROAD_BUILDING',     // 道路建设
    YEAR_OF_PLENTY: 'YEAR_OF_PLENTY',   // 丰收卡
    MONOPOLY: 'MONOPOLY'                // 垄断卡
};

// 游戏阶段(Phase)定义
export const PHASES = {
    SETUP_ROUND_1: 'SETUP_ROUND_1',     // 第一轮起始布置位置
    SETUP_ROUND_2: 'SETUP_ROUND_2',     // 第二轮逆序布置位置及首发资源发放
    TURN_START: 'TURN_START',           // 回合初始阶段（在此阶段掷骰或释放特定发展卡）
    WAIT_DISCARD: 'WAIT_DISCARD',       // 等待被强盗波及超卡的玩家完成弃牌动作
    ROBBER_MOVE: 'ROBBER_MOVE',         // 掷出7或打出骑士卡后移动强盗点位阶段
    MAIN_PHASE: 'MAIN_PHASE',           // 玩家主控阶段：建造、交易、兑换
    END_GAME: 'END_GAME'                // 游戏结算
};

// 港口类型 (Trade Ports)
export const PORTS = {
    THREE_TO_ONE: 'THREE_TO_ONE',       // 3:1 任意换1
    WOOD_PORT: 'WOOD_PORT',             // 2只木换1任意
    BRICK_PORT: 'BRICK_PORT',           // 2只砖换1任意
    SHEEP_PORT: 'SHEEP_PORT',           // 2只羊换1任意
    WHEAT_PORT: 'WHEAT_PORT',           // 2只麦换1任意
    ORE_PORT: 'ORE_PORT'                // 2只矿换1任意
};

// 后台通信 Action Type
export const ACTIONS = {
    ROLL_DICE: 'ROLL_DICE',
    DISCARD_CARDS: 'DISCARD_CARDS',
    MOVE_ROBBER: 'MOVE_ROBBER',
    BUILD_SETTLEMENT: 'BUILD_SETTLEMENT',
    BUILD_ROAD: 'BUILD_ROAD',
    BUILD_CITY: 'BUILD_CITY',
    BUY_DEV_CARD: 'BUY_DEV_CARD',
    PLAY_DEV_CARD: 'PLAY_DEV_CARD',
    PROPOSE_TRADE: 'PROPOSE_TRADE',
    RESPOND_TRADE: 'RESPOND_TRADE',
    TRADE_WITH_BANK: 'TRADE_WITH_BANK',     // 即港口或4:1的兑换
    END_TURN: 'END_TURN'
};

// 数据常数
export const CONSTANTS = {
    VP_TO_WIN: 10,                 // 获胜所需总分
    MAX_CARDS_BEFORE_DISCARD: 7,   // 触发弃牌惩罚的最大手牌数限值
    LONGEST_ROAD_MIN: 5,           // 获取最长道路的基础长度需求
    LARGEST_ARMY_MIN: 3            // 获取最大骑士团的基础卡牌使用需求
};
