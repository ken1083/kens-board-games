/**
 * BATTLE LINE CONSTANTS
 */

import { PLAYER_COLORS } from '../../../shared/constants.js';

export const TROOP_SUITS = ['Black', 'Green', 'Orange', 'Pink', 'Purple', 'Teal'];
export const TROOP_VALUES = [1, 2, 3, 4, 5, 6, 7, 8, 9, 10];

export { PLAYER_COLORS };

export const GAME_MODES = {
    CLASSIC: 'CLASSIC',
    TACTICS: 'TACTICS'
};

export const TACTICS_TYPES = {
    MORALE: 'MORALE', // 士气卡，参与阵型
    ENVIRONMENT: 'ENVIRONMENT', // 环境卡，改变旗帜规则
    GUILE: 'GUILE' // 诡计卡，即时生效
};

export const TACTICS_CARDS = {
    ALEXANDER: { id: 'ALEXANDER', type: TACTICS_TYPES.MORALE, name: 'ALEXANDER', roman: 'I', desc: '代替任意部队牌' },
    DARIUS: { id: 'DARIUS', type: TACTICS_TYPES.MORALE, name: 'DARIUS', roman: 'II', desc: '代替任意部队牌' },
    COMPANION_CAVALRY: { id: 'COMPANION_CAVALRY', type: TACTICS_TYPES.MORALE, name: 'COMPANION', roman: 'III', desc: '代替任意颜色的 8' },
    SHIELD_BEARERS: { id: 'SHIELD_BEARERS', type: TACTICS_TYPES.MORALE, name: 'SHIELD', roman: 'IV', desc: '代替任意颜色的 1、2 或 3' },
    FOG: { id: 'FOG', type: TACTICS_TYPES.ENVIRONMENT, name: 'FOG', roman: 'V', desc: '该旗帜无视阵型，仅比拼卡牌数值总和' },
    MUD: { id: 'MUD', type: TACTICS_TYPES.ENVIRONMENT, name: 'MUD', roman: 'VI', desc: '该旗帜的满阵型要求增加至 4 张牌' },
    SCOUT: { id: 'SCOUT', type: TACTICS_TYPES.GUILE, name: 'SCOUT', roman: 'VII', desc: '从两个牌库抽取共 3 张牌进入手牌，然后从手牌中选择 2 张放回对应牌库顶' },
    REDEPLOY: { id: 'REDEPLOY', type: TACTICS_TYPES.GUILE, name: 'REDEPLOY', roman: 'VIII', desc: '将己方在未完成旗帜上的一张牌移动到其他未完成旗帜，或弃置' },
    DESERTER: { id: 'DESERTER', type: TACTICS_TYPES.GUILE, name: 'DESERTER', roman: 'IX', desc: '弃置对手未完成旗帜上的一张牌' },
    TRAITOR: { id: 'TRAITOR', type: TACTICS_TYPES.GUILE, name: 'TRAITOR', roman: 'X', desc: '将对手未完成旗帜上的一张部队牌移动到己方未完成旗帜上' }
};

export const FORMATIONS = {
    WEDGE: { id: 'WEDGE', strength: 5, name: '同花顺', desc: '楔形阵' },
    PHALANX: { id: 'PHALANX', strength: 4, name: '三条', desc: '方阵' },
    BATTALION: { id: 'BATTALION', strength: 3, name: '同花', desc: '纵队' },
    SKIRMISH: { id: 'SKIRMISH', strength: 2, name: '顺子', desc: '遭遇战' },
    RUBBLE: { id: 'RUBBLE', strength: 1, name: '杂牌', desc: '任意组合' }
};

export const ACTION_TYPES = {
    PLAY_CARD: 'PLAY_CARD',         // 打出卡牌（部队/士气/环境）
    PLAY_GUILE: 'PLAY_GUILE',       // 打出诡计卡
    RESOLVE_GUILE: 'RESOLVE_GUILE', // 结算诡计卡的分步操作
    DRAW_CARD: 'DRAW_CARD',         // 手动抽牌
    DISCARD_CARD: 'DISCARD_CARD',   // 行动受限时的强制弃牌
    CLAIM_FLAG: 'CLAIM_FLAG',       // 申领旗帜
    END_TURN: 'END_TURN'            // 结束回合
};

export const GAME_CONFIG = {
    NUM_FLAGS: 9,
    HAND_SIZE: 7,
    CARDS_PER_FLAG: 3,
    CARDS_PER_FLAG_MUD: 4, // 泥潭环境下的需求
    WIN_FLAGS_TOTAL: 5,
    WIN_FLAGS_ADJACENT: 3,
    CLAIM_CHANCES: 3,
    TACTICS_MAX_DIFF: 1 // 技能卡最多比对手多出1张
};

export const FLAG_STATUS = {
    UNCLAIMED: 'UNCLAIMED',
    P1_CLAIMED: 'P1_CLAIMED',
    P2_CLAIMED: 'P2_CLAIMED'
};

export const FLAG_ENVIRONMENT = {
    NONE: 'NONE',
    FOG: 'FOG',
    MUD: 'MUD'
};
