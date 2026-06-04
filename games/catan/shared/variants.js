// ─────────────────────────────────────────────────────────────────────────
// Catan variant table — the single source of truth for Catan room settings.
//
// Each entry fully describes a variant: how to validate it, its default, and
// how to present it in the room UI (label / hint / help description). Adding a
// new Catan house-rule is ONE entry here — the registry exposes the table,
// RoomManager validates against it generically, the engine seeds defaults from
// it, and the room UI auto-renders a row + help popover per entry.
//
// type:
//   'boolean' → rendered as 开启/关闭; value must be a boolean.
//   'enum'    → rendered as a <select>; value must equal one of options[].value.
// ─────────────────────────────────────────────────────────────────────────

export const CATAN_VARIANTS = [
    {
        key: 'map',
        type: 'enum',
        default: 'CLASSIC',
        options: [
            { value: 'CLASSIC', label: '经典 (19 格)' },
            { value: 'FOG_ISLAND', label: '迷雾岛 (31 格)' },
        ],
        label: '地图',
        hint: 'Map',
        description: '经典为官方 19 格大六边形。迷雾岛为 31 格，中央 7 格初始被迷雾覆盖，'
            + '道路触及时翻开，其中 1 格为金矿（任选 1 种资源）。',
    },
    {
        key: 'redTokensNotAdjacent',
        type: 'boolean',
        default: true,
        label: '红点不相邻',
        hint: 'Spread 6 & 8',
        description: '开启后，高频数字 6 与 8（红色数字）不会相邻放置，使资源产出更均衡。',
    },
    {
        key: 'friendlyRobber',
        type: 'boolean',
        default: true,
        label: '友好强盗',
        hint: 'Friendly robber',
        description: '严格版友好强盗：分数 ≤ 2 的玩家受保护，强盗不能放在与受保护对手建筑相邻的格子上。'
            + '若全盘没有任何合法格子，强盗留在原地、本回合无人被偷。',
    },
    {
        key: 'balancedDice',
        type: 'boolean',
        default: false,
        label: '平衡骰',
        hint: 'Balanced dice',
        description: '加权骰子：每次掷骰偏向"出得偏少"的点数，使整局点数分布更接近理论钟形曲线，'
            + '减少运气波动。不使用牌堆，下一次结果仍不可预测。',
    },
];

/** A fresh settings bag with every variant at its declared default. */
export function defaultVariants() {
    const out = {};
    for (const v of CATAN_VARIANTS) out[v.key] = v.default;
    return out;
}

/**
 * Validate a partial settings bag against CATAN_VARIANTS.
 * Returns a new object containing only known keys with legal values,
 * or `null` if ANY provided value is illegal (so callers can reject the
 * whole update). Unknown keys are ignored.
 */
export function validateVariantBag(bag) {
    if (!bag || typeof bag !== 'object') return null;
    const out = {};
    for (const def of CATAN_VARIANTS) {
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
