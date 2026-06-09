// ─────────────────────────────────────────────────────────────────────────
// Catan · debug-mode bot policy
// ─────────────────────────────────────────────────────────────────────────
// Discovered by platform/web/src/lib/debugBots.js. Exports a `presets` map of
// named functions and a `scenarios` map. Each preset is a pure function that
// takes the bot's redacted view of gameState plus its own playerId and
// returns either a GAME_ACTION-shaped object or null.
//
// Bots reuse the existing previewState.js scenarios as seed snapshots — see
// `scenarios.<name>.seedScenarioId` which the framework resolves against
// games/catan/frontend/previewState.js#getPreviewScenarios.

import {
    canPlaceSettlement, canPlaceSetupRoad, canPlaceRoad,
} from '../shared/placementRules.js';
import { allLandVertices, allLandEdges } from '../shared/hexGeometry.js';

// ─── Helpers ─────────────────────────────────────────────────────────────

function myColor(state, botId) {
    return state.players?.find(p => p.id === botId)?.color;
}

function firstNonRobberHex(state) {
    const r = state.robberHex;
    return state.map?.find(h => h.q !== r?.q || h.r !== r?.r) || null;
}

// ─── Turn presets — fired when it's the bot's turn ──────────────────────

const TURN_PRESETS = {
    /**
     * Do the minimum to advance the bot's turn through whatever phase the
     * engine drops us in. No optional building, no trade initiation.
     */
    minimal(state, botId) {
        const phase = state.phase;
        if (phase === 'TURN_START') {
            return { type: 'ROLL_DICE', payload: {} };
        }
        if (phase === 'MAIN_PHASE') {
            return { type: 'END_TURN', payload: {} };
        }
        if (phase === 'MOVE_ROBBER') {
            // pendingSteal means we already moved the robber and now need to pick a victim.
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
            const slice = {
            settlements: state.settlements || [], cities: state.cities || [], roads: state.roads || [],
            map: state.map, phase: state.phase,
        };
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

// ─── Trade presets — fired when an open offer targets this bot ──────────

const TRADE_PRESETS = {
    accept: () => ({ type: 'RESPOND_TRADE', payload: { response: 'accept' } }),
    reject: () => ({ type: 'RESPOND_TRADE', payload: { response: 'reject' } }),
};

// ─── Discard presets — fired when bot owes a discard ────────────────────

const DISCARD_PRESETS = {
    /** Drop `required` cards picked uniformly at random from current hand. */
    random(state, botId) {
        const required = state.pendingDiscards?.[botId];
        if (typeof required !== 'number' || required <= 0) return null;
        const me = state.players.find(p => p.id === botId);
        const pool = [];
        for (const [res, n] of Object.entries(me?.resources || {})) {
            for (let i = 0; i < n; i++) pool.push(res);
        }
        // Shuffle.
        for (let i = pool.length - 1; i > 0; i--) {
            const j = Math.floor(Math.random() * (i + 1));
            [pool[i], pool[j]] = [pool[j], pool[i]];
        }
        const picked = pool.slice(0, required);
        const discards = {};
        for (const r of picked) discards[r] = (discards[r] || 0) + 1;
        return { type: 'DISCARD_CARDS', payload: { discards } };
    },
    /** Drain highest-count resource first until `required` is met. Deterministic. */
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

// ─── Setup presets — fired during SETUP_ROUND_1 / 2 ─────────────────────

const SETUP_PRESETS = {
    /**
     * Place a settlement at the first legal vertex (distance rule satisfied),
     * then a road touching that settlement.
     */
    'first-legal'(state, botId) {
        const color = myColor(state, botId);
        const slice = {
            settlements: state.settlements || [], cities: state.cities || [], roads: state.roads || [],
            map: state.map, phase: state.phase,
        };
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

// ─── Scenarios — pair a seed snapshot with bot scripts ──────────────────

/**
 * Each scenario maps to:
 *   • seedScenarioId — name in previewState.js, or null for fresh game
 *   • botScript      — { onMyTurn, onTradeOffer, onDiscard, onSetup } preset names
 */
export const scenarios = {
    'fresh-start': {
        label: '全新对局（无 seed）',
        description: '从开局摆放开始，机器人放置 first-legal，主回合直接结束。',
        seedScenarioId: null,
        botScript: {
            onMyTurn: 'minimal',
            onTradeOffer: 'reject',
            onDiscard: 'random',
            onSetup: 'first-legal',
        },
    },
    'midgame-accept-trades': {
        label: '中盘 · 机器人接受所有交易',
        description: '从 midGame 快照开始，所有机器人接受你提议的任何交易。',
        seedScenarioId: 'midGame',
        botScript: {
            onMyTurn: 'minimal',
            onTradeOffer: 'accept',
            onDiscard: 'random',
        },
    },
    'midgame-reject-trades': {
        label: '中盘 · 机器人拒绝所有交易',
        description: '同上但机器人统一拒绝，用于测试拒绝路径。',
        seedScenarioId: 'midGame',
        botScript: {
            onMyTurn: 'minimal',
            onTradeOffer: 'reject',
            onDiscard: 'random',
        },
    },
    'end-game-overlay': {
        label: '终局结算面板',
        description: '直接跳到 END_GAME 阶段，验证胜利者面板与统计。',
        seedScenarioId: 'endGame',
        botScript: { onMyTurn: 'minimal' },
    },
    'roll-production': {
        label: '掷骰动画 · 资源飞行测试',
        description: '从 TURN_START 开始 — 点击掷骰即可看到 FlyingCards 动画。' +
            '强盗坐在 (1,-1) PASTURE/4 上验证拦截；红方在 (0,-1) HILLS/6 有城市验证单源 2 张。',
        seedScenarioId: 'roll-production',
        botScript: {
            onMyTurn: 'minimal',
            onTradeOffer: 'reject',
            onDiscard: 'random',
        },
    },
};

// ─── Public surface ─────────────────────────────────────────────────────

export default {
    presets: {
        turn:    TURN_PRESETS,
        trade:   TRADE_PRESETS,
        discard: DISCARD_PRESETS,
        setup:   SETUP_PRESETS,
    },
    scenarios,
};
