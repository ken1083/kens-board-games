// ─────────────────────────────────────────────────────────────────────────
// Catan · UI Preview scenarios
// ─────────────────────────────────────────────────────────────────────────
// Auto-discovered by `platform/web/src/lib/previewRegistry.js`. Each scenario
// is a fully-formed gameState snapshot — no backend running. The viewer's real
// playerId is bound to whichever abstract seat the perspective toggle picked.
//
// Scenarios:
//   • mid-game        — 4-player main phase with one overflow hand (>7) so the
//                       red-count rule is visible without dragging sliders.
//   • end-game        — END_GAME with populated endGameStats overlay.
//   • roll-production — TURN_START with buildings densely scattered so any roll
//                       produces multiple flying-cards; one hex hosts a city
//                       (2-card source) and the robber sits on a productive
//                       hex so it's verifiable that production gets blocked
//                       there.

import { TERRAINS, PHASES, DEV_CARDS, MAPS } from '../shared/constants.js';
import { PLAYER_COLOR_ORDER } from './components/theme.js';
import { generateBoard } from '../backend/mapGenerator.js';

// Tiny seeded RNG (mulberry32) so the Fog Island preview is stable across
// reloads — a moving board would make visual diffs useless.
function mulberry32(seed) {
    let a = seed >>> 0;
    return function () {
        a |= 0; a = (a + 0x6D2B79F5) | 0;
        let t = Math.imul(a ^ (a >>> 15), 1 | a);
        t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
        return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
    };
}

// ─── Shared fixtures ─────────────────────────────────────────────────────

const DEFAULT_MAP = [
    { q: 0,  r: -2, terrain: TERRAINS.MOUNTAINS, number: 10 },
    { q: 1,  r: -2, terrain: TERRAINS.PASTURE,   number: 2 },
    { q: 2,  r: -2, terrain: TERRAINS.FOREST,    number: 9 },
    { q: -1, r: -1, terrain: TERRAINS.FIELDS,    number: 12 },
    { q: 0,  r: -1, terrain: TERRAINS.HILLS,     number: 6 },
    { q: 1,  r: -1, terrain: TERRAINS.PASTURE,   number: 4 },
    { q: 2,  r: -1, terrain: TERRAINS.MOUNTAINS, number: 10 },
    { q: -2, r:  0, terrain: TERRAINS.FIELDS,    number: 9 },
    { q: -1, r:  0, terrain: TERRAINS.FOREST,    number: 11 },
    { q: 0,  r:  0, terrain: TERRAINS.DESERT,    number: null },
    { q: 1,  r:  0, terrain: TERRAINS.FOREST,    number: 3 },
    { q: 2,  r:  0, terrain: TERRAINS.HILLS,     number: 8 },
    { q: -2, r:  1, terrain: TERRAINS.FOREST,    number: 8 },
    { q: -1, r:  1, terrain: TERRAINS.MOUNTAINS, number: 3 },
    { q: 0,  r:  1, terrain: TERRAINS.FIELDS,    number: 4 },
    { q: 1,  r:  1, terrain: TERRAINS.PASTURE,   number: 5 },
    { q: -2, r:  2, terrain: TERRAINS.HILLS,     number: 5 },
    { q: -1, r:  2, terrain: TERRAINS.FIELDS,    number: 6 },
    { q: 0,  r:  2, terrain: TERRAINS.PASTURE,   number: 11 },
];

// Port schema matches mapGenerator + engine.getBestPortRatio:
//   { q, r, edge, ratio: '3:1' | '2:1', resource: null | RESOURCES.X }
const DEFAULT_PORTS = [
    { q:  1, r: -3, edge: 2, ratio: '3:1', resource: null },
    { q:  3, r: -3, edge: 3, ratio: '2:1', resource: 'WHEAT' },
    { q:  3, r: -1, edge: 4, ratio: '3:1', resource: null },
    { q:  2, r:  1, edge: 4, ratio: '2:1', resource: 'ORE' },
    { q:  0, r:  3, edge: 5, ratio: '3:1', resource: null },
    { q: -2, r:  3, edge: 0, ratio: '2:1', resource: 'SHEEP' },
    { q: -3, r:  2, edge: 0, ratio: '2:1', resource: 'WOOD' },
    { q: -3, r:  0, edge: 1, ratio: '2:1', resource: 'BRICK' },
    { q: -1, r: -2, edge: 2, ratio: '3:1', resource: null },
];

// Catan player slots: 15 roads / 5 settlements / 4 cities each.
const fullPieceStock = () => ({ ROAD: 15, SETTLEMENT: 5, CITY: 4 });

// ─── Entrypoint ──────────────────────────────────────────────────────────

export function getPreviewScenarios({ A, B }) {
    return [
        midGame({ A, B }),
        endGame({ A, B }),
        rollProduction({ A, B }),
        fogIsland({ A, B }),
    ];
}

// ─── Scenario 4: Fog Island map — fog tiles, revealed gold, ports, modal ──
//
// Uses the real generator (seeded) so the 31-hex layout, 6 ports, fog/gold
// art, and dynamic board sizing all render exactly as in a live game. One
// fog tile (the gold one) is pre-revealed so GOLD terrain is visible next to
// the remaining 6 FOG tiles, and `pendingGoldChoices` is set for the viewer
// so the gold-pick modal is on screen.

function fogIsland({ A, B }) {
    const { map, ports, robberHex } = generateBoard({
        variant: MAPS.FOG_ISLAND,
        rng: mulberry32(20260602),
    });

    // Reveal the gold tile so its terrain art shows; leave the other 6 fogged.
    const goldFog = map.find(t => t.terrain === TERRAINS.FOG && t.hiddenTerrain === TERRAINS.GOLD);
    if (goldFog) {
        goldFog.terrain = TERRAINS.GOLD;
        goldFog.number = goldFog.hiddenNumber;
        delete goldFog.hiddenTerrain;
        delete goldFog.hiddenNumber;
    }

    // Pick two outer (non-fog) tiles to host demo buildings — any non-fog
    // tile works since the preview never validates placement.
    const outer = map.filter(t => t.terrain !== TERRAINS.FOG && t.terrain !== TERRAINS.GOLD);
    const s1 = outer[0], s2 = outer[Math.floor(outer.length / 2)];

    const players = [
        {
            id: A, name: '玩家1 (你)', color: PLAYER_COLOR_ORDER[0], score: 3,
            resources: { WOOD: 2, BRICK: 2, SHEEP: 1, WHEAT: 1, ORE: 1 },
            devCards: [], playedDevCards: [], knightsPlayed: 0,
            piecesLeft: { ROAD: 13, SETTLEMENT: 4, CITY: 4 },
        },
        {
            id: B, name: '玩家2', color: PLAYER_COLOR_ORDER[1], score: 2,
            resources: { WOOD: 1, BRICK: 0, SHEEP: 2, WHEAT: 1, ORE: 0 },
            devCards: [], playedDevCards: [], knightsPlayed: 0,
            piecesLeft: { ROAD: 14, SETTLEMENT: 4, CITY: 4 },
        },
    ];

    return {
        id: 'fog-island',
        label: '迷雾岛 · 地图与金矿',
        description: '31 格迷雾岛。6 个海港；中央 6 格迷雾未揭开；金矿已揭开（红色 6/8）。金矿选牌弹窗已弹出 — 验证迷雾/金矿美术、棋盘缩放、海港。',
        seats: { A: '玩家1 (P1)', B: '玩家2 (P2)' },
        gameState: {
            phase: PHASES.MAIN_PHASE,
            phaseStack: [],
            currentPlayerIndex: 0,
            message: '迷雾岛 — 金矿产出，任选 1 种资源',
            map,
            ports,
            settlements: [
                { q: s1.q, r: s1.r, vertex: 0, color: PLAYER_COLOR_ORDER[0] },
                { q: s2.q, r: s2.r, vertex: 3, color: PLAYER_COLOR_ORDER[1] },
            ],
            cities: [],
            roads: [
                { q: s1.q, r: s1.r, edge: 0, color: PLAYER_COLOR_ORDER[0] },
                { q: s2.q, r: s2.r, edge: 3, color: PLAYER_COLOR_ORDER[1] },
            ],
            robberHex,
            players,
            bank: { WOOD: 18, BRICK: 18, SHEEP: 18, WHEAT: 18, ORE: 18 },
            diceRoll: { d1: 4, d2: 4, total: 8, seq: 2 },
            devDeckRemaining: 25,
            turnFlags: { hasRolled: true, devCardPlayed: false },
            longestRoad: { holderId: null, length: 0 },
            largestArmy: { holderId: null, count: 0 },
            pendingSetupRoad: null,
            // Gold-pick modal: the viewer (seat A) is owed one pick.
            pendingGoldChoices: { [A]: 1 },
            stats: null,
            endGameStats: null,
        },
        room: {
            id: 'PREVIEW',
            hostId: A,
            gameId: 'catan',
            status: 'playing',
            settings: { catan: { map: MAPS.FOG_ISLAND } },
            players: [
                { playerId: A, name: '玩家1', seated: true },
                { playerId: B, name: '玩家2', seated: true },
            ],
        },
    };
}

// ─── Scenario 1: mid main-phase, 4 players, one overflow hand ────────────

function midGame({ A, B }) {
    const players = [
        {
            id: A, name: '玩家1 (你)', color: PLAYER_COLOR_ORDER[0], score: 4,
            resources: { WOOD: 3, BRICK: 2, SHEEP: 1, WHEAT: 4, ORE: 1 },   // 11 cards → red
            devCards: [
                { type: DEV_CARDS.KNIGHT,         boughtThisTurn: false },
                { type: DEV_CARDS.YEAR_OF_PLENTY, boughtThisTurn: false },
            ],
            playedDevCards: [], knightsPlayed: 0,
            piecesLeft: { ROAD: 13, SETTLEMENT: 3, CITY: 3 },
        },
        {
            id: B, name: '玩家2', color: PLAYER_COLOR_ORDER[1], score: 5,
            resources: { WOOD: 1, BRICK: 3, SHEEP: 2, WHEAT: 0, ORE: 2 },   // 8 cards → red
            devCards: [], playedDevCards: [DEV_CARDS.KNIGHT, DEV_CARDS.KNIGHT], knightsPlayed: 2,
            piecesLeft: { ROAD: 12, SETTLEMENT: 2, CITY: 3 },
        },
        {
            id: 'preview-p3', name: '玩家3', color: PLAYER_COLOR_ORDER[2], score: 3,
            resources: { WOOD: 2, BRICK: 1, SHEEP: 2, WHEAT: 1, ORE: 1 },   // 7 cards → not red
            devCards: [{ type: DEV_CARDS.ROAD_BUILDING, boughtThisTurn: false }],
            playedDevCards: [DEV_CARDS.KNIGHT], knightsPlayed: 1,
            piecesLeft: { ROAD: 14, SETTLEMENT: 4, CITY: 4 },
        },
        {
            id: 'preview-p4', name: '玩家4', color: PLAYER_COLOR_ORDER[3], score: 6,
            resources: { WOOD: 0, BRICK: 2, SHEEP: 0, WHEAT: 3, ORE: 3 },   // 8 cards → red
            devCards: [], playedDevCards: [], knightsPlayed: 0,
            piecesLeft: { ROAD: 12, SETTLEMENT: 3, CITY: 2 },
        },
    ];

    return {
        id: 'mid-game',
        label: '中局 · 主阶段',
        description: '4人局，主阶段。p1 手牌 11（红色警告），p3 刚好 7（不变色）',
        seats: { A: '玩家1 (P1)', B: '玩家2 (P2)' },
        gameState: {
            phase: PHASES.MAIN_PHASE,
            phaseStack: [],
            currentPlayerIndex: 0,
            message: '主阶段 — 建造 / 交易 / 买卡 / 结束回合',
            map: DEFAULT_MAP,
            ports: DEFAULT_PORTS,
            settlements: [
                { q: 0,  r: -1, vertex: 4, color: PLAYER_COLOR_ORDER[0] },
                { q: -1, r:  1, vertex: 0, color: PLAYER_COLOR_ORDER[1] },
                { q: 1,  r:  1, vertex: 2, color: PLAYER_COLOR_ORDER[2] },
                { q: 0,  r: -2, vertex: 5, color: PLAYER_COLOR_ORDER[3] },
            ],
            cities: [
                { q: 1,  r: -1, vertex: 1, color: PLAYER_COLOR_ORDER[3] },
                { q: -1, r:  0, vertex: 4, color: PLAYER_COLOR_ORDER[0] },
            ],
            roads: [
                { q: 0,  r: -1, edge: 4, color: PLAYER_COLOR_ORDER[0] },
                { q: 0,  r: -1, edge: 3, color: PLAYER_COLOR_ORDER[0] },
                { q: -1, r:  0, edge: 4, color: PLAYER_COLOR_ORDER[0] },
                { q: 1,  r: -1, edge: 1, color: PLAYER_COLOR_ORDER[3] },
                { q: 1,  r: -1, edge: 0, color: PLAYER_COLOR_ORDER[3] },
                { q: 0,  r: -2, edge: 4, color: PLAYER_COLOR_ORDER[3] },
                { q: -1, r:  1, edge: 0, color: PLAYER_COLOR_ORDER[1] },
                { q: -1, r:  1, edge: 1, color: PLAYER_COLOR_ORDER[1] },
                { q: 1,  r:  1, edge: 2, color: PLAYER_COLOR_ORDER[2] },
                { q: 1,  r:  1, edge: 3, color: PLAYER_COLOR_ORDER[2] },
            ],
            robberHex: { q: 0, r: 0 },
            players,
            bank: { WOOD: 13, BRICK: 11, SHEEP: 14, WHEAT: 11, ORE: 12 },
            diceRoll: { d1: 4, d2: 5, total: 9, seq: 3 },
            devDeckRemaining: 22,
            turnFlags: { hasRolled: true, devCardPlayed: false },
            longestRoad: { holderId: null, length: 0 },
            largestArmy: { holderId: null, count: 0 },
            pendingSetupRoad: null,
            stats: null,
            endGameStats: null,
        },
        room: {
            id: 'PREVIEW',
            hostId: A,
            gameId: 'catan',
            status: 'playing',
            settings: {},
            players: [
                { playerId: A,             name: '玩家1', seated: true },
                { playerId: B,             name: '玩家2', seated: true },
                { playerId: 'preview-p3',  name: '玩家3', seated: true },
                { playerId: 'preview-p4',  name: '玩家4', seated: true },
            ],
        },
    };
}

// ─── Scenario 2: END_GAME with populated stats overlay ───────────────────

function endGame({ A, B }) {
    const players = [
        {
            id: A, name: '玩家1 (你)', color: PLAYER_COLOR_ORDER[0], score: 10,
            resources: { WOOD: 0, BRICK: 0, SHEEP: 0, WHEAT: 1, ORE: 0 },
            devCards: [{ type: DEV_CARDS.VP, boughtThisTurn: false }],
            playedDevCards: [DEV_CARDS.KNIGHT, DEV_CARDS.KNIGHT, DEV_CARDS.KNIGHT],
            knightsPlayed: 3,
            piecesLeft: { ROAD: 7, SETTLEMENT: 2, CITY: 1 },
        },
        {
            id: B, name: '玩家2', color: PLAYER_COLOR_ORDER[1], score: 7,
            resources: { WOOD: 2, BRICK: 1, SHEEP: 3, WHEAT: 0, ORE: 2 },
            devCards: [], playedDevCards: [DEV_CARDS.MONOPOLY], knightsPlayed: 0,
            piecesLeft: { ROAD: 9, SETTLEMENT: 2, CITY: 2 },
        },
        {
            id: 'preview-p3', name: '玩家3', color: PLAYER_COLOR_ORDER[2], score: 5,
            resources: { WOOD: 1, BRICK: 0, SHEEP: 0, WHEAT: 2, ORE: 1 },
            devCards: [], playedDevCards: [], knightsPlayed: 1,
            piecesLeft: { ROAD: 11, SETTLEMENT: 3, CITY: 3 },
        },
        {
            id: 'preview-p4', name: '玩家4', color: PLAYER_COLOR_ORDER[3], score: 6,
            resources: { WOOD: 0, BRICK: 2, SHEEP: 1, WHEAT: 0, ORE: 0 },
            devCards: [], playedDevCards: [], knightsPlayed: 0,
            piecesLeft: { ROAD: 10, SETTLEMENT: 2, CITY: 3 },
        },
    ];

    // Mirror the engine's checkVictory population.
    const diceCounts = { 2:1, 3:3, 4:4, 5:5, 6:8, 7:4, 8:7, 9:5, 10:3, 11:2, 12:1 };
    const production = {
        [A]:           { WOOD: 11, BRICK: 8, SHEEP: 4, WHEAT: 14, ORE: 9 },
        [B]:           { WOOD: 6,  BRICK: 12, SHEEP: 7, WHEAT: 5, ORE: 3 },
        'preview-p3':  { WOOD: 5,  BRICK: 5, SHEEP: 9, WHEAT: 3, ORE: 6 },
        'preview-p4':  { WOOD: 8,  BRICK: 4, SHEEP: 6, WHEAT: 7, ORE: 2 },
    };
    const vpBreakdown = {
        [A]:          { settlements: 2, cities: 4, longestRoad: 0, largestArmy: 2, devCardVp: 1, total: 9 },
        [B]:          { settlements: 3, cities: 2, longestRoad: 2, largestArmy: 0, devCardVp: 0, total: 7 },
        'preview-p3': { settlements: 3, cities: 2, longestRoad: 0, largestArmy: 0, devCardVp: 0, total: 5 },
        'preview-p4': { settlements: 2, cities: 4, longestRoad: 0, largestArmy: 0, devCardVp: 0, total: 6 },
    };
    const income = {
        [A]:          { dice: 46, setup: 3, yop: 0, mono: 0, steal: 5, trade: 8, total: 62 },
        [B]:          { dice: 33, setup: 4, yop: 0, mono: 6, steal: 3, trade: 6, total: 52 },
        'preview-p3': { dice: 28, setup: 4, yop: 0, mono: 0, steal: 2, trade: 4, total: 38 },
        'preview-p4': { dice: 27, setup: 3, yop: 0, mono: 0, steal: 1, trade: 5, total: 36 },
    };
    const expense = {
        [A]:          { road: 12, settlement: 8,  city: 10, devCard: 9, discard: 5, mono: 0, stolen: 3, total: 47 },
        [B]:          { road: 10, settlement: 12, city: 5,  devCard: 6, discard: 4, mono: 0, stolen: 4, total: 41 },
        'preview-p3': { road: 14, settlement: 12, city: 5,  devCard: 3, discard: 6, mono: 5, stolen: 2, total: 47 },
        'preview-p4': { road: 8,  settlement: 8,  city: 10, devCard: 3, discard: 3, mono: 1, stolen: 2, total: 35 },
    };
    const trade = {
        [A]:          { player: 5, bank: 3 },
        [B]:          { player: 4, bank: 4 },
        'preview-p3': { player: 3, bank: 5 },
        'preview-p4': { player: 2, bank: 2 },
    };
    const robber = {
        [A]:          { blocked: { WOOD: 2, BRICK: 0, SHEEP: 0, WHEAT: 1, ORE: 0 }, blockedTotal: 3, knights: 3, took: 5, lost: 3 },
        [B]:          { blocked: { WOOD: 0, BRICK: 1, SHEEP: 2, WHEAT: 0, ORE: 0 }, blockedTotal: 3, knights: 0, took: 3, lost: 4 },
        'preview-p3': { blocked: { WOOD: 0, BRICK: 0, SHEEP: 0, WHEAT: 0, ORE: 2 }, blockedTotal: 2, knights: 1, took: 2, lost: 2 },
        'preview-p4': { blocked: { WOOD: 1, BRICK: 0, SHEEP: 1, WHEAT: 0, ORE: 0 }, blockedTotal: 2, knights: 0, took: 1, lost: 2 },
    };
    const dev = {
        [A]:          { bought: 4, knight: 3, road: 0, yop: 0, mono: 0, vp: 1 },
        [B]:          { bought: 1, knight: 0, road: 0, yop: 0, mono: 1, vp: 0 },
        'preview-p3': { bought: 0, knight: 0, road: 0, yop: 0, mono: 0, vp: 0 },
        'preview-p4': { bought: 0, knight: 0, road: 0, yop: 0, mono: 0, vp: 0 },
    };
    // p0: 2 settlements + 4 cities-worth + 2 largest-army + 1 VP card = 9
    // (engine reports 9 here, public score showed 10 incl the VP card on buy)

    return {
        id: 'end-game',
        label: '终局 · 战绩',
        description: '游戏结束 — 玩家1 胜利。展示骰子分布、VP 构成、资源产出',
        seats: { A: '玩家1 胜利 (P1)', B: '玩家2 (P2)' },
        gameState: {
            phase: PHASES.END_GAME,
            phaseStack: [],
            currentPlayerIndex: 0,
            winnerId: A,
            message: '游戏结束！',
            map: DEFAULT_MAP,
            ports: DEFAULT_PORTS,
            settlements: [
                { q: 0,  r: -1, vertex: 4, color: PLAYER_COLOR_ORDER[0] },
                { q: -2, r:  0, vertex: 0, color: PLAYER_COLOR_ORDER[0] },
                { q: -1, r:  1, vertex: 0, color: PLAYER_COLOR_ORDER[1] },
                { q: 2,  r: -2, vertex: 3, color: PLAYER_COLOR_ORDER[1] },
                { q: 0,  r:  2, vertex: 1, color: PLAYER_COLOR_ORDER[1] },
                { q: 1,  r:  1, vertex: 2, color: PLAYER_COLOR_ORDER[2] },
                { q: -1, r: -1, vertex: 5, color: PLAYER_COLOR_ORDER[2] },
                { q: -2, r:  2, vertex: 1, color: PLAYER_COLOR_ORDER[2] },
                { q: 0,  r: -2, vertex: 5, color: PLAYER_COLOR_ORDER[3] },
                { q: 2,  r:  0, vertex: 4, color: PLAYER_COLOR_ORDER[3] },
            ],
            cities: [
                { q: 1,  r: -1, vertex: 1, color: PLAYER_COLOR_ORDER[3] },
                { q: -1, r:  0, vertex: 4, color: PLAYER_COLOR_ORDER[0] },
                { q: 0,  r: -1, vertex: 0, color: PLAYER_COLOR_ORDER[0] },
                { q: 1,  r:  0, vertex: 3, color: PLAYER_COLOR_ORDER[3] },
            ],
            roads: [
                { q: 0,  r: -1, edge: 4, color: PLAYER_COLOR_ORDER[0] },
                { q: 0,  r: -1, edge: 3, color: PLAYER_COLOR_ORDER[0] },
                { q: -1, r:  0, edge: 4, color: PLAYER_COLOR_ORDER[0] },
                { q: -1, r:  0, edge: 5, color: PLAYER_COLOR_ORDER[0] },
                { q: -2, r:  0, edge: 1, color: PLAYER_COLOR_ORDER[0] },
            ],
            robberHex: { q: 0, r: 0 },
            players,
            bank: { WOOD: 16, BRICK: 16, SHEEP: 15, WHEAT: 16, ORE: 16 },
            diceRoll: { d1: 5, d2: 6, total: 11, seq: 43 },
            devDeckRemaining: 18,
            turnFlags: { hasRolled: true, devCardPlayed: false },
            longestRoad: { holderId: B, length: 6 },
            largestArmy: { holderId: A, count: 3 },
            endGameStats: { diceCounts, production, vpBreakdown, income, expense, trade, robber, dev },
        },
        room: {
            id: 'PREVIEW',
            hostId: A,
            gameId: 'catan',
            status: 'playing',
            settings: {},
            players: [
                { playerId: A,             name: '玩家1', seated: true },
                { playerId: B,             name: '玩家2', seated: true },
                { playerId: 'preview-p3',  name: '玩家3', seated: true },
                { playerId: 'preview-p4',  name: '玩家4', seated: true },
            ],
        },
    };
}
// ─── Scenario 3: TURN_START tuned for FlyingCards visualization ──────────
//
// Buildings are positioned so any non-7 roll produces ≥1 card; rolls of 6, 8,
// 5, 9, 4 are particularly busy. Red has a city on (0,-1)/HILLS/6 — verifies
// that a city emits 2 cards from one source. Robber sits on (1,-1)/PASTURE/4
// so a roll of 4 demonstrates blocked production (cards do NOT fly from that
// hex; cards from (0,1)/FIELDS/4 still do).
//
// Initial diceRoll is null and lastProduction is intentionally omitted; the
// FlyingCards trigger fires the first time you click "roll" because
// productionSeq advances from undefined to 1.

function rollProduction({ A, B }) {
    const players = [
        {
            id: A, name: '玩家1 (你)', color: PLAYER_COLOR_ORDER[0], score: 3,
            resources: { WOOD: 1, BRICK: 1, SHEEP: 1, WHEAT: 1, ORE: 0 },
            devCards: [], playedDevCards: [], knightsPlayed: 0,
            piecesLeft: { ROAD: 13, SETTLEMENT: 3, CITY: 3 },
        },
        {
            id: B, name: '玩家2', color: PLAYER_COLOR_ORDER[1], score: 2,
            resources: { WOOD: 0, BRICK: 1, SHEEP: 1, WHEAT: 0, ORE: 1 },
            devCards: [], playedDevCards: [], knightsPlayed: 0,
            piecesLeft: { ROAD: 13, SETTLEMENT: 3, CITY: 4 },
        },
        {
            id: 'preview-p3', name: '玩家3', color: PLAYER_COLOR_ORDER[2], score: 2,
            resources: { WOOD: 1, BRICK: 0, SHEEP: 0, WHEAT: 1, ORE: 0 },
            devCards: [], playedDevCards: [], knightsPlayed: 0,
            piecesLeft: { ROAD: 13, SETTLEMENT: 3, CITY: 4 },
        },
        {
            id: 'preview-p4', name: '玩家4', color: PLAYER_COLOR_ORDER[3], score: 2,
            resources: { WOOD: 0, BRICK: 1, SHEEP: 1, WHEAT: 0, ORE: 1 },
            devCards: [], playedDevCards: [], knightsPlayed: 0,
            piecesLeft: { ROAD: 13, SETTLEMENT: 3, CITY: 4 },
        },
    ];

    return {
        id: 'roll-production',
        label: '掷骰动画 · 资源飞行测试',
        description: 'TURN_START — 点击掷骰；任意非 7 应出现资源飞行动画。强盗在 (1,-1) PASTURE/4 → 验证拦截。红方在 (0,-1) HILLS/6 有城市 → 验证单源 2 张。',
        seats: { A: '玩家1 (P1)', B: '玩家2 (P2)' },
        gameState: {
            phase: PHASES.TURN_START,
            phaseStack: [],
            currentPlayerIndex: 0,
            message: '掷骰开始本回合',
            map: DEFAULT_MAP,
            ports: DEFAULT_PORTS,
            settlements: [
                // P1 (red) — settlement on (1,1) PASTURE/5 corner
                { q: 1,  r:  1, vertex: 0, color: PLAYER_COLOR_ORDER[0] },
                // P2 (blue) — settlement on (-1,1) MOUNTAINS/3 corner
                { q: -1, r:  1, vertex: 0, color: PLAYER_COLOR_ORDER[1] },
                // P3 (white) — settlement on (-1,-1) FIELDS/12 + MOUNTAINS/10 + FOREST/9
                { q: -1, r: -1, vertex: 5, color: PLAYER_COLOR_ORDER[2] },
                // P4 (purple) — settlement on (2,0) HILLS/8 + PASTURE/5 corner
                { q: 2,  r:  0, vertex: 4, color: PLAYER_COLOR_ORDER[3] },
                // P4 (purple) — second settlement on (0,1) FIELDS/4 + PASTURE/5
                { q: 0,  r:  1, vertex: 1, color: PLAYER_COLOR_ORDER[3] },
            ],
            cities: [
                // P1 (red) — city on (0,-1) HILLS/6 → 2-card source on a roll of 6
                { q: 0,  r: -1, vertex: 4, color: PLAYER_COLOR_ORDER[0] },
            ],
            roads: [
                { q: 0,  r: -1, edge: 4, color: PLAYER_COLOR_ORDER[0] },
                { q: 1,  r:  1, edge: 0, color: PLAYER_COLOR_ORDER[0] },
                { q: -1, r:  1, edge: 0, color: PLAYER_COLOR_ORDER[1] },
                { q: -1, r: -1, edge: 4, color: PLAYER_COLOR_ORDER[2] },
                { q: 2,  r:  0, edge: 3, color: PLAYER_COLOR_ORDER[3] },
                { q: 0,  r:  1, edge: 0, color: PLAYER_COLOR_ORDER[3] },
            ],
            // Robber on (1,-1) PASTURE/4 — same number as (0,1) FIELDS/4
            // so a roll of 4 demonstrates partial production (cards fly from
            // (0,1) only, not (1,-1)).
            robberHex: { q: 1, r: -1 },
            players,
            bank: { WOOD: 18, BRICK: 18, SHEEP: 18, WHEAT: 18, ORE: 18 },
            diceRoll: null,
            devDeckRemaining: 25,
            turnFlags: { hasRolled: false, devCardPlayed: false },
            longestRoad: { holderId: null, length: 0 },
            largestArmy: { holderId: null, count: 0 },
            pendingSetupRoad: null,
            stats: null,
            endGameStats: null,
        },
        room: {
            id: 'PREVIEW',
            hostId: A,
            gameId: 'catan',
            status: 'playing',
            settings: {},
            players: [
                { playerId: A,             name: '玩家1', seated: true },
                { playerId: B,             name: '玩家2', seated: true },
                { playerId: 'preview-p3',  name: '玩家3', seated: true },
                { playerId: 'preview-p4',  name: '玩家4', seated: true },
            ],
        },
    };
}
