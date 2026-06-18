// 每名玩家起始的钱牌（11 张，合计 106）。
export const MONEY_DECK = [1, 2, 3, 4, 6, 8, 10, 12, 15, 20, 25];

export const PLAYER_LIMITS = { MIN: 3, MAX: 5 };

export const PHASES = { AUCTION: 'AUCTION', ENDED: 'ENDED' };

// 拍卖模式：奢侈/声望是 NORMAL（出价赢牌），耻辱牌是 REVERSE（出价避牌）。
export const MODES = { NORMAL: 'NORMAL', REVERSE: 'REVERSE' };

export const ACTIONS = { BID: 'BID', PASS: 'PASS' };

export const CARD_TYPES = { LUXURY: 'LUXURY', PRESTIGE: 'PRESTIGE', DISGRACE: 'DISGRACE' };

export const DISGRACES = { FAUX_PAS: 'FAUX_PAS', PASSE: 'PASSE', SCANDALE: 'SCANDALE' };

export const ERRORS = {
    INVALID_PLAYER_COUNT: 'High Society 需要 3-5 名玩家',
    GAME_OVER: '游戏已结束',
    INVALID_ACTION: '未知操作',
    NOT_YOUR_TURN: '不是你的回合',
    WRONG_PHASE: '当前阶段不能执行该操作',
    CARD_NOT_IN_HAND: '出价包含你手中没有的钱牌',
    BID_NOT_HIGHER: '新出价必须严格高于当前最高出价',
};
