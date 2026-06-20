// ─────────────────────────────────────────────────────────────────────────
// Catan · unified dev scenarios
// ─────────────────────────────────────────────────────────────────────────
// Discovered by platform/web/src/lib/dev/devRegistry.js. Three scenarios:
//   • mid-game        — literal state, 4-player main phase (one overflow hand)
//   • end-game        — literal state, END_GAME with stats overlay
//   • roll-production — replay seed, setup→TURN_START so animate mode shows
//                       the dice→FlyingCards animation on first roll
//
// Presets lifted verbatim from debugBot.js.

import {
    canPlaceSettlement, canPlaceSetupRoad, canPlaceRoad,
} from '../shared/placementRules.js';
import { allLandVertices, allLandEdges } from '../shared/hexGeometry.js';
import { TERRAINS, PHASES, DEV_CARDS, MAPS } from '../shared/constants.js';
import { generateBoard } from '../backend/mapGenerator.js';
import { PLAYER_COLOR_ORDER } from './components/theme.js';

// ─── Helpers (internal) ──────────────────────────────────────────────────

function myColor(state, botId) {
    return state.players?.find(p => p.id === botId)?.color;
}

function firstNonRobberHex(state) {
    const r = state.robberHex;
    return state.map?.find(h => h.q !== r?.q || h.r !== r?.r) || null;
}

// ─── Turn presets ────────────────────────────────────────────────────────

const TURN_PRESETS = {
    minimal(state, botId) {
        const phase = state.phase;
        if (phase === 'TURN_START') {
            return { type: 'ROLL_DICE', payload: {} };
        }
        if (phase === 'MAIN_PHASE') {
            return { type: 'END_TURN', payload: {} };
        }
        if (phase === 'MOVE_ROBBER') {
            if (state.pendingSteal?.candidates?.length) {
                return {
                    type: 'STEAL_FROM',
                    payload: { targetId: state.pendingSteal.candidates[0] },
                };
            }
            const hex = firstNonRobberHex(state);
            if (!hex) return null;
            return { type: 'MOVE_ROBBER', payload: { q: hex.q, r: hex.r } };
        }
        if (phase === 'ROAD_BUILDING') {
            const color = myColor(state, botId);
            const slice = { settlements: state.settlements || [], cities: state.cities || [], roads: state.roads || [] };
            const edge = allLandEdges(state.map || []).find(e =>
                !slice.roads.some(r => r.q === e.q && r.r === e.r && r.edge === e.edge)
                && canPlaceRoad(slice, color, e.q, e.r, e.edge)
            );
            if (!edge) return null;
            return { type: 'BUILD_ROAD', payload: { q: edge.q, r: edge.r, edge: edge.edge } };
        }
        return null;
    },
};

// ─── Trade presets ───────────────────────────────────────────────────────

const TRADE_PRESETS = {
    accept: () => ({ type: 'RESPOND_TRADE', payload: { response: 'accept' } }),
    reject: () => ({ type: 'RESPOND_TRADE', payload: { response: 'reject' } }),
};

// ─── Discard presets ─────────────────────────────────────────────────────

const DISCARD_PRESETS = {
    random(state, botId) {
        const required = state.pendingDiscards?.[botId];
        if (typeof required !== 'number' || required <= 0) return null;
        const me = state.players.find(p => p.id === botId);
        const pool = [];
        for (const [res, n] of Object.entries(me?.resources || {})) {
            for (let i = 0; i < n; i++) pool.push(res);
        }
        for (let i = pool.length - 1; i > 0; i--) {
            const j = Math.floor(Math.random() * (i + 1));
            [pool[i], pool[j]] = [pool[j], pool[i]];
        }
        const picked = pool.slice(0, required);
        const discards = {};
        for (const r of picked) discards[r] = (discards[r] || 0) + 1;
        return { type: 'DISCARD_CARDS', payload: { discards } };
    },
    highest(state, botId) {
        const required = state.pendingDiscards?.[botId];
        if (typeof required !== 'number' || required <= 0) return null;
        const me = state.players.find(p => p.id === botId);
        const order = Object.entries(me?.resources || {})
            .filter(([, n]) => n > 0)
            .sort((a, b) => b[1] - a[1]);
        const discards = {};
        let left = required;
        for (const [res, n] of order) {
            const take = Math.min(n, left);
            if (take > 0) { discards[res] = take; left -= take; }
            if (left <= 0) break;
        }
        return { type: 'DISCARD_CARDS', payload: { discards } };
    },
};

// ─── Setup presets ───────────────────────────────────────────────────────

const SETUP_PRESETS = {
    'first-legal'(state, botId) {
        const color = myColor(state, botId);
        const slice = { settlements: state.settlements || [], cities: state.cities || [], roads: state.roads || [] };
        if (state.pendingSetupRoad) {
            const sr = state.pendingSetupRoad;
            const edge = allLandEdges(state.map || []).find(e =>
                canPlaceSetupRoad(slice, color, e.q, e.r, e.edge, sr)
            );
            if (!edge) return null;
            return { type: 'PLACE_ROAD', payload: { q: edge.q, r: edge.r, edge: edge.edge } };
        }
        const vertex = allLandVertices(state.map || []).find(v =>
            canPlaceSettlement(slice, color, v.q, v.r, v.vertex, { ignoreRoadRule: true })
        );
        if (!vertex) return null;
        return {
            type: 'PLACE_SETTLEMENT',
            payload: { q: vertex.q, r: vertex.r, vertex: vertex.vertex },
        };
    },
};

// ─── Public presets export ───────────────────────────────────────────────

export const presets = {
    turn:    TURN_PRESETS,
    trade:   TRADE_PRESETS,
    discard: DISCARD_PRESETS,
    setup:   SETUP_PRESETS,
};

// ─── Shared map fixtures (same as previewState.js) ───────────────────────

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

// ─── Scenarios ───────────────────────────────────────────────────────────

export const scenarios = [

    // ── Scenario 1: mid main-phase, 4 players, one overflow hand ──────────
    {
        id: 'mid-game',
        label: '中局 · 主阶段',
        description: '4人局，主阶段。玩家1 手牌 11（红色警告），玩家3 刚好 7（不变色）',
        seats: [
            { name: '玩家1 (你)' },
            { name: '玩家2' },
            { name: '玩家3' },
            { name: '玩家4' },
        ],
        seed: {
            state: ({ ids }) => {
                const [id0, id1, id2, id3] = ids;
                const players = [
                    {
                        id: id0, name: '玩家1 (你)', color: PLAYER_COLOR_ORDER[0], score: 4,
                        resources: { WOOD: 3, BRICK: 2, SHEEP: 1, WHEAT: 4, ORE: 1 },
                        devCards: [
                            { type: DEV_CARDS.KNIGHT,         boughtThisTurn: false },
                            { type: DEV_CARDS.YEAR_OF_PLENTY, boughtThisTurn: false },
                        ],
                        playedDevCards: [], knightsPlayed: 0,
                        piecesLeft: { ROAD: 13, SETTLEMENT: 3, CITY: 3 },
                    },
                    {
                        id: id1, name: '玩家2', color: PLAYER_COLOR_ORDER[1], score: 5,
                        resources: { WOOD: 1, BRICK: 3, SHEEP: 2, WHEAT: 0, ORE: 2 },
                        devCards: [], playedDevCards: [DEV_CARDS.KNIGHT, DEV_CARDS.KNIGHT], knightsPlayed: 2,
                        piecesLeft: { ROAD: 12, SETTLEMENT: 2, CITY: 3 },
                    },
                    {
                        id: id2, name: '玩家3', color: PLAYER_COLOR_ORDER[2], score: 3,
                        resources: { WOOD: 2, BRICK: 1, SHEEP: 2, WHEAT: 1, ORE: 1 },
                        devCards: [{ type: DEV_CARDS.ROAD_BUILDING, boughtThisTurn: false }],
                        playedDevCards: [DEV_CARDS.KNIGHT], knightsPlayed: 1,
                        piecesLeft: { ROAD: 14, SETTLEMENT: 4, CITY: 4 },
                    },
                    {
                        id: id3, name: '玩家4', color: PLAYER_COLOR_ORDER[3], score: 6,
                        resources: { WOOD: 0, BRICK: 2, SHEEP: 0, WHEAT: 3, ORE: 3 },
                        devCards: [], playedDevCards: [], knightsPlayed: 0,
                        piecesLeft: { ROAD: 12, SETTLEMENT: 3, CITY: 2 },
                    },
                ];
                return {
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
                };
            },
        },
        bots: {
            1: { onMyTurn: 'minimal', onTradeOffer: 'accept', onDiscard: 'highest' },
            2: { onMyTurn: 'minimal', onDiscard: 'highest' },
            3: { onMyTurn: 'minimal', onDiscard: 'highest' },
        },
    },

    // ── Scenario 2: city build-mode — ghost-over-settlement overlap ───────
    //
    // Main phase, seat 0 (你) is current and has rolled, holds 2 settlements
    // (upgrade targets) + 1 existing city, and can afford a city (3 麦 · 4 矿).
    // Open 建造 → 城市 to enter city build-mode: each upgradable settlement is
    // replaced by a clean city ghost (the underlying house is hidden), while the
    // already-built city and opponents' settlements stay visible. Use `view`
    // mode and click the city build option to inspect the ghost rendering.
    {
        id: 'city-upgrade',
        label: '建城市 · 虚影',
        description: '主阶段，玩家1（你）可升级 2 个村庄为城市（资源充足）。开"建造→城市"查看城市虚影是否与村庄重叠。',
        seats: [
            { name: '玩家1 (你)' },
            { name: '玩家2' },
            { name: '玩家3' },
            { name: '玩家4' },
        ],
        seed: {
            state: ({ ids }) => {
                const [id0, id1, id2, id3] = ids;
                const players = [
                    {
                        id: id0, name: '玩家1 (你)', color: PLAYER_COLOR_ORDER[0], score: 4,
                        resources: { WOOD: 1, BRICK: 1, SHEEP: 1, WHEAT: 3, ORE: 4 },
                        devCards: [], playedDevCards: [], knightsPlayed: 0,
                        piecesLeft: { ROAD: 12, SETTLEMENT: 2, CITY: 3 },
                    },
                    {
                        id: id1, name: '玩家2', color: PLAYER_COLOR_ORDER[1], score: 3,
                        resources: { WOOD: 1, BRICK: 1, SHEEP: 1, WHEAT: 1, ORE: 1 },
                        devCards: [], playedDevCards: [], knightsPlayed: 0,
                        piecesLeft: { ROAD: 13, SETTLEMENT: 4, CITY: 4 },
                    },
                    {
                        id: id2, name: '玩家3', color: PLAYER_COLOR_ORDER[2], score: 3,
                        resources: { WOOD: 0, BRICK: 0, SHEEP: 1, WHEAT: 1, ORE: 0 },
                        devCards: [], playedDevCards: [], knightsPlayed: 0,
                        piecesLeft: { ROAD: 14, SETTLEMENT: 4, CITY: 4 },
                    },
                    {
                        id: id3, name: '玩家4', color: PLAYER_COLOR_ORDER[3], score: 2,
                        resources: { WOOD: 0, BRICK: 1, SHEEP: 0, WHEAT: 0, ORE: 0 },
                        devCards: [], playedDevCards: [], knightsPlayed: 0,
                        piecesLeft: { ROAD: 14, SETTLEMENT: 4, CITY: 4 },
                    },
                ];
                return {
                    phase: PHASES.MAIN_PHASE,
                    phaseStack: [],
                    currentPlayerIndex: 0,
                    message: '主阶段 — 建造 / 交易 / 买卡 / 结束回合',
                    map: DEFAULT_MAP,
                    ports: DEFAULT_PORTS,
                    settlements: [
                        { q: 0,  r: -1, vertex: 4, color: PLAYER_COLOR_ORDER[0] },  // 你 — upgrade target
                        { q: -2, r:  0, vertex: 0, color: PLAYER_COLOR_ORDER[0] },  // 你 — upgrade target
                        { q: -1, r:  1, vertex: 0, color: PLAYER_COLOR_ORDER[1] },  // 对手
                        { q: 1,  r:  1, vertex: 2, color: PLAYER_COLOR_ORDER[2] },  // 对手
                    ],
                    cities: [
                        { q: -1, r:  0, vertex: 4, color: PLAYER_COLOR_ORDER[0] },  // 你 — already a city
                    ],
                    roads: [
                        { q: 0,  r: -1, edge: 4, color: PLAYER_COLOR_ORDER[0] },
                        { q: -1, r:  0, edge: 4, color: PLAYER_COLOR_ORDER[0] },
                        { q: -2, r:  0, edge: 1, color: PLAYER_COLOR_ORDER[0] },
                    ],
                    robberHex: { q: 0, r: 0 },
                    players,
                    bank: { WOOD: 15, BRICK: 15, SHEEP: 15, WHEAT: 14, ORE: 14 },
                    diceRoll: { d1: 4, d2: 4, total: 8, seq: 2 },
                    devDeckRemaining: 25,
                    turnFlags: { hasRolled: true, devCardPlayed: false },
                    longestRoad: { holderId: null, length: 0 },
                    largestArmy: { holderId: null, count: 0 },
                    pendingSetupRoad: null,
                    stats: null,
                    endGameStats: null,
                };
            },
        },
        bots: {
            1: { onMyTurn: 'minimal', onDiscard: 'highest' },
            2: { onMyTurn: 'minimal', onDiscard: 'highest' },
            3: { onMyTurn: 'minimal', onDiscard: 'highest' },
        },
    },

    // ── Scenario 3: END_GAME with populated stats overlay ─────────────────
    {
        id: 'end-game',
        label: '终局 · 战绩',
        description: '游戏结束 — 玩家1 胜利。展示骰子分布、VP 构成、资源产出',
        seats: [
            { name: '玩家1 (你)' },
            { name: '玩家2' },
            { name: '玩家3' },
            { name: '玩家4' },
        ],
        seed: {
            state: ({ ids }) => {
                const [id0, id1, id2, id3] = ids;
                const players = [
                    {
                        id: id0, name: '玩家1 (你)', color: PLAYER_COLOR_ORDER[0], score: 10,
                        resources: { WOOD: 0, BRICK: 0, SHEEP: 0, WHEAT: 1, ORE: 0 },
                        devCards: [{ type: DEV_CARDS.VP, boughtThisTurn: false }],
                        playedDevCards: [DEV_CARDS.KNIGHT, DEV_CARDS.KNIGHT, DEV_CARDS.KNIGHT],
                        knightsPlayed: 3,
                        piecesLeft: { ROAD: 7, SETTLEMENT: 2, CITY: 1 },
                    },
                    {
                        id: id1, name: '玩家2', color: PLAYER_COLOR_ORDER[1], score: 7,
                        resources: { WOOD: 2, BRICK: 1, SHEEP: 3, WHEAT: 0, ORE: 2 },
                        devCards: [], playedDevCards: [DEV_CARDS.MONOPOLY], knightsPlayed: 0,
                        piecesLeft: { ROAD: 9, SETTLEMENT: 2, CITY: 2 },
                    },
                    {
                        id: id2, name: '玩家3', color: PLAYER_COLOR_ORDER[2], score: 5,
                        resources: { WOOD: 1, BRICK: 0, SHEEP: 0, WHEAT: 2, ORE: 1 },
                        devCards: [], playedDevCards: [], knightsPlayed: 1,
                        piecesLeft: { ROAD: 11, SETTLEMENT: 3, CITY: 3 },
                    },
                    {
                        id: id3, name: '玩家4', color: PLAYER_COLOR_ORDER[3], score: 6,
                        resources: { WOOD: 0, BRICK: 2, SHEEP: 1, WHEAT: 0, ORE: 0 },
                        devCards: [], playedDevCards: [], knightsPlayed: 0,
                        piecesLeft: { ROAD: 10, SETTLEMENT: 2, CITY: 3 },
                    },
                ];
                const diceCounts = { 2:1, 3:3, 4:4, 5:5, 6:8, 7:4, 8:7, 9:5, 10:3, 11:2, 12:1 };
                const production = {
                    [id0]: { WOOD: 11, BRICK: 8, SHEEP: 4, WHEAT: 14, ORE: 9 },
                    [id1]: { WOOD: 6,  BRICK: 12, SHEEP: 7, WHEAT: 5, ORE: 3 },
                    [id2]: { WOOD: 5,  BRICK: 5, SHEEP: 9, WHEAT: 3, ORE: 6 },
                    [id3]: { WOOD: 8,  BRICK: 4, SHEEP: 6, WHEAT: 7, ORE: 2 },
                };
                const vpBreakdown = {
                    [id0]: { settlements: 2, cities: 4, longestRoad: 0, largestArmy: 2, devCardVp: 1, total: 9 },
                    [id1]: { settlements: 3, cities: 2, longestRoad: 2, largestArmy: 0, devCardVp: 0, total: 7 },
                    [id2]: { settlements: 3, cities: 2, longestRoad: 0, largestArmy: 0, devCardVp: 0, total: 5 },
                    [id3]: { settlements: 2, cities: 4, longestRoad: 0, largestArmy: 0, devCardVp: 0, total: 6 },
                };
                return {
                    phase: PHASES.END_GAME,
                    phaseStack: [],
                    currentPlayerIndex: 0,
                    winnerId: id0,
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
                    longestRoad: { holderId: id1, length: 6 },
                    largestArmy: { holderId: id0, count: 3 },
                    endGameStats: { diceCounts, production, vpBreakdown },
                };
            },
        },
        bots: {
            1: { onMyTurn: 'minimal' },
            2: { onMyTurn: 'minimal' },
            3: { onMyTurn: 'minimal' },
        },
    },

    // ── Scenario 3: replay setup → TURN_START for FlyingCards animation ───
    //
    // Derived with rngSeed=7: 4 players, startPlayerIndex=1 (snake order:
    // 1→2→3→0→0→3→2→1). 16 actions total. After the last PLACE_ROAD the
    // engine sets phase=TURN_START and currentPlayerIndex=startPlayerIndex(1).
    // Seat 0 is the viewer — in animate mode, the panel will pause at the
    // final frame where seat 1 (first player) is at TURN_START and can ROLL_DICE.
    {
        id: 'roll-production',
        label: '掷骰动画 · 资源飞行测试',
        description: 'replay setup（seed=7）→ TURN_START — animate 模式可演示掷骰→飞行资源动画。',
        seats: [
            { name: '玩家1 (你)' },
            { name: '玩家2' },
            { name: '玩家3' },
            { name: '玩家4' },
        ],
        seed: {
            rngSeed: 7,
            replay: {
                settings: {},
                actions: [
                    { seat: 1, type: 'PLACE_SETTLEMENT', payload: { q: -2, r: 0,  vertex: 0 } },
                    { seat: 1, type: 'PLACE_ROAD',       payload: { q: -2, r: 0,  edge: 0   } },
                    { seat: 2, type: 'PLACE_SETTLEMENT', payload: { q: -2, r: 0,  vertex: 2 } },
                    { seat: 2, type: 'PLACE_ROAD',       payload: { q: -2, r: 0,  edge: 1   } },
                    { seat: 3, type: 'PLACE_SETTLEMENT', payload: { q: -2, r: 0,  vertex: 4 } },
                    { seat: 3, type: 'PLACE_ROAD',       payload: { q: -2, r: 0,  edge: 3   } },
                    { seat: 0, type: 'PLACE_SETTLEMENT', payload: { q: -2, r: 1,  vertex: 2 } },
                    { seat: 0, type: 'PLACE_ROAD',       payload: { q: -2, r: 1,  edge: 1   } },
                    { seat: 0, type: 'PLACE_SETTLEMENT', payload: { q: -2, r: 1,  vertex: 4 } },
                    { seat: 0, type: 'PLACE_ROAD',       payload: { q: -2, r: 1,  edge: 3   } },
                    { seat: 3, type: 'PLACE_SETTLEMENT', payload: { q: -2, r: 2,  vertex: 2 } },
                    { seat: 3, type: 'PLACE_ROAD',       payload: { q: -2, r: 2,  edge: 1   } },
                    { seat: 2, type: 'PLACE_SETTLEMENT', payload: { q: -2, r: 2,  vertex: 4 } },
                    { seat: 2, type: 'PLACE_ROAD',       payload: { q: -2, r: 2,  edge: 3   } },
                    { seat: 1, type: 'PLACE_SETTLEMENT', payload: { q: -1, r: -1, vertex: 0 } },
                    { seat: 1, type: 'PLACE_ROAD',       payload: { q: -1, r: -1, edge: 0   } },
                ],
            },
        },
        bots: {
            1: { onMyTurn: 'minimal', onTradeOffer: 'accept', onDiscard: 'highest' },
            2: { onMyTurn: 'minimal', onDiscard: 'highest' },
            3: { onMyTurn: 'minimal', onDiscard: 'highest' },
        },
    },

    // ── Scenario 5: Malaysia map (44 格, placeholder tiles) ───────────────
    //
    // View-only look at the 44-tile Malaysia board: peninsula + Borneo as two
    // SEPARATE, unconnected land masses (no bridge). Terrain/numbers are RANDOM
    // placeholder (regenerated each load) — tuned later.
    {
        id: 'malaysia-map',
        label: '马来西亚地图 · 预览',
        description: '44 格双陆地（半岛+婆罗洲），两块互不连通、各自独立。8格×5地形+2沙漠+2随机加成地形（不重复不为沙漠）共44格，42枚数字token。',
        seats: [
            { name: '玩家1 (你)' },
            { name: '玩家2' },
            { name: '玩家3' },
            { name: '玩家4' },
        ],
        seed: {
            state: ({ ids }) => {
                const { map, ports, robberHex } = generateBoard({ variant: MAPS.MALAYSIA });
                const mk = (i, score, res) => ({
                    id: ids[i], name: `玩家${i + 1}${i === 0 ? ' (你)' : ''}`,
                    color: PLAYER_COLOR_ORDER[i], score,
                    resources: res, devCards: [], playedDevCards: [], knightsPlayed: 0,
                    piecesLeft: { ROAD: 12, SETTLEMENT: 3, CITY: 4 },
                });
                return {
                    phase: PHASES.MAIN_PHASE,
                    phaseStack: [],
                    currentPlayerIndex: 0,
                    message: '马来西亚地图预览 — 地形为随机占位',
                    map, ports, robberHex,
                    settlements: [
                        { q: 1, r: 6, vertex: 2, color: PLAYER_COLOR_ORDER[0] },  // 半岛
                        { q: 2, r: 2, vertex: 0, color: PLAYER_COLOR_ORDER[2] },  // 半岛
                        { q: 11, r: 1, vertex: 0, color: PLAYER_COLOR_ORDER[1] }, // 婆罗洲
                        { q: 9, r: 4, vertex: 0, color: PLAYER_COLOR_ORDER[3] },  // 婆罗洲
                    ],
                    cities: [],
                    roads: [
                        { q: 2, r: 2, edge: 1, color: PLAYER_COLOR_ORDER[2] },    // 半岛内部路
                        { q: 11, r: 1, edge: 1, color: PLAYER_COLOR_ORDER[1] },   // 婆罗洲内部路
                    ],
                    players: [
                        mk(0, 3, { WOOD: 2, BRICK: 2, SHEEP: 1, WHEAT: 2, ORE: 1 }),
                        mk(1, 2, { WOOD: 1, BRICK: 1, SHEEP: 1, WHEAT: 1, ORE: 1 }),
                        mk(2, 2, { WOOD: 1, BRICK: 0, SHEEP: 1, WHEAT: 1, ORE: 0 }),
                        mk(3, 1, { WOOD: 0, BRICK: 1, SHEEP: 0, WHEAT: 0, ORE: 1 }),
                    ],
                    bank: { WOOD: 19, BRICK: 19, SHEEP: 19, WHEAT: 19, ORE: 19 },
                    diceRoll: { d1: 3, d2: 4, total: 7, seq: 1 },
                    devDeckRemaining: 25,
                    turnFlags: { hasRolled: true, devCardPlayed: false },
                    longestRoad: { holderId: null, length: 0 },
                    largestArmy: { holderId: null, count: 0 },
                    pendingSetupRoad: null,
                    stats: null,
                    endGameStats: null,
                };
            },
        },
        bots: {
            1: { onMyTurn: 'minimal', onDiscard: 'highest' },
            2: { onMyTurn: 'minimal', onDiscard: 'highest' },
            3: { onMyTurn: 'minimal', onDiscard: 'highest' },
        },
    },

    // ── Scenario 6: Pond map (24 格, data-driven mapdef) ──────────────────
    //
    // View-only look at the 24-tile Pond board. Terrain/numbers are random
    // placeholder (regenerated each load) from the generic mapdef generator —
    // 20 fixed tokens + 3 random distinct fill tokens. Ports: fixed slots,
    // shuffled types. No buildings — pure silhouette/token/port preview.
    {
        id: 'pond-map',
        label: '池塘地图 · 预览',
        description: '24 格单陆地。8 港口位置固定、种类每局随机；20 枚固定数字 + 3 枚每局随机的互不相同数字。',
        seats: [
            { name: '玩家1 (你)' },
            { name: '玩家2' },
            { name: '玩家3' },
            { name: '玩家4' },
        ],
        seed: {
            state: ({ ids }) => {
                const { map, ports, robberHex } = generateBoard({ variant: MAPS.POND });
                const mk = (i, score, res) => ({
                    id: ids[i], name: `玩家${i + 1}${i === 0 ? ' (你)' : ''}`,
                    color: PLAYER_COLOR_ORDER[i], score,
                    resources: res, devCards: [], playedDevCards: [], knightsPlayed: 0,
                    piecesLeft: { ROAD: 15, SETTLEMENT: 5, CITY: 4 },
                });
                return {
                    phase: PHASES.MAIN_PHASE,
                    phaseStack: [],
                    currentPlayerIndex: 0,
                    message: '池塘地图预览 — 地形为随机占位',
                    map, ports, robberHex,
                    settlements: [],
                    cities: [],
                    roads: [],
                    players: [
                        mk(0, 2, { WOOD: 1, BRICK: 1, SHEEP: 1, WHEAT: 1, ORE: 1 }),
                        mk(1, 2, { WOOD: 1, BRICK: 1, SHEEP: 1, WHEAT: 1, ORE: 1 }),
                        mk(2, 2, { WOOD: 1, BRICK: 1, SHEEP: 1, WHEAT: 1, ORE: 1 }),
                        mk(3, 2, { WOOD: 1, BRICK: 1, SHEEP: 1, WHEAT: 1, ORE: 1 }),
                    ],
                    bank: { WOOD: 19, BRICK: 19, SHEEP: 19, WHEAT: 19, ORE: 19 },
                    diceRoll: { d1: 3, d2: 4, total: 7, seq: 1 },
                    devDeckRemaining: 25,
                    turnFlags: { hasRolled: true, devCardPlayed: false },
                    longestRoad: { holderId: null, length: 0 },
                    largestArmy: { holderId: null, count: 0 },
                    pendingSetupRoad: null,
                    stats: null,
                    endGameStats: null,
                };
            },
        },
        bots: {
            1: { onMyTurn: 'minimal', onDiscard: 'highest' },
            2: { onMyTurn: 'minimal', onDiscard: 'highest' },
            3: { onMyTurn: 'minimal', onDiscard: 'highest' },
        },
    },
];
