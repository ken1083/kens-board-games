export const GAME_PHASES = {
    PLAYING: 'PLAYING',
    GAME_OVER: 'GAME_OVER',
};

export const ACTIONS = {
    PASS_CARD: 'PASS_CARD',
    TAKE_CARD: 'TAKE_CARD',
};

export const ERRORS = {
    GAME_OVER: '游戏已结束',
    INVALID_ACTION: '未知操作',
    INVALID_PLAYER_COUNT: 'No Thanks! 需要 3-7 名玩家',
    NO_CURRENT_CARD: '当前没有可处理的牌',
    NOT_YOUR_TURN: '不是你的回合',
    OUT_OF_CHIPS: '没有筹码时不能拒绝，必须拿牌',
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
