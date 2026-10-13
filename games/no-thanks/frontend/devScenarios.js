// No Thanks! dev scenarios — discovered by platform/web/src/lib/dev/devRegistry.js.
// seed.replay: legally reachable states (engine replays from initial).
// seed.state:  contrived boards for specific UI states; still redacted through
//              getStateForPlayer, so use the raw engine state format.
import { buildFinalScores, getWinnerIds } from '../backend/scoring.js';
import { CARD_SCORE_VISIBILITY, GAME_PHASES } from '../shared/constants.js';
import engine from '../backend/engine.js';
import { createMockupState } from './LayoutMockupState.js';

export const presets = { turn: { wait: () => null } };

const decisionPayload = state => ({ roundId: state.roundId ?? null, actionSeq: state.actionSeq ?? 0 });
const quietBots = { 1: { onMyTurn: 'wait' }, 2: { onMyTurn: 'wait' } };
const testSeats = [{ name: '你' }, { name: '玩家 2' }, { name: '玩家 3' }];

function openingState(ids) {
    return engine.initializeGame(ids.map((playerId, i) => ({ playerId, name: testSeats[i].name })), {}, { rng: () => 0 });
}

function tiedLastCardState(ids) {
    const state = openingState(ids);
    state.players[0].cards = Array.from({ length: 8 }, (_, i) => i + 3);
    state.players[0].chips = 9;
    state.players[1].cards = Array.from({ length: 8 }, (_, i) => i + 11);
    state.players[1].chips = 17;
    state.players[2].cards = Array.from({ length: 7 }, (_, i) => i + 19);
    state.players[2].chips = 7;
    state.removedCards = Array.from({ length: 9 }, (_, i) => i + 27);
    state.deck = [];
    state.currentCard = 26;
    state.currentPlayerIndex = 2;
    state.message = '最后一张牌：拿走后，你与玩家 2 将以 −6 分共同获胜。';
    return state;
}

export const scenarios = [
    ...[3, 4, 5, 6, 7].map(count => ({
        id: `layout-${count}`,
        label: `A 布局 · ${count} 人`,
        description: '正式页面布局场景：完整牌与筹码，其他玩家静止。可切换玩家／观战，查看本人 dock 与玩家情报。',
        seats: Array.from({ length: count }, (_, i) => ({ name: `玩家 ${i + 1}` })),
        seed: { state: ({ ids }) => createMockupState(count, { ids }) },
        bots: Object.fromEntries(Array.from({ length: count - 1 }, (_, i) => [i + 1, { onMyTurn: 'wait' }])),
    })),
    {
        id: 'layout-7-long',
        label: 'A 布局 · 7 人长名字／等待',
        description: '公开筹码与分数，轮到玩家 1。用于窄屏、布局断点、等待状态及聊天／规则入口检查。',
        seats: Array.from({ length: 7 }, (_, i) => ({ name: `玩家 ${i + 1}` })),
        seed: { state: ({ ids }) => createMockupState(7, { ids, phase: 'waiting', publicInfo: true, longNames: true }) },
        bots: Object.fromEntries(Array.from({ length: 6 }, (_, i) => [i + 1, { onMyTurn: 'wait' }])),
    },
    {
        id: 'layout-many-runs',
        label: '桌面高度预算 · 11 组独立牌',
        description: '完整人为局面：座位 0 有 11 组独立牌，拿 14 会合并 13／15。用于检查桌面换行预算、Hub 宽度和动作期间布局稳定。',
        seats: testSeats,
        seed: { state: ({ ids }) => {
            const state = openingState(ids);
            state.settings = { hiddenTokens: false, cardScoreVisibility: CARD_SCORE_VISIBILITY.PUBLIC };
            state.players[0].cards = Array.from({ length: 11 }, (_, i) => 3 + i * 2);
            state.players[1].cards = [4, 6, 8];
            state.players[2].cards = [10, 12];
            state.currentCard = 14;
            state.currentCardChips = 0;
            state.currentPlayerIndex = 0;
            const used = new Set([14, ...state.players.flatMap(player => player.cards)]);
            const remaining = Array.from({ length: 33 }, (_, i) => i + 3).filter(card => !used.has(card));
            state.removedCards = remaining.slice(0, 9);
            state.deck = remaining.slice(9);
            state.message = '11 组独立牌 · 拿 14 合并 13／15';
            return state;
        } },
        bots: quietBots,
    },
    {
        id: 'layout-long-hand',
        label: '手机竖屏 · 23 张连续牌',
        description: '完整人为边界局面：座位 0 收集 3–25，中央为最后一张 26。用于检查本人长牌组的横向滚动、操作条与终局。',
        seats: testSeats,
        seed: { state: ({ ids }) => {
            const state = openingState(ids);
            state.settings = { hiddenTokens: false, cardScoreVisibility: CARD_SCORE_VISIBILITY.PUBLIC };
            state.players[0].cards = Array.from({ length: 23 }, (_, i) => i + 3);
            state.players[0].chips = 5;
            state.players[1].chips = 12;
            state.players[2].chips = 12;
            state.removedCards = Array.from({ length: 9 }, (_, i) => i + 27);
            state.deck = [];
            state.currentCard = 26;
            state.currentCardChips = 4;
            state.currentPlayerIndex = 0;
            state.message = '最后一张牌：你的长牌组可横向滚动查看。';
            return state;
        } },
        bots: quietBots,
    },
    {
        id: 'decision-guard',
        label: '动作保护 · 连续拿牌（live）',
        description: '固定开局为 13，下一张为 14，轮到座位 0。Live 模式双击拿牌只提交一次；翻牌完成后再点击可以拿 14。其他座位不自动操作。',
        seats: testSeats,
        seed: { state: ({ ids }) => openingState(ids) },
        bots: quietBots,
    },
    {
        id: 'no-chips',
        label: '零筹码 · 必须拿牌（live）',
        description: '人为设置的边界局面，筹码总数仍为 33。座位 0 无筹码，拒绝禁用，拿牌可用；观众无游戏操作。',
        seats: testSeats,
        seed: { state: ({ ids }) => {
            const state = openingState(ids);
            state.players[0].chips = 0;
            state.players[1].chips = 16;
            state.players[2].chips = 17;
            return state;
        } },
        bots: quietBots,
    },
    {
        id: 'bridge-runs',
        label: '连续牌桥接 · 拿 14（live）',
        description: '人为设置的边界局面，33 张牌与筹码守恒。13、15、16 目前计 28 分，拿 14 后连成一组计 13 分，筹码由 5 增至 7，总分变为 6。',
        seats: testSeats,
        seed: { state: ({ ids }) => {
            const state = openingState(ids);
            state.settings = { hiddenTokens: false, cardScoreVisibility: CARD_SCORE_VISIBILITY.PUBLIC };
            state.players[0].cards = [13, 15, 16];
            state.players[0].chips = 5;
            state.players[1].chips = 14;
            state.players[2].chips = 12;
            state.removedCards = Array.from({ length: 9 }, (_, i) => i + 27);
            state.deck = Array.from({ length: 24 }, (_, i) => i + 3).filter(card => ![13, 14, 15, 16].includes(card));
            state.currentCard = 14;
            state.currentCardChips = 2;
            state.message = '拿走 14，把 13 与 15–16 连成一组。';
            return state;
        } },
        bots: quietBots,
    },
    {
        id: 'tie-last-card',
        label: '同分 · 最后一张牌',
        description: '人为设置但牌与筹码数量完整的终局边界，座位 2 拿走最后一张 26 后，座位 0 和 1 都为 −6 分，共同获胜。View 模式切换座位 2 查看最后一次决定。',
        seats: testSeats,
        seed: { state: ({ ids }) => tiedLastCardState(ids) },
    },
    {
        id: 'tied-game-over',
        label: '同分 · 两位共同获胜',
        description: '从 tie-last-card 通过真实引擎拿走最后一张牌结算。两位赢家筹码分别 9、17，牌分分别 3、11，最终均为 −6；不按筹码或牌分决胜。支持观战视角。',
        seats: testSeats,
        seed: { state: ({ ids }) => {
            const state = tiedLastCardState(ids);
            engine.processAction(state, ids[2], { type: 'TAKE_CARD', payload: decisionPayload(state) });
            return state;
        } },
    },
    {
        id: 'fresh',
        label: '开局（replay）',
        description: '固定 seed 的全新游戏状态 — 初始手牌待定，第一张牌已翻开。',
        seats: [{ name: '你' }, { name: '玩家 2' }, { name: '玩家 3' }],
        seed: { rngSeed: 42, replay: { settings: {}, actions: [] } },
    },
    {
        id: 'mid-runs',
        label: '中局 · 连续牌组',
        description: '展示多段连续牌的分组显示 — 牌上有筹码，当前回合是你。',
        seats: [{ name: '你' }, { name: '玩家 2' }, { name: '玩家 3' }],
        seed: {
            state: ({ ids: [A, B, C] }) => ({
                phase: GAME_PHASES.PLAYING,
                settings: { hiddenTokens: true, cardScoreVisibility: CARD_SCORE_VISIBILITY.HIDDEN },
                players: [
                    { id: A, name: '你', seatIndex: 0, chips: 5, cards: [7, 8, 9, 20], score: 22 },
                    { id: B, name: '玩家 2', seatIndex: 1, chips: 8, cards: [3, 5, 6], score: 0 },
                    { id: C, name: '玩家 3', seatIndex: 2, chips: 3, cards: [25, 26, 27], score: 22 },
                ],
                deck: [12, 17, 21, 22, 30, 31, 32, 33],
                removedCards: [4, 10, 14, 16, 18, 19, 23, 29, 34],
                currentCard: 15,
                currentCardChips: 2,
                currentPlayerIndex: 0,
                startPlayerIndex: 0,
                winnerId: null,
                winnerIds: [],
                finalScores: null,
                message: '轮到 你。',
            }),
        },
    },
    {
        id: 'mid-runs-public',
        label: '中局 · 全公开',
        description: '同一局面，开启"公开"手牌分数，展示 cardScore / 筹码 / 总分全部可见的 UI。',
        seats: [{ name: '你' }, { name: '玩家 2' }, { name: '玩家 3' }],
        seed: {
            state: ({ ids: [A, B, C] }) => ({
                phase: GAME_PHASES.PLAYING,
                settings: { hiddenTokens: false, cardScoreVisibility: CARD_SCORE_VISIBILITY.PUBLIC },
                players: [
                    { id: A, name: '你', seatIndex: 0, chips: 5, cards: [7, 8, 9, 20], score: 22 },
                    { id: B, name: '玩家 2', seatIndex: 1, chips: 8, cards: [3, 5, 6], score: 0 },
                    { id: C, name: '玩家 3', seatIndex: 2, chips: 3, cards: [25, 26, 27], score: 22 },
                ],
                deck: [12, 17, 21, 22, 30, 31, 32, 33],
                removedCards: [4, 10, 14, 16, 18, 19, 23, 29, 34],
                currentCard: 15,
                currentCardChips: 2,
                currentPlayerIndex: 0,
                startPlayerIndex: 0,
                winnerId: null,
                winnerIds: [],
                finalScores: null,
                message: '轮到 你。',
            }),
        },
    },
    {
        id: 'big-pot',
        label: '中局 · 大筹码堆',
        description: '中央牌上累积大量筹码 — 桌面端 ChipPool 堆叠（faux-physics pile）的静态视觉验证。',
        seats: [{ name: '你' }, { name: '玩家 2' }, { name: '玩家 3' }],
        seed: {
            state: ({ ids: [A, B, C] }) => ({
                phase: GAME_PHASES.PLAYING,
                settings: { hiddenTokens: false, cardScoreVisibility: CARD_SCORE_VISIBILITY.PUBLIC },
                players: [
                    { id: A, name: '你', seatIndex: 0, chips: 4, cards: [7, 8, 9, 20], score: 22 },
                    { id: B, name: '玩家 2', seatIndex: 1, chips: 6, cards: [3, 5, 6], score: 0 },
                    { id: C, name: '玩家 3', seatIndex: 2, chips: 2, cards: [25, 26, 27], score: 22 },
                ],
                deck: [12, 17, 21, 22, 30, 31, 32, 33],
                removedCards: [4, 10, 14, 16, 18, 19, 23, 29, 34],
                currentCard: 15,
                currentCardChips: 12,
                currentPlayerIndex: 0,
                startPlayerIndex: 0,
                winnerId: null,
                winnerIds: [],
                finalScores: null,
                message: '轮到 你。牌上已堆满筹码。',
            }),
        },
    },
    {
        id: 'game-over',
        label: '游戏结束',
        description: '牌库耗尽，展示最终得分表和每位玩家的连续牌组。',
        seats: [{ name: '你' }, { name: '玩家 2' }, { name: '玩家 3' }],
        seed: {
            state: ({ ids: [A, B, C] }) => {
                const players = [
                    { id: A, name: '你', seatIndex: 0, chips: 3, cards: [11, 12, 13, 14, 21], score: 29 },
                    { id: B, name: '玩家 2', seatIndex: 1, chips: 5, cards: [3, 5, 6, 7, 22, 23], score: 25 },
                    { id: C, name: '玩家 3', seatIndex: 2, chips: 7, cards: [9, 10, 17, 18, 19], score: 19 },
                ];
                const finalScores = buildFinalScores(players);
                const winnerIds = getWinnerIds(finalScores);
                return {
                    phase: GAME_PHASES.GAME_OVER,
                    settings: { hiddenTokens: true, cardScoreVisibility: CARD_SCORE_VISIBILITY.HIDDEN },
                    players,
                    deck: [],
                    removedCards: [4, 8, 15, 16, 20, 24, 25, 26, 34],
                    currentCard: null,
                    currentCardChips: 0,
                    currentPlayerIndex: 2,
                    startPlayerIndex: 0,
                    winnerId: winnerIds[0] ?? null,
                    winnerIds,
                    finalScores,
                    message: `游戏结束，获胜者：${finalScores.find(r => winnerIds.includes(r.playerId))?.name ?? ''}。`,
                };
            },
        },
    },
    {
        id: 'replay-motion',
        label: '动画 · 出牌流程（replay）',
        description: '合法出牌序列：拒绝 → 拿牌 → 翻新牌。用于 animate 模式逐帧验证筹码飞入 / 拿牌飞出 / 翻牌动画。',
        seats: [{ name: '你' }, { name: '玩家 2' }, { name: '玩家 3' }],
        seed: {
            rngSeed: 7,
            replay: {
                settings: { 'no-thanks': { hiddenTokens: false, cardScoreVisibility: CARD_SCORE_VISIBILITY.PUBLIC } },
                actions: [
                    { seat: 2, type: 'PASS_CARD' },
                    { seat: 0, type: 'PASS_CARD' },
                    { seat: 1, type: 'TAKE_CARD' },
                    { seat: 1, type: 'PASS_CARD' },
                    { seat: 2, type: 'TAKE_CARD' },
                    { seat: 2, type: 'TAKE_CARD' },
                    { seat: 2, type: 'PASS_CARD' },
                    { seat: 0, type: 'TAKE_CARD' },
                ].map(action => ({ ...action, payload: decisionPayload })),
            },
        },
    },
];
