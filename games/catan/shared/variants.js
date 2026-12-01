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
//   'boolean' → rendered as a toggle; value must be a boolean.
//   'enum'    → rendered as a <select>; value must equal one of options[].value.
//   'number'  → rendered as a draggable slider; value must be an integer in
//               [min, max]. If `nullable` is set, the value may also be null
//               (= "use the engine default"); `resolveDefault(playerCount)` then
//               supplies the concrete number to DISPLAY. A "默认" button snaps the
//               value back to its default. An optional `warn(value)` returns a
//               UI-only advisory string (or null) — backend ignores it.
// ─────────────────────────────────────────────────────────────────────────

import { getVpToWin } from './constants.js';

export const CATAN_VARIANTS = [
    {
        key: 'map',
        type: 'enum',
        default: 'CLASSIC',
        options: [
            { value: 'CLASSIC', label: '经典' },
            { value: 'FOG_ISLAND', label: '迷雾岛' },
            { value: 'MALAYSIA', label: '马来西亚' },
            { value: 'POND', label: '池塘' },
        ],
        label: '地图',
        hint: 'Map',
        description: {
            list: [
                '**经典：**19 格六边形岛屿。',
                '**迷雾岛：**31 格，中央 7 格初始隐藏，道路触及时揭开。其中 1 格为金矿，产出时可自选资源。',
                '**马来西亚：**44 格，半岛与婆罗洲互不相连。每局随机加入 2 格不同的非沙漠加成地形。',
                '**池塘：**24 格，8 个港口位置固定、种类随机。20 枚数字固定，其余 3 格每局抽取 3 个互不相同的数字。',
            ],
        },
    },
    {
        key: 'redTokensNotAdjacent',
        type: 'boolean',
        default: true,
        label: '红点不相邻',
        hint: 'Spread 6 & 8',
        description: '开启后，红色数字 **6 与 8 不会放在相邻地块**，包括 6 与 6、6 与 8、8 与 8。关闭后允许相邻。',
    },
    {
        key: 'friendlyRobber',
        type: 'boolean',
        default: true,
        label: '友好强盗',
        hint: 'Friendly robber',
        description: {
            body: '**公开胜利点 ≤ 2** 的玩家受保护，隐藏的胜利点发展卡不计入。',
            list: [
                '强盗不能进入与受保护玩家村庄/城市相邻的地块，**包括自己的建筑**。',
                '没有合法落点时，强盗留在原处，且不偷牌。',
            ],
        },
    },
    {
        key: 'balancedDice',
        type: 'boolean',
        default: true,
        label: '平衡骰',
        hint: 'Balanced dice',
        description: '根据已掷出的点数调整概率，让长期分布更接近两颗骰子的理论概率。**每次仍随机**，不保证某个点数必定出现。关闭后使用普通随机骰。',
    },
    {
        key: 'hiddenBank',
        type: 'enum',
        default: 'off',
        options: [
            { value: 'off', label: '公开' },
            { value: 'half-hidden', label: '半公开' },
            { value: 'fully-hidden', label: '隐藏' },
        ],
        label: '隐藏银行存量',
        hint: 'Hidden bank',
        description: {
            body: '控制**银行资源与发展卡牌堆**剩余数量的显示方式。',
            list: [
                '**公开：**显示精确数量。',
                '**半公开：**显示库存档位，悬停可查看数量区间，例如 10–14。',
                '**隐藏：**有库存时显示「?」，空库仍显示 0。',
            ],
            after: '银行/港口交易、金矿与丰收仍按实际库存处理，空库时不能领取。',
        },
    },
    {
        key: 'discardLimit',
        type: 'number',
        default: 7,
        min: 5,
        max: 20,
        step: 1,
        label: '弃牌上限',
        hint: 'Discard limit',
        description: '骰出 7 时，**资源手牌超过上限**的玩家弃掉一半资源，**向下取整**。例如上限为 7，持有 9 张时弃 4 张；正好 7 张不用弃。',
    },
    {
        key: 'goalVp',
        type: 'number',
        default: null,
        min: 5,
        max: 20,
        step: 1,
        nullable: true,                                  // null = 默认 (per player count)
        resolveDefault: (playerCount) => getVpToWin(playerCount),
        label: '胜利点',
        hint: 'Goal VP',
        description: '达到目标胜利点即获胜，**不必等到自己的回合**；同一动作多人达标则**共同获胜**。默认目标：**2 人为 15 VP，3–4 人为 10 VP**。也可手动设为 **5–20 VP**。',
        warn: (v, translateWarning) => {
            if (v == null) return null;
            if (v < 10) return translateWarning?.('lowWarning') ?? '胜利点偏低，对局可能很快结束';
            if (v > 15) return translateWarning?.('highWarning') ?? '胜利点偏高，对局可能较难结束';
            return null;
        },
    },
    {
        key: 'turnLimitSec',
        type: 'enum',
        slider: true,                 // discrete stepped slider, not a <select>
        default: null,                // 无限制 = 关闭全部计时
        options: [
            { value: 30, label: '30 秒' },
            { value: 60, label: '1 分钟' },
            { value: 120, label: '2 分钟' },
            { value: 300, label: '5 分钟' },
            { value: 600, label: '10 分钟' },
            { value: 900, label: '15 分钟' },
            { value: null, label: '无限制' },
        ],
        label: '阶段时限',
        hint: 'Phase limit',
        description: {
            body: '默认**无限制**，关闭全部计时。启用后，**各待操作阶段分别计时**，不是整个回合共用一个总时限。',
            list: [
                '**掷骰：**固定 15 秒。',
                '**弃牌与金矿领取：**各阶段固定 30 秒。同一阶段内，所有待操作玩家共享倒计时，部分玩家完成不会重置。',
                '**其余阶段：**使用所选时长。开局每轮的村庄与道路共用计时，移动强盗与偷牌也共用计时。',
                '**主阶段与修路：**建造、交易、购买和修路共享主阶段倒计时。骑士或金矿打断时暂停原阶段计时，结算后恢复剩余时间。',
                '**超时：**自动执行当前阶段的默认操作。修路超时先补完剩余合法道路，再结束回合。途中触发金矿则先领取。',
            ],
            after: '例如主阶段剩 80 秒，放路用了 10 秒再触发金矿。领取结束后仍剩 70 秒。关闭面板或断线不会暂停计时。',
        },
    },
];

/**
 * Normalize a hiddenBank value to the canonical enum.
 * Accepts the current values ('off' / 'half-hidden' / 'fully-hidden') plus
 * two legacy generations: the boolean schema (false / true) and the first
 * enum naming ('range' / 'full'). Unknown values pass through unchanged so
 * the enum validation can reject them.
 */
export function normalizeHiddenBank(value) {
    if (value === true || value === 'full') return 'fully-hidden';
    if (value === false) return 'off';
    if (value === 'range') return 'half-hidden';
    return value;
}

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
        let value = bag[def.key];
        // Legacy migration: hiddenBank was a boolean, then a 'range'/'full'
        // enum. Map old values so saved rooms / dev scenarios don't get rejected.
        if (def.key === 'hiddenBank') {
            value = normalizeHiddenBank(value);
        }
        if (def.type === 'boolean') {
            if (typeof value !== 'boolean') return null;
        } else if (def.type === 'enum') {
            if (!def.options.some(o => o.value === value)) return null;
        } else if (def.type === 'number') {
            if (value === null) {
                if (!def.nullable) return null;      // null only legal when nullable
            } else if (
                !Number.isInteger(value) || value < def.min || value > def.max
            ) {
                return null;
            }
        }
        out[def.key] = value;
    }
    return out;
}

/**
 * Format the active variant settings for read-only display (e.g. the in-game
 * IntelRail). Resolves each value against the table: enum → option label,
 * boolean → 开/关 (+ `on` flag), number → the value (nullable null → the
 * player-count default via resolveDefault). Missing keys fall back to defaults.
 * Returns [{ key, label, value, on? }] in table order.
 */
export function describeVariants(settings = {}, playerCount = 4, { definitions = CATAN_VARIANTS, onLabel = '开', offLabel = '关' } = {}) {
    const s = settings || {};
    return definitions.map(v => {
        const raw = s[v.key];
        if (v.type === 'enum') {
            const val = raw ?? v.default;
            const label = v.options.find(o => o.value === val)?.label ?? String(val);
            return { key: v.key, label: v.label, value: label };
        }
        if (v.type === 'boolean') {
            const on = raw ?? v.default;
            return { key: v.key, label: v.label, value: on ? onLabel : offLabel, on };
        }
        // number
        let val = raw;
        if (val == null) val = v.resolveDefault ? v.resolveDefault(playerCount) : v.default;
        return { key: v.key, label: v.label, value: String(val) };
    });
}
