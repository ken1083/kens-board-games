// ─── Setup-phase handlers ────────────────────────────────────────────────
// Snake-order opening placement: settlement → road, with round-2 bootstrap
// resources and Fog Island reveal on the setup road.

import { PHASES, ERRORS } from '../shared/constants.js';
import { hexesAtVertex } from '../shared/hexGeometry.js';
import { canPlaceSettlement, canPlaceSetupRoad } from '../shared/placementRules.js';
import { updateLongestRoad } from './longestRoad.js';
import {
    TERRAIN_TO_RESOURCE, econOf, advanceSetupTurn,
} from './engineHelpers.js';
import { queueGoldPick, hasPendingGold, revealFogAroundRoad } from './fogGold.js';
import { TERRAINS } from '../shared/constants.js';
import { catanEntry } from '../shared/feedback.js';

/**
 * Round-2 bootstrap: for each non-desert hex touching the just-placed vertex,
 * grant 1 of the corresponding resource (or skip if the bank is empty).
 * Mutates gameState.bank and the current player's resources.
 * Returns [[resource, count], ...] for chat-message rendering.
 */
function grantBootstrapResources(gameState, current, q, r, vertex) {
    const gained = {};
    let goldPicks = 0;
    for (const hex of hexesAtVertex(q, r, vertex)) {
        const tile = gameState.map.find(t => t.q === hex.q && t.r === hex.r);
        if (!tile) continue;
        if (tile.terrain === TERRAINS.GOLD) {
            goldPicks += 1;   // settle adjacent to gold → 1 free pick
            continue;
        }
        const res = TERRAIN_TO_RESOURCE[tile.terrain];
        if (!res) continue;   // fog / desert / ocean
        if (gameState.bank[res] <= 0) continue;
        gameState.bank[res] -= 1;
        current.resources[res] = (current.resources[res] || 0) + 1;
        gained[res] = (gained[res] || 0) + 1;
    }
    if (goldPicks > 0) queueGoldPick(gameState, current.id, goldPicks);
    const e = econOf(gameState, current.id);
    if (e) {
        for (const n of Object.values(gained)) e.setupGained += n;
    }
    return Object.entries(gained);
}

function settlementMessage(playerName, color, resourcesGained) {
    const glyph = `{{settlement:${color}}}`;
    const params = { name: playerName, color, gained: Object.fromEntries(resourcesGained || []) };
    if (!resourcesGained || resourcesGained.length === 0) {
        return catanEntry('setupSettlement', params, `${glyph} ${playerName} 放置了村庄`);
    }
    const parts = resourcesGained.map(([res, n]) => `{{${res.toLowerCase()}}}×${n}`);
    return catanEntry('setupSettlement', params, `${glyph} ${playerName} 放置了村庄，获得 ${parts.join(' ')}`);
}

export function handlePlaceSettlement(gameState, current, payload) {
    const { q, r, vertex } = payload || {};
    if (typeof q !== 'number' || typeof r !== 'number' || typeof vertex !== 'number') {
        return { error: ERRORS.INVALID_SETTLEMENT_SPOT };
    }
    const ok = canPlaceSettlement(gameState, current.color, q, r, vertex, { ignoreRoadRule: true });
    if (!ok) return { error: ERRORS.INVALID_SETTLEMENT_SPOT };

    gameState.settlements.push({ q, r, vertex, color: current.color });
    current.score += 1;
    current.piecesLeft.SETTLEMENT -= 1;
    gameState.pendingSetupRoad = { q, r, vertex };

    const resourcesGained = gameState.phase === PHASES.SETUP_ROUND_2
        ? grantBootstrapResources(gameState, current, q, r, vertex)
        : [];

    return {
        success: true,
        chatMessages: [settlementMessage(current.name, current.color, resourcesGained)],
    };
}

export function handlePlaceRoad(gameState, current, payload) {
    const { q, r, edge } = payload || {};
    if (typeof q !== 'number' || typeof r !== 'number' || typeof edge !== 'number') {
        return { error: ERRORS.INVALID_ROAD_SPOT };
    }
    const pending = gameState.pendingSetupRoad;
    const ok = canPlaceSetupRoad(gameState, current.color, q, r, edge, pending);
    if (!ok) return { error: ERRORS.INVALID_ROAD_SPOT };

    const road = { q, r, edge, color: current.color };
    gameState.roads.push(road);
    current.piecesLeft.ROAD -= 1;
    gameState.pendingSetupRoad = null;

    const messages = [catanEntry('setupRoad', { name: current.name, color: current.color }, `{{road:${current.color}}} ${current.name} 放置了道路`)];
    // Fog Island: reveal any fog tiles the road's endpoints touch. Reveal
    // happens BEFORE setup-turn advance so a gold pick blocks progression.
    messages.push(...revealFogAroundRoad(gameState, road, current));
    // Setup roads can't reach length 5 (each player gets 2), so this is a
    // no-op in practice — but keeping the call symmetric simplifies invariants.
    messages.push(...updateLongestRoad(gameState));
    // If revealing a gold tile queued a pending pick, hold the turn until
    // the player resolves it (advanceSetupTurn is deferred to handlePickGoldResource).
    if (!hasPendingGold(gameState)) {
        const extra = advanceSetupTurn(gameState);
        messages.push(...extra);
    }

    return { success: true, chatMessages: messages };
}
