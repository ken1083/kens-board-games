/**
 * Battle Line — UI Preview scenarios
 *
 * Auto-discovered by `platform/web/src/lib/previewRegistry.js`.
 * Each scenario describes a snapshot of mid-game state; the platform binds the
 * viewer's real playerId to whichever abstract seat (A or B) the perspective
 * toggle has selected. The "other" seat gets a placeholder ID.
 */

import { FLAG_STATUS, FLAG_ENVIRONMENT, TACTICS_TYPES } from '@games/battle-line/shared/constants';

const troop = (suit, value) => ({ id: `${suit}-${value}`, suit, value });
const tactics = (id, type, name, roman) => ({ id, type, name, roman });

/**
 * @param {{ A: string, B: string }} playerIds
 *   A → "red side" (P1) — claimed Flag 1
 *   B → "blue side" (P2) — claimed Flag 2
 *   The viewer is always one of these; useIdentity() resolves correctly.
 */
export function getPreviewScenarios({ A, B }) {
    return [
        midGameTactics({ A, B }),
        scoutEdgeCase({ A, B }),
        endGameWinnerBanner({ A, B }),
    ];
}

// ─── Scenario 1: typical mid-game with all flag variations ───────────────────
function midGameTactics({ A, B }) {
    return {
        id: 'mid-tactics',
        label: '中局 · TACTICS',
        description: '7 手牌、2 旗占领、MUD + FOG 环境、不同长度的部署、4 弃牌',
        seats: { A: '红方 (P1)', B: '蓝方 (P2)' },
        gameState: {
            mode: 'TACTICS',
            phase: 'PLAYING',
            subPhase: 'PLAYING',
            turn: A,
            troopDeck: new Array(35).fill({ id: 'back', suit: '?', value: 0 }),
            tacticsDeck: new Array(6).fill({ id: 'back', type: TACTICS_TYPES.GUILE, name: '?', roman: '?' }),
            deck: new Array(35).fill({}),
            discardPile: [
                troop('Black', 7),
                troop('Pink', 3),
                troop('Teal', 9),
                troop('Orange', 5),
            ],
            flags: [
                // 1: A claimed
                { status: FLAG_STATUS.P1_CLAIMED, environment: FLAG_ENVIRONMENT.NONE, claimedBy: A, completedOrder: [A, B], cards: { [A]: [troop('Black', 8), troop('Black', 7), troop('Black', 6)], [B]: [troop('Green', 3), troop('Orange', 5)] } },
                // 2: B claimed
                { status: FLAG_STATUS.P2_CLAIMED, environment: FLAG_ENVIRONMENT.NONE, claimedBy: B, completedOrder: [B], cards: { [A]: [troop('Pink', 2)], [B]: [troop('Teal', 9), troop('Teal', 8), troop('Teal', 7)] } },
                // 3: only B has cards (2)
                { status: FLAG_STATUS.UNCLAIMED, environment: FLAG_ENVIRONMENT.NONE, claimedBy: null, completedOrder: [], cards: { [A]: [], [B]: [troop('Purple', 4), troop('Purple', 5)] } },
                // 4: only A has 1
                { status: FLAG_STATUS.UNCLAIMED, environment: FLAG_ENVIRONMENT.NONE, claimedBy: null, completedOrder: [], cards: { [A]: [troop('Orange', 7)], [B]: [] } },
                // 5: contested (3 vs 2)
                { status: FLAG_STATUS.UNCLAIMED, environment: FLAG_ENVIRONMENT.NONE, claimedBy: null, completedOrder: [], cards: { [A]: [troop('Pink', 9), troop('Pink', 8), troop('Pink', 7)], [B]: [troop('Green', 2), troop('Teal', 2)] } },
                // 6: empty
                { status: FLAG_STATUS.UNCLAIMED, environment: FLAG_ENVIRONMENT.NONE, claimedBy: null, completedOrder: [], cards: { [A]: [], [B]: [] } },
                // 7: MUD (4-card limit) — 3 vs 2
                { status: FLAG_STATUS.UNCLAIMED, environment: 'MUD', claimedBy: null, completedOrder: [], cards: { [A]: [troop('Black', 4), troop('Green', 4), troop('Orange', 4)], [B]: [troop('Teal', 1), troop('Purple', 6)] } },
                // 8: FOG — 1 vs 1
                { status: FLAG_STATUS.UNCLAIMED, environment: 'FOG', claimedBy: null, completedOrder: [], cards: { [A]: [troop('Pink', 10)], [B]: [troop('Black', 10)] } },
                // 9: 1 vs 1 plain
                { status: FLAG_STATUS.UNCLAIMED, environment: FLAG_ENVIRONMENT.NONE, claimedBy: null, completedOrder: [], cards: { [A]: [troop('Purple', 1)], [B]: [troop('Orange', 1)] } },
            ],
            players: {
                [A]: {
                    id: A, name: '红方 You', color: '#dc2626',
                    hand: [
                        troop('Black', 3),
                        troop('Green', 9),
                        troop('Orange', 2),
                        troop('Pink', 5),
                        troop('Teal', 6),
                        tactics('SHIELD_BEARERS', TACTICS_TYPES.MORALE, 'SHIELD', 'IV'),
                        tactics('SCOUT', TACTICS_TYPES.GUILE, 'SCOUT', 'VII'),
                    ],
                    claimedCount: 1, claimChances: 2, tacticsPlayed: 1, usedLeader: false,
                },
                [B]: {
                    id: B, name: '蓝方 Opp', color: '#2563eb',
                    hand: [], // hidden info from A's perspective; would be filled when viewing as B
                    claimedCount: 1, claimChances: 3, tacticsPlayed: 0, usedLeader: false,
                },
            },
            winner: null,
            message: 'UI Preview · Mid-game',
        },
        room: makeRoom(A, B, 'TACTICS'),
    };
}

// ─── Scenario 2: Scout 9-card edge case ──────────────────────────────────────
function scoutEdgeCase({ A, B }) {
    return {
        id: 'scout-9-cards',
        label: 'Edge: 9 cards after Scout',
        description: 'Scout 刚抽完 3 张牌，手牌满到 9 张 — 测试 hand fan 在最大密度下的布局',
        seats: { A: '红方 (P1)', B: '蓝方 (P2)' },
        gameState: {
            mode: 'TACTICS',
            phase: 'PLAYING',
            subPhase: 'RESOLVING_GUILE',
            turn: A,
            guileAction: { type: 'SCOUT', step: 'RETURNING_FIRST' },
            troopDeck: new Array(28).fill({ id: 'back', suit: '?', value: 0 }),
            tacticsDeck: new Array(4).fill({ id: 'back', type: TACTICS_TYPES.GUILE, name: '?', roman: '?' }),
            deck: new Array(28).fill({}),
            discardPile: [troop('Pink', 1), troop('Teal', 4)],
            flags: Array.from({ length: 9 }, (_, i) => ({
                status: FLAG_STATUS.UNCLAIMED,
                environment: FLAG_ENVIRONMENT.NONE,
                claimedBy: null,
                completedOrder: [],
                cards: { [A]: i < 3 ? [troop('Black', i + 1)] : [], [B]: i > 5 ? [troop('Teal', i)] : [] },
            })),
            players: {
                [A]: {
                    id: A, name: '红方 You', color: '#dc2626',
                    hand: [
                        troop('Black', 5),
                        troop('Green', 1),
                        troop('Orange', 8),
                        troop('Pink', 4),
                        troop('Pink', 6),
                        troop('Purple', 3),
                        troop('Teal', 7),
                        tactics('FOG', TACTICS_TYPES.ENVIRONMENT, 'FOG', 'V'),
                        tactics('REDEPLOY', TACTICS_TYPES.GUILE, 'REDEPLOY', 'VIII'),
                    ],
                    claimedCount: 0, claimChances: 3, tacticsPlayed: 1, usedLeader: false,
                },
                [B]: {
                    id: B, name: '蓝方 Opp', color: '#2563eb',
                    hand: [],
                    claimedCount: 0, claimChances: 3, tacticsPlayed: 0, usedLeader: false,
                },
            },
            winner: null,
            message: 'Scout 触发中 · 选 2 张放回牌库',
        },
        room: makeRoom(A, B, 'TACTICS'),
    };
}

// ─── Scenario 3: endgame winner banner ───────────────────────────────────────
function endGameWinnerBanner({ A, B }) {
    return {
        id: 'endgame-winner',
        label: 'Endgame · 红方 wins',
        description: '游戏结束、winner banner 弹出 — 测试 finish 动画与 layout',
        seats: { A: '红方 (P1, 赢)', B: '蓝方 (P2, 输)' },
        gameState: {
            mode: 'CLASSIC',
            phase: 'FINISHED',
            subPhase: 'PLAYING',
            turn: A,
            winner: A,
            troopDeck: new Array(20).fill({ id: 'back', suit: '?', value: 0 }),
            tacticsDeck: [],
            deck: new Array(20).fill({}),
            discardPile: [troop('Black', 1), troop('Green', 2)],
            flags: [
                // 1,2,3 adjacent claimed by A → A wins
                { status: FLAG_STATUS.P1_CLAIMED, environment: FLAG_ENVIRONMENT.NONE, claimedBy: A, completedOrder: [A], cards: { [A]: [troop('Black', 9), troop('Black', 8), troop('Black', 7)], [B]: [troop('Pink', 1)] } },
                { status: FLAG_STATUS.P1_CLAIMED, environment: FLAG_ENVIRONMENT.NONE, claimedBy: A, completedOrder: [A], cards: { [A]: [troop('Green', 6), troop('Green', 5), troop('Green', 4)], [B]: [troop('Orange', 2), troop('Teal', 2)] } },
                { status: FLAG_STATUS.P1_CLAIMED, environment: FLAG_ENVIRONMENT.NONE, claimedBy: A, completedOrder: [A], cards: { [A]: [troop('Orange', 10), troop('Pink', 10), troop('Teal', 10)], [B]: [troop('Black', 3)] } },
                { status: FLAG_STATUS.P2_CLAIMED, environment: FLAG_ENVIRONMENT.NONE, claimedBy: B, completedOrder: [B], cards: { [A]: [troop('Purple', 2)], [B]: [troop('Teal', 8), troop('Teal', 7), troop('Teal', 6)] } },
                { status: FLAG_STATUS.UNCLAIMED, environment: FLAG_ENVIRONMENT.NONE, claimedBy: null, completedOrder: [], cards: { [A]: [troop('Pink', 7)], [B]: [troop('Orange', 9), troop('Pink', 9)] } },
                { status: FLAG_STATUS.UNCLAIMED, environment: FLAG_ENVIRONMENT.NONE, claimedBy: null, completedOrder: [], cards: { [A]: [], [B]: [] } },
                { status: FLAG_STATUS.UNCLAIMED, environment: FLAG_ENVIRONMENT.NONE, claimedBy: null, completedOrder: [], cards: { [A]: [], [B]: [troop('Green', 7)] } },
                { status: FLAG_STATUS.UNCLAIMED, environment: FLAG_ENVIRONMENT.NONE, claimedBy: null, completedOrder: [], cards: { [A]: [], [B]: [] } },
                { status: FLAG_STATUS.UNCLAIMED, environment: FLAG_ENVIRONMENT.NONE, claimedBy: null, completedOrder: [], cards: { [A]: [], [B]: [] } },
            ],
            players: {
                [A]: {
                    id: A, name: '红方 You', color: '#dc2626',
                    hand: [troop('Purple', 4)],
                    claimedCount: 3, claimChances: 3, tacticsPlayed: 0, usedLeader: false,
                },
                [B]: {
                    id: B, name: '蓝方 Opp', color: '#2563eb',
                    hand: [],
                    claimedCount: 1, claimChances: 3, tacticsPlayed: 0, usedLeader: false,
                },
            },
            message: '红方 You 赢得了战争！',
        },
        room: makeRoom(A, B, 'CLASSIC'),
    };
}

function makeRoom(A, B, mode) {
    return {
        id: 'PREVIEW',
        hostId: A,
        gameId: 'battle_line',
        status: 'playing',
        settings: { mode },
        players: [
            { playerId: A, name: '红方 You', seated: true },
            { playerId: B, name: '蓝方 Opp', seated: true },
        ],
    };
}
