// Battle Line · unified dev scenarios (replaces previewState.js).
// Discovered by platform/web/src/lib/dev/devRegistry.js. Reachable situations
// use `seed.replay` (valid-by-construction); contrived/terminal boards use a
// literal `seed.state` factory. Battle Line has no bots, so no `bots` field →
// the panel offers View + Animate only (no live mode).
import { FLAG_STATUS, FLAG_ENVIRONMENT } from '../shared/constants.js';

const troop = (suit, value) => ({ id: `${suit}-${value}`, suit, value });

export const presets = {};

export const scenarios = [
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
];
