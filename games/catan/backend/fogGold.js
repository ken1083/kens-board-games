// ─── Fog Island helpers + gold resource picker ──────────────────────────
// Fog reveal on road placement, pending gold-pick bookkeeping, and the
// PICK_GOLD_RESOURCE handler and bank-shortage settlement.

import { PHASES, RESOURCES, TERRAINS, ERRORS } from '../shared/constants.js';
import { hexesAtVertex, verticesOfEdge } from '../shared/hexGeometry.js';
import { TERRAIN_TO_RESOURCE, TERRAIN_LABEL, advanceSetupTurn, isResource } from './engineHelpers.js';
import { catanEntry } from '../shared/feedback.js';

/**
 * Increment a pending gold-pick counter for `pid`. Created lazily on first
 * use — keeps the field absent on Classic maps (so older test fixtures and
 * preview states never see it).
 */
export function queueGoldPick(gameState, pid, count = 1) {
    if (!gameState.pendingGoldChoices) gameState.pendingGoldChoices = {};
    gameState.pendingGoldChoices[pid] = (gameState.pendingGoldChoices[pid] || 0) + count;
}

/** True iff any player has an outstanding gold pick. */
export function hasPendingGold(gameState) {
    const m = gameState.pendingGoldChoices;
    if (!m) return false;
    for (const v of Object.values(m)) if (v > 0) return true;
    return false;
}

/**
 * Reveal any fog tiles incident to either endpoint of the newly-placed road
 * `(q, r, edge)`. For each revealed tile, grant the road's owner 1 of the
 * underlying resource — except gold, which queues a pending pick instead.
 *
 * Returns chat messages describing each reveal.
 */
export function revealFogAroundRoad(gameState, road, owner) {
    const messages = [];
    const ends = verticesOfEdge(road.q, road.r, road.edge);
    const seenHex = new Set();
    for (const v of ends) {
        for (const hex of hexesAtVertex(v.q, v.r, v.vertex)) {
            const key = `${hex.q},${hex.r}`;
            if (seenHex.has(key)) continue;
            seenHex.add(key);
            const tile = gameState.map.find(t => t.q === hex.q && t.r === hex.r);
            if (!tile || tile.terrain !== TERRAINS.FOG) continue;

            // Flip fog → underlying terrain.
            const revealedTerrain = tile.hiddenTerrain;
            const revealedNumber = tile.hiddenNumber ?? null;
            tile.terrain = revealedTerrain;
            tile.number = revealedNumber;
            delete tile.hiddenTerrain;
            delete tile.hiddenNumber;

            const label = TERRAIN_LABEL[revealedTerrain] || '';
            if (revealedTerrain === TERRAINS.GOLD) {
                queueGoldPick(gameState, owner.id, 1);
                messages.push(catanEntry('fogGold', { name: owner.name, color: owner.color, terrain: revealedTerrain }, `{{robber}} ${owner.name} 揭开 ${label} — 任选 1 种资源`));
            } else if (revealedTerrain === TERRAINS.DESERT) {
                messages.push(catanEntry('fogRevealed', { name: owner.name, color: owner.color, terrain: revealedTerrain }, `{{robber}} ${owner.name} 揭开 ${label}`));
            } else {
                const res = TERRAIN_TO_RESOURCE[revealedTerrain];
                if (res && gameState.bank[res] > 0) {
                    gameState.bank[res] -= 1;
                    owner.resources[res] = (owner.resources[res] || 0) + 1;
                    if (gameState.stats?.production?.[owner.id]) {
                        gameState.stats.production[owner.id][res] += 1;
                    }
                    messages.push(catanEntry('fogReward', { name: owner.name, color: owner.color, terrain: revealedTerrain, resource: res }, `{{robber}} ${owner.name} 揭开 ${label}，获得 {{${res.toLowerCase()}}}×1`));
                } else {
                    messages.push(catanEntry('fogNoStock', { name: owner.name, color: owner.color, terrain: revealedTerrain, resource: res || null },
                        `{{robber}} ${owner.name} 揭开 ${label} — 银行无 {{${(res || '').toLowerCase()}}}`));
                }
            }
        }
    }
    return messages;
}

export function handlePickGoldResource(gameState, player, payload) {
    const owed = gameState.pendingGoldChoices?.[player.id];
    if (!owed || owed <= 0) return { error: ERRORS.NO_PENDING_GOLD };

    const resource = payload?.resource;
    if (!isResource(resource)) return { error: ERRORS.INVALID_GOLD_PICK };
    if ((gameState.bank[resource] ?? 0) <= 0) return { error: ERRORS.INSUFFICIENT_RESOURCES };

    gameState.bank[resource] -= 1;
    player.resources[resource] = (player.resources[resource] || 0) + 1;
    if (gameState.stats?.production?.[player.id]) {
        gameState.stats.production[player.id][resource] += 1;
    }

    gameState.pendingGoldChoices[player.id] = owed - 1;
    if (gameState.pendingGoldChoices[player.id] <= 0) {
        delete gameState.pendingGoldChoices[player.id];
    }
    if (Object.keys(gameState.pendingGoldChoices).length === 0) {
        delete gameState.pendingGoldChoices;
    }

    const messages = [catanEntry('goldTaken', { name: player.name, resource }, `{{robber}} ${player.name} 从金矿取得 {{${resource.toLowerCase()}}}×1`)];

    // If the pick happened during a setup road that revealed gold, advance
    // the setup turn once the player has finished picking.
    const isSetup = gameState.phase === PHASES.SETUP_ROUND_1
        || gameState.phase === PHASES.SETUP_ROUND_2;
    if (isSetup && !hasPendingGold(gameState) && gameState.pendingSetupRoad === null) {
        messages.push(...advanceSetupTurn(gameState));
    }

    return { success: true, chatMessages: messages };
}

/** Project rule: cap a sole recipient; cancel everyone when multiple recipients cannot all be paid. */
export function settleGoldShortage(gameState) {
    if (!hasPendingGold(gameState)) return [];
    const pending = Object.entries(gameState.pendingGoldChoices).filter(([, count]) => count > 0);
    const stock = Object.keys(RESOURCES).reduce((sum, r) => sum + (gameState.bank[r] || 0), 0);
    const needed = pending.reduce((sum, [, count]) => sum + count, 0);
    if (stock >= needed) return [];

    if (pending.length === 1 && stock > 0) {
        const [pid] = pending[0];
        gameState.pendingGoldChoices[pid] = stock;
        const player = gameState.players.find(p => p.id === pid);
        return player ? [catanEntry('goldCapped', { name: player.name, count: stock }, `{{robber}} 银行库存不足，${player.name} 的金矿收益缩减为剩余 ${stock} 张资源`)] : [];
    }

    const messages = [];
    for (const [pid] of pending) {
        const p = gameState.players.find(x => x.id === pid);
        if (p) messages.push(stock === 0
            ? catanEntry('goldForfeitEmpty', { name: p.name }, `{{robber}} 银行已空，${p.name} 放弃剩余金矿选择`)
            : catanEntry('goldCancelled', { name: p.name }, `{{robber}} 银行总库存不足，取消 ${p.name} 本次金矿领取`));
    }
    delete gameState.pendingGoldChoices;

    // Setup was blocked waiting on this gold to advance the turn — unblock it.
    const isSetup = gameState.phase === PHASES.SETUP_ROUND_1
        || gameState.phase === PHASES.SETUP_ROUND_2;
    if (isSetup && gameState.pendingSetupRoad === null) {
        messages.push(...advanceSetupTurn(gameState));
    }
    return messages;
}
