import { CARD_SCORE_VISIBILITY } from './constants.js';

export const NO_THANKS_VARIANTS = [
    {
        key: 'hiddenTokens',
        type: 'boolean',
        default: true,
        label: '隐藏筹码',
        hint: 'Hidden tokens',
        description: '开启后，玩家只能看到自己的筹码数量；其他玩家的筹码显示为 ?。中央牌上的筹码仍然公开。',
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
        description: '控制每位玩家"数字牌分数合计"的展示对象（牌本身一直是公开摊在桌面的）。'
            + '「公开」所有人可见；「仅自己可见」只看到自己的；「隐藏」谁都看不到（包括自己）。'
            + '总分（手牌分数 - 筹码）仅在手牌分数与筹码对你都可见时才显示，否则显示 -。'
            + '游戏结束时一律公开最终分数。',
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
