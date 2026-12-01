import engine from '../../../../games/no-thanks/backend/engine.js';
import { ACTIONS } from '../../../../games/no-thanks/shared/constants.js';
import { scenarios } from '../../../../games/no-thanks/frontend/devScenarios.js';

export const feedbackScenes = [
    { id: 'start', title: '开始 · 首位行动者', scenario: 'decision-guard' },
    { id: 'pass-one', title: '拒绝 · 牌上有 1 枚筹码', scenario: 'decision-guard' },
    { id: 'pass-many', title: '拒绝 · 牌上有多枚筹码', scenario: 'decision-guard' },
    { id: 'take-zero', title: '拿牌 · 没有筹码', scenario: 'decision-guard' },
    { id: 'take-one', title: '拿牌 · 同时拿走 1 枚筹码', scenario: 'decision-guard' },
    { id: 'take-many', title: '拿牌 · 多枚筹码与昵称符号', scenario: 'decision-guard' },
    { id: 'reveal', title: '翻开新牌 · 数字牌图标', scenario: 'decision-guard' },
    { id: 'won', title: '终局 · 单独获胜', scenario: 'tie-last-card', seat: 'spectator' },
    { id: 'tied', title: '终局 · 并列获胜和负分', scenario: 'tie-last-card', seat: 'spectator' },
    { id: 'game-over', title: '错误 · 对局已结束', scenario: 'tie-last-card', error: true },
    { id: 'invalid-action', title: '错误 · 无法识别操作', scenario: 'decision-guard', error: true },
    { id: 'wrong-turn', title: '错误 · 还没轮到你', scenario: 'decision-guard', error: true },
    { id: 'no-card', title: '错误 · 没有可拿的牌', scenario: 'decision-guard', error: true },
    { id: 'stale', title: '错误 · 操作未生效', scenario: 'decision-guard', error: true },
    { id: 'no-tokens', title: '错误 · 没有筹码', scenario: 'no-chips', error: true },
];

export function feedbackSample(scene, ids) {
    const state = scenarios.find(entry => entry.id === scene.scenario).seed.state({ ids });
    const names = scene.scenario === 'tie-last-card' ? ['Lee、Jr', 'June', 'Alice']
        : ['Alice', 'Bob', scene.id === 'take-many' ? 'Lee、Jr {{wood}}' : 'Lee、Jr'];
    state.players.forEach((player, index) => { player.name = names[index]; });
    const viewer = scene.seat === 'spectator' ? null : ids[0];
    const current = () => state.players[state.currentPlayerIndex];
    const packet = type => ({ type, payload: { roundId: state.roundId, actionSeq: state.actionSeq } });
    const act = type => engine.processAction(state, current().id, packet(type));
    const pass = () => act(ACTIONS.PASS_CARD);
    const take = () => act(ACTIONS.TAKE_CARD);
    const result = (entries, legacy) => ({ state: engine.getStateForPlayer(state, viewer), entries, legacy });

    if (scene.error) {
        let failure;
        switch (scene.id) {
            case 'game-over':
                take();
                failure = take();
                break;
            case 'invalid-action':
                failure = act('UNKNOWN_ACTION');
                break;
            case 'wrong-turn':
                state.currentPlayerIndex = 1;
                failure = engine.processAction(state, viewer, packet(ACTIONS.TAKE_CARD));
                break;
            case 'no-card':
                state.currentCard = null;
                failure = take();
                break;
            case 'stale': {
                const previous = packet(ACTIONS.TAKE_CARD);
                take();
                failure = engine.processAction(state, viewer, previous);
                break;
            }
            case 'no-tokens':
                failure = pass();
                break;
        }
        return { ...result([], []), failure };
    }

    if (scene.id === 'start') {
        const start = engine.initializeGame(ids.map((playerId, index) => ({ playerId, name: names[index] })), {}, { rng: () => 0 });
        return {
            state: engine.getStateForPlayer(start, viewer),
            entries: [{ text: start.message, message: start.messageDescriptor }],
            legacy: ['游戏开始。请选择拿牌或拒绝。'],
        };
    }
    if (scene.id.startsWith('pass-')) {
        if (scene.id === 'pass-many') pass();
        const { name } = current();
        const { currentCard: card } = state;
        const { chatMessages } = pass();
        return result(chatMessages, [
            `🙅 ${name} 拒绝拿走 ${card} 并放下 1 个筹码（牌上现有 ${state.currentCardChips} 个筹码）。`,
            `${name} 拒绝拿走 ${card}。轮到 ${current().name}。`,
        ]);
    }
    if (scene.id === 'tied' || scene.id === 'won') {
        if (scene.id === 'won') {
            state.players[1].chips -= 1;
            state.players[2].chips += 1;
        }
        const { chatMessages: [, ended] } = take();
        const winners = ended.message.params.names.join('、');
        return result([ended], [`🏁 牌库已空，游戏结束！获胜者：${winners}。`]);
    }
    if (scene.id === 'take-one' || scene.id === 'take-many') pass();
    if (scene.id === 'take-many') pass();
    const { name } = current();
    const { currentCard: card, currentCardChips: count } = state;
    const { chatMessages: [taken, revealed] } = take();
    if (scene.id === 'reveal') {
        return result([revealed], [`{{card}} 翻开新牌 ${state.currentCard}。`]);
    }
    return result([taken], [`🫳 ${name} 拿走了 ${card}${count ? ` 和 ${count} 个筹码` : ''}。`]);
}
