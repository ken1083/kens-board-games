// Battle Line · unified dev scenarios (replaces previewState.js).
// Discovered by platform/web/src/lib/dev/devRegistry.js. Reachable situations
// use `seed.replay` (valid-by-construction); contrived/terminal boards use a
// literal `seed.state` factory. Battle Line has no bots, so no `bots` field →
// the panel offers View + Animate only (no live mode).
import { ACTION_TYPES, FLAG_STATUS, FLAG_ENVIRONMENT, TACTICS_CARDS } from '../shared/constants.js';
import { getAllCards } from '../shared/validators.js';

const troop = (suit, value) => ({ id: `${suit}-${value}`, suit, value });

// Seed 25 starts with seat 0 and Scout on top of the tactics deck.
const scoutDrawActions = [
    { seat: 0, type: ACTION_TYPES.PLAY_CARD, payload: { cardIndex: 0, flagIndex: 0 } },
    { seat: 0, type: ACTION_TYPES.DRAW_CARD, payload: { deckType: 'TACTICS' } },
    { seat: 0, type: ACTION_TYPES.END_TURN },
    { seat: 1, type: ACTION_TYPES.PLAY_CARD, payload: { cardIndex: 0, flagIndex: 0 } },
    { seat: 1, type: ACTION_TYPES.DRAW_CARD, payload: { deckType: 'TROOP' } },
    { seat: 1, type: ACTION_TYPES.END_TURN },
    { seat: 0, type: ACTION_TYPES.PLAY_GUILE, payload: { cardIndex: 6 } },
    { seat: 0, type: ACTION_TYPES.RESOLVE_GUILE, payload: { drawSet: { troop: 2, tactics: 1 } } },
];

export const presets = {};

export const scenarios = [
    {
        id: 'redeploy-long-status',
        label: '重新部署 · 长状态文案',
        description: '复用密集布局，停在重新部署 Orange 9 的目标选择阶段；检查常驻长提示换行及左右侧栏。静态布局场景，非完整回放。',
        seats: [{ name: '红方 You' }, { name: '蓝方 Opp' }],
        seed: {
            state: (context) => {
                const state = scenarios.find(scenario => scenario.id === 'dense-battlefield').seed.state(context);
                const playerId = context.ids[0];
                state.subPhase = 'RESOLVING_GUILE';
                state.guileAction = {
                    type: 'REDEPLOY', step: 'SELECT_DESTINATION',
                    source: { flagIndex: 3, cardIndex: 0, card: state.flags[3].cards[playerId][0] },
                };
                return state;
            },
        },
    },
    {
        id: 'dense-battlefield',
        label: '综合布局 · Mud / Fog / 满阵型 / 弃牌',
        description: '布局压力测试（静态构造，非完整对局回放）：战场 7 Mud 双方 4 张、Fog、双方已申领旗帜、单方/双方 3 张、18 张弃牌触发独立滚动。',
        seats: [{ name: '红方 You' }, { name: '蓝方 Opp' }],
        seed: {
            state: ({ ids: [A, B] }) => {
                const troopDeck = getAllCards();
                const take = (suit, values) => values.map(value => {
                    const index = troopDeck.findIndex(card => card.suit === suit && card.value === value);
                    return troopDeck.splice(index, 1)[0];
                });
                const lane = (a, b, environment = FLAG_ENVIRONMENT.NONE) => ({
                    status: FLAG_STATUS.UNCLAIMED, environment, claimedBy: null,
                    completedOrder: [
                        ...(a.length === (environment === FLAG_ENVIRONMENT.MUD ? 4 : 3) ? [A] : []),
                        ...(b.length === (environment === FLAG_ENVIRONMENT.MUD ? 4 : 3) ? [B] : []),
                    ],
                    cards: { [A]: a, [B]: b },
                });
                const flags = [
                    lane(take('Black', [10, 9, 8, 7]), take('Green', [10, 9, 8, 7]), FLAG_ENVIRONMENT.MUD),
                    lane(take('Orange', [10, 6, 2]), take('Pink', [9, 5, 1]), FLAG_ENVIRONMENT.FOG),
                    lane(take('Purple', [10, 9, 8]), take('Teal', [10, 9, 8])),
                    lane(take('Orange', [9, 8, 7]), take('Black', [6])),
                    lane(take('Pink', [8]), take('Green', [6, 5, 4])),
                    lane(take('Purple', [7, 6]), take('Teal', [7, 6])),
                    lane(take('Orange', [5]), []),
                    lane([], take('Pink', [7, 6])),
                    lane([], []),
                ];
                [flags[0], flags[6]] = [flags[6], flags[0]];
                flags[1].status = FLAG_STATUS.P1_CLAIMED;
                flags[1].claimedBy = A;
                flags[2].status = FLAG_STATUS.P2_CLAIMED;
                flags[2].claimedBy = B;
                // Equal straight flushes: seat B completed this lane first.
                flags[2].completedOrder = [B, A];
                const discardPile = [...take('Black', [5]), TACTICS_CARDS.MUD, TACTICS_CARDS.FOG, TACTICS_CARDS.SCOUT,
                    TACTICS_CARDS.DESERTER, TACTICS_CARDS.REDEPLOY];
                const handA = [...take('Purple', [5, 4, 3, 2, 1]), TACTICS_CARDS.ALEXANDER, TACTICS_CARDS.TRAITOR];
                const handB = [...take('Teal', [5, 4, 3, 2, 1]), TACTICS_CARDS.DARIUS, TACTICS_CARDS.SHIELD_BEARERS];
                discardPile.push(...troopDeck.splice(0, 12));
                return {
                    mode: 'TACTICS', phase: 'PLAYING', subPhase: 'PLAYING', turn: A, winner: null,
                    flags, troopDeck, tacticsDeck: [TACTICS_CARDS.COMPANION_CAVALRY], discardPile,
                    players: {
                        [A]: { id: A, name: '红方 You', color: '#dc2626', hand: handA, claimedCount: 1, claimChances: 3, tacticsPlayed: 3, usedLeader: false },
                        [B]: { id: B, name: '蓝方 Opp', color: '#2563eb', hand: handB, claimedCount: 1, claimChances: 2, tacticsPlayed: 2, usedLeader: false },
                    },
                    message: '布局压力测试：战场 7 为 Mud 双方四张，战场 2（Fog）红方已申领，战场 3 蓝方已申领，弃牌堆共 18 张。',
                };
            },
        },
    },
    {
        id: 'scout-nine-cards',
        label: 'Scout · 9 张手牌 · 放回第 1 张',
        description: '真实回放：打出 Scout 并抽取 3 张，9 张手牌等待选择第 1 张放回。',
        seats: [{ name: '红方 You' }, { name: '蓝方 Opp' }],
        seed: { rngSeed: 25, replay: { settings: { mode: 'TACTICS' }, actions: scoutDrawActions } },
    },
    {
        id: 'scout-eight-cards',
        label: 'Scout · 8 张手牌 · 放回第 2 张',
        description: '真实回放：已放回第 1 张，8 张手牌等待选择第 2 张放回。',
        seats: [{ name: '红方 You' }, { name: '蓝方 Opp' }],
        seed: {
            rngSeed: 25,
            replay: {
                settings: { mode: 'TACTICS' },
                actions: [...scoutDrawActions, { seat: 0, type: ACTION_TYPES.RESOLVE_GUILE, payload: { handIndex: 0 } }],
            },
        },
    },
    {
        id: 'fresh-tactics',
        label: '开局 · TACTICS',
        description: '全新发牌的 TACTICS 开局（replay，固定 seed）— 7 张手牌、空旗、牌库满。',
        seats: [{ name: '红方 You' }, { name: '蓝方 Opp' }],
        seed: { rngSeed: 42, replay: { settings: { mode: 'TACTICS' }, actions: [] } },
    },
    {
        id: 'endgame-winner',
        label: 'Endgame · 红方 wins',
        description: '游戏结束、winner banner（literal state）— 红方占据 3 面相邻旗。',
        seats: [{ name: '红方 (P1, 赢)' }, { name: '蓝方 (P2, 输)' }],
        seed: {
            state: ({ ids: [A, B] }) => ({
                mode: 'CLASSIC', phase: 'FINISHED', subPhase: 'PLAYING', turn: A, winner: A,
                troopDeck: new Array(20).fill({ id: 'back', suit: '?', value: 0 }),
                tacticsDeck: [],
                discardPile: [troop('Black', 1), troop('Green', 2)],
                flags: [
                    { status: FLAG_STATUS.P1_CLAIMED, environment: FLAG_ENVIRONMENT.NONE, claimedBy: A, completedOrder: [A], cards: { [A]: [troop('Black', 9), troop('Black', 8), troop('Black', 7)], [B]: [troop('Pink', 1)] } },
                    { status: FLAG_STATUS.P1_CLAIMED, environment: FLAG_ENVIRONMENT.NONE, claimedBy: A, completedOrder: [A], cards: { [A]: [troop('Green', 6), troop('Green', 5), troop('Green', 4)], [B]: [troop('Orange', 2)] } },
                    { status: FLAG_STATUS.P1_CLAIMED, environment: FLAG_ENVIRONMENT.NONE, claimedBy: A, completedOrder: [A], cards: { [A]: [troop('Orange', 10), troop('Pink', 10), troop('Teal', 10)], [B]: [troop('Black', 3)] } },
                    ...Array.from({ length: 6 }, () => ({ status: FLAG_STATUS.UNCLAIMED, environment: FLAG_ENVIRONMENT.NONE, claimedBy: null, completedOrder: [], cards: { [A]: [], [B]: [] } })),
                ],
                players: {
                    [A]: { id: A, name: '红方 You', color: '#dc2626', hand: [troop('Purple', 4)], claimedCount: 3, claimChances: 3, tacticsPlayed: 0, usedLeader: false },
                    [B]: { id: B, name: '蓝方 Opp', color: '#2563eb', hand: [], claimedCount: 0, claimChances: 3, tacticsPlayed: 0, usedLeader: false },
                },
                message: '红方 You 赢得了战争！',
            }),
        },
    },
    {
        id: 'scout-two-cards-left',
        label: 'Scout · 仅剩 2 张',
        description: 'Scout 抽牌阶段仅剩 1 张部队牌与 1 张技能牌，用于验证确认按钮的启用状态与视觉样式一致。',
        seats: [{ name: '红方 You' }, { name: '蓝方 Opp' }],
        seed: {
            state: ({ ids: [A, B] }) => ({
                mode: 'TACTICS', phase: 'PLAYING', subPhase: 'RESOLVING_GUILE', turn: A, winner: null,
                troopDeck: [troop('Black', 1)],
                tacticsDeck: [TACTICS_CARDS.REDEPLOY],
                discardPile: [TACTICS_CARDS.SCOUT],
                guileAction: { type: 'SCOUT', step: 'DRAWING' },
                flags: Array.from({ length: 9 }, () => ({
                    status: FLAG_STATUS.UNCLAIMED,
                    environment: FLAG_ENVIRONMENT.NONE,
                    claimedBy: null,
                    completedOrder: [],
                    cards: { [A]: [], [B]: [] },
                })),
                players: {
                    [A]: { id: A, name: '红方 You', color: '#dc2626', hand: [troop('Purple', 4)], claimedCount: 0, claimChances: 3, tacticsPlayed: 1, usedLeader: false },
                    [B]: { id: B, name: '蓝方 Opp', color: '#2563eb', hand: [troop('Teal', 6)], claimedCount: 0, claimChances: 3, tacticsPlayed: 1, usedLeader: false },
                },
                message: '请选择剩余的 2 张牌完成侦察抽牌。',
            }),
        },
    },
];
