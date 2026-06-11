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
        key: 'liveScoring',
        type: 'boolean',
        default: false,
        label: '实时分数',
        hint: 'Live scoring',
        description: '开启后，游戏进行中显示每位玩家的当前分数。若隐藏筹码开启，则实时分数只计算手牌，不扣除筹码；最终结算仍公开完整分数。',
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
        }

        out[def.key] = value;
    }
    return out;
}
