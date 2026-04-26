/**
 * BATTLE LINE CONSTANTS
 */

import { PLAYER_COLORS } from '../../../shared/constants.js';

export const TROOP_SUITS = ['Black', 'Green', 'Orange', 'Pink', 'Purple', 'Teal'];
export const TROOP_VALUES = [1, 2, 3, 4, 5, 6, 7, 8, 9, 10];

export { PLAYER_COLORS };

export const FORMATIONS = {
    WEDGE: { id: 'WEDGE', strength: 5, name: '楔形阵', desc: '同颜色连续数字' },
    PHALANX: { id: 'PHALANX', strength: 4, name: '方阵', desc: '数值相同' },
    BATTALION: { id: 'BATTALION', strength: 3, name: '纵队', desc: '颜色相同' },
    SKIRMISH: { id: 'SKIRMISH', strength: 2, name: '遭遇战', desc: '连续数字' },
    RUBBLE: { id: 'RUBBLE', strength: 1, name: '杂牌', desc: '任意组合' }
};

export const ACTION_TYPES = {
    PLAY_CARD: 'PLAY_CARD',
    DISCARD_CARD: 'DISCARD_CARD',
    CLAIM_FLAG: 'CLAIM_FLAG',
    END_TURN: 'END_TURN'
};

export const GAME_CONFIG = {
    NUM_FLAGS: 9,
    HAND_SIZE: 7,
    CARDS_PER_FLAG: 3,
    WIN_FLAGS_TOTAL: 5,
    WIN_FLAGS_ADJACENT: 3,
    CLAIM_CHANCES: 3
};

export const FLAG_STATUS = {
    UNCLAIMED: 'UNCLAIMED',
    P1_CLAIMED: 'P1_CLAIMED',
    P2_CLAIMED: 'P2_CLAIMED'
};
