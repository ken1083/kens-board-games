// ─── Turn timer (Phase 12) ─────────────────────────────────────────────────
// Server-authoritative per-phase time limit. The engine owns the deadline
// (durationForPhase) and the per-phase auto-resolution (processTimeout); the
// platform arms a setTimeout from gameState.turnDeadline and calls these hooks.

import { PHASES, RESOURCES } from '../shared/constants.js';
import { allLandVertices, allLandEdges } from '../shared/hexGeometry.js';
import {
    canPlaceSettlement, canPlaceSetupRoad, canPlaceRoad,
} from '../shared/placementRules.js';
import { isLegalRobberTarget } from '../shared/robberRules.js';
import { bagToTokens, popPhaseOrMain } from './engineHelpers.js';
import { hasPendingGold, handlePickGoldResource } from './fogGold.js';
import { handlePlaceSettlement, handlePlaceRoad } from './setupPhase.js';
import {
    handleRollDice, handleDiscardCards, handleMoveRobber, handleStealFrom, handleEndTurn,
} from './turnLoop.js';
import { handleBuildRoad } from './buildDev.js';

// Out-of-turn / trivial actions get fixed short timers; the active player's
// substantive decisions use the configured `settings.turnLimitSec`.
const ROLL_TIMER_SEC = 15;        // TURN_START — one click
const INTERRUPT_TIMER_SEC = 30;   // WAIT_DISCARD & gold-pick — out-of-turn, may hit others

/**
 * Seconds allowed for the current waiting action, or null = no timer.
 * Priority: unlimited / END_GAME → null; pending gold or discard → 30s;
 * roll → 15s; everything else → the configured turnLimitSec.
 */
function durationForPhase(gameState) {
    const setting = gameState.settings?.turnLimitSec;
    if (!setting) return null;                          // 无限制 → nothing timed
    if (gameState.phase === PHASES.END_GAME) return null;
    if (hasPendingGold(gameState)) return INTERRUPT_TIMER_SEC;
    if (gameState.phase === PHASES.WAIT_DISCARD) return INTERRUPT_TIMER_SEC;
    if (gameState.phase === PHASES.TURN_START) return ROLL_TIMER_SEC;
    return setting;
}

/**
 * A token identifying *who/what* the timer is waiting on. The deadline only
 * resets when this token changes — so sub-actions within the same phase
 * (build / buy / trade in one main phase) don't restart the clock: the main
 * phase is a single per-turn budget that ticks down continuously.
 */
function timerContextToken(gameState) {
    if (hasPendingGold(gameState)) return 'gold';
    switch (gameState.phase) {
        // Round 1 and round 2 are SEPARATE contexts even for the same player
        // (snake order: last in round 1 is first in round 2). Distinct tokens
        // give each its own fresh timer instead of one timeout cascading both.
        case PHASES.SETUP_ROUND_1: return `setup1:${gameState.currentPlayerIndex}`;
        case PHASES.SETUP_ROUND_2: return `setup2:${gameState.currentPlayerIndex}`;
        case PHASES.TURN_START: return `roll:${gameState.currentPlayerIndex}`;
        case PHASES.WAIT_DISCARD: return 'discard';
        case PHASES.MOVE_ROBBER: return `robber:${gameState.currentPlayerIndex}`;
        case PHASES.ROAD_BUILDING: return `road:${gameState.currentPlayerIndex}`;
        case PHASES.MAIN_PHASE: return `main:${gameState.currentPlayerIndex}`;
        default: return null;
    }
}

/**
 * Recompute gameState.turnDeadline for the current waiting context.
 *   • Same context as the running deadline → keep ticking (no reset).
 *   • A gold-pick interrupt pauses the underlying per-turn budget and restores
 *     it seamlessly afterwards (return to main resumes at the paused value).
 *   • Otherwise a fresh deadline for the new context's duration.
 */
export function setTurnDeadline(gameState) {
    const sec = durationForPhase(gameState);
    if (!sec) {
        gameState.turnDeadline = null;
        gameState.turnTimerContext = null;
        delete gameState.turnTimerPaused;
        return;
    }
    const token = timerContextToken(gameState);
    const prev = gameState.turnTimerContext;
    const hasDeadline = typeof gameState.turnDeadline === 'number';
    const now = Date.now();

    // Same context → keep the running deadline (sub-actions don't reset it).
    if (token === prev && hasDeadline) return;

    // Returning to a context we paused for an interrupt → resume where we left off.
    if (gameState.turnTimerPaused && gameState.turnTimerPaused.context === token) {
        gameState.turnDeadline = now + gameState.turnTimerPaused.remainingMs;
        gameState.turnTimerContext = token;
        delete gameState.turnTimerPaused;
        return;
    }

    // Entering a gold-pick interrupt from a running per-turn context → pause it.
    if (token === 'gold' && prev && prev !== 'gold' && hasDeadline) {
        gameState.turnTimerPaused = {
            context: prev,
            remainingMs: Math.max(0, gameState.turnDeadline - now),
        };
    } else {
        delete gameState.turnTimerPaused;   // any other transition drops a stale pause
    }

    gameState.turnDeadline = now + sec * 1000;
    gameState.turnTimerContext = token;
}

const pickRandom = (arr, rng) => arr[Math.floor(rng() * arr.length)];

// ── Auto-pickers — only ever return engine-legal moves ──────────────────────
function randomSetupSettlement(gameState, color, rng) {
    const cands = allLandVertices(gameState.map).filter(v =>
        canPlaceSettlement(gameState, color, v.q, v.r, v.vertex, { ignoreRoadRule: true }));
    return cands.length ? pickRandom(cands, rng) : null;
}
function randomSetupRoad(gameState, color, pending, rng) {
    const cands = allLandEdges(gameState.map).filter(e =>
        canPlaceSetupRoad(gameState, color, e.q, e.r, e.edge, pending));
    return cands.length ? pickRandom(cands, rng) : null;
}
function randomBuildRoad(gameState, color, rng) {
    const cands = allLandEdges(gameState.map).filter(e =>
        canPlaceRoad(gameState, color, e.q, e.r, e.edge));
    return cands.length ? pickRandom(cands, rng) : null;
}
function randomLegalRobberHex(gameState, currentId, rng) {
    const cands = (gameState.map || []).filter(h =>
        isLegalRobberTarget(gameState, currentId, h.q, h.r));
    return cands.length ? pickRandom(cands, rng) : null;
}
function randomDiscardBag(player, required, rng) {
    const pool = [];
    for (const [res, n] of Object.entries(player.resources)) {
        for (let i = 0; i < n; i++) pool.push(res);
    }
    const out = {};
    for (let i = 0; i < required && pool.length > 0; i++) {
        const [res] = pool.splice(Math.floor(rng() * pool.length), 1);
        out[res] = (out[res] || 0) + 1;
    }
    return out;
}
function randomGoldResource(gameState, rng) {
    const avail = Object.keys(RESOURCES).filter(r => (gameState.bank[r] || 0) > 0);
    return avail.length ? pickRandom(avail, rng) : null;
}

// ── Per-phase auto-resolvers — reuse the normal handlers ────────────────────
const timeoutTag = (name, what) => `⏱ 超时 · ${name} ${what}`;

function autoResolveGold(gameState, rng) {
    const messages = [];
    for (const [pid, count] of Object.entries(gameState.pendingGoldChoices || {})) {
        const player = gameState.players.find(p => p.id === pid);
        if (!player) continue;
        for (let i = 0; i < count; i++) {
            const resource = randomGoldResource(gameState, rng);
            if (!resource) break;
            const r = handlePickGoldResource(gameState, player, { resource });
            if (r.error) break;
            messages.push(...(r.chatMessages || []));
        }
        messages.unshift(timeoutTag(player.name, '自动选取金矿资源'));
    }
    return { success: true, chatMessages: messages };
}

function autoResolveSetup(gameState, rng) {
    const current = gameState.players[gameState.currentPlayerIndex];
    const messages = [timeoutTag(current.name, '自动摆放')];
    if (gameState.pendingSetupRoad === null) {
        const v = randomSetupSettlement(gameState, current.color, rng);
        if (v) {
            const r = handlePlaceSettlement(gameState, current, { q: v.q, r: v.r, vertex: v.vertex });
            messages.push(...(r.chatMessages || []));
        }
    }
    if (gameState.pendingSetupRoad) {
        const e = randomSetupRoad(gameState, current.color, gameState.pendingSetupRoad, rng);
        if (e) {
            const r = handlePlaceRoad(gameState, current, { q: e.q, r: e.r, edge: e.edge });
            messages.push(...(r.chatMessages || []));
        }
    }
    return { success: true, chatMessages: messages };
}

function autoRoll(gameState, rng) {
    const current = gameState.players[gameState.currentPlayerIndex];
    const r = handleRollDice(gameState, current, { rng });
    return { success: true, chatMessages: [timeoutTag(current.name, '自动掷骰'), ...(r.chatMessages || [])] };
}

function autoDiscardAll(gameState, rng) {
    const messages = [];
    for (const [pid, required] of Object.entries(gameState.pendingDiscards || {})) {
        const player = gameState.players.find(p => p.id === pid);
        if (!player) continue;
        const discards = randomDiscardBag(player, required, rng);
        const r = handleDiscardCards(gameState, player, { discards });
        // Clock-tagged discard line WITH the breakdown; keep any transition
        // line (move-robber) that handleDiscardCards appended after it.
        messages.push(timeoutTag(player.name, `自动弃 ${required} 张：${bagToTokens(discards)}`));
        messages.push(...(r.chatMessages || []).slice(1));
    }
    return { success: true, chatMessages: messages };
}

function autoRobber(gameState, rng) {
    const current = gameState.players[gameState.currentPlayerIndex];
    if (gameState.pendingSteal) {
        const targetId = pickRandom(gameState.pendingSteal.candidates, rng);
        const r = handleStealFrom(gameState, current, { targetId }, { rng });
        return { success: true, chatMessages: [timeoutTag(current.name, '自动偷牌'), ...(r.chatMessages || [])] };
    }
    const hex = randomLegalRobberHex(gameState, current.id, rng);
    if (!hex) {
        popPhaseOrMain(gameState);
        return { success: true, chatMessages: [timeoutTag(current.name, '无合法落点，强盗留在原地')] };
    }
    const r = handleMoveRobber(gameState, current, { q: hex.q, r: hex.r }, { rng });
    const messages = [timeoutTag(current.name, '自动移动强盗'), ...(r.chatMessages || [])];
    if (gameState.pendingSteal) {                    // 2+ candidates → resolve the steal too
        const targetId = pickRandom(gameState.pendingSteal.candidates, rng);
        const sr = handleStealFrom(gameState, current, { targetId }, { rng });
        messages.push(...(sr.chatMessages || []));
    }
    return { success: true, chatMessages: messages };
}

function autoRoadBuilding(gameState, rng) {
    const current = gameState.players[gameState.currentPlayerIndex];
    const messages = [timeoutTag(current.name, '自动放置免费道路')];
    while (gameState.phase === PHASES.ROAD_BUILDING && gameState.pendingRoadBuilding?.roadsLeft > 0) {
        const e = randomBuildRoad(gameState, current.color, rng);
        if (!e) break;
        const r = handleBuildRoad(gameState, current, { q: e.q, r: e.r, edge: e.edge });
        if (r.error) break;
        messages.push(...(r.chatMessages || []));
        if (hasPendingGold(gameState)) return { success: true, chatMessages: messages };
    }
    if (gameState.phase === PHASES.ROAD_BUILDING) {  // no legal spot → forfeit the rest
        delete gameState.pendingRoadBuilding;
        popPhaseOrMain(gameState);
        messages.push('{{road}} （无可放置位置，放弃剩余道路）');
    }
    return { success: true, chatMessages: messages };
}

function autoEndTurn(gameState) {
    const current = gameState.players[gameState.currentPlayerIndex];
    const r = handleEndTurn(gameState);
    return { success: true, chatMessages: [timeoutTag(current.name, '自动结束回合'), ...(r.chatMessages || [])] };
}

/** One auto-action for the current phase. Priority mirrors durationForPhase. */
export function resolveTimeout(gameState, rng) {
    if (hasPendingGold(gameState)) return autoResolveGold(gameState, rng);
    switch (gameState.phase) {
        case PHASES.SETUP_ROUND_1:
        case PHASES.SETUP_ROUND_2: return autoResolveSetup(gameState, rng);
        case PHASES.TURN_START: return autoRoll(gameState, rng);
        case PHASES.WAIT_DISCARD: return autoDiscardAll(gameState, rng);
        case PHASES.MOVE_ROBBER: return autoRobber(gameState, rng);
        case PHASES.ROAD_BUILDING: return autoRoadBuilding(gameState, rng);
        case PHASES.MAIN_PHASE: return autoEndTurn(gameState);
        default: return null;            // END_GAME / nothing to do
    }
}
