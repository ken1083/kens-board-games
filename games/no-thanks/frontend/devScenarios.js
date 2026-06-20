// No Thanks! dev scenarios — discovered by platform/web/src/lib/dev/devRegistry.js.
// seed.replay: legally reachable states (engine replays from initial).
// seed.state:  contrived boards for specific UI states; still redacted through
//              getStateForPlayer, so use the raw engine state format.
import { buildFinalScores, getWinnerIds } from '../backend/scoring.js';
import { CARD_SCORE_VISIBILITY, GAME_PHASES } from '../shared/constants.js';

export const presets = {};

export const scenarios = [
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
                ],
            },
        },
    },
];
