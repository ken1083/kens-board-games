// ─────────────────────────────────────────────────────────────────────────
// Catan · unified dev scenarios
// ─────────────────────────────────────────────────────────────────────────
// Discovered by platform/web/src/lib/dev/devRegistry.js. Includes:
//   • mid-game        — literal state, 4-player main phase (one overflow hand)
//   • end-game        — literal state, END_GAME with stats overlay
//   • discard         — rolled 7, three players discard and one waits
//   • panel-workbench — live discard → robber → trade/dev-card actions
//   • resource-shortage — gold picks → Year of Plenty with limited bank stock
//   • resource-last-card — Gold/Year of Plenty when the entire bank holds one card
//   • asset-gallery   — literal state, all card and board assets at once
//   • road-building-low-stock — Road Building with one road piece left
//   • timer-long-name — long player name with a 15-minute timer
//   • knight-victory-stat — winning third Knight and final statistics
//   • roll-production — replay seed, setup→TURN_START so animate mode shows
//                       the dice→FlyingCards animation on first roll
//
// Presets lifted verbatim from debugBot.js.

import {
    canPlaceSettlement, canPlaceSetupRoad, canPlaceRoad,
} from '../shared/placementRules.js';
import { allLandVertices, allLandEdges, vertexKey, verticesOfEdge } from '../shared/hexGeometry.js';
import { TERRAINS, PHASES, DEV_CARDS, MAPS } from '../shared/constants.js';
import { generateBoard } from '../backend/mapGenerator.js';
import { PLAYER_COLOR_ORDER } from './components/theme.js';
import engine from '../backend/engine.js';
import { updateLongestRoad } from '../backend/longestRoad.js';
import { createRng } from '../../../shared/rng.js';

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
            const slice = { map: state.map, phase: state.phase, settlements: state.settlements || [], cities: state.cities || [], roads: state.roads || [] };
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
    'keep-stance': () => null,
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
        const slice = { map: state.map, phase: state.phase, settlements: state.settlements || [], cities: state.cities || [], roads: state.roads || [] };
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
    turn: TURN_PRESETS,
    trade: TRADE_PRESETS,
    discard: DISCARD_PRESETS,
    setup: SETUP_PRESETS,
};

// ─── Shared map fixtures (same as previewState.js) ───────────────────────

const DEFAULT_MAP = [
    { q: 0, r: -2, terrain: TERRAINS.MOUNTAINS, number: 10 },
    { q: 1, r: -2, terrain: TERRAINS.PASTURE, number: 2 },
    { q: 2, r: -2, terrain: TERRAINS.FOREST, number: 9 },
    { q: -1, r: -1, terrain: TERRAINS.FIELDS, number: 12 },
    { q: 0, r: -1, terrain: TERRAINS.HILLS, number: 6 },
    { q: 1, r: -1, terrain: TERRAINS.PASTURE, number: 4 },
    { q: 2, r: -1, terrain: TERRAINS.MOUNTAINS, number: 10 },
    { q: -2, r: 0, terrain: TERRAINS.FIELDS, number: 9 },
    { q: -1, r: 0, terrain: TERRAINS.FOREST, number: 11 },
    { q: 0, r: 0, terrain: TERRAINS.DESERT, number: null },
    { q: 1, r: 0, terrain: TERRAINS.FOREST, number: 3 },
    { q: 2, r: 0, terrain: TERRAINS.HILLS, number: 8 },
    { q: -2, r: 1, terrain: TERRAINS.FOREST, number: 8 },
    { q: -1, r: 1, terrain: TERRAINS.MOUNTAINS, number: 3 },
    { q: 0, r: 1, terrain: TERRAINS.FIELDS, number: 4 },
    { q: 1, r: 1, terrain: TERRAINS.PASTURE, number: 5 },
    { q: -2, r: 2, terrain: TERRAINS.HILLS, number: 5 },
    { q: -1, r: 2, terrain: TERRAINS.FIELDS, number: 6 },
    { q: 0, r: 2, terrain: TERRAINS.PASTURE, number: 11 },
];

/** Rebuild the timer fixture for the selected roster, with complete Live supplies. */
function timerScenarioState(args, interrupt = false, durationSec = interrupt ? 120 : 30) {
    const source = scenarios.find(/** Select the already maintained main-phase fixture. */ scenario => scenario.id === 'mid-game');
    const layout = source.seed.state(args);
    const state = transitionState(args.ids);
    state.players = layout.players.slice(0, args.ids.length).map((player, index) => ({
        ...state.players[index], ...player, name: args.seats?.[index]?.name ?? player.name,
    }));
    const colors = new Set(state.players.map(player => player.color));
    for (const key of ['settlements', 'cities', 'roads']) {
        state[key] = layout[key].filter(piece => colors.has(piece.color));
    }
    for (const player of state.players) {
        const count = key => state[key].filter(piece => piece.color === player.color).length;
        player.piecesLeft = { ROAD: 15 - count('roads'), SETTLEMENT: 5 - count('settlements'), CITY: 4 - count('cities') };
        player.score = count('settlements') + 2 * count('cities');
        for (const [resource, amount] of Object.entries(player.resources)) state.bank[resource] -= amount;
        for (const type of [...player.devCards.map(card => card.type), ...player.playedDevCards]) {
            state.devDeck.splice(state.devDeck.indexOf(type), 1);
        }
    }
    updateLongestRoad(state);
    state.largestArmy.count = Math.max(...state.players.map(player => player.knightsPlayed));
    state.diceRoll = layout.diceRoll;
    state.message = layout.message;
    state.settings = { ...state.settings, turnLimitSec: durationSec };
    state.currentPlayerIndex = 0;
    state.phase = PHASES.MAIN_PHASE;
    state.phaseStack = [];
    engine.refreshTurnDeadline(state);
    if (interrupt) {
        // Main and free roads have consumed 50 seconds of the same two-minute budget.
        state.turnTimer.deadlineAt -= 40000;
        state.phaseStack = [PHASES.MAIN_PHASE];
        state.phase = PHASES.ROAD_BUILDING;
        state.pendingRoadBuilding = { roadsLeft: 2 };
        engine.refreshTurnDeadline(state);
        state.turnTimer.deadlineAt -= 10000;
        state.pendingGoldChoices = { [args.ids[0]]: 1 };
        engine.refreshTurnDeadline(state);
    }
    return state;
}


const DEFAULT_PORTS = [
    { q: 1, r: -3, edge: 2, ratio: '3:1', resource: null },
    { q: 3, r: -3, edge: 3, ratio: '2:1', resource: 'WHEAT' },
    { q: 3, r: -1, edge: 4, ratio: '3:1', resource: null },
    { q: 2, r: 1, edge: 4, ratio: '2:1', resource: 'ORE' },
    { q: 0, r: 3, edge: 5, ratio: '3:1', resource: null },
    { q: -2, r: 3, edge: 0, ratio: '2:1', resource: 'SHEEP' },
    { q: -3, r: 2, edge: 0, ratio: '2:1', resource: 'WOOD' },
    { q: -3, r: 0, edge: 1, ratio: '2:1', resource: 'BRICK' },
    { q: -1, r: -2, edge: 2, ratio: '3:1', resource: null },
];

// ─── Scenarios ───────────────────────────────────────────────────────────

function transitionState(ids) {
    const state = engine.initializeGame(ids.map((playerId, i) => ({ playerId, name: i === 0 ? '你' : `玩家${i + 1}` })),
        { settings: { catan: { goalVp: 10, turnLimitSec: 0, redTokensNotAdjacent: false } } }, { rng: () => 0 });
    state.map = DEFAULT_MAP.map(hex => ({ ...hex }));
    state.ports = DEFAULT_PORTS.map(port => ({ ...port }));
    state.robberHex = { q: 0, r: 0 };
    state.phase = PHASES.MAIN_PHASE;
    state.turnFlags.hasRolled = true;
    return state;
}

function rosterLayoutState(ids, layout) {
    const state = transitionState(ids);
    const players = ids.map((id, index) => ({ ...state.players[index], ...layout.players[index], id }));
    const colors = new Set(players.map(player => player.color));
    for (const key of ['settlements', 'cities', 'roads']) {
        layout[key] = layout[key].filter(piece => colors.has(piece.color));
    }
    for (const player of players) {
        for (const [resource, amount] of Object.entries(player.resources)) state.bank[resource] -= amount;
        for (const type of [...player.devCards.map(card => card.type), ...player.playedDevCards]) {
            state.devDeck.splice(state.devDeck.indexOf(type), 1);
        }
    }
    const settings = { ...state.settings, balancedDice: false, ...layout.settings };
    if (!settings.balancedDice) delete state.diceBalance;
    return { ...state, ...layout, settings, players, bank: state.bank, devDeck: state.devDeck, stats: state.stats };
}

function setupReplayActions({ ids, seats, seed }) {
    const rng = createRng(seed);
    const state = engine.initializeGame(seats.map((seat, i) => ({ playerId: ids[i], name: seat.name })), { settings: {} }, { rng });
    const actions = [];
    while (state.phase !== PHASES.TURN_START) {
        const seat = state.currentPlayerIndex;
        const action = SETUP_PRESETS['first-legal'](state, ids[seat]);
        if (!action) throw new Error('No legal setup action for roll-production');
        const result = engine.processAction(state, ids[seat], action, { rng });
        if (result?.error) throw new Error(`Cannot prepare roll-production: ${result.error}`);
        actions.push({ seat, ...action });
    }
    return actions;
}

function blockedRoadState(ids, lastSpace) {
    const state = transitionState(ids);
    state.settlements = [
        { q: -2, r: 0, vertex: 4, color: 'red' }, { q: 0, r: 2, vertex: 3, color: 'red' },
        { q: -2, r: 0, vertex: 0, color: 'blue' }, { q: 0, r: 2, vertex: 5, color: 'blue' },
    ];
    state.roads = [[-2, 0, 4], [-2, 0, 5], [0, 2, 3], [0, 2, 4]]
        .map(([q, r, edge]) => ({ q, r, edge, color: 'red' }));
    const blue = [[-2, 0, 0], [-2, 0, 1], [-2, 0, 2], [-2, 0, 3], [-1, 2, 0], [-1, 1, 2],
    [-2, 2, 1], [-1, 2, 3], [-1, 2, 2], [0, 1, 2], [0, 2, 0], [0, 2, 1], [0, 2, 2]];
    state.roads.push(...blue.filter(([q, r, edge]) => !lastSpace || q !== 0 || r !== 2 || edge !== 2)
        .map(([q, r, edge]) => ({ q, r, edge, color: 'blue' })));
    state.players[0].score = 2;
    state.players[1].score = 2;
    state.players[0].piecesLeft = { ROAD: 11, SETTLEMENT: 3, CITY: 4 };
    state.players[1].piecesLeft = { ROAD: lastSpace ? 3 : 2, SETTLEMENT: 3, CITY: 4 };
    state.players[0].devCards = [{ type: DEV_CARDS.ROAD_BUILDING, boughtThisTurn: false }];
    state.devDeck.splice(state.devDeck.indexOf(DEV_CARDS.ROAD_BUILDING), 1);
    updateLongestRoad(state);
    state.message = lastSpace
        ? '出修路卡后只剩 1 个合法落点；放好这一条应自动结束免费修路。'
        : '仍有 11 条道路库存，但没有合法落点；出修路卡应消耗卡牌并留在主阶段。';
    return state;
}

// End-game economy/conflict stats derived from the scenario's own players, production and VP, so the
// panel agrees with itself: dice income = production, steals and trades balance, and income − expense = cards in hand
// (discards absorb the difference). Only the event lists are chosen.
function endGameEconomy(ids, players, production, vpBreakdown) {
    const n = ids.length;
    const zero = () => Array(n).fill(0);
    const sum = list => list.reduce((a, b) => a + b, 0);
    const setup = [3, 2, 3, 3];
    const steals = [[0, 1], [0, 2], [0, 3], [2, 0], [1, 0], [1, 3], [3, 2], [0, 1]];   // [thief, victim]: 4 knights + 4 sevens
    const monopoly = { by: 1, from: [2, 0, 2, 1] };                                    // seat 1 played Monopoly
    const playerTrades = [[0, 1, 1, 1], [0, 2, 2, 1], [1, 2, 1, 1], [0, 3, 1, 2], [1, 3, 1, 1]];   // [a, b, a gives, b gives]
    const bankTrades = [[0, 3], [0, 3], [0, 2], [1, 4], [2, 3]];                                  // [seat, rate]
    const blocked = [{ WOOD: 1, ORE: 2 }, { WHEAT: 3 }, { BRICK: 2, SHEEP: 1 }, {}];
    const blockedGold = [0, 0, 2, 0];

    const took = zero(), lost = zero(), tradeIn = zero(), tradeOut = zero(), byPlayer = zero(), byBank = zero();
    for (const [a, b] of steals) if (a < n && b < n) { took[a] += 1; lost[b] += 1; }
    for (const [a, b, give, get] of playerTrades) if (a < n && b < n) {
        tradeOut[a] += give; tradeIn[a] += get; tradeOut[b] += get; tradeIn[b] += give; byPlayer[a] += 1; byPlayer[b] += 1;
    }
    for (const [seat, rate] of bankTrades) if (seat < n) { tradeOut[seat] += rate; tradeIn[seat] += 1; byBank[seat] += 1; }
    const monoLost = ids.map((_, i) => (i === monopoly.by ? 0 : monopoly.from[i]));
    const count = (cards, type) => cards.filter(card => (card?.type || card) === type).length;

    const rows = ids.map((id, i) => {
        const p = players[i], vp = vpBreakdown[id];
        const cities = vp.cities / 2, settlementsBuilt = vp.settlements + cities - 2;   // two setup settlements are free
        const roadsBuilt = 15 - p.piecesLeft.ROAD - 2;                                   // two setup roads are free
        const bought = p.playedDevCards.length + p.devCards.length;
        const income = {
            dice: sum(Object.values(production[id])), setup: setup[i], yop: 2 * count(p.playedDevCards, DEV_CARDS.YEAR_OF_PLENTY),
            mono: i === monopoly.by ? sum(monoLost) : 0, steal: took[i], trade: tradeIn[i],
        };
        const spent = {
            road: 2 * roadsBuilt, settlement: 4 * settlementsBuilt, city: 5 * cities, devCard: 3 * bought,
            mono: monoLost[i], stolen: lost[i], trade: tradeOut[i],
        };
        // shortcut: balances exactly only at the default 4 seats; 2–3 seat variants drop events, so clamp at 0.
        const discard = Math.max(0, sum(Object.values(income)) - sum(Object.values(spent)) - sum(Object.values(p.resources)));
        const expense = { ...spent, discard };
        return {
            income: { ...income, total: sum(Object.values(income)) },
            expense: { ...expense, total: sum(Object.values(expense)) },
            trade: { player: byPlayer[i], bank: byBank[i] },
            robber: {
                blocked: blocked[i], blockedGold: blockedGold[i], blockedTotal: sum(Object.values(blocked[i])) + blockedGold[i],
                knights: p.knightsPlayed, took: took[i], lost: lost[i],
            },
            dev: {
                bought, knight: count(p.playedDevCards, DEV_CARDS.KNIGHT), road: count(p.playedDevCards, DEV_CARDS.ROAD_BUILDING),
                yop: count(p.playedDevCards, DEV_CARDS.YEAR_OF_PLENTY), mono: count(p.playedDevCards, DEV_CARDS.MONOPOLY), vp: count(p.devCards, DEV_CARDS.VP),
            },
        };
    });
    const byId = key => Object.fromEntries(ids.map((id, i) => [id, rows[i][key]]));
    return Object.fromEntries(['income', 'expense', 'trade', 'robber', 'dev'].map(key => [key, byId(key)]));
}

const transitionSeats = [{ name: '你' }, { name: '玩家2' }, { name: '玩家3' }, { name: '玩家4' }];
const transitionBots = { 1: { onTradeOffer: 'keep-stance' }, 2: { onTradeOffer: 'keep-stance' }, 3: { onTradeOffer: 'keep-stance' } };

export const scenarios = [
    {
        id: 'road-building-blocked', label: '修路卡 · 无合法落点',
        playerCount: { min: 2, max: 4, default: 3 },
        description: '点击已有修路卡：卡牌消耗，系统说明无合法落点，仍可结束回合。刷新重测。',
        seats: transitionSeats, bots: transitionBots,
        seed: { state: ({ ids }) => blockedRoadState(ids, false) },
    },
    {
        id: 'road-building-last-space', label: '修路卡 · 最后一个落点',
        playerCount: { min: 2, max: 4, default: 3 },
        description: '出修路卡，预选并确认唯一落点；应免费放置 1 条后自动返回主阶段。刷新重测。',
        seats: transitionSeats, bots: transitionBots,
        seed: { state: ({ ids }) => blockedRoadState(ids, true) },
    },
    {
        id: 'trade-confirm-insufficient', label: '交易 · 接受后资源不足',
        playerCount: { min: 2, max: 4, default: 3 },
        description: '玩家2已接受。先按 1 在中央沙漠旁修一条路花掉木材，再按 T 点成交：应报资源不足；原方案保留，仍可撤销。',
        seats: transitionSeats, bots: transitionBots,
        seed: {
            state: ({ ids }) => {
                const state = transitionState(ids);
                state.settlements = [{ q: 0, r: 0, vertex: 0, color: 'red' }];
                state.players[0].score = 1;
                state.players[0].piecesLeft.SETTLEMENT = 4;
                Object.assign(state.players[0].resources, { WOOD: 1, BRICK: 1 });
                state.players[1].resources.ORE = 1;
                state.bank.WOOD--; state.bank.BRICK--; state.bank.ORE--;
                state.pendingTrade = {
                    proposerId: ids[0], give: { WOOD: 1 }, want: { ORE: 1 },
                    targetIds: [ids[1]], responses: { [ids[1]]: 'accept' }
                };
                state.message = '玩家2已接受交易。先修路花掉木材，再尝试成交，最后撤销方案。';
                return state;
            }
        },
    },
    {
        id: 'turn-entry-victory', label: '胜利 · 最长道路转移',
        playerCount: { min: 3, max: 4, default: 3, reason: 'Requires the builder, road recipient and current road holder.' },
        description: '按 2，在中央沙漠右下角建村（顶点 2），切断玩家3道路，使玩家2达到 10 分，立即获胜。',
        seats: transitionSeats, bots: transitionBots,
        seed: {
            state: ({ ids }) => {
                const state = transitionState(ids);
                state.roads = [0, 1, 2, 3, 4].flatMap(edge => [
                    { q: 0, r: 0, edge, color: 'orange' }, { q: 2, r: 0, edge, color: 'blue' },
                ]);
                state.roads.push({ q: 0, r: 1, edge: 0, color: 'red' }, { q: 0, r: 1, edge: 1, color: 'red' });
                state.settlements = [{ q: 0, r: 1, vertex: 2, color: 'red' }, { q: 0, r: 0, vertex: 5, color: 'orange' }];
                const otherRoadEnds = new Set(state.roads.filter(road => road.color !== 'blue').flatMap(road =>
                    verticesOfEdge(road.q, road.r, road.edge).map(v => vertexKey(v.q, v.r, v.vertex))));
                for (const v of allLandVertices(state.map)) {
                    if (state.cities.length === 4) break;
                    if (!otherRoadEnds.has(v.key) && canPlaceSettlement(state, 'blue', v.q, v.r, v.vertex, { ignoreRoadRule: true })) {
                        state.cities.push({ q: v.q, r: v.r, vertex: v.vertex, color: 'blue' });
                    }
                }
                state.players[0].score = 1;
                state.players[1].score = 8;
                state.players[1].piecesLeft.CITY = 0;
                state.players[2].score = 3;
                state.longestRoad = { holderId: ids[2], length: 5 };
                for (const player of state.players) player.piecesLeft.ROAD = 15 - state.roads.filter(r => r.color === player.color).length;
                state.players[0].piecesLeft.SETTLEMENT = 4;
                state.players[2].piecesLeft.SETTLEMENT = 4;
                for (const resource of ['WOOD', 'BRICK', 'SHEEP', 'WHEAT']) {
                    state.players[0].resources[resource] = 1; state.bank[resource]--;
                }
                state.message = '在中央沙漠右下角建村（顶点 2），使玩家2获最长道路达到 10 分，立即获胜。';
                return state;
            }
        },
    },
    {
        id: 'knight-victory-stat', label: '终局 · 骑士统计',
        playerCount: { min: 2, max: 4, default: 3 },
        description: '你有 8 VP，已打出两张骑士并持有第三张。Live 中打出骑士取得最大军团并获胜；打开排名的「冲突」页，骑士应显示 3。刷新重测。',
        seats: transitionSeats, bots: transitionBots,
        seed: {
            state: ({ ids }) => {
                const state = transitionState(ids);
                const player = state.players[0];
                for (const vertex of allLandVertices(state.map)) {
                    if (state.cities.length === 4) break;
                    if (canPlaceSettlement(state, player.color, vertex.q, vertex.r, vertex.vertex, { ignoreRoadRule: true })) {
                        state.cities.push({ q: vertex.q, r: vertex.r, vertex: vertex.vertex, color: player.color });
                    }
                }
                if (state.cities.length !== 4) throw new Error('Knight victory fixture needs four legal city spaces');
                player.score = 8;
                player.piecesLeft.CITY = 0;
                player.knightsPlayed = 2;
                player.playedDevCards = [DEV_CARDS.KNIGHT, DEV_CARDS.KNIGHT];
                player.devCards = [{ type: DEV_CARDS.KNIGHT, boughtThisTurn: false }];
                for (let i = 0; i < 3; i++) {
                    const index = state.devDeck.indexOf(DEV_CARDS.KNIGHT);
                    if (index === -1) throw new Error('Knight victory fixture needs three Knight cards');
                    state.devDeck.splice(index, 1);
                }
                state.largestArmy = { holderId: null, count: 2 };
                state.turnFlags = { hasRolled: true, devCardPlayed: false };
                state.message = '你有 8 VP，打出第三张骑士将取得最大军团并达到 10 VP。';
                return state;
            }
        },
    },
    {
        id: 'simultaneous-victory', label: '胜利 · 共同获胜',
        playerCount: { min: 3, max: 4, default: 3, reason: 'Requires both winners and the current road holder.' },
        description: '你有 9 分，玩家2有 8 分。在中央沙漠右下角建村（顶点 2），你与获得最长道路的玩家2同时达到 10 分，共同获胜。',
        seats: transitionSeats, bots: transitionBots,
        seed: {
            state: args => {
                const state = scenarios.find(sc => sc.id === 'turn-entry-victory').seed.state(args);
                const otherRoadEnds = new Set(state.roads.filter(road => road.color !== 'red').flatMap(road =>
                    verticesOfEdge(road.q, road.r, road.edge).map(v => vertexKey(v.q, v.r, v.vertex))));
                // Reserve the winning village and its distance clearance while placing the four existing cities.
                state.settlements.push({ q: 0, r: 0, vertex: 2, color: 'red' });
                for (const v of allLandVertices(state.map)) {
                    if (state.cities.filter(city => city.color === 'red').length === 4) break;
                    if (!otherRoadEnds.has(v.key) && canPlaceSettlement(state, 'red', v.q, v.r, v.vertex, { ignoreRoadRule: true })) {
                        state.cities.push({ q: v.q, r: v.r, vertex: v.vertex, color: 'red' });
                    }
                }
                state.settlements.pop();
                state.players[0].score = 9;
                state.players[0].piecesLeft.CITY = 0;
                state.message = '在中央沙漠右下角建村（顶点 2），你与玩家2同时达到 10 分，共同获胜。';
                return state;
            }
        },
    },
    {
        id: 'simultaneous-victory-result', label: '胜利 · 共同获胜（结果）',
        playerCount: { min: 3, max: 4, default: 3, reason: 'Requires both winners and the current road holder.' },
        description: '重放「共同获胜」场景的建村动作，直接查看两位赢家的终局界面。',
        seats: transitionSeats,
        seed: { replay: {
            prepare: state => Object.assign(state, scenarios.find(sc => sc.id === 'simultaneous-victory')
                .seed.state({ ids: state.players.map(player => player.id), seats: transitionSeats })),
            actions: [{ seat: 0, type: 'BUILD_SETTLEMENT', payload: { q: 0, r: 0, vertex: 2 } }],
        } },
    },
    {
        id: 'timer-main', label: '计时 · 主阶段',
        playerCount: { min: 2, max: 4 },
        description: '主阶段 30 秒；建造不重置，超时自动结束。live 验证同步、重连与前后台切换。',
        seats: [{ name: '玩家1 (你)' }, { name: '玩家2' }, { name: '玩家3' }, { name: '玩家4' }],
        seed: { /** Build one timer-enabled main phase for each fresh room. */ state: args => timerScenarioState(args) },
        bots: { 1: { onMyTurn: 'minimal' }, 2: { onMyTurn: 'minimal' }, 3: { onMyTurn: 'minimal' } },
    },
    {
        id: 'timer-long-name', label: '计时 · 长姓名与 15 分钟',
        playerCount: { min: 2, max: 4 },
        description: '长姓名搭配 15 分钟倒计时。计时器在状态文字下方独占一行，姓名与 VP 保持独立。刷新重测。',
        seats: [{ name: 'Alexandria Rose Montgomery (你)' }, { name: '玩家2' }, { name: '玩家3' }, { name: '玩家4' }],
        seed: {
            state: args => {
                const state = timerScenarioState(args, false, 900);
                state.players[0].name = args.seats?.[0]?.name ?? 'Alexandria Rose Montgomery (你)';
                state.message = '检查长姓名与状态文字之后的 15 分钟倒计时。';
                return state;
            }
        },
        bots: { 1: { onMyTurn: 'minimal' }, 2: { onMyTurn: 'minimal' }, 3: { onMyTurn: 'minimal' } },
    },
    {
        id: 'timer-interrupt', label: '计时 · 修路与金矿中断',
        playerCount: { min: 2, max: 4 },
        description: '主阶段与修路共用 70 秒余额，金矿 30 秒。选金矿后继续修路，完成两条路也不会重置主预算。',
        seats: [{ name: '玩家1 (你)' }, { name: '玩家2' }, { name: '玩家3' }, { name: '玩家4' }],
        seed: { /** Build an explicit nested interrupt without hidden production controls. */ state: args => timerScenarioState(args, true) },
        bots: { 1: { onMyTurn: 'minimal' }, 2: { onMyTurn: 'minimal' }, 3: { onMyTurn: 'minimal' } },
    },

    // ── Scenario 1: mid main-phase, 4 players, one overflow hand ──────────
    {
        id: 'mid-game',
        playerCount: { min: 2, max: 4, default: 4 },
        label: '中局 · 主阶段',
        description: '默认4人局，主阶段。玩家1 手牌 11（红色警告）；有玩家3时手牌刚好 7（不变色）',
        seats: [
            { name: '玩家1 (你)' },
            { name: 'WWWWWWWWWWWWWWW' },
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
                            { type: DEV_CARDS.KNIGHT, boughtThisTurn: false },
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
                return rosterLayoutState(ids, {
                    phase: PHASES.MAIN_PHASE,
                    phaseStack: [],
                    currentPlayerIndex: 0,
                    message: '主阶段 — 建造 / 交易 / 买卡 / 结束回合',
                    map: DEFAULT_MAP,
                    ports: DEFAULT_PORTS,
                    settlements: [
                        { q: 0, r: -1, vertex: 4, color: PLAYER_COLOR_ORDER[0] },
                        { q: -1, r: 1, vertex: 0, color: PLAYER_COLOR_ORDER[1] },
                        { q: 1, r: 1, vertex: 2, color: PLAYER_COLOR_ORDER[2] },
                        { q: 0, r: -2, vertex: 5, color: PLAYER_COLOR_ORDER[3] },
                    ],
                    cities: [
                        { q: 1, r: -1, vertex: 1, color: PLAYER_COLOR_ORDER[3] },
                        { q: -1, r: 0, vertex: 4, color: PLAYER_COLOR_ORDER[0] },
                    ],
                    roads: [
                        { q: 0, r: -1, edge: 4, color: PLAYER_COLOR_ORDER[0] },
                        { q: 0, r: -1, edge: 3, color: PLAYER_COLOR_ORDER[0] },
                        { q: -1, r: 0, edge: 4, color: PLAYER_COLOR_ORDER[0] },
                        { q: 1, r: -1, edge: 1, color: PLAYER_COLOR_ORDER[3] },
                        { q: 1, r: -1, edge: 0, color: PLAYER_COLOR_ORDER[3] },
                        { q: 0, r: -2, edge: 4, color: PLAYER_COLOR_ORDER[3] },
                        { q: -1, r: 1, edge: 0, color: PLAYER_COLOR_ORDER[1] },
                        { q: -1, r: 1, edge: 1, color: PLAYER_COLOR_ORDER[1] },
                        { q: 1, r: 1, edge: 2, color: PLAYER_COLOR_ORDER[2] },
                        { q: 1, r: 1, edge: 3, color: PLAYER_COLOR_ORDER[2] },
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
                });
            },
        },
        bots: {
            1: { onMyTurn: 'minimal', onTradeOffer: 'accept', onDiscard: 'highest' },
            2: { onMyTurn: 'minimal', onDiscard: 'highest' },
            3: { onMyTurn: 'minimal', onDiscard: 'highest' },
        },
    },

    // HUD copy review: single-state views derived from the main-phase fixture.
    // Use seat=1 for the waiting player's view of the same state.
    ...[
        ['hud-setup-settlement', '界面文案 · 开局放村庄', '开局第一轮，轮到你放村庄。', state => {
            state.phase = PHASES.SETUP_ROUND_1;
        }],
        ['hud-setup-road', '界面文案 · 开局放道路', '开局第二轮，你已放好村庄，需要放道路。', state => {
            state.phase = PHASES.SETUP_ROUND_2;
            state.pendingSetupRoad = state.settlements.find(piece => piece.color === state.players[0].color);
        }],
        ['hud-turn-start', '界面文案 · 准备掷骰', '你的回合尚未掷骰；建造与发展卡都提示先掷骰。', state => {
            state.phase = PHASES.TURN_START;
            state.turnFlags = { ...state.turnFlags, hasRolled: false };
        }],
        ['hud-robber', '界面文案 · 移动强盗', '掷出 7 后由你移动强盗。', state => {
            state.phase = PHASES.MOVE_ROBBER;
            state.pendingSteal = null;
        }],
        ['hud-steal', '界面文案 · 选择偷牌对象', '强盗已移动，你要选择偷牌对象。', (state, ids) => {
            state.phase = PHASES.MOVE_ROBBER;
            state.pendingSteal = { candidates: [ids[1]] };
        }],
        ['hud-dev-bought', '界面文案 · 刚买的发展卡', '手里有胜利点卡和本回合刚买的骑士。', state => {
            state.players[0].devCards = [
                { type: DEV_CARDS.VP, boughtThisTurn: false },
                { type: DEV_CARDS.KNIGHT, boughtThisTurn: true },
            ];
        }],
        ['hud-dev-played', '界面文案 · 本回合已出发展卡', '本回合已经出过一张发展卡。', state => {
            state.turnFlags = { ...state.turnFlags, devCardPlayed: true };
        }],
        ['hud-trade-sent', '界面文案 · 已发出交易', '你发出的交易：一人接受、一人拒绝、一人在考虑。', (state, ids) => {
            const answers = ['accept', 'reject', 'reconsider'];
            state.pendingTrade = {
                proposerId: ids[0], give: { WOOD: 1, BRICK: 1 }, want: { ORE: 1 }, targetIds: null,
                responses: Object.fromEntries(ids.slice(1).map((id, index) => [id, answers[index]])),
            };
        }],
        ['hud-trade-received', '界面文案 · 收到交易', '玩家2 的回合向你发出交易，你已接受。', (state, ids) => {
            state.currentPlayerIndex = 1;
            state.pendingTrade = {
                proposerId: ids[1], give: { SHEEP: 1 }, want: { WOOD: 2 }, targetIds: null,
                responses: { [ids[0]]: 'accept', ...(ids[2] && { [ids[2]]: 'reject' }) },
            };
        }],
        ['hud-monopoly', '界面文案 · 垄断卡', '手里有一张可以打出的垄断卡。', state => {
            state.players[0].devCards = [{ type: DEV_CARDS.MONOPOLY, boughtThisTurn: false }];
        }],
        ['hud-robber-fog', '界面文案 · 强盗与迷雾', '移动强盗时，第 (2, 0) 格仍被迷雾覆盖。', state => {
            state.phase = PHASES.MOVE_ROBBER;
            state.pendingSteal = null;
            state.map.find(hex => hex.q === 2 && hex.r === 0).terrain = TERRAINS.FOG;
        }],
        ['hud-robber-protected', '界面文案 · 友善强盗保护', '玩家2 只有 2 分，友善强盗不能放到他建筑旁的 (-1, 1) 格。', state => {
            state.phase = PHASES.MOVE_ROBBER;
            state.pendingSteal = null;
            state.settings = { ...state.settings, friendlyRobber: true };
            state.players[1].score = 2;
        }],
        ['hud-trade-waiting', '界面文案 · 交易无人回应', '你发出的交易还没有人回应。', (state, ids) => {
            state.pendingTrade = { proposerId: ids[0], give: { WOOD: 1 }, want: { ORE: 1 }, targetIds: null, responses: {} };
        }],
        ['hud-trade-unaffordable', '界面文案 · 交易资源不足', '玩家2 要你 5 张矿石，你只有 1 张。', (state, ids) => {
            state.currentPlayerIndex = 1;
            state.pendingTrade = { proposerId: ids[1], give: { SHEEP: 1 }, want: { ORE: 5 }, targetIds: null, responses: {} };
        }],
        ['hud-trade-gold', '界面文案 · 交易中等待金矿', '收到交易时，另一位玩家还要领取金矿。', (state, ids) => {
            state.currentPlayerIndex = 1;
            state.pendingTrade = { proposerId: ids[1], give: { SHEEP: 1 }, want: { WOOD: 2 }, targetIds: null, responses: {} };
            state.pendingGoldChoices = { [ids[1]]: 1 };
        }],
        ['hud-bank-empty', '界面文案 · 银行全空', '银行没有任何资源，手里有丰收卡。', state => {
            for (const resource of Object.keys(state.bank)) state.bank[resource] = 0;
        }],
        ['hud-timer-paused', '界面文案 · 计时暂停', '主阶段计时暂停，剩 25 秒。', (state, ids) => {
            Object.assign(state, timerScenarioState({ ids }));
            state.turnTimer = { status: 'paused', deadlineAt: null, remainingMs: 25000, revision: 1 };
        }],
        ['hud-no-stock', '界面文案 · 棋子与发展卡用完', '资源充足，但道路、村庄、城市和发展卡牌堆都已用完。', state => {
            state.players[0].resources = { WOOD: 5, BRICK: 5, SHEEP: 5, WHEAT: 5, ORE: 5 };
            state.players[0].piecesLeft = { ROAD: 0, SETTLEMENT: 0, CITY: 0 };
            state.devDeck = [];
        }],
        ['hud-gold-last', '界面文案 · 金矿领完银行变空', '银行只剩 1 木，你只欠 1 次金矿选择。live 领取后选牌结束。', (state, ids) => {
            Object.assign(state, scenarios.find(scenario => scenario.id === 'resource-last-card').seed.state({ ids }));
            state.pendingGoldChoices = { [ids[0]]: 1 };
        }],
    ].map(([id, label, description, change]) => ({
        id, label, description,
        playerCount: { min: 2, max: 4, default: 4 },
        seats: [{ name: '玩家1 (你)' }, { name: '玩家2' }, { name: '玩家3' }, { name: '玩家4' }],
        // Idle bots make the state usable in Live mode without anyone acting on it.
        bots: { 1: { onMyTurn: 'pause' }, 2: { onMyTurn: 'pause' }, 3: { onMyTurn: 'pause' } },
        seed: { state: args => {
            const state = scenarios.find(scenario => scenario.id === 'mid-game').seed.state(args);
            change(state, args.ids);
            return state;
        } },
    })),

    {
        id: 'discard',
        playerCount: { min: 2, max: 4, default: 4 },
        label: '掷出 7 · 弃牌',
        description: '玩家1 需弃 5/11 张，玩家2、4 需弃 4/8 张；seat=2 的玩家3 有 7 张，只需等待。',
        seats: [{ name: '玩家1 (你)' }, { name: '玩家2' }, { name: '玩家3' }, { name: '玩家4' }],
        seed: {
            state: ({ ids }) => {
                const state = scenarios.find(sc => sc.id === 'mid-game').seed.state({ ids });
                return {
                    ...state,
                    phase: PHASES.WAIT_DISCARD,
                    message: '掷出 7 — 等待手牌超过 7 张的玩家弃牌',
                    diceRoll: { d1: 3, d2: 4, total: 7, seq: 3 },
                    pendingDiscards: Object.fromEntries(state.players.flatMap(player => {
                        const count = Object.values(player.resources).reduce((sum, amount) => sum + amount, 0);
                        return count > 7 ? [[player.id, Math.floor(count / 2)]] : [];
                    })),
                };
            },
        },
        bots: {
            1: { onMyTurn: 'minimal', onDiscard: 'highest' },
            2: { onMyTurn: 'minimal', onDiscard: 'highest' },
            3: { onMyTurn: 'minimal', onDiscard: 'highest' },
        },
    },

    {
        id: 'waiting-discard',
        playerCount: { min: 2, max: 4, default: 4 },
        label: '等待其他玩家 · 弃牌',
        description: '玩家1 手中7张，无需弃牌；其他玩家待弃牌，回合按钮显示 WAITING。view 保持等待；live 约30秒后服务器自动完成弃牌，再由你移动强盗。刷新／Restart重置。',
        seats: [{ name: '玩家1 (你)' }, { name: 'WWWWWWWWWWWWWWW' }, { name: '玩家3' }, { name: '玩家4' }],
        seed: {
            /** Seed a shared discard timer for both frozen previews and live rooms. */
            state: ({ ids }) => {
                const state = scenarios.find(sc => sc.id === 'discard').seed.state({ ids });
                if (state.players[2]) {
                    [state.players[0].resources, state.players[2].resources] = [state.players[2].resources, state.players[0].resources];
                } else {
                    const waiting = { WOOD: 2, BRICK: 1, SHEEP: 2, WHEAT: 1, ORE: 1 };
                    for (const resource of Object.keys(waiting)) state.bank[resource] += state.players[0].resources[resource] - waiting[resource];
                    state.players[0].resources = waiting;
                }
                state.pendingDiscards = Object.fromEntries(state.players.slice(1).flatMap(player => {
                    const count = Object.values(player.resources).reduce((sum, amount) => sum + amount, 0);
                    return count > 7 ? [[player.id, Math.floor(count / 2)]] : [];
                }));
                state.settings = { ...state.settings, turnLimitSec: 30 };
                engine.refreshTurnDeadline(state);
                state.message = '你无需弃牌 — 等待其他玩家；live约30秒后自动完成';
                return state;
            },
        },
        bots: { 1: { onDiscard: 'highest' }, 2: { onDiscard: 'highest' }, 3: { onDiscard: 'highest' } },
    },

    {
        id: 'panel-workbench',
        playerCount: { min: 2, max: 4, default: 4 },
        label: '面板操作 · 弃牌到交易与发展卡',
        description: 'Live：先弃牌、移强盗，再测试玩家/银行交易、建造、丰收与垄断。发展卡每回合限出 1 张；结束回合后 Bot 会自动推进。终局请用 end-game。',
        seats: [{ name: '玩家1 (你)' }, { name: 'WWWWWWWWWWWWWWW' }, { name: 'Winnie' }, { name: '玩家4' }],
        seed: {
            state: ({ ids, seats }) => {
                const state = scenarios.find(sc => sc.id === 'discard').seed.state({ ids });
                state.players[1].name = seats?.[1]?.name ?? state.players[1].name;
                state.players[0].devCards.push(
                    { type: DEV_CARDS.MONOPOLY, boughtThisTurn: false },
                    { type: DEV_CARDS.ROAD_BUILDING, boughtThisTurn: false },
                );
                for (const type of [DEV_CARDS.MONOPOLY, DEV_CARDS.ROAD_BUILDING]) {
                    state.devDeck.splice(state.devDeck.indexOf(type), 1);
                }
                state.devDeckRemaining = state.devDeck.length;
                // Opposite vertices on this hex give the active player a two-target steal picker.
                const secondTarget = state.settlements.find(piece => piece.color === PLAYER_COLOR_ORDER[2]);
                if (secondTarget) Object.assign(secondTarget, { q: -1, r: 1, vertex: 3 });
                return state;
            },
        },
        bots: {
            1: { onMyTurn: 'minimal', onTradeOffer: 'accept', onDiscard: 'highest' },
            2: { onMyTurn: 'minimal', onTradeOffer: 'reject', onDiscard: 'highest' },
            3: { onMyTurn: 'minimal', onTradeOffer: 'reject', onDiscard: 'highest' },
        },
    },

    {
        id: 'resource-shortage',
        playerCount: { min: 2, max: 4, default: 4 },
        label: '库存不足 · 金矿与丰收',
        description: 'Live：银行木1、砖0、羊2、麦4、矿0。金矿先取两羊，再出丰收；空资源禁用，选木后不能重复选木，接着选麦完成。刷新可重置。',
        seats: [{ name: '玩家1 (你)' }, { name: 'WWWWWWWWWWWWWWW' }, { name: '玩家3' }, { name: '玩家4' }],
        seed: {
            state: ({ ids, seats }) => {
                const state = scenarios.find(sc => sc.id === 'mid-game').seed.state({ ids });
                const stock = { WOOD: 1, BRICK: 0, SHEEP: 2, WHEAT: 4, ORE: 0 };
                // Keep the resource totals while concentrating cards away from the bank.
                for (const [resource, count] of Object.entries(stock)) {
                    state.players.at(-1).resources[resource] += state.bank[resource] - count;
                }
                state.bank = stock;
                state.players[1].name = seats?.[1]?.name ?? 'WWWWWWWWWWWWWWW';
                state.players[0].devCards = [{ type: DEV_CARDS.YEAR_OF_PLENTY, boughtThisTurn: false }];
                state.devDeck.push(DEV_CARDS.KNIGHT);
                // Seat 0's existing city borders this gold tile and owes two picks.
                state.map = state.map.map(hex => hex.q === -1 && hex.r === 0
                    ? { ...hex, terrain: TERRAINS.GOLD, number: 6 } : { ...hex });
                state.pendingGoldChoices = { [ids[0]]: 2 };
                state.diceRoll = { d1: 3, d2: 3, total: 6, seq: 3 };
                state.message = '银行库存不足 — 先选 2 次金矿资源，再出丰收';
                return state;
            },
        },
        bots: {
            1: { onMyTurn: 'minimal', onDiscard: 'highest' },
            2: { onMyTurn: 'minimal', onDiscard: 'highest' },
            3: { onMyTurn: 'minimal', onDiscard: 'highest' },
        },
    },

    {
        id: 'resource-last-card',
        playerCount: { min: 2, max: 4, default: 4 },
        label: '银行最后 1 张 · 金矿与丰收',
        description: '银行只剩 1 木，金矿欠选 2 次。金矿取木后剩余选择结束并显示提示，丰收显示银行已空；丰收最后一张使用 plenty-last-card-public。',
        seats: [{ name: '玩家1 (你)' }, { name: 'WWWWWWWWWWWWWWW' }, { name: '玩家3' }, { name: '玩家4' }],
        seed: {
            state: ({ ids, seats }) => {
                const state = scenarios.find(sc => sc.id === 'resource-shortage').seed.state({ ids, seats });
                for (const resource of ['SHEEP', 'WHEAT']) {
                    state.players.at(-1).resources[resource] += state.bank[resource];
                    state.bank[resource] = 0;
                }
                state.message = '银行总共只剩 1 木 — 测试丰收和金矿的最后一张边界';
                return state;
            },
        },
        bots: {
            1: { onMyTurn: 'minimal', onDiscard: 'highest' },
            2: { onMyTurn: 'minimal', onDiscard: 'highest' },
            3: { onMyTurn: 'minimal', onDiscard: 'highest' },
        },
    },

    ...['off', 'half-hidden', 'fully-hidden'].map(hiddenBank => ({
        id: `resource-workbench-${hiddenBank === 'off' ? 'public' : hiddenBank === 'half-hidden' ? 'half-hidden' : 'hidden'}`,
        playerCount: { min: 2, max: 4, default: 4 },
        label: `金矿 6 张与丰收 · ${hiddenBank === 'off' ? '公开' : hiddenBank === 'half-hidden' ? '半公开' : '隐藏'}银行`,
        description: '银行木1、砖0、羊2、麦4、矿0，金矿欠选6张。先领两羊、四麦，再出丰收取最后一木；隐藏模式点两次木，实际领取一张。金矿期间暂停其他操作；丰收重选使用 plenty-shortage 对应模式。刷新重置。',
        bots: { 1: { onMyTurn: 'minimal' }, 2: { onMyTurn: 'minimal' }, 3: { onMyTurn: 'minimal' } },
        seats: [{ name: '玩家1 (你)' }, { name: 'WWWWWWWWWWWWWWW' }, { name: '玩家3' }, { name: '玩家4' }],
        seed: {
            state: ({ ids, seats }) => {
                const state = scenarios.find(sc => sc.id === 'resource-shortage').seed.state({ ids, seats });
                state.settings = { ...state.settings, hiddenBank };
                state.pendingGoldChoices = { [ids[0]]: 6 };
                return state;
            },
        },
    })),
    ...['half-hidden', 'fully-hidden'].map(hiddenBank => ({
        id: `resource-last-card-${hiddenBank === 'half-hidden' ? 'half-hidden' : 'hidden'}`,
        playerCount: { min: 2, max: 4, default: 4 },
        label: `银行最后 1 张 · ${hiddenBank === 'half-hidden' ? '半公开' : '隐藏'}`,
        description: '银行实际只剩一木。金矿点一次领取，剩余欠选结束；丰收最后一张使用 plenty-last-card 对应模式。刷新重置。',
        bots: { 1: { onMyTurn: 'minimal' }, 2: { onMyTurn: 'minimal' }, 3: { onMyTurn: 'minimal' } },
        seats: [{ name: '玩家1 (你)' }, { name: 'WWWWWWWWWWWWWWW' }, { name: '玩家3' }, { name: '玩家4' }],
        seed: {
            state: ({ ids, seats }) => {
                const state = scenarios.find(sc => sc.id === 'resource-last-card').seed.state({ ids, seats });
                state.settings = { ...state.settings, hiddenBank };
                return state;
            },
        },
    })),

    ...['shortage', 'last-card'].flatMap(kind => ['public', 'half-hidden', 'hidden'].map(mode => ({
        id: `plenty-${kind}-${mode}`,
        playerCount: { min: 2, max: 4, default: 4 },
        label: `丰收${kind === 'last-card' ? '最后一张' : '不足重选'} · ${mode === 'public' ? '公开' : mode === 'hidden' ? '隐藏' : '半公开'}`,
        description: '无待领金矿，直接点击丰收。最后一张：公开点一次木，隐藏模式点两次木；不足重选：木只剩1张，重复木不足时改选木＋麦。取消只撤回本地选择，不消费卡牌。',
        seats: [{ name: '玩家1 (你)' }, { name: 'WWWWWWWWWWWWWWW' }, { name: '玩家3' }, { name: '玩家4' }],
        bots: { 1: { onMyTurn: 'minimal' }, 2: { onMyTurn: 'minimal' }, 3: { onMyTurn: 'minimal' } },
        seed: {
            state: ({ ids, seats }) => {
                const source = kind === 'last-card' ? 'resource-last-card' : 'resource-shortage';
                const state = scenarios.find(sc => sc.id === source).seed.state({ ids, seats });
                delete state.pendingGoldChoices;
                state.settings = { ...state.settings, hiddenBank: mode === 'public' ? 'off' : mode === 'hidden' ? 'fully-hidden' : mode };
                state.message = '丰收独立测试起点 — 当前没有待领金矿';
                return state;
            },
        },
    }))),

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
        playerCount: { min: 2, max: 4, default: 4 },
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
                return rosterLayoutState(ids, {
                    phase: PHASES.MAIN_PHASE,
                    phaseStack: [],
                    currentPlayerIndex: 0,
                    message: '主阶段 — 建造 / 交易 / 买卡 / 结束回合',
                    map: DEFAULT_MAP,
                    ports: DEFAULT_PORTS,
                    settlements: [
                        { q: 0, r: -1, vertex: 4, color: PLAYER_COLOR_ORDER[0] },  // 你 — upgrade target
                        { q: -2, r: 0, vertex: 0, color: PLAYER_COLOR_ORDER[0] },  // 你 — upgrade target
                        { q: -1, r: 1, vertex: 0, color: PLAYER_COLOR_ORDER[1] },  // 对手
                        { q: 1, r: 1, vertex: 2, color: PLAYER_COLOR_ORDER[2] },  // 对手
                    ],
                    cities: [
                        { q: -1, r: 0, vertex: 4, color: PLAYER_COLOR_ORDER[0] },  // 你 — already a city
                    ],
                    roads: [
                        { q: 0, r: -1, edge: 4, color: PLAYER_COLOR_ORDER[0] },
                        { q: -1, r: 0, edge: 4, color: PLAYER_COLOR_ORDER[0] },
                        { q: -2, r: 0, edge: 1, color: PLAYER_COLOR_ORDER[0] },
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
                });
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
        playerCount: { min: 2, max: 4, default: 4 },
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
                        id: id0, name: '玩家1 (你)ABCDEDFGHJKLO', color: PLAYER_COLOR_ORDER[0], score: 10,
                        resources: { WOOD: 0, BRICK: 0, SHEEP: 0, WHEAT: 1, ORE: 0 },
                        devCards: [{ type: DEV_CARDS.VP, boughtThisTurn: false }],
                        playedDevCards: [DEV_CARDS.KNIGHT, DEV_CARDS.KNIGHT, DEV_CARDS.KNIGHT, DEV_CARDS.YEAR_OF_PLENTY],
                        knightsPlayed: 3,
                        piecesLeft: { ROAD: 7, SETTLEMENT: 2, CITY: 1 },
                    },
                    {
                        id: id1, name: 'WWWWWWWWWWWWWWW', color: PLAYER_COLOR_ORDER[1], score: 7,
                        resources: { WOOD: 2, BRICK: 1, SHEEP: 3, WHEAT: 0, ORE: 2 },
                        devCards: [], playedDevCards: [DEV_CARDS.MONOPOLY], knightsPlayed: 0,
                        piecesLeft: { ROAD: 9, SETTLEMENT: 2, CITY: 2 },
                    },
                    {
                        id: id2, name: '玩家3', color: PLAYER_COLOR_ORDER[2], score: 5,
                        resources: { WOOD: 1, BRICK: 0, SHEEP: 0, WHEAT: 2, ORE: 1 },
                        devCards: [], playedDevCards: [DEV_CARDS.KNIGHT, DEV_CARDS.ROAD_BUILDING], knightsPlayed: 1,
                        piecesLeft: { ROAD: 11, SETTLEMENT: 3, CITY: 3 },
                    },
                    {
                        id: id3, name: '玩家4', color: PLAYER_COLOR_ORDER[3], score: 6,
                        resources: { WOOD: 0, BRICK: 2, SHEEP: 1, WHEAT: 0, ORE: 0 },
                        devCards: [], playedDevCards: [], knightsPlayed: 0,
                        piecesLeft: { ROAD: 10, SETTLEMENT: 2, CITY: 3 },
                    },
                ];
                const diceCounts = { 2: 1, 3: 3, 4: 4, 5: 5, 6: 8, 7: 4, 8: 7, 9: 5, 10: 3, 11: 2, 12: 1 };
                const production = {
                    [id0]: { WOOD: 11, BRICK: 8, SHEEP: 4, WHEAT: 14, ORE: 9 },
                    [id1]: { WOOD: 6, BRICK: 12, SHEEP: 7, WHEAT: 5, ORE: 3 },
                    [id2]: { WOOD: 5, BRICK: 5, SHEEP: 9, WHEAT: 3, ORE: 6 },
                    [id3]: { WOOD: 8, BRICK: 4, SHEEP: 6, WHEAT: 7, ORE: 2 },
                };
                const vpBreakdown = {
                    [id0]: { settlements: 2, cities: 4, longestRoad: 0, largestArmy: 2, devCardVp: 1, total: 9 },
                    [id1]: { settlements: 3, cities: 2, longestRoad: 2, largestArmy: 0, devCardVp: 0, total: 7 },
                    [id2]: { settlements: 3, cities: 2, longestRoad: 0, largestArmy: 0, devCardVp: 0, total: 5 },
                    [id3]: { settlements: 2, cities: 4, longestRoad: 0, largestArmy: 0, devCardVp: 0, total: 6 },
                };
                return rosterLayoutState(ids, {
                    phase: PHASES.END_GAME,
                    phaseStack: [],
                    currentPlayerIndex: 0,
                    winnerId: id0,
                    winnerIds: [id0],
                    message: '游戏结束！',
                    map: DEFAULT_MAP,
                    ports: DEFAULT_PORTS,
                    settlements: [
                        { q: 0, r: -1, vertex: 4, color: PLAYER_COLOR_ORDER[0] },
                        { q: -2, r: 0, vertex: 0, color: PLAYER_COLOR_ORDER[0] },
                        { q: -1, r: 1, vertex: 0, color: PLAYER_COLOR_ORDER[1] },
                        { q: 2, r: -2, vertex: 3, color: PLAYER_COLOR_ORDER[1] },
                        { q: 0, r: 2, vertex: 1, color: PLAYER_COLOR_ORDER[1] },
                        { q: 1, r: 1, vertex: 2, color: PLAYER_COLOR_ORDER[2] },
                        { q: -1, r: -1, vertex: 5, color: PLAYER_COLOR_ORDER[2] },
                        { q: -2, r: 2, vertex: 1, color: PLAYER_COLOR_ORDER[2] },
                        { q: 0, r: -2, vertex: 5, color: PLAYER_COLOR_ORDER[3] },
                        { q: 2, r: 0, vertex: 4, color: PLAYER_COLOR_ORDER[3] },
                    ],
                    cities: [
                        { q: 1, r: -1, vertex: 1, color: PLAYER_COLOR_ORDER[3] },
                        { q: -1, r: 0, vertex: 4, color: PLAYER_COLOR_ORDER[0] },
                        { q: 0, r: -1, vertex: 0, color: PLAYER_COLOR_ORDER[0] },
                        { q: 1, r: 0, vertex: 3, color: PLAYER_COLOR_ORDER[3] },
                    ],
                    roads: [
                        { q: 0, r: -1, edge: 4, color: PLAYER_COLOR_ORDER[0] },
                        { q: 0, r: -1, edge: 3, color: PLAYER_COLOR_ORDER[0] },
                        { q: -1, r: 0, edge: 4, color: PLAYER_COLOR_ORDER[0] },
                        { q: -1, r: 0, edge: 5, color: PLAYER_COLOR_ORDER[0] },
                        { q: -2, r: 0, edge: 1, color: PLAYER_COLOR_ORDER[0] },
                    ],
                    robberHex: { q: 0, r: 0 },
                    players,
                    bank: { WOOD: 16, BRICK: 16, SHEEP: 15, WHEAT: 16, ORE: 16 },
                    diceRoll: { d1: 5, d2: 6, total: 11, seq: 43 },
                    devDeckRemaining: 18,
                    turnFlags: { hasRolled: true, devCardPlayed: false },
                    longestRoad: { holderId: id1, length: 6 },
                    largestArmy: { holderId: id0, count: 3 },
                    endGameStats: {
                        diceCounts,
                        production: Object.fromEntries(ids.map(id => [id, production[id]])),
                        vpBreakdown: Object.fromEntries(ids.map(id => [id, vpBreakdown[id]])),
                        ...endGameEconomy(ids, players, production, vpBreakdown),
                    },
                });
            },
        },
        bots: {
            1: { onMyTurn: 'minimal' },
            2: { onMyTurn: 'minimal' },
            3: { onMyTurn: 'minimal' },
        },
    },

    // ── Scenario 4: all card, achievement, and board-piece assets ─────────
    {
        id: 'asset-gallery',
        playerCount: { min: 3, max: 4, default: 4, reason: 'Shows the red road crown and orange army crown together.' },
        label: '素材展厅 · 卡牌与棋子',
        description: '五种资源、五种发展牌数量各不相同；红色持有最长道路、橙色持有最大军队，用于比较不同玩家颜色的皇冠与数字；同时展示岛上棋子。',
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
                        id: id0, name: 'WMABCDFEHDSMMW', color: PLAYER_COLOR_ORDER[0], score: 6,
                        resources: { WOOD: 1, BRICK: 2, SHEEP: 3, WHEAT: 4, ORE: 5 },
                        devCards: [
                            { type: DEV_CARDS.KNIGHT, boughtThisTurn: false },
                            { type: DEV_CARDS.VP, boughtThisTurn: false },
                            { type: DEV_CARDS.VP, boughtThisTurn: false },
                            { type: DEV_CARDS.ROAD_BUILDING, boughtThisTurn: false },
                            { type: DEV_CARDS.ROAD_BUILDING, boughtThisTurn: false },
                            { type: DEV_CARDS.ROAD_BUILDING, boughtThisTurn: false },
                            { type: DEV_CARDS.YEAR_OF_PLENTY, boughtThisTurn: false },
                            { type: DEV_CARDS.YEAR_OF_PLENTY, boughtThisTurn: false },
                            { type: DEV_CARDS.YEAR_OF_PLENTY, boughtThisTurn: false },
                            { type: DEV_CARDS.YEAR_OF_PLENTY, boughtThisTurn: false },
                            { type: DEV_CARDS.MONOPOLY, boughtThisTurn: false },
                            { type: DEV_CARDS.MONOPOLY, boughtThisTurn: false },
                            { type: DEV_CARDS.MONOPOLY, boughtThisTurn: false },
                            { type: DEV_CARDS.MONOPOLY, boughtThisTurn: false },
                            { type: DEV_CARDS.MONOPOLY, boughtThisTurn: false },
                        ],
                        playedDevCards: [DEV_CARDS.KNIGHT, DEV_CARDS.KNIGHT, DEV_CARDS.KNIGHT],
                        knightsPlayed: 3,
                        piecesLeft: { ROAD: 8, SETTLEMENT: 2, CITY: 1 },
                    },
                    {
                        id: id1, name: '玩家2', color: PLAYER_COLOR_ORDER[1], score: 6,
                        resources: { WOOD: 2, BRICK: 1, SHEEP: 4, WHEAT: 2, ORE: 3 },
                        devCards: [
                            { type: DEV_CARDS.KNIGHT, boughtThisTurn: false },
                            { type: DEV_CARDS.MONOPOLY, boughtThisTurn: false },
                        ],
                        playedDevCards: [DEV_CARDS.KNIGHT, DEV_CARDS.KNIGHT], knightsPlayed: 2,
                        piecesLeft: { ROAD: 10, SETTLEMENT: 3, CITY: 2 },
                    },
                    {
                        id: id2, name: '1234567890', color: PLAYER_COLOR_ORDER[2], score: 7,
                        resources: { WOOD: 3, BRICK: 4, SHEEP: 1, WHEAT: 3, ORE: 2 },
                        devCards: [
                            { type: DEV_CARDS.ROAD_BUILDING, boughtThisTurn: false },
                            { type: DEV_CARDS.YEAR_OF_PLENTY, boughtThisTurn: false },
                            { type: DEV_CARDS.VP, boughtThisTurn: false },
                        ],
                        playedDevCards: Array(4).fill(DEV_CARDS.KNIGHT), knightsPlayed: 4,
                        piecesLeft: { ROAD: 11, SETTLEMENT: 3, CITY: 3 },
                    },
                    {
                        id: id3, name: 'WWWWWWWWWWWWWWW', color: PLAYER_COLOR_ORDER[3], score: 4,
                        resources: { WOOD: 4, BRICK: 3, SHEEP: 2, WHEAT: 1, ORE: 4 },
                        devCards: [
                            { type: DEV_CARDS.KNIGHT, boughtThisTurn: false },
                            { type: DEV_CARDS.KNIGHT, boughtThisTurn: false },
                            { type: DEV_CARDS.ROAD_BUILDING, boughtThisTurn: false },
                            { type: DEV_CARDS.YEAR_OF_PLENTY, boughtThisTurn: false },
                            { type: DEV_CARDS.MONOPOLY, boughtThisTurn: false },
                        ],
                        playedDevCards: [], knightsPlayed: 0,
                        piecesLeft: { ROAD: 12, SETTLEMENT: 3, CITY: 3 },
                    },
                ];
                const colors = new Set(ids.map((_, index) => PLAYER_COLOR_ORDER[index]));
                const state = {
                    phase: PHASES.MAIN_PHASE,
                    phaseStack: [],
                    currentPlayerIndex: 0,
                    message: '素材展厅 — 卡牌、成就与棋子展示',
                    map: DEFAULT_MAP,
                    ports: DEFAULT_PORTS,
                    settlements: [
                        { q: 0, r: -1, vertex: 4, color: PLAYER_COLOR_ORDER[0] },
                        { q: -2, r: 1, vertex: 2, color: PLAYER_COLOR_ORDER[0] },
                        { q: 2, r: -1, vertex: 2, color: PLAYER_COLOR_ORDER[1] },
                        { q: 1, r: 1, vertex: 2, color: PLAYER_COLOR_ORDER[2] },
                        { q: 0, r: -2, vertex: 5, color: PLAYER_COLOR_ORDER[3] },
                    ],
                    cities: [
                        { q: -1, r: 0, vertex: 4, color: PLAYER_COLOR_ORDER[0] },
                        { q: 1, r: -1, vertex: 1, color: PLAYER_COLOR_ORDER[1] },
                        { q: 2, r: 0, vertex: 4, color: PLAYER_COLOR_ORDER[3] },
                    ],
                    roads: [
                        { q: 0, r: 0, edge: 0, color: PLAYER_COLOR_ORDER[0] },
                        { q: 0, r: 0, edge: 1, color: PLAYER_COLOR_ORDER[0] },
                        { q: 0, r: 0, edge: 2, color: PLAYER_COLOR_ORDER[0] },
                        { q: 0, r: 0, edge: 3, color: PLAYER_COLOR_ORDER[0] },
                        { q: 0, r: 0, edge: 4, color: PLAYER_COLOR_ORDER[0] },
                        { q: 0, r: 0, edge: 5, color: PLAYER_COLOR_ORDER[0] },
                        { q: 1, r: -1, edge: 4, color: PLAYER_COLOR_ORDER[0] },
                        { q: 1, r: -1, edge: 1, color: PLAYER_COLOR_ORDER[1] },
                        { q: 1, r: -1, edge: 0, color: PLAYER_COLOR_ORDER[1] },
                        { q: 1, r: 1, edge: 2, color: PLAYER_COLOR_ORDER[2] },
                        { q: 1, r: 1, edge: 3, color: PLAYER_COLOR_ORDER[2] },
                        { q: 2, r: -2, edge: 3, color: PLAYER_COLOR_ORDER[3] },
                    ],
                    robberHex: { q: 0, r: 0 },
                    players,
                    bank: { WOOD: 11, BRICK: 12, SHEEP: 13, WHEAT: 14, ORE: 15 },
                    diceRoll: { d1: 2, d2: 5, total: 7, seq: 12 },
                    devDeckRemaining: 17,
                    turnFlags: { hasRolled: true, devCardPlayed: false },
                    longestRoad: { holderId: id0, length: 7 },
                    largestArmy: { holderId: id2, count: 4 },
                    pendingSetupRoad: null,
                    stats: null,
                    endGameStats: null,
                };
                state.players = ids.map((_, index) => players[index]);
                for (const key of ['settlements', 'cities', 'roads']) {
                    state[key] = state[key].filter(piece => colors.has(piece.color));
                }
                return state;
            },
        },
    },

    // ── Scenario 5: Road Building after the player runs low on roads ──────
    {
        id: 'road-building-low-stock',
        playerCount: { min: 2, max: 4, default: 4 },
        label: '修路卡 · 仅剩 1 条道路',
        description: '玩家出修路卡前仅剩 1 条道路；进入修路阶段时为 0/1，只能免费放置这一条。',
        seats: [
            { name: '玩家1 (你)' },
            { name: '玩家2' },
            { name: '玩家3' },
            { name: '玩家4' },
        ],
        seed: {
            state: ({ ids }) => {
                const base = scenarios.find(sc => sc.id === 'asset-gallery');
                const state = base.seed.state({ ids });
                if (ids.length < 3) state.largestArmy = { holderId: null, count: 0 };
                const player = state.players[0];

                const roadBuildingIndex = player.devCards.findIndex(card => card.type === DEV_CARDS.ROAD_BUILDING);
                if (roadBuildingIndex >= 0) player.devCards.splice(roadBuildingIndex, 1);
                player.playedDevCards = [...player.playedDevCards, DEV_CARDS.ROAD_BUILDING];
                player.piecesLeft = { ...player.piecesLeft, ROAD: 1 };
                state.phase = PHASES.ROAD_BUILDING;
                state.phaseStack = [PHASES.MAIN_PHASE];
                state.pendingRoadBuilding = { roadsLeft: 1, roadsTotal: 1 };
                state.turnFlags = { ...state.turnFlags, devCardPlayed: true };
                state.message = '修路卡 — 免费放置 1 条道路；出牌前库存仅剩 1 条';
                return state;
            },
        },
    },

    // ── Scenario 6: replay setup → TURN_START for FlyingCards animation ───
    //
    // Derived with rngSeed=7: 4 players, startPlayerIndex=1 (snake order:
    // 1→2→3→0→0→3→2→1). 16 actions total. After the last PLACE_ROAD the
    // engine sets phase=TURN_START and currentPlayerIndex=startPlayerIndex(1).
    // Seat 0 is the viewer — in animate mode, the panel will pause at the
    // final frame where seat 1 (first player) is at TURN_START and can ROLL_DICE.
    {
        id: 'roll-production',
        playerCount: { min: 2, max: 4, default: 4 },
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
                actions: context => context.ids.length !== 4 || context.seed !== 7 ? setupReplayActions(context) : [
                    { seat: 1, type: 'PLACE_SETTLEMENT', payload: { q: -2, r: 0, vertex: 0 } },
                    { seat: 1, type: 'PLACE_ROAD', payload: { q: -2, r: 0, edge: 0 } },
                    { seat: 2, type: 'PLACE_SETTLEMENT', payload: { q: -2, r: 0, vertex: 2 } },
                    { seat: 2, type: 'PLACE_ROAD', payload: { q: -2, r: 0, edge: 1 } },
                    { seat: 3, type: 'PLACE_SETTLEMENT', payload: { q: -2, r: 0, vertex: 4 } },
                    { seat: 3, type: 'PLACE_ROAD', payload: { q: -2, r: 0, edge: 3 } },
                    { seat: 0, type: 'PLACE_SETTLEMENT', payload: { q: -2, r: 1, vertex: 2 } },
                    { seat: 0, type: 'PLACE_ROAD', payload: { q: -2, r: 1, edge: 1 } },
                    { seat: 0, type: 'PLACE_SETTLEMENT', payload: { q: -2, r: 1, vertex: 4 } },
                    { seat: 0, type: 'PLACE_ROAD', payload: { q: -2, r: 1, edge: 3 } },
                    { seat: 3, type: 'PLACE_SETTLEMENT', payload: { q: -2, r: 2, vertex: 2 } },
                    { seat: 3, type: 'PLACE_ROAD', payload: { q: -2, r: 2, edge: 1 } },
                    { seat: 2, type: 'PLACE_SETTLEMENT', payload: { q: -2, r: 2, vertex: 4 } },
                    { seat: 2, type: 'PLACE_ROAD', payload: { q: -2, r: 2, edge: 3 } },
                    { seat: 1, type: 'PLACE_SETTLEMENT', payload: { q: -1, r: -1, vertex: 0 } },
                    { seat: 1, type: 'PLACE_ROAD', payload: { q: -1, r: -1, edge: 0 } },
                ],
            },
        },
        bots: {
            1: { onMyTurn: 'minimal', onTradeOffer: 'accept', onDiscard: 'highest' },
            2: { onMyTurn: 'minimal', onDiscard: 'highest' },
            3: { onMyTurn: 'minimal', onDiscard: 'highest' },
        },
    },

    // ── Scenario 7: Malaysia map (44 格, placeholder tiles) ───────────────
    //
    // View-only look at the 44-tile Malaysia board: peninsula + Borneo as two
    // SEPARATE, unconnected land masses (no bridge). Terrain/numbers are RANDOM
    // placeholder (regenerated each load) — tuned later.
    {
        id: 'malaysia-map',
        playerCount: { min: 2, max: 4, default: 4 },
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
                return rosterLayoutState(ids, {
                    phase: PHASES.MAIN_PHASE,
                    phaseStack: [],
                    currentPlayerIndex: 0,
                    message: '马来西亚地图预览 — 地形为随机占位',
                    settings: { map: MAPS.MALAYSIA },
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
                });
            },
        },
        bots: {
            1: { onMyTurn: 'minimal', onDiscard: 'highest' },
            2: { onMyTurn: 'minimal', onDiscard: 'highest' },
            3: { onMyTurn: 'minimal', onDiscard: 'highest' },
        },
    },

    // ── Scenario 8: Pond map (24 格, data-driven mapdef) ──────────────────
    //
    // View-only look at the 24-tile Pond board. Terrain/numbers are random
    // placeholder (regenerated each load) from the generic mapdef generator —
    // 20 fixed tokens + 3 random distinct fill tokens. Ports: fixed slots,
    // shuffled types. No buildings — pure silhouette/token/port preview.
    {
        id: 'pond-map',
        playerCount: { min: 2, max: 4, default: 4 },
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
                return rosterLayoutState(ids, {
                    phase: PHASES.MAIN_PHASE,
                    phaseStack: [],
                    currentPlayerIndex: 0,
                    message: '池塘地图预览 — 地形为随机占位',
                    settings: { map: MAPS.POND },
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
                });
            },
        },
        bots: {
            1: { onMyTurn: 'minimal', onDiscard: 'highest' },
            2: { onMyTurn: 'minimal', onDiscard: 'highest' },
            3: { onMyTurn: 'minimal', onDiscard: 'highest' },
        },
    },
];
