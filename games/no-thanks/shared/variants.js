import { CARD_SCORE_VISIBILITY } from './constants.js';

export const NO_THANKS_VARIANTS = [
    {
        key: 'hiddenTokens',
        type: 'boolean',
        default: true,
        label: '隐藏筹码',
        hint: 'Hidden tokens',
        description: {
            list: [
                '**开启**：只有本人能看到自己的筹码，其他玩家与观众看到「?」。',
                '**关闭**：所有人的筹码数量公开。',],
            after: '游戏结束后，筹码数量全部公开。'
        }
    },
    {
        key: 'cardScoreVisibility',
        type: 'enum',
        default: CARD_SCORE_VISIBILITY.HIDDEN,
        options: [
            { value: CARD_SCORE_VISIBILITY.PUBLIC, label: '公开' },
            { value: CARD_SCORE_VISIBILITY.SELF, label: '仅自己可见' },
            { value: CARD_SCORE_VISIBILITY.HIDDEN, label: '隐藏' },
        ],
        label: '手牌分数',
        hint: 'Card score visibility',
        description: {
            list: [
                '**公开**：所有人可见每位玩家的手牌分数。',
                '**仅自己可见**：只显示自己的手牌分数，其他人的显示「?」。',
                '**隐藏**：所有手牌分数均显示「?」，包括自己的。',
            ],
            after: '每个人的手牌始终公开，玩家仍可自行计算手牌分数。总分仅在手牌分数与筹码数量都对你可见时显示，否则显示「-」。游戏结束后公开全部手牌分数、筹码数量和总分。'
        }
    },
];

export function defaultVariants() {
    const out = {};
    for (const variant of NO_THANKS_VARIANTS) {
        out[variant.key] = variant.default;
    }
    return out;
}

export function validateVariantBag(bag) {
    if (!bag || typeof bag !== 'object') return null;

    const out = {};
    for (const def of NO_THANKS_VARIANTS) {
        if (!(def.key in bag)) continue;
        const value = bag[def.key];

        if (def.type === 'boolean') {
            if (typeof value !== 'boolean') return null;
        } else if (def.type === 'enum') {
            if (!def.options.some(o => o.value === value)) return null;
        }

        out[def.key] = value;
    }
    return out;
}
