import { FAUX_PAS_DISCARD } from './constants.js';

export const HIGH_SOCIETY_VARIANTS = [
    {
        key: 'fauxPasDiscard',
        type: 'enum',
        default: FAUX_PAS_DISCARD.LOWEST,
        label: '失礼弃牌方式',
        hint: 'Faux Pas discard',
        description: '默认自动弃掉最低价值奢侈品；选择「玩家选择」时，由拿到失礼的玩家自行选弃一张奢侈品。没有奢侈品时，两种方式都会作废下一张获得的奢侈品。',
        options: [
            { value: FAUX_PAS_DISCARD.LOWEST, label: '自动弃最低价值（默认）' },
            { value: FAUX_PAS_DISCARD.CHOOSE, label: '玩家选择（Osprey 规则）' },
        ],
    },
];
