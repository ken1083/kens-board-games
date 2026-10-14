export const GAME_PHASES = {
    PLAYING: 'PLAYING',
    GAME_OVER: 'GAME_OVER',
};

export const ACTIONS = {
    PASS_CARD: 'PASS_CARD',
    TAKE_CARD: 'TAKE_CARD',
};

// 手牌分数（card score）的可见性设置 —— 决定每位玩家面前的"数字牌分数合计"展示给谁看。
//   PUBLIC 公开     : 所有人都能看到每位玩家的手牌分数。
//   SELF   仅自己可见: 玩家只看到自己的手牌分数，别人显示为 '?'。
//   HIDDEN 隐藏     : 谁都看不到手牌分数（包括自己），全部显示为 '?'。
export const CARD_SCORE_VISIBILITY = {
    PUBLIC: 'public',
    SELF: 'self',
    HIDDEN: 'hidden',
};

// redactPlayer 在数值不可见时填入的占位符：
//   MASKED '?' 表示"此处有一个值，但对你保密"（手牌分数 / 筹码）。
//   NOT_APPLICABLE '-' 表示"在当前配置下该值无从计算/不展示"（总分）。
export const DISPLAY = {
    MASKED: '?',
    NOT_APPLICABLE: '-',
};

export const ERRORS = {
    GAME_OVER: '游戏已结束',
    INVALID_ACTION: '未知操作',
    INVALID_PLAYER_COUNT: 'No Thanks! 需要 3-7 名玩家',
    NO_CURRENT_CARD: '当前没有可处理的牌',
    NOT_YOUR_TURN: '不是你的回合',
    OUT_OF_CHIPS: '没有筹码时不能拒绝，必须拿牌',
    STALE_ACTION: '牌桌已更新，请根据当前牌重新选择',
};

export const CARD_RANGE = {
    MIN: 3,
    MAX: 35,
};

export const SETUP = {
    REMOVED_CARDS: 9,
    ACTIVE_DECK_SIZE: 24,
};

export const CHIP_COUNTS_BY_PLAYER_COUNT = {
    3: 11,
    4: 11,
    5: 11,
    6: 9,
    7: 7,
};

export const PLAYER_LIMITS = {
    MIN: 3,
    MAX: 7,
};
