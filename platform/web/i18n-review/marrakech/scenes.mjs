export const scenes = [
    { id: 'direction', title: '选择方向', scenario: 'opening' },
    { id: 'direction-selected', title: '已选方向', scenario: 'opening', step: 'direction' },
    { id: 'waiting', title: '等待对手', scenario: 'opening', seat: '1' },
    { id: 'roll', title: '掷骰', scenario: 'ready-to-roll' },
    { id: 'rolling', title: '正在掷骰', scenario: 'ready-to-roll', step: 'roll' },
    { id: 'payment', title: '确认支付', scenario: 'payment-phase' },
    { id: 'payment-waiting', title: '等待对手支付', scenario: 'payment-phase', seat: '1' },
    { id: 'rug', title: '铺毯与破产状态', scenario: 'mid-game-bankrupt' },
    { id: 'rug-one', title: '已选一格', scenario: 'mid-game-bankrupt', step: 'rug-one' },
    { id: 'rug-two', title: '已选两格', scenario: 'mid-game-bankrupt', step: 'rug-two' },
    { id: 'end', title: '终局得分', scenario: 'game-over-winner-bankrupt', step: 'end' },
    { id: 'ranking', title: '终局排名', scenario: 'game-over-winner-bankrupt' },
    { id: 'spectator', title: '观战', scenario: 'opening', seat: 'spectator' },
    { id: 'invalid', title: '无效棋盘数据', scenario: 'opening', step: 'invalid' },
    { id: 'loading', title: '加载中', scenario: 'opening', step: 'loading' },
];

export const extraScenes = [
    { id: 'payment-shortfall', title: '余额不足，确认后破产', scenario: 'payment-phase', step: 'payment-shortfall' },
    { id: 'rankings-empty', title: '排名数据缺失', scenario: 'game-over-winner-bankrupt', step: 'rankings-empty' },
    { id: 'waiting-long-name', title: '等待对手 · 15 字符昵称', scenario: 'opening', seat: '1', step: 'long-name' },
    { id: 'inventory', title: '双人局 · 按颜色读出库存', scenario: 'player-intel-2p-bankrupt' },
    { id: 'rank-states', title: '手机排名 · 胜者与破产', scenario: 'game-over-winner-bankrupt', step: 'rank-states' },
    { id: 'singular-score', title: '结算 · 1 迪拉姆与 1 格地毯', scenario: 'game-over-winner-bankrupt', step: 'singular-score' },
];

export function sceneUrl(base, scene, locale) {
    const query = new URLSearchParams({ mode: 'view', seat: scene.seat ?? '0', locale, capture: '1' });
    if (scene.step) query.set('marrakechReview', scene.step);
    return `${base}/dev/marrakech/${scene.scenario}?${query}`;
}
