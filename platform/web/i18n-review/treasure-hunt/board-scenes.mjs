export const scenes = [
    { id: 'setup', title: '准备：选择藏宝点', scenario: 'opening', seat: 0, players: 3 },
    { id: 'setup-wait', title: '准备完成，等其他玩家', scenario: 'partial-setup', seat: 0 },
    { id: 'place', title: '放置障碍', scenario: 'playing', seat: 0 },
    { id: 'place-confirm', title: '已选中障碍格', scenario: 'playing', seat: 0, select: [5, 5] },
    { id: 'wait', title: '等待其他玩家行动', scenario: 'playing', seat: 1 },
    { id: 'move-confirm', title: '已选中移动格', scenario: 'moving', seat: 0, select: [2, 4] },
    { id: 'spectator', title: '观战：隐藏藏宝点', scenario: 'playing', seat: 'spectator', players: 3 },
    { id: 'rankings', title: '终局：排行榜', scenario: 'game-over', seat: 0 },
    { id: 'finished', title: '终局：关闭排行榜后', scenario: 'game-over', seat: 'spectator', closeRankings: true },
    { id: 'invalid', title: '无效棋局数据（模拟）', scenario: 'opening', seat: 0, invalid: true },
];

export const cellSelector = ([row, column]) => `[data-treasure-cell][data-r="${row}"][data-c="${column}"]`;

export function boardUrl(base, scene, locale, review = false) {
    const query = new URLSearchParams({ mode: 'view', seat: scene.seat, locale, capture: '1' });
    if (scene.players) query.set('players', scene.players);
    if (review && (scene.select || scene.closeRankings || scene.invalid)) query.set('treasureBoardScene', scene.id);
    return `${base}/dev/treasure-hunt/${scene.scenario}?${query}`;
}
