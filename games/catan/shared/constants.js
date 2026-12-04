// 地形类型与对应的资源产出
export const TERRAINS = {
    FOREST: 'FOREST',       // 森林 -> 木
    HILLS: 'HILLS',         // 丘陵 -> 砖
    PASTURE: 'PASTURE',     // 牧场 -> 羊
    FIELDS: 'FIELDS',       // 农田 -> 麦
    MOUNTAINS: 'MOUNTAINS', // 山脉 -> 矿
    DESERT: 'DESERT',       // 沙漠 -> 无产出
    GOLD: 'GOLD',           // 金矿 -> 玩家自选 1 种资源（Fog Island 地图）
    FOG: 'FOG',             // 迷雾 -> 未知地形，被道路触及时翻开（Fog Island 地图）
    OCEAN: 'OCEAN'          // 海洋/边界
};

// 地图变体 —— 在房间设置中选择
export const MAPS = {
    CLASSIC: 'CLASSIC',         // 官方 19 格大六边形
    FOG_ISLAND: 'FOG_ISLAND',   // 31 格迷雾岛：中央 7 格初始被迷雾覆盖，其中 1 格为金矿
    MALAYSIA: 'MALAYSIA',       // 44 格马来西亚：半岛 + 婆罗洲双陆地，两块独立不相连
    POND: 'POND',               // 24 格池塘：数据驱动地图，3 格数字每局随机
};

// 资源类型
export const RESOURCES = {
    WOOD: 'WOOD',           // 木头
    BRICK: 'BRICK',         // 砖块
    SHEEP: 'SHEEP',         // 羊毛
    WHEAT: 'WHEAT',         // 小麦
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

// ─────────────────────────────────────────────────────────────────────────
// 游戏阶段 (Phase) — 引擎状态机
// ─────────────────────────────────────────────────────────────────────────
//
// 主流程：
//   SETUP_ROUND_1 → SETUP_ROUND_2 → TURN_START → MAIN_PHASE → END_TURN
//                                          ↑                      ↓
//                                          └── (next player) ─────┘
//
// 打断帧（interrupt frames）—— 由 7 点骰、骑士、或发展卡触发：
//   ANY_PHASE ──(roll=7 或 play Knight)──> WAIT_DISCARD → MOVE_ROBBER → (return)
//   MAIN_PHASE ──(play Road Building)────> ROAD_BUILDING → (return to MAIN_PHASE)
//
// 引擎在 gameState 中维护一个 `phaseStack`：进入打断时 push 当前 phase，
// 打断结束时 pop 回上一个 phase。
//
// END_GAME 是终态，不可退出。

export const PHASES = {
    // ── 开局 ────────────────────────────────────────────────────────────
    SETUP_ROUND_1: 'SETUP_ROUND_1',   // 正序：每人放第 1 个村庄 + 1 条路
    SETUP_ROUND_2: 'SETUP_ROUND_2',   // 逆序：每人放第 2 个村庄 + 1 条路；按相邻 hex 发资源

    // ── 正常回合 ────────────────────────────────────────────────────────
    TURN_START: 'TURN_START',         // 掷骰前：可出 1 张骑士；然后必须掷骰
    MAIN_PHASE: 'MAIN_PHASE',         // 掷骰后：建造 / 交易 / 买卡 / 出卡 / 结束回合

    // ── 打断帧 ──────────────────────────────────────────────────────────
    WAIT_DISCARD: 'WAIT_DISCARD',     // 骰出 7：手牌 > 7 的所有玩家并行弃 ⌊一半⌋
    MOVE_ROBBER: 'MOVE_ROBBER',       // 弃牌完成或骑士触发：当前玩家移动强盗 + 偷牌
    ROAD_BUILDING: 'ROAD_BUILDING',   // 修路卡：当前玩家依次放 0-2 条免费道路

    // ── 终态 ────────────────────────────────────────────────────────────
    END_GAME: 'END_GAME'              // 任意玩家达到目标 VP；同一动作可有多名赢家
};

// 每个阶段允许的合法 action 列表（用于 processAction 入口校验）
export const PHASE_ACTIONS = {
    [PHASES.SETUP_ROUND_1]: ['PLACE_SETTLEMENT', 'PLACE_ROAD', 'PICK_GOLD_RESOURCE'],
    [PHASES.SETUP_ROUND_2]: ['PLACE_SETTLEMENT', 'PLACE_ROAD', 'PICK_GOLD_RESOURCE'],
    [PHASES.TURN_START]: ['ROLL_DICE', 'PLAY_DEV_CARD'],     // PLAY_DEV_CARD 仅限 KNIGHT
    [PHASES.MAIN_PHASE]: [
        'BUILD_ROAD', 'BUILD_SETTLEMENT', 'BUILD_CITY',
        'BUY_DEV_CARD', 'PLAY_DEV_CARD',
        'PROPOSE_TRADE', 'RESPOND_TRADE', 'CONFIRM_TRADE', 'CANCEL_TRADE', 'TRADE_WITH_BANK',
        'PICK_GOLD_RESOURCE',
        'END_TURN'
    ],
    [PHASES.WAIT_DISCARD]: ['DISCARD_CARDS'],
    [PHASES.MOVE_ROBBER]: ['MOVE_ROBBER', 'STEAL_FROM'],
    [PHASES.ROAD_BUILDING]: ['BUILD_ROAD', 'PICK_GOLD_RESOURCE'],  // 本阶段免费、不扣资源；修路若揭开金矿则触发选牌
    [PHASES.END_GAME]: []
};

// 玩家颜色分配（按入座顺序）—— 前后端共享，确保 engine 给玩家分配的
// `color` 与 frontend/components/theme.js 的 PLAYER_COLORS 一致。
export const PLAYER_COLOR_ORDER = ['red', 'blue', 'orange', 'purple'];

// Board pieces, HUD and shared player avatars use the same tones.
export const PLAYER_COLORS = {
    red: { fill: 'oklch(0.55 0.20 25)', ink: 'oklch(0.28 0.12 25)', soft: 'oklch(0.78 0.10 25)' },
    blue: { fill: 'oklch(0.48 0.15 250)', ink: 'oklch(0.24 0.10 250)', soft: 'oklch(0.74 0.09 250)' },
    orange: { fill: 'oklch(0.72 0.17 55)', ink: 'oklch(0.42 0.13 55)', soft: 'oklch(0.88 0.08 60)' },
    purple: { fill: 'oklch(0.50 0.18 305)', ink: 'oklch(0.28 0.13 305)', soft: 'oklch(0.78 0.10 305)' },
};

// 后台通信 Action Type
export const ACTIONS = {
    ROLL_DICE: 'ROLL_DICE',
    PLACE_SETTLEMENT: 'PLACE_SETTLEMENT',  // 开局摆放村庄
    PLACE_ROAD: 'PLACE_ROAD',         // 开局摆放道路
    DISCARD_CARDS: 'DISCARD_CARDS',
    MOVE_ROBBER: 'MOVE_ROBBER',
    STEAL_FROM: 'STEAL_FROM',
    BUILD_SETTLEMENT: 'BUILD_SETTLEMENT',
    BUILD_ROAD: 'BUILD_ROAD',              // 免费放置发送 payload.free=true；过期请求不能转为付费建造
    BUILD_CITY: 'BUILD_CITY',
    BUY_DEV_CARD: 'BUY_DEV_CARD',
    PLAY_DEV_CARD: 'PLAY_DEV_CARD',
    PROPOSE_TRADE: 'PROPOSE_TRADE',
    RESPOND_TRADE: 'RESPOND_TRADE',         // responder records accept/reject (may change before deal)
    CONFIRM_TRADE: 'CONFIRM_TRADE',         // proposer seals the deal with one accepter
    TRADE_WITH_BANK: 'TRADE_WITH_BANK',     // 即港口或4:1的兑换
    CANCEL_TRADE: 'CANCEL_TRADE',           // proposer aborts open pendingTrade
    PICK_GOLD_RESOURCE: 'PICK_GOLD_RESOURCE', // Fog Island: resolve a pending gold pick
    END_TURN: 'END_TURN'
};

// 数据常数
export const CONSTANTS = {
    // 获胜所需总分 —— 按玩家数差异化：
    //   2 人变体（VP_TO_WIN=15）补偿对手数量少、骰子产出更集中的优势；
    //   3-4 人为官方标准 10 分。
    VP_TO_WIN: { 2: 15, 3: 10, 4: 10 },

    MAX_CARDS_BEFORE_DISCARD: 7,   // 触发弃牌惩罚的最大手牌数限值
    LONGEST_ROAD_MIN: 5,           // 获取最长道路的基础长度需求
    LARGEST_ARMY_MIN: 3            // 获取最大骑士团的基础卡牌使用需求
};

// 便捷函数：根据玩家数取胜利点目标
export function getVpToWin(playerCount) {
    return CONSTANTS.VP_TO_WIN[playerCount] ?? 10;
}

// 错误码 (engine → client via GAME_ERROR)
export const ERRORS = {
    WRONG_PHASE: 'WRONG_PHASE',
    NOT_YOUR_TURN: 'NOT_YOUR_TURN',
    MUST_PLACE_ROAD: 'MUST_PLACE_ROAD',
    MUST_PLACE_SETTLEMENT: 'MUST_PLACE_SETTLEMENT',
    INVALID_SETTLEMENT_SPOT: 'INVALID_SETTLEMENT_SPOT',
    INVALID_ROAD_SPOT: 'INVALID_ROAD_SPOT',
    INVALID_DISCARD: 'INVALID_DISCARD',
    INVALID_ROBBER_HEX: 'INVALID_ROBBER_HEX',
    INVALID_STEAL_TARGET: 'INVALID_STEAL_TARGET',
    INSUFFICIENT_RESOURCES: 'INSUFFICIENT_RESOURCES',
    BANK_OUT_OF_RESOURCE: 'BANK_OUT_OF_RESOURCE',        // the bank, not the player, lacks the requested card
    INVALID_CITY_SPOT: 'INVALID_CITY_SPOT',
    OUT_OF_PIECES: 'OUT_OF_PIECES',
    NO_DEV_CARDS_LEFT: 'NO_DEV_CARDS_LEFT',
    CANT_PLAY_DEV_CARD: 'CANT_PLAY_DEV_CARD',
    INVALID_DEV_CARD_PLAY: 'INVALID_DEV_CARD_PLAY',
    INVALID_TRADE: 'INVALID_TRADE',
    INVALID_BANK_TRADE: 'INVALID_BANK_TRADE',
    TRADE_NOT_OPEN: 'TRADE_NOT_OPEN',
    NOT_A_TRADE_TARGET: 'NOT_A_TRADE_TARGET',
    TRADE_PARTNER_NOT_READY: 'TRADE_PARTNER_NOT_READY',  // CONFIRM_TRADE on a player who hasn't accepted
    TRADE_IN_PROGRESS: 'TRADE_IN_PROGRESS',              // another trade is open — only one at a time
    NO_PENDING_GOLD: 'NO_PENDING_GOLD',
    INVALID_GOLD_PICK: 'INVALID_GOLD_PICK',
    GOLD_PICK_PENDING: 'GOLD_PICK_PENDING',
    FRIENDLY_ROBBER_PROTECTED: 'FRIENDLY_ROBBER_PROTECTED',
};
