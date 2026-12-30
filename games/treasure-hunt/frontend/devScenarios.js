const seats = [{ name: 'You' }, { name: 'Mira' }, { name: 'Theo' }];
const playerCount = { min: 2, max: 3, default: 2 };
const configure = (seat, target, start) => [
    { seat, type: 'SETUP_TARGET', payload: target },
    { seat, type: 'CONFIRM_SETUP_SELECTION' },
    { seat, type: 'SETUP_START', payload: start },
    { seat, type: 'CONFIRM_SETUP_SELECTION' },
];
const setup = [
    ...configure(0, { r: 9, c: 9 }, { r: 9, c: 5 }),
    ...configure(1, { r: 1, c: 1 }, { r: 1, c: 5 }),
];
const setupForRoster = ({ seats }) => [
    ...setup,
    ...(seats.length === 3 ? configure(2, { r: 1, c: 9 }, { r: 5, c: 9 }) : []),
];
const turns = [
    [0, { r: 5, c: 5 }, { r: 2, c: 4 }],
    [1, { r: 5, c: 4 }, { r: 8, c: 5 }],
    [0, { r: 5, c: 6 }, { r: 1, c: 3 }],
    [1, { r: 4, c: 5 }, { r: 7, c: 5 }],
    [0, { r: 4, c: 4 }, { r: 1, c: 2 }],
    [1, { r: 4, c: 6 }, { r: 6, c: 5 }],
    [0, { r: 6, c: 4 }, { r: 1, c: 1 }],
].flatMap(([seat, block, move]) => [
    { seat, type: 'PLACE_X', payload: block },
    { seat, type: 'MOVE', payload: move },
]);

export const scenarios = [{
    id: 'opening',
    label: { en: 'Setup · opening', 'zh-CN': '布置 · 开局', 'zh-TW': '布置 · 開局' },
    description: {
        en: 'A two- or three-player setup for checking the board, player status, and setup instructions.',
        'zh-CN': '两人或三人的开局布置，用于检查棋盘、玩家状态和布置说明。',
        'zh-TW': '兩人或三人的開局布置，用於檢查棋盤、玩家狀態和布置說明。',
    },
    stage: 'opening', topics: ['layout'],
    seats, playerCount,
    seed: { replay: { settings: {}, actions: [] } },
}, ...[
    ['partial-setup', {
        en: 'Seat 1 has chosen the treasure and starting point for seat 2 and now waits. Switch seats to see a player who still has to choose.',
        'zh-CN': '1 号座位已为 2 号选好藏宝点和出发点，正在等待。切换座位可以看到还没选择的玩家。',
        'zh-TW': '1 號座位已為 2 號選好藏寶點和出發點，正在等待。切換座位可以看到還沒選擇的玩家。',
    }, { en: 'Setup · one player done', 'zh-CN': '布置 · 一名玩家已完成', 'zh-TW': '布置 · 一名玩家已完成' }, 'opening', () => setup.slice(0, 4)],
    ['playing', {
        en: 'Setup is done and seat 1 plays first. Every turn starts by placing an obstacle.',
        'zh-CN': '布置已完成，1 号座位先行动。每个回合都先放置一个障碍。',
        'zh-TW': '布置已完成，1 號座位先行動。每個回合都先放置一個障礙。',
    }, { en: 'Turn · place an obstacle', 'zh-CN': '回合 · 放置障碍', 'zh-TW': '回合 · 放置障礙' }, 'mid', setupForRoster],
    ['moving', {
        en: 'Seat 1 has placed an obstacle at [5,5] and now chooses where to move.',
        'zh-CN': '1 号座位已在 [5,5] 放置障碍，接着选择要移动到哪一格。',
        'zh-TW': '1 號座位已在 [5,5] 放置障礙，接著選擇要移動到哪一格。',
    }, { en: 'Turn · move after an obstacle', 'zh-CN': '回合 · 放置障碍后移动', 'zh-TW': '回合 · 放置障礙後移動' }, 'mid', roster => [...setupForRoster(roster), turns[0]]],
].map(([id, description, label, stage, actions]) => ({
    id, label, description, stage, topics: ['rules'], seats, playerCount,
    seed: { replay: { settings: {}, actions } },
})), {
    id: 'game-over',
    label: { en: 'Game over · treasure reveal and rankings', 'zh-CN': '终局 · 公开宝藏与排名', 'zh-TW': '終局 · 公開寶藏與排名' },
    description: {
        en: 'Seat 1 reaches its treasure at A and wins. Check the revealed treasures and the final rankings.',
        'zh-CN': '1 号座位抵达藏宝点 A 并获胜。检查公开的藏宝点和最终排名。',
        'zh-TW': '1 號座位抵達藏寶點 A 並獲勝。檢查公開的藏寶點和最終排名。',
    },
    stage: 'end', topics: ['layout'],
    seats: seats.slice(0, 2),
    playerCount: {
        min: 2, max: 2,
        reason: 'This exact two-player winning path reaches You’s treasure and reveals the final rankings.',
    },
    seed: { replay: { settings: {}, actions: [...setup, ...turns] } },
}];
