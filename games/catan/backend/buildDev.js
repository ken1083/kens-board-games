// ─── Build handlers (Phase 5) + dev cards (Phase 7) ──────────────────────
// Roads / settlements / cities, and buying & playing development cards.

import { PHASES, DEV_CARDS, BUILD_COSTS, ERRORS } from '../shared/constants.js';
import { catanEntry } from '../shared/feedback.js';
import { vertexKey, allLandEdges } from '../shared/hexGeometry.js';
import { canPlaceSettlement, canPlaceRoad, canPlaceCity } from '../shared/placementRules.js';
import { updateLongestRoad } from './longestRoad.js';
import { updateLargestArmy } from './largestArmy.js';
import {
    totalCards, econOf, canAfford, payCost, isResource,
} from './engineHelpers.js';
import { revealFogAroundRoad } from './fogGold.js';
import { enterMoveRobber } from './turnLoop.js';
import { normalizeHiddenBank } from '../shared/variants.js';
import { popPhaseOrMain } from './engineHelpers.js';

function hasLegalRoad(gameState, color) {
    return allLandEdges(gameState.map).some(e => canPlaceRoad(gameState, color, e.q, e.r, e.edge));
}

export function handleBuildRoad(gameState, current, payload) {
    const { q, r, edge } = payload || {};
    if (typeof q !== 'number' || typeof r !== 'number' || typeof edge !== 'number') {
        return { error: ERRORS.INVALID_ROAD_SPOT };
    }
    if (current.piecesLeft.ROAD <= 0) return { error: ERRORS.OUT_OF_PIECES };
    const isFree = gameState.phase === PHASES.ROAD_BUILDING;
    // A delayed free-placement click must never become a paid main-phase road.
    // The intent only restricts the action; the server phase grants free roads.
    if (payload.free === true && !isFree) return { error: ERRORS.WRONG_PHASE };
    if (!isFree && !canAfford(current, BUILD_COSTS.ROAD)) {
        return { error: ERRORS.INSUFFICIENT_RESOURCES };
    }
    if (!canPlaceRoad(gameState, current.color, q, r, edge)) {
        return { error: ERRORS.INVALID_ROAD_SPOT };
    }

    if (!isFree) {
        payCost(gameState, current, BUILD_COSTS.ROAD);
        const e = econOf(gameState, current.id);
        if (e) e.build.road += totalCards(BUILD_COSTS.ROAD);
    }
    const road = { q, r, edge, color: current.color };
    gameState.roads.push(road);
    current.piecesLeft.ROAD -= 1;

    const actor = { name: current.name, color: current.color };
    const messages = [catanEntry('roadBuilt', { ...actor, free: isFree }, `{{road:${current.color}}} ${current.name} ${isFree ? '免费放置' : '建造'}了道路`)];
    // Fog Island: reveal any fog tiles the road's endpoints touch.
    messages.push(...revealFogAroundRoad(gameState, road, current));
    messages.push(...updateLongestRoad(gameState));

    if (isFree) {
        gameState.pendingRoadBuilding.roadsLeft -= 1;
        const noLegalSpot = gameState.phase !== PHASES.END_GAME
            && gameState.pendingRoadBuilding.roadsLeft > 0 && current.piecesLeft.ROAD > 0
            && !hasLegalRoad(gameState, current.color);
        if (gameState.pendingRoadBuilding.roadsLeft <= 0 || current.piecesLeft.ROAD <= 0 || noLegalSpot) {
            delete gameState.pendingRoadBuilding;
            // popPhaseOrMain is safe — phaseStack was pushed on card play.
            popPhaseOrMain(gameState);
            if (noLegalSpot) messages.push(catanEntry('freeRoadsStopped', actor, `{{road:${current.color}}} ${current.name} 已没有合法的道路位置，结束剩余免费修路`));
        }
    }
    return { success: true, chatMessages: messages };
}

export function handleBuildSettlement(gameState, current, payload) {
    const { q, r, vertex } = payload || {};
    if (typeof q !== 'number' || typeof r !== 'number' || typeof vertex !== 'number') {
        return { error: ERRORS.INVALID_SETTLEMENT_SPOT };
    }
    if (current.piecesLeft.SETTLEMENT <= 0) return { error: ERRORS.OUT_OF_PIECES };
    if (!canAfford(current, BUILD_COSTS.SETTLEMENT)) return { error: ERRORS.INSUFFICIENT_RESOURCES };
    // Main-phase settlement requires a connected own road — pass ignoreRoadRule: false.
    if (!canPlaceSettlement(gameState, current.color, q, r, vertex)) {
        return { error: ERRORS.INVALID_SETTLEMENT_SPOT };
    }

    payCost(gameState, current, BUILD_COSTS.SETTLEMENT);
    const e = econOf(gameState, current.id);
    if (e) e.build.settlement += totalCards(BUILD_COSTS.SETTLEMENT);
    gameState.settlements.push({ q, r, vertex, color: current.color });
    current.piecesLeft.SETTLEMENT -= 1;
    current.score += 1;

    const messages = [catanEntry('settlementBuilt', { name: current.name, color: current.color }, `{{settlement:${current.color}}} ${current.name} 建造了村庄`)];
    // New settlement may cut an opponent's road chain → recompute holder.
    messages.push(...updateLongestRoad(gameState));
    return { success: true, chatMessages: messages };
}

export function handleBuildCity(gameState, current, payload) {
    const { q, r, vertex } = payload || {};
    if (typeof q !== 'number' || typeof r !== 'number' || typeof vertex !== 'number') {
        return { error: ERRORS.INVALID_CITY_SPOT };
    }
    if (current.piecesLeft.CITY <= 0) return { error: ERRORS.OUT_OF_PIECES };
    if (!canAfford(current, BUILD_COSTS.CITY)) return { error: ERRORS.INSUFFICIENT_RESOURCES };
    if (!canPlaceCity(gameState, current.color, q, r, vertex)) {
        return { error: ERRORS.INVALID_CITY_SPOT };
    }

    payCost(gameState, current, BUILD_COSTS.CITY);
    const e = econOf(gameState, current.id);
    if (e) e.build.city += totalCards(BUILD_COSTS.CITY);
    // Remove the existing settlement (returns to player's stock) and add city.
    const vk = vertexKey(q, r, vertex);
    gameState.settlements = gameState.settlements.filter(
        s => vertexKey(s.q, s.r, s.vertex) !== vk
    );
    current.piecesLeft.SETTLEMENT += 1;
    gameState.cities.push({ q, r, vertex, color: current.color });
    current.piecesLeft.CITY -= 1;
    current.score += 1;   // city = 2 VP, settlement was 1 → net +1

    const messages = [catanEntry('cityBuilt', { name: current.name, color: current.color }, `{{city:${current.color}}} ${current.name} 升级到城市`)];
    return { success: true, chatMessages: messages };
}

// ─── Dev card handlers (Phase 7) ─────────────────────────────────────────

export function handleBuyDevCard(gameState, current) {
    if (!gameState.devDeck || gameState.devDeck.length === 0) {
        return { error: ERRORS.NO_DEV_CARDS_LEFT };
    }
    if (!canAfford(current, BUILD_COSTS.DEV_CARD)) {
        return { error: ERRORS.INSUFFICIENT_RESOURCES };
    }
    payCost(gameState, current, BUILD_COSTS.DEV_CARD);
    const e = econOf(gameState, current.id);
    if (e) e.build.devCard += totalCards(BUILD_COSTS.DEV_CARD);
    const type = gameState.devDeck.shift();
    current.devCards.push({ type, boughtThisTurn: true });

    const messages = [catanEntry('devBought', { name: current.name }, `{{dice}} ${current.name} 买了一张发展卡`)];
    return { success: true, chatMessages: messages };
}

/**
 * Find the first card of `type` in player's devCards that is NOT boughtThisTurn.
 * Returns its index or -1.
 */
function findPlayableCard(player, type) {
    return player.devCards.findIndex(c => c.type === type && !c.boughtThisTurn);
}

export function handlePlayDevCard(gameState, current, payload, { rng }) {
    const { cardType } = payload || {};
    if (!cardType || !DEV_CARDS[cardType]) {
        return { error: ERRORS.INVALID_DEV_CARD_PLAY };
    }
    // VP cards are never "played" — they auto-count at victory.
    if (cardType === DEV_CARDS.VP) return { error: ERRORS.INVALID_DEV_CARD_PLAY };

    // 1 non-VP per turn — enforced by turnFlags.devCardPlayed.
    if (gameState.turnFlags?.devCardPlayed) return { error: ERRORS.CANT_PLAY_DEV_CARD };

    // Phase-specific: KNIGHT can play in TURN_START or MAIN_PHASE; others only in MAIN_PHASE.
    if (cardType !== DEV_CARDS.KNIGHT && gameState.phase !== PHASES.MAIN_PHASE) {
        return { error: ERRORS.WRONG_PHASE };
    }

    const idx = findPlayableCard(current, cardType);
    if (idx < 0) return { error: ERRORS.CANT_PLAY_DEV_CARD };

    // Sub-dispatch by card type. Each sub-handler returns
    // { error } | { success: true, chatMessages: [...] }
    let result;
    if (cardType === DEV_CARDS.KNIGHT) {
        result = playKnight(gameState, current);
    } else if (cardType === DEV_CARDS.ROAD_BUILDING) {
        result = playRoadBuilding(gameState, current);
    } else if (cardType === DEV_CARDS.YEAR_OF_PLENTY) {
        result = playYearOfPlenty(gameState, current, payload);
    } else if (cardType === DEV_CARDS.MONOPOLY) {
        result = playMonopoly(gameState, current, payload);
    } else {
        return { error: ERRORS.INVALID_DEV_CARD_PLAY };
    }
    if (result.error) return result;

    // Consume the card + mark flag. (Errors above don't consume the card.)
    current.devCards.splice(idx, 1);
    current.playedDevCards.push(cardType);
    gameState.turnFlags.devCardPlayed = true;

    return result;
}

function playKnight(gameState, current) {
    // Leaving MAIN_PHASE invalidates any open offer (responders can't act in
    // MOVE_ROBBER) — drop it so no stale trade lingers across the interrupt.
    delete gameState.pendingTrade;
    // Push the source phase so MOVE_ROBBER returns here when done. If no legal
    // robber target exists (strict friendly robber), enterMoveRobber unwinds
    // this immediately — the card is still consumed.
    gameState.phaseStack = gameState.phaseStack || [];
    gameState.phaseStack.push(gameState.phase);
    current.knightsPlayed = (current.knightsPlayed || 0) + 1;

    const messages = [catanEntry('knightPlayed', { name: current.name, color: current.color }, `{{knight:${current.color}}} ${current.name} 出了一张骑士卡`)];
    messages.push(...enterMoveRobber(gameState, current));
    messages.push(...updateLargestArmy(gameState));
    return { success: true, chatMessages: messages };
}

function playRoadBuilding(gameState, current) {
    // If the player has 0 roads left in stock, the card is wasted — still consumed.
    if (current.piecesLeft.ROAD <= 0) {
        return {
            success: true,
            chatMessages: [catanEntry('roadBuildingNoPieces', { name: current.name, color: current.color }, `{{road:${current.color}}} ${current.name} 出了修路卡，但没有道路可放`)],
        };
    }
    if (!hasLegalRoad(gameState, current.color)) {
        return {
            success: true,
            chatMessages: [catanEntry('roadBuildingNoSpot', { name: current.name, color: current.color }, `{{road:${current.color}}} ${current.name} 出了修路卡，但没有合法的道路位置，结束免费修路`)],
        };
    }
    // Leaving MAIN_PHASE invalidates any open offer — drop it (see playKnight).
    delete gameState.pendingTrade;
    gameState.phaseStack = gameState.phaseStack || [];
    gameState.phaseStack.push(gameState.phase);
    gameState.phase = PHASES.ROAD_BUILDING;
    const roadsTotal = Math.min(2, current.piecesLeft.ROAD);
    gameState.pendingRoadBuilding = { roadsLeft: roadsTotal, roadsTotal };
    return {
        success: true,
        chatMessages: [catanEntry('roadBuildingPlayed', { name: current.name, color: current.color, count: roadsTotal },
            `{{road:${current.color}}} ${current.name} 出了修路卡 — 免费放置 ${gameState.pendingRoadBuilding.roadsLeft} 条道路`)],
    };
}

function playYearOfPlenty(gameState, current, payload) {
    const requested = payload?.resources;
    if (!Array.isArray(requested)) {
        return { error: ERRORS.INVALID_DEV_CARD_PLAY };
    }
    const count = Math.min(2, Object.values(gameState.bank).reduce((total, n) => total + n, 0));
    if (count === 0) return { error: ERRORS.INSUFFICIENT_RESOURCES };
    const hiddenLastCard = count === 1 && requested.length === 2
        && normalizeHiddenBank(gameState.settings?.hiddenBank ?? 'off') !== 'off';
    if (requested.length !== count && !hiddenLastCard) return { error: ERRORS.INVALID_DEV_CARD_PLAY };
    for (const r of requested) {
        if (!isResource(r)) return { error: ERRORS.INVALID_DEV_CARD_PLAY };
    }
    // Hidden bank with one card left: the player could not know, so grant the first pick the bank still has.
    const picks = hiddenLastCard ? requested.filter(r => gameState.bank[r] > 0).slice(0, 1) : requested.slice(0, count);
    if (picks.length === 0) return { error: ERRORS.INSUFFICIENT_RESOURCES };
    // Check bank can cover all picks combined.
    const demand = {};
    for (const r of picks) demand[r] = (demand[r] || 0) + 1;
    for (const [r, n] of Object.entries(demand)) {
        if ((gameState.bank[r] || 0) < n) return { error: ERRORS.INSUFFICIENT_RESOURCES };
    }
    for (const r of picks) {
        gameState.bank[r] -= 1;
        current.resources[r] += 1;
    }
    const e = econOf(gameState, current.id);
    if (e) e.yopGained += picks.length;
    const parts = picks.map(r => `{{${r.toLowerCase()}}}`);
    return {
        success: true,
        chatMessages: [catanEntry('plentyPlayed', { name: current.name, gained: demand }, `{{dice}} ${current.name} 出了丰收卡，获得 ${parts.join(' ')}`)],
    };
}

function playMonopoly(gameState, current, payload) {
    const res = payload?.resource;
    if (!isResource(res)) return { error: ERRORS.INVALID_DEV_CARD_PLAY };

    let taken = 0;
    const victims = [];     // per-victim { name, count } for the public chat line
    for (const p of gameState.players) {
        if (p.id === current.id) continue;
        const n = p.resources[res] || 0;
        if (n > 0) {
            p.resources[res] -= n;
            current.resources[res] += n;
            taken += n;
            victims.push({ name: p.name, count: n });
            const ve = econOf(gameState, p.id);
            if (ve) ve.monoLost += n;
        }
    }
    const me = econOf(gameState, current.id);
    if (me) me.monoGained += taken;
    // Show who lost how much so the table can see the full picture, e.g.
    // "独占 {{ore}}×6（Bob 4、Carol 2）". Empty when nobody had any.
    const detail = victims.length ? `（${victims.map(v => `${v.name} ${v.count}`).join(', ')}）` : '';
    return {
        success: true,
        chatMessages: [catanEntry('monopolyPlayed', { name: current.name, resource: res, count: taken, victims },
            `{{robber}} ${current.name} 出了垄断卡，独占 {{${res.toLowerCase()}}}×${taken}${detail}`)],
    };
}
