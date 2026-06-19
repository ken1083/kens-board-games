// High Society · dev scenarios
// Discovered by platform/web/src/lib/dev/devRegistry.js.
// All scenarios use `seed.replay` (valid-by-construction, anti-drift tested).
// High Society has no bots, so `presets = {}` — panel offers View + Animate only.

export const presets = {};

export const scenarios = [
    {
        id: 'opening',
        label: '开局 · 奢侈品 5',
        description:
            '全新局面（seed=1）：第一张身份牌已翻出 —— 奢侈品 5，NORMAL 模式，' +
            'Vivienne（座位 0）先出价。零动作，纯展示初始状态。',
        seats: [{ name: 'Vivienne' }, { name: 'Augustus' }, { name: 'Cordelia' }],
        seed: {
            rngSeed: 1,
            replay: { settings: {}, actions: [] },
        },
    },
    {
        id: 'normal-win',
        label: '正常拍卖 · Vivienne 赢奢侈品 8',
        description:
            '（seed=2）第一轮：奢侈品 8，NORMAL 模式。Vivienne 出价 8，Augustus 弃标，' +
            'Cordelia 弃标 → Vivienne 以 8 金拿下。下一张奢侈品 9 已自动翻出。',
        seats: [{ name: 'Vivienne' }, { name: 'Augustus' }, { name: 'Cordelia' }],
        seed: {
            rngSeed: 2,
            replay: {
                settings: {},
                actions: [
                    // Round 1: Luxury 8 (NORMAL). starter=0, active=0.
                    { seat: 0, type: 'BID', payload: { cards: [8] } },  // Vivienne bids 8; active → 1
                    { seat: 1, type: 'PASS', payload: {} },              // Augustus passes; active → 2
                    { seat: 2, type: 'PASS', payload: {} },              // Cordelia passes → Vivienne wins lux8
                ],
            },
        },
    },
];
