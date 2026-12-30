// No Thanks! dev scenarios — discovered by platform/web/src/lib/dev/devRegistry.js.
// seed.replay: legally reachable states (engine replays from initial).
// seed.state:  contrived boards for specific UI states; still redacted through
//              getStateForPlayer, so use the raw engine state format.
import { CARD_SCORE_VISIBILITY, GAME_PHASES } from '../shared/constants.js';
import engine from '../backend/engine.js';
import { createMockupState } from './LayoutMockupState.js';

export const presets = { turn: { wait: () => null } };

const decisionPayload = state => ({ roundId: state.roundId ?? null, actionSeq: state.actionSeq ?? 0 });
const quietBots = Object.fromEntries(Array.from({ length: 6 }, (_, i) => [i + 1, { onMyTurn: 'wait' }]));
const testSeats = Array.from({ length: 7 }, (_, i) => ({ name: i === 0 ? '你' : `玩家 ${i + 1}` }));
const variablePlayers = { min: 3, max: 7, default: 3 };
const fixed = reason => ({ min: 3, max: 3, reason });

function openingState(ids) {
    return engine.initializeGame(ids.map((playerId, i) => ({ playerId, name: testSeats[i].name })), {}, { rng: () => 0 });
}

function balanceExtraChips(state, supply) {
    const extra = state.players.slice(3);
    const remaining = supply - state.currentCardChips - state.players.slice(0, 3).reduce((sum, player) => sum + player.chips, 0);
    extra.forEach((player, i) => { player.chips = Math.floor(remaining / extra.length) + (i < remaining % extra.length ? 1 : 0); });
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
        label: { en: `Layout A · ${count} players`, 'zh-CN': `A 布局 · ${count} 人`, 'zh-TW': `A 版面 · ${count} 人` },
        description: {
            en: 'Production page layout: full cards and chips, other players idle. Switch player or spectator to check your dock and Player Intel.',
            'zh-CN': '正式页面布局场景：完整牌与筹码，其他玩家静止。可切换玩家／观战，查看自己的操作区与玩家情报。',
            'zh-TW': '正式頁面版面場景：完整牌與籌碼，其他玩家靜止。可切換玩家／觀戰，查看自己的操作區與玩家情報。',
        },
        stage: 'mid',
        topics: ['layout'],
        seats: Array.from({ length: count }, (_, i) => ({ name: `玩家 ${i + 1}` })),
        playerCount: { min: count, max: count, reason: '固定人数布局回归预设。' },
        seed: { state: ({ ids }) => createMockupState(count, { ids }) },
        bots: Object.fromEntries(Array.from({ length: count - 1 }, (_, i) => [i + 1, { onMyTurn: 'wait' }])),
    })),
    {
        id: 'layout-7-long',
        label: { en: 'Layout A · 7 players, long names / waiting', 'zh-CN': 'A 布局 · 7 人长名字／等待', 'zh-TW': 'A 版面 · 7 人長名字／等待' },
        description: {
        en: 'Public chips and scores; seat 1 to act, seat 0 waiting. For narrow screens, layout breakpoints, the waiting state and chat / rules entry points.',
        'zh-CN': '公开筹码与分数，轮到座位 1，座位 0 等待。用于窄屏、布局断点、等待状态及聊天 / 规则入口检查。',
        'zh-TW': '公開籌碼與分數，輪到座位 1，座位 0 等待。用於窄螢幕、版面斷點、等待狀態及聊天 / 規則入口檢查。',
    },
        stage: 'mid',
        topics: ['layout'],
        seats: Array.from({ length: 7 }, (_, i) => ({ name: `玩家 ${i + 1}` })),
        playerCount: { min: 7, max: 7, reason: '七人长名字布局回归预设。' },
        seed: { state: ({ ids }) => createMockupState(7, { ids, phase: 'waiting', publicInfo: true, longNames: true }) },
        bots: Object.fromEntries(Array.from({ length: 6 }, (_, i) => [i + 1, { onMyTurn: 'wait' }])),
    },
    {
        id: 'layout-many-runs',
        label: { en: 'Desktop height budget · 11 separate runs', 'zh-CN': '桌面高度预算 · 11 组独立牌', 'zh-TW': '桌面高度預算 · 11 組獨立牌' },
        description: {
        en: 'Full artificial position: seat 0 holds 11 separate runs; taking 14 merges 13 / 15. Checks desktop wrap budget, Hub width and layout stability during actions.',
        'zh-CN': '完整人为局面：座位 0 有 11 组独立牌，拿 14 会合并 13／15。用于检查桌面换行预算、Hub 宽度和动作期间布局稳定。',
        'zh-TW': '完整人為局面：座位 0 有 11 組獨立牌，拿 14 會合併 13／15。用於檢查桌面換行預算、Hub 寬度和動作期間版面穩定。',
    },
        stage: 'mid',
        topics: ['layout'],
        seats: testSeats,
        playerCount: variablePlayers,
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
        label: { en: 'Phone portrait · 23 consecutive cards', 'zh-CN': '手机竖屏 · 23 张连续牌', 'zh-TW': '手機直向 · 23 張連續牌' },
        description: {
        en: 'Full artificial edge position: seat 0 holds 3–25 and the last card, 26, is in the centre. Checks horizontal scrolling of your long hand, the action bar and the ending.',
        'zh-CN': '完整人为边界局面：座位 0 收集 3–25，中央为最后一张 26。用于检查本人长牌组的横向滚动、操作条与终局。',
        'zh-TW': '完整人為邊界局面：座位 0 收集 3–25，中央為最後一張 26。用於檢查本人長牌組的橫向捲動、操作列與終局。',
    },
        stage: 'end',
        topics: ['layout'],
        seats: testSeats,
        playerCount: variablePlayers,
        seed: { state: ({ ids }) => {
            const state = openingState(ids);
            const supply = state.players.reduce((sum, player) => sum + player.chips, 0);
            state.settings = { hiddenTokens: false, cardScoreVisibility: CARD_SCORE_VISIBILITY.PUBLIC };
            state.players[0].cards = Array.from({ length: 23 }, (_, i) => i + 3);
            state.players[0].chips = 5;
            state.players[1].chips = 12;
            state.players[2].chips = 12;
            state.removedCards = Array.from({ length: 9 }, (_, i) => i + 27);
            state.deck = [];
            state.currentCard = 26;
            state.currentCardChips = 4;
            balanceExtraChips(state, supply);
            state.currentPlayerIndex = 0;
            state.message = '最后一张牌：你的长牌组可横向滚动查看。';
            return state;
        } },
        bots: quietBots,
    },
    {
        id: 'decision-guard',
        label: { en: 'Action guard · repeated take (live)', 'zh-CN': '动作保护 · 连续拿牌（实战）', 'zh-TW': '動作保護 · 連續拿牌（實戰）' },
        description: {
        en: 'Fixed opening: 13 is showing, 14 is next, seat 0 to act. In Live mode a double-click on take submits once; after the flip completes, clicking again takes 14. Other seats do not act automatically.',
        'zh-CN': '固定开局为 13，下一张为 14，轮到座位 0。实战模式双击拿牌只提交一次；翻牌完成后再点击可以拿 14。其他座位不自动操作。',
        'zh-TW': '固定開局為 13，下一張為 14，輪到座位 0。實戰模式雙擊拿牌只提交一次；翻牌完成後再點擊可以拿 14。其他座位不自動操作。',
    },
        stage: 'opening',
        topics: ['rules'],
        seats: testSeats,
        playerCount: variablePlayers,
        seed: { state: ({ ids }) => openingState(ids) },
        bots: quietBots,
    },
    {
        id: 'no-chips',
        label: { en: 'Zero chips · must take (live)', 'zh-CN': '零筹码 · 必须拿牌（实战）', 'zh-TW': '零籌碼 · 必須拿牌（實戰）' },
        description: {
        en: 'Artificial edge position; total chips conserved for the player count. Seat 0 has no chips: pass is disabled, take is available; spectators have no game actions.',
        'zh-CN': '人为设置的边界局面，筹码总数按人数守恒。座位 0 无筹码，拒绝禁用，拿牌可用；观众无游戏操作。',
        'zh-TW': '人為設定的邊界局面，籌碼總數依人數守恆。座位 0 無籌碼，拒絕停用，拿牌可用；觀眾無遊戲操作。',
    },
        stage: 'mid',
        topics: ['rules'],
        seats: testSeats,
        playerCount: variablePlayers,
        seed: { state: ({ ids }) => {
            const state = openingState(ids);
            const supply = state.players.reduce((sum, player) => sum + player.chips, 0);
            state.players[0].chips = 0;
            state.players[1].chips = 16;
            state.players[2].chips = 17;
            balanceExtraChips(state, supply);
            return state;
        } },
        bots: quietBots,
    },
    {
        id: 'bridge-runs',
        label: { en: 'Run bridging · take 14 (live)', 'zh-CN': '连续牌桥接 · 拿 14（实战）', 'zh-TW': '連續牌橋接 · 拿 14（實戰）' },
        description: {
        en: 'Artificial edge position; all 33 cards and chips conserved. 13, 15, 16 currently score 28; taking 14 joins them into one run worth 13, chips go from 5 to 7, total score becomes 6.',
        'zh-CN': '人为设置的边界局面，33 张牌与筹码守恒。13、15、16 目前计 28 分，拿 14 后连成一组计 13 分，筹码由 5 增至 7，总分变为 6。',
        'zh-TW': '人為設定的邊界局面，33 張牌與籌碼守恆。13、15、16 目前計 28 分，拿 14 後連成一組計 13 分，籌碼由 5 增至 7，總分變為 6。',
    },
        stage: 'mid',
        topics: ['rules'],
        seats: testSeats,
        playerCount: variablePlayers,
        seed: { state: ({ ids }) => {
            const state = openingState(ids);
            const supply = state.players.reduce((sum, player) => sum + player.chips, 0);
            state.settings = { hiddenTokens: false, cardScoreVisibility: CARD_SCORE_VISIBILITY.PUBLIC };
            state.players[0].cards = [13, 15, 16];
            state.players[0].chips = 5;
            state.players[1].chips = 14;
            state.players[2].chips = 12;
            state.removedCards = Array.from({ length: 9 }, (_, i) => i + 27);
            state.deck = Array.from({ length: 24 }, (_, i) => i + 3).filter(card => ![13, 14, 15, 16].includes(card));
            state.currentCard = 14;
            state.currentCardChips = 2;
            balanceExtraChips(state, supply);
            state.message = '拿走 14，把 13 与 15–16 连成一组。';
            return state;
        } },
        bots: quietBots,
    },
    {
        id: 'tie-last-card',
        label: { en: 'Tie · last card', 'zh-CN': '同分 · 最后一张牌', 'zh-TW': '同分 · 最後一張牌' },
        description: {
        en: 'Artificial endgame edge with complete cards and chips: after seat 2 takes the last card, 26, seats 0 and 1 both score −6 and win together. In View mode switch to seat 2 to see the final decision.',
        'zh-CN': '人为设置但牌与筹码数量完整的终局边界，座位 2 拿走最后一张 26 后，座位 0 和 1 都为 −6 分，共同获胜。查看模式切换座位 2 查看最后一次决定。',
        'zh-TW': '人為設定但牌與籌碼數量完整的終局邊界，座位 2 拿走最後一張 26 後，座位 0 和 1 都為 −6 分，共同獲勝。檢視模式切換座位 2 查看最後一次決定。',
    },
        stage: 'end',
        topics: ['rules'],
        seats: testSeats.slice(0, 3),
        playerCount: fixed('精确三人同分结算预设。'),
        seed: { state: ({ ids }) => tiedLastCardState(ids) },
    },
    {
        id: 'tied-game-over',
        label: { en: 'Tie · two co-winners', 'zh-CN': '同分 · 两位共同获胜', 'zh-TW': '同分 · 兩位共同獲勝' },
        description: {
        en: 'Settled by taking the last card in tie-last-card through the real engine. The two winners have 9 and 17 chips and 3 and 11 card points, both ending at −6; no tiebreak by chips or card points. Spectator view supported.',
        'zh-CN': '从 tie-last-card 通过真实引擎拿走最后一张牌结算。两位赢家筹码分别 9、17，牌分分别 3、11，最终均为 −6；不按筹码或牌分决胜。支持观战视角。',
        'zh-TW': '從 tie-last-card 透過真實引擎拿走最後一張牌結算。兩位贏家籌碼分別 9、17，牌分分別 3、11，最終均為 −6；不依籌碼或牌分決勝。支援觀戰視角。',
    },
        stage: 'end',
        topics: ['rules'],
        seats: testSeats.slice(0, 3),
        playerCount: fixed('精确三人同分结算预设。'),
        seed: { state: ({ ids }) => {
            const state = tiedLastCardState(ids);
            engine.processAction(state, ids[2], { type: 'TAKE_CARD', payload: decisionPayload(state) });
            return state;
        } },
    },
    {
        id: 'fresh',
        seedable: true,
        label: { en: 'Opening (replay)', 'zh-CN': '开局（replay）', 'zh-TW': '開局（replay）' },
        description: {
        en: 'A new game from a fixed seed: nobody has taken a card and the first card is face up.',
        'zh-CN': '用固定随机种子开始的新一局：还没有人拿牌，第一张牌已翻开。',
        'zh-TW': '用固定隨機種子開始的新一局：還沒有人拿牌，第一張牌已翻開。',
    },
        stage: 'opening',
        topics: ['layout'],
        seats: testSeats,
        playerCount: variablePlayers,
        seed: { rngSeed: 42, replay: { settings: {}, actions: [] } },
    },
    {
        id: 'mid-runs',
        label: { en: 'Midgame · consecutive runs', 'zh-CN': '中局 · 连续牌组', 'zh-TW': '中局 · 連續牌組' },
        description: {
        en: 'Synthetic showcase; card and chip totals are incomplete. Shows grouping of several consecutive runs, with chips on the card and your turn.',
        'zh-CN': '合成展示场景，牌与筹码总量不完整。展示多段连续牌的分组显示 — 牌上有筹码，当前回合是你。',
        'zh-TW': '合成展示場景，牌與籌碼總量不完整。展示多段連續牌的分組顯示 — 牌上有籌碼，目前回合是你。',
    },
        stage: 'mid',
        topics: ['layout'],
        seats: testSeats,
        playerCount: variablePlayers,
        seed: {
            state: ({ ids }) => ({
                phase: GAME_PHASES.PLAYING,
                settings: { hiddenTokens: true, cardScoreVisibility: CARD_SCORE_VISIBILITY.HIDDEN },
                players: [
                    { id: ids[0], name: '你', seatIndex: 0, chips: 5, cards: [7, 8, 9, 20], score: 22 },
                    { id: ids[1], name: '玩家 2', seatIndex: 1, chips: 8, cards: [3, 5, 6], score: 0 },
                    { id: ids[2], name: '玩家 3', seatIndex: 2, chips: 3, cards: [25, 26, 27], score: 22 },
                    ...openingState(ids).players.slice(3),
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
            }),
        },
    },
    {
        id: 'mid-runs-public',
        label: { en: 'Midgame · all public', 'zh-CN': '中局 · 全公开', 'zh-TW': '中局 · 全公開' },
        description: {
        en: 'Synthetic showcase; card and chip totals are incomplete. Same position with public card scores, so card scores, chips and total scores are all visible.',
        'zh-CN': '合成展示场景，牌与筹码总量不完整。同一局面开启公开手牌分数，牌分、筹码和总分全部可见。',
        'zh-TW': '合成展示場景，牌與籌碼總量不完整。同一局面開啟公開手牌分數，牌分、籌碼和總分全部可見。',
    },
        stage: 'mid',
        topics: ['layout'],
        seats: testSeats,
        playerCount: variablePlayers,
        seed: {
            state: ({ ids }) => ({
                phase: GAME_PHASES.PLAYING,
                settings: { hiddenTokens: false, cardScoreVisibility: CARD_SCORE_VISIBILITY.PUBLIC },
                players: [
                    { id: ids[0], name: '你', seatIndex: 0, chips: 5, cards: [7, 8, 9, 20], score: 22 },
                    { id: ids[1], name: '玩家 2', seatIndex: 1, chips: 8, cards: [3, 5, 6], score: 0 },
                    { id: ids[2], name: '玩家 3', seatIndex: 2, chips: 3, cards: [25, 26, 27], score: 22 },
                    ...openingState(ids).players.slice(3),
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
            }),
        },
    },
    {
        id: 'big-pot',
        label: { en: 'Midgame · big chip pile', 'zh-CN': '中局 · 大筹码堆', 'zh-TW': '中局 · 大籌碼堆' },
        description: {
        en: 'Synthetic showcase; card and chip totals are incomplete. Many chips pile up on the centre card, for static visual checks of how the chip pile stacks on desktop.',
        'zh-CN': '合成展示场景，牌与筹码总量不完整。中央牌上累积大量筹码，用于检查桌面端筹码的堆叠效果。',
        'zh-TW': '合成展示場景，牌與籌碼總量不完整。中央牌上累積大量籌碼，用於檢查桌面端籌碼的堆疊效果。',
    },
        stage: 'mid',
        topics: ['layout'],
        seats: testSeats,
        playerCount: variablePlayers,
        seed: {
            state: ({ ids }) => ({
                phase: GAME_PHASES.PLAYING,
                settings: { hiddenTokens: false, cardScoreVisibility: CARD_SCORE_VISIBILITY.PUBLIC },
                players: [
                    { id: ids[0], name: '你', seatIndex: 0, chips: 4, cards: [7, 8, 9, 20], score: 22 },
                    { id: ids[1], name: '玩家 2', seatIndex: 1, chips: 6, cards: [3, 5, 6], score: 0 },
                    { id: ids[2], name: '玩家 3', seatIndex: 2, chips: 2, cards: [25, 26, 27], score: 22 },
                    ...openingState(ids).players.slice(3),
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
            }),
        },
    },
    {
        id: 'game-over',
        label: { en: 'Game over', 'zh-CN': '游戏结束', 'zh-TW': '遊戲結束' },
        description: {
        en: 'Synthetic showcase; card and chip totals are incomplete. Deck exhausted; shows the final score table and each player\'s runs.',
        'zh-CN': '合成展示场景，牌与筹码总量不完整。牌库耗尽，展示最终得分表和每位玩家的连续牌组。',
        'zh-TW': '合成展示場景，牌與籌碼總量不完整。牌庫耗盡，展示最終得分表和每位玩家的連續牌組。',
    },
        stage: 'end',
        topics: ['layout'],
        seats: testSeats,
        playerCount: variablePlayers,
        seed: {
            state: ({ ids }) => {
                const players = [
                    { id: ids[0], name: '你', seatIndex: 0, chips: 3, cards: [11, 12, 13, 14, 21], score: 29 },
                    { id: ids[1], name: '玩家 2', seatIndex: 1, chips: 5, cards: [3, 5, 6, 7, 22, 23], score: 25 },
                    { id: ids[2], name: '玩家 3', seatIndex: 2, chips: 7, cards: [9, 10, 17, 18, 19], score: 19 },
                    ...openingState(ids).players.slice(3).map((player, i) => ({ ...player, chips: 0, cards: [27 + i], score: 27 + i })),
                ];
                const state = {
                    settings: { hiddenTokens: true, cardScoreVisibility: CARD_SCORE_VISIBILITY.HIDDEN },
                    players,
                    deck: [],
                    removedCards: [4, 8, 15, 16, 20, 24, 25, 26, 34],
                    currentPlayerIndex: 2,
                    startPlayerIndex: 0,
                };
                engine.finishGame(state);
                return state;
            },
        },
    },
    {
        id: 'replay-motion',
        seedable: true,
        label: { en: 'Animation · card flow (replay)', 'zh-CN': '动画 · 出牌流程（replay）', 'zh-TW': '動畫 · 出牌流程（replay）' },
        description: {
        en: 'Legal sequence: pass, take, flip a new card. For frame-by-frame checks in animate mode of chips flying in, card taken out and the flip animation.',
        'zh-CN': '合法出牌序列：拒绝 → 拿牌 → 翻新牌。用逐帧模式检查筹码飞入、拿牌飞出和翻牌动画。',
        'zh-TW': '合法出牌序列：拒絕 → 拿牌 → 翻新牌。用逐格模式檢查籌碼飛入、拿牌飛出和翻牌動畫。',
    },
        stage: 'mid',
        topics: ['motion'],
        seats: testSeats,
        playerCount: variablePlayers,
        seed: {
            rngSeed: 7,
            replay: {
                settings: { 'no-thanks': { hiddenTokens: false, cardScoreVisibility: CARD_SCORE_VISIBILITY.PUBLIC } },
                prepare: state => { state.currentPlayerIndex = 2; state.startPlayerIndex = 2; },
                actions: ({ ids }) => [
                    ...Array.from({ length: ids.length - 1 }, (_, i) => ({ seat: (i + 2) % ids.length, type: 'PASS_CARD' })),
                    { seat: 1, type: 'TAKE_CARD' },
                    { seat: 1, type: 'PASS_CARD' },
                    { seat: 2, type: 'TAKE_CARD' },
                    { seat: 2, type: 'TAKE_CARD' },
                    ...Array.from({ length: ids.length - 2 }, (_, i) => ({ seat: i + 2, type: 'PASS_CARD' })),
                    { seat: 0, type: 'TAKE_CARD' },
                ].map(action => ({ ...action, payload: decisionPayload })),
            },
        },
    },
];
