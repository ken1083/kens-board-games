// ─── Turn timer (Phase 12) ─────────────────────────────────────────────────
// Server-authoritative per-phase time limit. The engine owns the deadline
// (durationForPhase) and the per-phase auto-resolution (processTimeout); the
// platform schedules the canonical turnTimer and calls these hooks.

import { PHASES, RESOURCES } from '../shared/constants.js';
import { allLandVertices, allLandEdges } from '../shared/hexGeometry.js';
import {
    canPlaceSettlement, canPlaceSetupRoad, canPlaceRoad,
} from '../shared/placementRules.js';
import { isLegalRobberTarget } from '../shared/robberRules.js';
import { bagToTokens, popPhaseOrMain, finalizeAction } from './engineHelpers.js';
import { catanEntry } from '../shared/feedback.js';
import { hasPendingGold, handlePickGoldResource, settleGoldShortage } from './fogGold.js';
import { handlePlaceSettlement, handlePlaceRoad } from './setupPhase.js';
import {
    handleRollDice, handleDiscardCards, handleMoveRobber, handleStealFrom, handleEndTurn,
} from './turnLoop.js';
import { handleBuildRoad } from './buildDev.js';
import { createTimer, pauseTimer, resumeTimer, cancelTimer } from '../../../shared/gameTimer.js';

// Out-of-turn / trivial actions get fixed short timers; the active player's
// substantive decisions use the configured `settings.turnLimitSec`.
const ROLL_TIMER_SEC = 15;        // TURN_START — one click
const INTERRUPT_TIMER_SEC = 30;   // WAIT_DISCARD & gold-pick — out-of-turn, may hit others

/**
 * Seconds allowed for the current waiting action, or null = no timer.
 * Priority: unlimited / END_GAME → null; pending gold or discard → 30s;
 * roll → 15s; everything else → the configured turnLimitSec.
 */
function durationForPhase(gameState, phase = gameState.phase) {
    const setting = gameState.settings?.turnLimitSec;
    if (!setting) return null;                          // 无限制 → nothing timed
    if (phase === PHASES.END_GAME) return null;
    if (phase === 'gold' || phase === PHASES.WAIT_DISCARD) return INTERRUPT_TIMER_SEC;
    if (phase === PHASES.TURN_START) return ROLL_TIMER_SEC;
    return setting;
}

/**
 * A token identifying *who/what* the timer is waiting on. The deadline only
 * resets when this token changes — so sub-actions within the same phase
 * (build / buy / trade in one main phase) don't restart the clock: the main
 * phase is a single per-turn budget that ticks down continuously.
 */
function timerContextToken(gameState, phase = gameState.phase) {
    switch (phase) {
        // Round 1 and round 2 are SEPARATE contexts even for the same player
        // (snake order: last in round 1 is first in round 2). Distinct tokens
        // give each its own fresh timer instead of one timeout cascading both.
        case PHASES.SETUP_ROUND_1: return `setup1:${gameState.currentPlayerIndex}`;
        case PHASES.SETUP_ROUND_2: return `setup2:${gameState.currentPlayerIndex}`;
        case PHASES.TURN_START: return `roll:${gameState.currentPlayerIndex}`;
        case PHASES.WAIT_DISCARD: return 'discard';
        case PHASES.MOVE_ROBBER: return `robber:${gameState.currentPlayerIndex}`;
        case PHASES.ROAD_BUILDING:
        case PHASES.MAIN_PHASE: return `main:${gameState.currentPlayerIndex}`;
        default: return null;
    }
}

/** Describe distinct budgets: free roads share main, while gold and knight pause their source. */
function waitingContexts(gameState) {
    const phases = [...(gameState.phaseStack || []), gameState.phase];
    const contexts = [];
    for (const phase of phases) {
        const context = timerContextToken(gameState, phase);
        if (context && contexts.at(-1)?.context !== context) {
            contexts.push({ context, durationMs: durationForPhase(gameState, phase) * 1000 });
        }
    }
    if (hasPendingGold(gameState)) contexts.push({ context: 'gold', durationMs: INTERRUPT_TIMER_SEC * 1000 });
    return contexts;
}

/** Drop obsolete road budgets when main was saved; otherwise reuse the only recorded balance. */
function recordedTimerFrames(gameState) {
    const frames = [...(gameState.turnTimerStack || [])];
    if (gameState.turnTimer) frames.push({ context: gameState.turnTimerContext, timer: gameState.turnTimer });
    return frames.flatMap(/** Preserve gold while removing its obsolete separate road parent. */ frame => {
        if (!frame.context?.startsWith('road:')) return [frame];
        const context = frame.context.replace('road:', 'main:');
        if (frames.some(/** Check whether the actual main budget is available. */ parent => parent.context === context)) {
            cancelTimer(frame.timer);
            return [];
        }
        return [{ context, timer: frame.timer }];
    });
}

/** Import legacy deadlines once, preserving every budget the old snapshot recorded. */
function migrateLegacyTimer(gameState, nowMs) {
    if ('turnTimer' in gameState || !Number.isSafeInteger(gameState.turnDeadline)) return;
    if (!durationForPhase(gameState)) {
        gameState.turnTimer = null;
        gameState.turnTimerStack = [];
        delete gameState.turnTimerPaused;
        return;
    }
    gameState.turnTimer = { status: 'running', deadlineAt: gameState.turnDeadline, remainingMs: null, revision: 0 };
    const paused = gameState.turnTimerPaused;
    if (paused && Number.isSafeInteger(paused.remainingMs) && paused.remainingMs >= 0) {
        gameState.turnTimerStack = [{
            context: paused.context, timer: {
                status: 'paused', deadlineAt: null, remainingMs: paused.remainingMs, revision: 0,
            }
        }];
    }
    // A deadline with no old context belongs to the currently visible waiting action.
    if (!gameState.turnTimerContext) gameState.turnTimerContext = waitingContexts(gameState).at(-1)?.context;
    const known = recordedTimerFrames(gameState);
    const aligned = waitingContexts(gameState).map(
        /** Match recorded budgets to ancestry; only missing parents need a new budget. */
        descriptor => {
            const recorded = known.find(/** Locate a recorded context without requiring a full old stack. */ frame => frame.context === descriptor.context);
            return recorded || { context: descriptor.context, timer: createTimer(descriptor.durationMs, nowMs) };
        });
    const active = aligned.pop();
    gameState.turnTimerStack = aligned;
    gameState.turnTimer = active?.timer ?? null;
    gameState.turnTimerContext = active?.context ?? null;
    delete gameState.turnTimerPaused;
}

/** Reconcile phase ancestry with saved budgets and project the active deadline. */
export function setTurnDeadline(gameState, { nowMs = Date.now() } = {}) {
    migrateLegacyTimer(gameState, nowMs);
    const previous = recordedTimerFrames(gameState);
    const desired = durationForPhase(gameState) ? waitingContexts(gameState) : [];
    let shared = 0;
    while (shared < previous.length && shared < desired.length && previous[shared].context === desired[shared].context) shared++;
    for (const frame of previous.slice(shared)) cancelTimer(frame.timer);
    const frames = previous.slice(0, shared);
    for (const descriptor of desired.slice(shared)) {
        frames.push({ context: descriptor.context, timer: createTimer(descriptor.durationMs, nowMs) });
    }
    for (let i = 0; i < frames.length; i++) {
        const timer = frames[i].timer;
        if (i < frames.length - 1 && timer.status === 'running') pauseTimer(timer, nowMs);
        else if (i === frames.length - 1 && timer.status === 'paused') resumeTimer(timer, nowMs);
    }
    const active = frames.pop();
    gameState.turnTimerStack = frames;
    gameState.turnTimer = active?.timer ?? null;
    gameState.turnTimerContext = active?.context ?? null;
    gameState.turnDeadline = active?.timer.status === 'running' ? active.timer.deadlineAt : null;
    delete gameState.turnTimerPaused;
}

/** Pick one legal candidate through the injected deterministic random source. */
const pickRandom = (arr, rng) => arr[Math.floor(rng() * arr.length)];

// ── Auto-pickers — only ever return engine-legal moves ──────────────────────
/** Choose a settlement that obeys setup placement rules. */
function randomSetupSettlement(gameState, color, rng) {
    const cands = allLandVertices(gameState.map).filter(v =>
        canPlaceSettlement(gameState, color, v.q, v.r, v.vertex, { ignoreRoadRule: true }));
    return cands.length ? pickRandom(cands, rng) : null;
}
/** Choose a setup road connected to the pending settlement. */
function randomSetupRoad(gameState, color, pending, rng) {
    const cands = allLandEdges(gameState.map).filter(e =>
        canPlaceSetupRoad(gameState, color, e.q, e.r, e.edge, pending));
    return cands.length ? pickRandom(cands, rng) : null;
}
/** Choose a legal road for automatic free-road placement. */
function randomBuildRoad(gameState, color, rng) {
    const cands = allLandEdges(gameState.map).filter(e =>
        canPlaceRoad(gameState, color, e.q, e.r, e.edge));
    return cands.length ? pickRandom(cands, rng) : null;
}
/** Choose a robber destination allowed by the current variants. */
function randomLegalRobberHex(gameState, currentId, rng) {
    const cands = (gameState.map || []).filter(h =>
        isLegalRobberTarget(gameState, currentId, h.q, h.r));
    return cands.length ? pickRandom(cands, rng) : null;
}
/** Draw the required discard from the actual resource bag. */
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
/** Choose a resource the bank can actually pay. */
function randomGoldResource(gameState, rng) {
    const avail = Object.keys(RESOURCES).filter(r => (gameState.bank[r] || 0) > 0);
    return avail.length ? pickRandom(avail, rng) : null;
}

// ── Per-phase auto-resolvers — reuse the normal handlers ────────────────────
const timeoutTag = (name, action, what) => catanEntry('timeout', { name, action }, `⏱ 超时 · ${name} ${what}`);

/** Resolve every outstanding gold choice through the normal handler. */
function autoResolveGold(gameState, rng) {
    const messages = settleGoldShortage(gameState);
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
        messages.unshift(timeoutTag(player.name, 'goldPick', '自动选取金矿资源'));
    }
    return { success: true, chatMessages: messages };
}

/** Complete the current player's pending setup placement. */
function autoResolveSetup(gameState, rng) {
    const current = gameState.players[gameState.currentPlayerIndex];
    const messages = [timeoutTag(current.name, 'setup', '自动摆放')];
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

/** Roll through the normal turn handler with the injected random source. */
function autoRoll(gameState, rng) {
    const current = gameState.players[gameState.currentPlayerIndex];
    const r = handleRollDice(gameState, current, { rng });
    return { success: true, chatMessages: [timeoutTag(current.name, 'roll', '自动掷骰'), ...(r.chatMessages || [])] };
}

/** Complete outstanding discards without touching finished players. */
function autoDiscardAll(gameState, rng) {
    const messages = [];
    for (const [pid, required] of Object.entries(gameState.pendingDiscards || {})) {
        const player = gameState.players.find(p => p.id === pid);
        if (!player) continue;
        const discards = randomDiscardBag(player, required, rng);
        const r = handleDiscardCards(gameState, player, { discards });
        // Clock-tagged discard line WITH the breakdown; keep any transition
        // line (move-robber) that handleDiscardCards appended after it.
        messages.push(catanEntry('timeoutDiscard', { name: player.name, count: required, cards: Object.fromEntries(Object.entries(discards).filter(([, n]) => n > 0)) },
            `⏱ 超时 · ${player.name} 自动弃 ${required} 张：${bagToTokens(discards)}`));
        messages.push(...(r.chatMessages || []).slice(1));
    }
    return { success: true, chatMessages: messages };
}

/** Move the robber and resolve any victim choice using legal candidates. */
function autoRobber(gameState, rng) {
    const current = gameState.players[gameState.currentPlayerIndex];
    if (gameState.pendingSteal) {
        const targetId = pickRandom(gameState.pendingSteal.candidates, rng);
        const r = handleStealFrom(gameState, current, { targetId }, { rng });
        return { ...r, chatMessages: [timeoutTag(current.name, 'steal', '自动偷牌'), ...(r.chatMessages || [])] };
    }
    const hex = randomLegalRobberHex(gameState, current.id, rng);
    if (!hex) {
        popPhaseOrMain(gameState);
        return { success: true, chatMessages: [timeoutTag(current.name, 'robberStuck', '无合法落点，强盗留在原地')] };
    }
    const r = handleMoveRobber(gameState, current, { q: hex.q, r: hex.r }, { rng });
    const messages = [timeoutTag(current.name, 'robber', '自动移动强盗'), ...(r.chatMessages || [])];
    const privateMessages = [...(r.privateMessages || [])];
    if (gameState.pendingSteal) {                    // 2+ candidates → resolve the steal too
        const targetId = pickRandom(gameState.pendingSteal.candidates, rng);
        const sr = handleStealFrom(gameState, current, { targetId }, { rng });
        messages.push(...(sr.chatMessages || []));
        privateMessages.push(...(sr.privateMessages || []));
    }
    return { ...r, chatMessages: messages, privateMessages };
}

/** Place remaining free roads, yielding when a gold choice interrupts. */
function autoRoadBuilding(gameState, rng) {
    const current = gameState.players[gameState.currentPlayerIndex];
    const messages = [timeoutTag(current.name, 'freeRoads', '自动放置免费道路')];
    while (gameState.phase === PHASES.ROAD_BUILDING && gameState.pendingRoadBuilding?.roadsLeft > 0) {
        const e = randomBuildRoad(gameState, current.color, rng);
        if (!e) break;
        const r = finalizeAction(gameState, handleBuildRoad(gameState, current, { q: e.q, r: e.r, edge: e.edge }));
        if (r.error) break;
        messages.push(...(r.chatMessages || []));
        if (hasPendingGold(gameState)) return { success: true, chatMessages: messages };
    }
    if (gameState.phase === PHASES.ROAD_BUILDING) {  // no legal spot → forfeit the rest
        delete gameState.pendingRoadBuilding;
        popPhaseOrMain(gameState);
        messages.push(catanEntry('freeRoadsForfeited', { name: current.name }, `{{road}} ${current.name} 没有合法的道路位置，剩余免费道路作废`));
    }
    return { success: true, chatMessages: messages };
}

/** End through the ordinary handler and preserve rejection instead of claiming success. */
function autoEndTurn(gameState) {
    const current = gameState.players[gameState.currentPlayerIndex];
    const r = handleEndTurn(gameState);
    return { ...r, chatMessages: [timeoutTag(current.name, 'endTurn', '自动结束回合'), ...(r.chatMessages || [])] };
}

/** One auto-action for the current phase. Priority mirrors durationForPhase. */
function resolveTimeoutAction(gameState, rng) {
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

export function resolveTimeout(gameState, rng) {
    return finalizeAction(gameState, resolveTimeoutAction(gameState, rng));
}
