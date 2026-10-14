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
        description: '经典为官方 19 格大六边形。迷雾岛为 31 格，中央 7 格初始被迷雾覆盖，'
            + '道路触及时翻开，其中 1 格为金矿（任选 1 种资源）。'
            + '马来西亚为 44 格双陆地（半岛 + 婆罗洲），两块陆地独立不相连，每局随机加入 2 格加成地形（各不重复且非沙漠）。'
            + '池塘为 24 格单陆地，8 个港口位置固定但种类每局随机洗牌；地图自带 20 枚固定数字，其余 3 格每局随机抽取 3 个互不相同的数字。',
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
        description: '友好强盗：分数 ≤ 2 的玩家受保护，强盗不能放在与受保护玩家建筑相邻的格子上。'
            + '若全盘没有任何合法格子，强盗留在原地、本回合无人被偷。',
    },
    {
        key: 'balancedDice',
        type: 'boolean',
        default: true,
        label: '平衡骰',
        hint: 'Balanced dice',
        description: '加权骰子：每次掷骰偏向"出得偏少"的点数，使整局点数分布更接近理论钟形曲线，'
            + '减少运气波动。不使用牌堆，下一次结果仍不可预测。',
    },
    {
        key: 'hiddenBank',
        type: 'enum',
        default: 'off',
        options: [
            { value: 'off', label: '公开银行存量' },
            { value: 'half-hidden', label: '半公开银行存量' },
            { value: 'fully-hidden', label: '隐藏银行存量' },
        ],
        label: '隐藏银行存量',
        hint: 'Hidden bank',
        description: '银行各资源剩余数量与发展卡牌堆的显示策略。'
            + '「半公开」按 5 张为一档显示填充进度条，悬停可查看具体区间（如 15-19）。'
            + '「隐藏」以 "?" 取代数字。'
            + '银行/港口交易、金矿和丰收在「区间」「完全隐藏」下都仍能感知资源是否有库存（空时按钮置灰），'
            + '但具体数量保密，玩家无法通过减法精确推断对手手牌或预测银行不足触发的产出跳过。',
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
        description: '掷出 7 时，手牌超过此上限的玩家弃掉 ⌊一半⌋。',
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
        description: '获胜所需胜利点。默认根据人数动态调整（2人对局为15点，3-4人对局为10点）。允许手动固定在 5–20 点之间。',
        warn: (v) => {
            if (v == null) return null;
            if (v < 10) return '胜利点偏低，对局可能很快结束';
            if (v > 15) return '胜利点偏高，对局可能较难结束';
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
        description: '各待操作阶段分别计时，并非整个回合的总时限。超时自动执行该阶段默认操作（掷骰/弃牌/移动强盗/结束回合等），'
            + '掷骰固定 15 秒，弃牌与金矿选牌共用固定 30 秒；同阶段子操作不重置。'
            + '修路卡共享主阶段剩余时间，到期自动处理剩余道路并结束回合；遇到金矿先领取再完成超时处理。'
            + '骑士与金矿中断暂停来源预算，结束后恢复余额。无限制 = 关闭全部计时。',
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
export function describeVariants(settings = {}, playerCount = 4) {
    const s = settings || {};
    return CATAN_VARIANTS.map(v => {
        const raw = s[v.key];
        if (v.type === 'enum') {
            const val = raw ?? v.default;
            const label = v.options.find(o => o.value === val)?.label ?? String(val);
            return { key: v.key, label: v.label, value: label };
        }
        if (v.type === 'boolean') {
            const on = raw ?? v.default;
            return { key: v.key, label: v.label, value: on ? '开' : '关', on };
        }
        // number
        let val = raw;
        if (val == null) val = v.resolveDefault ? v.resolveDefault(playerCount) : v.default;
        return { key: v.key, label: v.label, value: String(val) };
    });
}
