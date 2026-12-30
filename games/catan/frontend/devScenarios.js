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
//   • roll-production — replay seed, setup→TURN_START; roll in live mode for
//                       the dice→FlyingCards animation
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

// Bank-visibility mode names shared by the generated resource / plenty variants.
const BANK_MODE = {
    public: { en: 'public', 'zh-CN': '公开', 'zh-TW': '公開' },
    'half-hidden': { en: 'half-hidden', 'zh-CN': '半公开', 'zh-TW': '半公開' },
    hidden: { en: 'hidden', 'zh-CN': '隐藏', 'zh-TW': '隱藏' },
};
// HUD copy review variants: [en state, zh-TW state, en description, zh-TW description]; zh-CN comes from the table in `scenarios`.
const HUD_TEXT = {
    'hud-setup-settlement': ['place setup settlement', '開局放村莊', 'First setup round: it is your turn to place a settlement.', '開局第一輪，輪到你放村莊。'],
    'hud-setup-road': ['place setup road', '開局放道路', 'Second setup round: your settlement is placed and you need to place a road.', '開局第二輪，你已放好村莊，需要放道路。'],
    'hud-turn-start': ['ready to roll', '準備擲骰', 'Your turn has not rolled yet; build and development card hints say to roll first.', '你的回合尚未擲骰；建造與發展卡都提示先擲骰。'],
    'hud-robber': ['move robber', '移動強盜', 'After a 7, you move the robber.', '擲出 7 後由你移動強盜。'],
    'hud-steal': ['choose steal target', '選擇偷牌對象', 'The robber has moved and you must choose whom to steal from.', '強盜已移動，你要選擇偷牌對象。'],
    'hud-dev-bought': ['just-bought dev card', '剛買的發展卡', 'You hold a Victory Point card and a Knight bought this turn.', '手裡有勝利點卡和本回合剛買的騎士。'],
    'hud-dev-played': ['dev card played this turn', '本回合已出發展卡', 'A development card has already been played this turn.', '本回合已經出過一張發展卡。'],
    'hud-trade-sent': ['trade sent', '已發出交易', 'Your trade offer: one player accepted, one rejected, one is still considering.', '你發出的交易：一人接受、一人拒絕、一人在考慮。'],
    'hud-trade-received': ['trade received', '收到交易', 'Player 2 offers you a trade on their turn and you have accepted.', '玩家2 的回合向你發出交易，你已接受。'],
    'hud-monopoly': ['Monopoly card', '壟斷卡', 'You hold a Monopoly card that can be played.', '手裡有一張可以打出的壟斷卡。'],
    'hud-robber-fog': ['robber and fog', '強盜與迷霧', 'While moving the robber, tile (2, 0) is still covered by fog.', '移動強盜時，第 (2, 0) 格仍被迷霧覆蓋。'],
    'hud-robber-protected': ['friendly robber protection', '友善強盜保護', 'Player 2 has only 2 points, so the friendly robber cannot go to tile (-1, 1) beside their buildings.', '玩家2 只有 2 分，友善強盜不能放到他建築旁的 (-1, 1) 格。'],
    'hud-trade-waiting': ['trade, no response', '交易無人回應', 'Your trade offer has had no responses yet.', '你發出的交易還沒有人回應。'],
    'hud-trade-unaffordable': ['trade unaffordable', '交易資源不足', 'Player 2 asks for 5 ore from you, but you only have 1.', '玩家2 要你 5 張礦石，你只有 1 張。'],
    'hud-trade-gold': ['trade while gold pending', '交易中等待金礦', 'On a received trade, another player still has to claim gold.', '收到交易時，另一位玩家還要領取金礦。'],
    'hud-bank-empty': ['bank empty', '銀行全空', 'The bank has no resources and you hold a Year of Plenty card.', '銀行沒有任何資源，手裡有豐收卡。'],
    'hud-timer-paused': ['timer paused', '計時暫停', 'The main-phase timer is paused with 25 seconds left.', '主階段計時暫停，剩 25 秒。'],
    'hud-no-stock': ['pieces and dev cards out', '棋子與發展卡用完', 'Resources are plentiful, but roads, settlements, cities and the dev card deck are all used up.', '資源充足，但道路、村莊、城市和發展卡牌堆都已用完。'],
    'hud-gold-last': ['gold empties the bank', '金礦領完銀行變空', 'The bank has 1 wood left and you owe one gold pick. After claiming it in Live, the pick ends.', '銀行只剩 1 木，你只欠 1 次金礦選擇。實戰模式中領取後選牌結束。'],
};
const bankLabel = (mode, build) => Object.fromEntries(['en', 'zh-CN', 'zh-TW'].map(l => [l, build(BANK_MODE[mode][l], l)]));

export const scenarios = [
    {
        id: 'road-building-blocked',
        label: { en: 'Road Building · no legal spot', 'zh-CN': '修路卡 · 无合法落点', 'zh-TW': '修路卡 · 無合法落點' },
        stage: 'mid', topics: ['rules'],
        playerCount: { min: 2, max: 4, default: 3 },
        description: {
            en: 'Play the Road Building card you hold: the card is consumed, the game explains there is no legal spot, and you can still end the turn. Refresh to retest.',
            'zh-CN': '点击已有修路卡：卡牌消耗，系统说明无合法落点，仍可结束回合。刷新重测。',
            'zh-TW': '點擊已有修路卡：卡牌消耗，系統說明無合法落點，仍可結束回合。重新整理後重測。',
        },
        seats: transitionSeats, bots: transitionBots,
        seed: { state: ({ ids }) => blockedRoadState(ids, false) },
    },
    {
        id: 'road-building-last-space',
        label: { en: 'Road Building · last spot', 'zh-CN': '修路卡 · 最后一个落点', 'zh-TW': '修路卡 · 最後一個落點' },
        stage: 'mid', topics: ['rules'],
        playerCount: { min: 2, max: 4, default: 3 },
        description: {
            en: 'Play Road Building, preview and confirm the only spot; one free road is placed, then the game returns to the main phase. Refresh to retest.',
            'zh-CN': '出修路卡，预选并确认唯一落点；应免费放置 1 条后自动返回主阶段。刷新重测。',
            'zh-TW': '出修路卡，預選並確認唯一落點；應免費放置 1 條後自動返回主階段。重新整理後重測。',
        },
        seats: transitionSeats, bots: transitionBots,
        seed: { state: ({ ids }) => blockedRoadState(ids, true) },
    },
    {
        id: 'trade-confirm-insufficient',
        label: { en: 'Trade · short after accept', 'zh-CN': '交易 · 接受后资源不足', 'zh-TW': '交易 · 接受後資源不足' },
        stage: 'mid', topics: ['rules'],
        playerCount: { min: 2, max: 4, default: 3 },
        description: {
            en: 'Player 2 has accepted. Press 1 and build a road next to the central desert to spend the wood, then press T to confirm: it should report insufficient resources, keep the offer, and still allow cancelling.',
            'zh-CN': '玩家2已接受。先按 1 在中央沙漠旁修一条路花掉木材，再按 T 点成交：应报资源不足；原方案保留，仍可撤销。',
            'zh-TW': '玩家2已接受。先按 1 在中央沙漠旁修一條路花掉木材，再按 T 點成交：應報資源不足；原方案保留，仍可撤銷。',
        },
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
        id: 'turn-entry-victory',
        label: { en: 'Victory · Longest Road transfer', 'zh-CN': '胜利 · 最长道路转移', 'zh-TW': '勝利 · 最長道路轉移' },
        stage: 'end', topics: ['rules'],
        playerCount: { min: 3, max: 4, default: 3, reason: { en: 'Needs the builder, the player who gains the longest road and its current holder.', 'zh-CN': '需要修路的玩家、取得最长道路的玩家和原持有者。', 'zh-TW': '需要修路的玩家、取得最長道路的玩家和原持有者。' } },
        description: {
            en: 'Press 2 and build a settlement at the lower-right corner of the central desert (vertex 2). It cuts Player 3\'s road and gives Player 2 Longest Road, reaching 10 points and winning immediately.',
            'zh-CN': '按 2，在中央沙漠右下角建村（顶点 2），切断玩家3道路，使玩家2达到 10 分，立即获胜。',
            'zh-TW': '按 2，在中央沙漠右下角建村（頂點 2），切斷玩家3道路，使玩家2達到 10 分，立即獲勝。',
        },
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
        id: 'knight-victory-stat',
        label: { en: 'End game · Knight stats', 'zh-CN': '终局 · 骑士统计', 'zh-TW': '終局 · 騎士統計' },
        stage: 'end', topics: ['rules'],
        playerCount: { min: 2, max: 4, default: 3 },
        description: {
            en: 'You have 8 VP, two Knights played and a third in hand. In Live, play it to take Largest Army and win; the standings "Conflict" tab should show 3 Knights. Refresh to retest.',
            'zh-CN': '你有 8 VP，已打出两张骑士并持有第三张。实战模式中打出骑士取得最大军队并获胜；打开排名的「冲突」页，骑士应显示 3。刷新重测。',
            'zh-TW': '你有 8 VP，已打出兩張騎士並持有第三張。實戰模式中打出騎士取得最大軍隊並獲勝；打開排名的「衝突」頁，騎士應顯示 3。重新整理後重測。',
        },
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
                state.message = '你有 8 VP，打出第三张骑士将取得最大军队并达到 10 VP。';
                return state;
            }
        },
    },
    {
        id: 'simultaneous-victory',
        label: { en: 'Victory · shared win', 'zh-CN': '胜利 · 共同获胜', 'zh-TW': '勝利 · 共同獲勝' },
        stage: 'end', topics: ['rules'],
        playerCount: { min: 3, max: 4, default: 3, reason: { en: 'Needs both winners and the current longest road holder.', 'zh-CN': '需要两名胜者和最长道路的原持有者。', 'zh-TW': '需要兩名勝者和最長道路的原持有者。' } },
        description: {
            en: 'You have 9 points and Player 2 has 8. Build a settlement at the lower-right corner of the central desert (vertex 2): you and Player 2, who takes Longest Road, both reach 10 and win together.',
            'zh-CN': '你有 9 分，玩家2有 8 分。在中央沙漠右下角建村（顶点 2），你与获得最长道路的玩家2同时达到 10 分，共同获胜。',
            'zh-TW': '你有 9 分，玩家2有 8 分。在中央沙漠右下角建村（頂點 2），你與獲得最長道路的玩家2同時達到 10 分，共同獲勝。',
        },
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
        id: 'simultaneous-victory-result',
        label: { en: 'Victory · shared win (result)', 'zh-CN': '胜利 · 共同获胜（结果）', 'zh-TW': '勝利 · 共同獲勝（結果）' },
        stage: 'end', topics: ['layout'],
        playerCount: { min: 3, max: 4, default: 3, reason: { en: 'Needs both winners and the current longest road holder.', 'zh-CN': '需要两名胜者和最长道路的原持有者。', 'zh-TW': '需要兩名勝者和最長道路的原持有者。' } },
        description: {
            en: 'Replays the settlement from the shared-win scenario to show the end screen for both winners directly.',
            'zh-CN': '重放「共同获胜」场景的建村动作，直接查看两位赢家的终局界面。',
            'zh-TW': '重放「共同獲勝」場景的建村動作，直接查看兩位贏家的終局介面。',
        },
        seats: transitionSeats,
        seed: { replay: {
            prepare: state => Object.assign(state, scenarios.find(sc => sc.id === 'simultaneous-victory')
                .seed.state({ ids: state.players.map(player => player.id), seats: transitionSeats })),
            actions: [{ seat: 0, type: 'BUILD_SETTLEMENT', payload: { q: 0, r: 0, vertex: 2 } }],
        } },
    },
    {
        id: 'timer-main',
        label: { en: 'Timer · main phase', 'zh-CN': '计时 · 主阶段', 'zh-TW': '計時 · 主階段' },
        stage: 'mid', topics: ['timer'],
        playerCount: { min: 2, max: 4 },
        description: {
            en: 'Main phase with 30 seconds; building does not reset it and timeout ends the turn automatically. Use Live to verify sync, reconnect and tab foreground/background switching.',
            'zh-CN': '主阶段 30 秒；建造不重置，超时自动结束。用实战模式验证同步、重连与前后台切换。',
            'zh-TW': '主階段 30 秒；建造不重置，逾時自動結束。用實戰模式驗證同步、重連與前後台切換。',
        },
        seats: [{ name: '玩家1 (你)' }, { name: '玩家2' }, { name: '玩家3' }, { name: '玩家4' }],
        seed: { /** Build one timer-enabled main phase for each fresh room. */ state: args => timerScenarioState(args) },
        bots: { 1: { onMyTurn: 'minimal' }, 2: { onMyTurn: 'minimal' }, 3: { onMyTurn: 'minimal' } },
    },
    {
        id: 'timer-long-name',
        label: { en: 'Timer · long name + 15 min', 'zh-CN': '计时 · 长姓名与 15 分钟', 'zh-TW': '計時 · 長姓名與 15 分鐘' },
        stage: 'mid', topics: ['timer', 'layout'],
        playerCount: { min: 2, max: 4 },
        description: {
            en: 'A long player name with a 15-minute countdown. The timer sits on its own row below the status text, and the name and VP stay separate. Refresh to retest.',
            'zh-CN': '长姓名搭配 15 分钟倒计时。计时器在状态文字下方独占一行，姓名与 VP 保持独立。刷新重测。',
            'zh-TW': '長姓名搭配 15 分鐘倒數計時。計時器在狀態文字下方獨佔一行，姓名與 VP 保持獨立。重新整理後重測。',
        },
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
        id: 'timer-interrupt',
        label: { en: 'Timer · road + gold interrupt', 'zh-CN': '计时 · 修路与金矿中断', 'zh-TW': '計時 · 修路與金礦中斷' },
        stage: 'mid', topics: ['timer', 'rules'],
        playerCount: { min: 2, max: 4 },
        description: {
            en: 'Main phase and Road Building share a 70-second balance; gold gets 30 seconds. After the gold pick, road building resumes, and finishing both roads does not reset the main budget.',
            'zh-CN': '主阶段与修路共用 70 秒余额，金矿 30 秒。选金矿后继续修路，完成两条路也不会重置主预算。',
            'zh-TW': '主階段與修路共用 70 秒餘額，金礦 30 秒。選金礦後繼續修路，完成兩條路也不會重置主預算。',
        },
        seats: [{ name: '玩家1 (你)' }, { name: '玩家2' }, { name: '玩家3' }, { name: '玩家4' }],
        seed: { /** Build an explicit nested interrupt without hidden production controls. */ state: args => timerScenarioState(args, true) },
        bots: { 1: { onMyTurn: 'minimal' }, 2: { onMyTurn: 'minimal' }, 3: { onMyTurn: 'minimal' } },
    },

    // ── Scenario 1: mid main-phase, 4 players, one overflow hand ──────────
    {
        id: 'mid-game',
        playerCount: { min: 2, max: 4, default: 4 },
        label: { en: 'Mid game · main phase', 'zh-CN': '中局 · 主阶段', 'zh-TW': '中局 · 主階段' },
        stage: 'mid', topics: ['layout'],
        description: {
            en: 'Default 4-player main phase. Player 1 holds 11 cards (red warning); with Player 3 present, that hand is exactly 7 (no color change).',
            'zh-CN': '默认4人局，主阶段。玩家1 手牌 11（红色警告）；有玩家3时手牌刚好 7（不变色）',
            'zh-TW': '預設4人局，主階段。玩家1 手牌 11（紅色警告）；有玩家3時手牌剛好 7（不變色）',
        },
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
        ['hud-gold-last', '界面文案 · 金矿领完银行变空', '银行只剩 1 木，你只欠 1 次金矿选择。实战模式中领取后选牌结束。', (state, ids) => {
            Object.assign(state, scenarios.find(scenario => scenario.id === 'resource-last-card').seed.state({ ids }));
            state.pendingGoldChoices = { [ids[0]]: 1 };
        }],
    ].map(([id, label, description, change]) => ({
        id,
        label: { en: `HUD copy · ${HUD_TEXT[id][0]}`, 'zh-CN': label, 'zh-TW': `介面文案 · ${HUD_TEXT[id][1]}` },
        description: { en: HUD_TEXT[id][2], 'zh-CN': description, 'zh-TW': HUD_TEXT[id][3] },
        stage: id === 'hud-setup-settlement' || id === 'hud-setup-road' ? 'opening' : 'mid',
        topics: ['layout'],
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
        label: { en: 'Rolled 7 · discard', 'zh-CN': '掷出 7 · 弃牌', 'zh-TW': '擲出 7 · 棄牌' },
        stage: 'mid', topics: ['rules'],
        description: {
            en: 'Player 1 discards 5 of 11, Players 2 and 4 discard 4 of 8; Player 3 (seat 2) has 7 cards and only waits.',
            'zh-CN': '玩家1 需弃 5/11 张，玩家2、4 需弃 4/8 张；seat=2 的玩家3 有 7 张，只需等待。',
            'zh-TW': '玩家1 需棄 5/11 張，玩家2、4 需棄 4/8 張；seat=2 的玩家3 有 7 張，只需等待。',
        },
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
        label: { en: 'Waiting · others discard', 'zh-CN': '等待其他玩家 · 弃牌', 'zh-TW': '等待其他玩家 · 棄牌' },
        stage: 'mid', topics: ['rules', 'timer'],
        description: {
            en: 'Player 1 holds 7 cards and need not discard; others still must, and the turn button shows Waiting. View stays waiting; in Live the server auto-discards after about 30 seconds, then you move the robber. Refresh/Restart to reset.',
            'zh-CN': '玩家1 手中7张，无需弃牌；其他玩家待弃牌，回合按钮显示「等待中」。查看模式保持等待；实战模式约30秒后服务器自动完成弃牌，再由你移动强盗。刷新或按重新开始即可重置。',
            'zh-TW': '玩家1 手中7張，無需棄牌；其他玩家待棄牌，回合按鈕顯示「等待中」。檢視模式保持等待；實戰模式約30秒後伺服器自動完成棄牌，再由你移動強盜。重新整理或按重新開始即可重設。',
        },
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
        label: { en: 'Panels · discard to trade and dev cards', 'zh-CN': '面板操作 · 弃牌到交易与发展卡', 'zh-TW': '面板操作 · 棄牌到交易與發展卡' },
        stage: 'mid', topics: ['rules', 'shared'],
        description: {
            en: 'Live: discard and move the robber first, then test player/bank trades, building, Year of Plenty and Monopoly. One dev card per turn; bots advance after you end the turn. Use end-game for the finish.',
            'zh-CN': '实战模式：先弃牌、移强盗，再测试玩家/银行交易、建造、丰收与垄断。发展卡每回合限出 1 张；结束回合后 Bot 会自动推进。终局请用 end-game。',
            'zh-TW': '實戰模式：先棄牌、移強盜，再測試玩家/銀行交易、建造、豐收與壟斷。發展卡每回合限出 1 張；結束回合後 Bot 會自動推進。終局請用 end-game。',
        },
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
        label: { en: 'Bank shortage · gold and Plenty', 'zh-CN': '库存不足 · 金矿与丰收', 'zh-TW': '庫存不足 · 金礦與豐收' },
        stage: 'mid', topics: ['rules'],
        description: {
            en: 'Live: bank has wood 1, brick 0, sheep 2, wheat 4, ore 0. Take two sheep from gold, then play Year of Plenty; empty resources are disabled, wood cannot be picked twice, then pick wheat to finish. Refresh to reset.',
            'zh-CN': '实战模式：银行木1、砖0、羊2、麦4、矿0。金矿先取两羊，再出丰收；空资源禁用，选木后不能重复选木，接着选麦完成。刷新可重置。',
            'zh-TW': '實戰模式：銀行木1、磚0、羊2、麥4、礦0。金礦先取兩羊，再出豐收；空資源禁用，選木後不能重複選木，接著選麥完成。重新整理可重置。',
        },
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
        label: { en: 'Last bank card · gold and Plenty', 'zh-CN': '银行最后 1 张 · 金矿与丰收', 'zh-TW': '銀行最後 1 張 · 金礦與豐收' },
        stage: 'mid', topics: ['rules'],
        description: {
            en: 'Bank has only 1 wood and gold owes 2 picks. After taking the wood, the remaining picks end with a notice, and Year of Plenty shows the bank as empty; for the last Plenty card use plenty-last-card-public.',
            'zh-CN': '银行只剩 1 木，金矿欠选 2 次。金矿取木后剩余选择结束并显示提示，丰收显示银行已空；丰收最后一张使用 plenty-last-card-public。',
            'zh-TW': '銀行只剩 1 木，金礦欠選 2 次。金礦取木後剩餘選擇結束並顯示提示，豐收顯示銀行已空；豐收最後一張使用 plenty-last-card-public。',
        },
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
        label: bankLabel(hiddenBank === 'off' ? 'public' : hiddenBank === 'half-hidden' ? 'half-hidden' : 'hidden', (m, l) =>
            l === 'en' ? `Gold ×6 + Plenty · ${m} bank` : l === 'zh-CN' ? `金矿 6 张与丰收 · ${m}银行` : `金礦 6 張與豐收 · ${m}銀行`),
        stage: 'mid', topics: ['rules'],
        description: {
            en: 'Bank has wood 1, brick 0, sheep 2, wheat 4, ore 0; gold owes 6 picks. Take two sheep and four wheat, then play Year of Plenty for the last wood; in hidden mode two wood clicks claim one card. Other actions pause during gold; for Plenty reselect use the matching plenty-shortage mode. Refresh to reset.',
            'zh-CN': '银行木1、砖0、羊2、麦4、矿0，金矿欠选6张。先领两羊、四麦，再出丰收取最后一木；隐藏模式点两次木，实际领取一张。金矿期间暂停其他操作；丰收重选使用 plenty-shortage 对应模式。刷新重置。',
            'zh-TW': '銀行木1、磚0、羊2、麥4、礦0，金礦欠選6張。先領兩羊、四麥，再出豐收取最後一木；隱藏模式點兩次木，實際領取一張。金礦期間暫停其他操作；豐收重選使用 plenty-shortage 對應模式。重新整理重置。',
        },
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
        label: bankLabel(hiddenBank === 'half-hidden' ? 'half-hidden' : 'hidden', (m, l) =>
            l === 'en' ? `Last bank card · ${m}` : l === 'zh-CN' ? `银行最后 1 张 · ${m}` : `銀行最後 1 張 · ${m}`),
        stage: 'mid', topics: ['rules'],
        description: {
            en: 'The bank really has one wood left. One gold click claims it and the remaining picks end; for the last Plenty card use the matching plenty-last-card mode. Refresh to reset.',
            'zh-CN': '银行实际只剩一木。金矿点一次领取，剩余欠选结束；丰收最后一张使用 plenty-last-card 对应模式。刷新重置。',
            'zh-TW': '銀行實際只剩一木。金礦點一次領取，剩餘欠選結束；豐收最後一張使用 plenty-last-card 對應模式。重新整理重置。',
        },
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
        label: bankLabel(mode, (m, l) => {
            const k = kind === 'last-card'
                ? { en: 'last card', 'zh-CN': '最后一张', 'zh-TW': '最後一張' }[l]
                : { en: 'shortfall reselect', 'zh-CN': '不足重选', 'zh-TW': '不足重選' }[l];
            return l === 'en' ? `Plenty · ${k} · ${m}` : `${l === 'zh-CN' ? '丰收' : '豐收'}${k} · ${m}`;
        }),
        stage: 'mid', topics: ['rules'],
        description: {
            en: 'No gold pending; click Year of Plenty directly. Last card: one wood click when public, two when hidden. Shortfall reselect: only 1 wood left, so when a repeated wood is short, pick wood + wheat. Cancel only undoes the local pick and does not consume the card.',
            'zh-CN': '无待领金矿，直接点击丰收。最后一张：公开点一次木，隐藏模式点两次木；不足重选：木只剩1张，重复木不足时改选木＋麦。取消只撤回本地选择，不消费卡牌。',
            'zh-TW': '無待領金礦，直接點擊豐收。最後一張：公開點一次木，隱藏模式點兩次木；不足重選：木只剩1張，重複木不足時改選木＋麥。取消只撤回本地選擇，不消費卡牌。',
        },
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
        label: { en: 'Build city · ghost', 'zh-CN': '建城市 · 虚影', 'zh-TW': '建城市 · 虛影' },
        stage: 'mid', topics: ['layout'],
        description: {
            en: 'Main phase: Player 1 (you) can upgrade 2 settlements to cities with enough resources. Open Build → City and check that the city ghost does not overlap the settlement.',
            'zh-CN': '主阶段，玩家1（你）可升级 2 个村庄为城市（资源充足）。开"建造→城市"查看城市虚影是否与村庄重叠。',
            'zh-TW': '主階段，玩家1（你）可升級 2 個村莊為城市（資源充足）。開"建造→城市"查看城市虛影是否與村莊重疊。',
        },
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
        label: { en: 'End game · stats', 'zh-CN': '终局 · 战绩', 'zh-TW': '終局 · 戰績' },
        stage: 'end', topics: ['layout'],
        description: {
            en: 'Game over: Player 1 wins. Shows dice distribution, VP breakdown and resource production.',
            'zh-CN': '游戏结束 — 玩家1 胜利。展示骰子分布、VP 构成、资源产出',
            'zh-TW': '遊戲結束 — 玩家1 勝利。展示骰子分佈、VP 組成、資源產出',
        },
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
        playerCount: { min: 3, max: 4, default: 4, reason: { en: 'Shows the red road crown and orange army crown together.', 'zh-CN': '同时显示红色的最长道路皇冠和橙色的最大军队皇冠。', 'zh-TW': '同時顯示紅色的最長道路皇冠和橙色的最大軍隊皇冠。' } },
        label: { en: 'Asset gallery · cards and pieces', 'zh-CN': '素材展厅 · 卡牌与棋子', 'zh-TW': '素材展廳 · 卡牌與棋子' },
        stage: 'mid', topics: ['assets'],
        description: {
            en: 'Five resources and five dev card types in differing counts; red holds Longest Road and orange holds Largest Army, to compare crowns and numbers across player colors; island pieces are shown too.',
            'zh-CN': '五种资源、五种发展牌数量各不相同；红色持有最长道路、橙色持有最大军队，用于比较不同玩家颜色的皇冠与数字；同时展示岛上棋子。',
            'zh-TW': '五種資源、五種發展卡數量各不相同；紅色持有最長道路、橙色持有最大軍隊，用於比較不同玩家顏色的皇冠與數字；同時展示島上棋子。',
        },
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
        label: { en: 'Road Building · 1 road left', 'zh-CN': '修路卡 · 仅剩 1 条道路', 'zh-TW': '修路卡 · 僅剩 1 條道路' },
        stage: 'mid', topics: ['rules'],
        description: {
            en: 'The player has only 1 road left before playing Road Building; the phase starts at 0/1 and only that one road can be placed for free.',
            'zh-CN': '玩家出修路卡前仅剩 1 条道路；进入修路阶段时为 0/1，只能免费放置这一条。',
            'zh-TW': '玩家出修路卡前僅剩 1 條道路；進入修路階段時為 0/1，只能免費放置這一條。',
        },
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
    // Seat 0 is the viewer. The replay stops before any roll, so the dice show
    // only in live mode, where bot seat 1 rolls first.
    {
        id: 'roll-production',
        seedable: true,
        playerCount: { min: 2, max: 4, default: 4 },
        label: { en: 'Dice animation · flying resources', 'zh-CN': '掷骰动画 · 资源飞行测试', 'zh-TW': '擲骰動畫 · 資源飛行測試' },
        stage: 'opening', topics: ['motion'],
        description: {
            en: 'Replays the opening settlements and roads, then stops just before the first dice roll. Live shows the dice and the flying resource cards when the bots roll, then on your own turn.',
            'zh-CN': '重放开局的村庄和道路，停在第一次掷骰前。在实战模式可以看到骰子和资源牌飞行动画，Bot 先掷，之后轮到你。',
            'zh-TW': '重播開局的村莊和道路，停在第一次擲骰前。在實戰模式可以看到骰子和資源牌飛行動畫，Bot 先擲，之後輪到你。',
        },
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
        label: { en: 'Malaysia map · preview', 'zh-CN': '马来西亚地图 · 预览', 'zh-TW': '馬來西亞地圖 · 預覽' },
        stage: 'mid', topics: ['layout', 'assets'],
        description: {
            en: '44 tiles on two separate land masses (peninsula + Borneo), not connected. 8 tiles × 5 terrains + 2 deserts + 2 random bonus terrains (distinct, not desert) make 44 tiles with 42 number tokens.',
            'zh-CN': '44 格双陆地（半岛+婆罗洲），两块互不连通、各自独立。8格×5地形+2沙漠+2随机加成地形（不重复不为沙漠）共44格，42枚数字标记。',
            'zh-TW': '44 格雙陸地（半島+婆羅洲），兩塊互不連通、各自獨立。8格×5地形+2沙漠+2隨機加成地形（不重複不為沙漠）共44格，42枚數字標記。',
        },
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
        label: { en: 'Pond map · preview', 'zh-CN': '池塘地图 · 预览', 'zh-TW': '池塘地圖 · 預覽' },
        stage: 'opening', topics: ['layout', 'assets'],
        description: {
            en: '24 tiles on a single land mass. 8 fixed port positions with random types each game; 20 fixed number tokens plus 3 distinct random ones each game.',
            'zh-CN': '24 格单陆地。8 港口位置固定、种类每局随机；20 枚固定数字 + 3 枚每局随机的互不相同数字。',
            'zh-TW': '24 格單陸地。8 港口位置固定、種類每局隨機；20 枚固定數字 + 3 枚每局隨機的互不相同數字。',
        },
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
