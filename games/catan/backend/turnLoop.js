// ─── Turn-loop handlers (Phase 4) ────────────────────────────────────────
// Dice roll + production, discard-on-7, robber movement and stealing, and
// end-of-turn rotation.

import { PHASES, TERRAINS, ERRORS } from '../shared/constants.js';
import { catanEntry } from '../shared/feedback.js';
import { vertexKey } from '../shared/hexGeometry.js';
import { isFriendlyRobberLegal, hasLegalRobberTarget } from '../shared/robberRules.js';
import { rollBalanced } from '../shared/balancedDice.js';
import {
    TERRAIN_TO_RESOURCE, TERRAIN_LABEL,
    totalCards, econOf, bagToTokens, popPhaseOrMain, isResource,
} from './engineHelpers.js';
import { queueGoldPick, hasPendingGold } from './fogGold.js';

/**
 * For each non-robber land hex matching `total`, accumulate per-player gains
 * (settlement = 1, city = 2). If total demand for a resource exceeds the bank
 * stock, multiple recipients get none; a sole recipient gets the remaining stock.
 * Mutates `gameState.bank` and `players[*].resources`.
 *
 * Returns:
 *   gainedByPid    pid → [[res, n], ...]    actually received
 *   suppressed     [res, ...]               bank-shortage skipped
 *   blockedByPid   pid → [[res, n], ...]    would have received but
 *                                           the robber was on that hex
 */
function produceResources(gameState, total) {
    const robber = gameState.robberHex;
    const buildings = [
        ...gameState.settlements.map(s => ({ ...s, count: 1 })),
        ...gameState.cities.map(c => ({ ...c, count: 2 })),
    ];

    const gainsByPid = {};
    const demand = {};
    const blockedRaw = {};   // pid → { res: n } — production stolen by robber
    const blockedGoldRaw = {}; // pid → n — gold-pick opportunities the robber stole
    // (pid, q, r, res) → count — preserves source-hex info for the client's
    // flying-card animation, then filtered by bank-shortage suppression below.
    const rawDistributions = [];
    // pid → { count, hexes: [{ q, r, count }] } — gold picks queued this roll.
    const goldByPid = {};
    for (const hex of gameState.map) {
        if (hex.number !== total) continue;
        const isGold = hex.terrain === TERRAINS.GOLD;
        const res = TERRAIN_TO_RESOURCE[hex.terrain];
        if (!res && !isGold) continue;   // fog/desert/non-producing
        const isRobbed = !!(robber && robber.q === hex.q && robber.r === hex.r);
        // Aggregate cards from this hex to each player so two settlements of
        // the same player on the same hex collapse into one descriptor.
        const perPlayerThisHex = {};
        for (let v = 0; v < 6; v++) {
            const vk = vertexKey(hex.q, hex.r, v);
            for (const b of buildings) {
                if (vertexKey(b.q, b.r, b.vertex) !== vk) continue;
                const player = gameState.players.find(p => p.color === b.color);
                if (!player) continue;
                if (isGold) {
                    if (isRobbed) {
                        // Robber blocks the gold pick — record it so stats and
                        // chat surface it (otherwise it vanishes silently).
                        blockedGoldRaw[player.id] = (blockedGoldRaw[player.id] || 0) + b.count;
                        continue;
                    }
                    if (!goldByPid[player.id]) goldByPid[player.id] = 0;
                    goldByPid[player.id] += b.count;
                    continue;
                }
                if (isRobbed) {
                    if (!blockedRaw[player.id]) blockedRaw[player.id] = {};
                    blockedRaw[player.id][res] = (blockedRaw[player.id][res] || 0) + b.count;
                    continue;
                }
                if (!gainsByPid[player.id]) gainsByPid[player.id] = {};
                gainsByPid[player.id][res] = (gainsByPid[player.id][res] || 0) + b.count;
                demand[res] = (demand[res] || 0) + b.count;
                perPlayerThisHex[player.id] = (perPlayerThisHex[player.id] || 0) + b.count;
            }
        }
        for (const [pid, count] of Object.entries(perPlayerThisHex)) {
            rawDistributions.push({ playerId: pid, q: hex.q, r: hex.r, resource: res, count });
        }
    }
    // Queue gold picks AFTER all hexes are scanned so multiple gold hexes
    // collapse into a single counter per player.
    for (const [pid, count] of Object.entries(goldByPid)) {
        queueGoldPick(gameState, pid, count);
    }

    // Stats: accumulate robber-blocked production (per player, per resource).
    // Not subject to bank suppression — these cards never reached the bank.
    for (const [pid, bag] of Object.entries(blockedRaw)) {
        const dest = gameState.stats?.blocked?.[pid];
        if (!dest) continue;
        for (const [res, n] of Object.entries(bag)) dest[res] += n;
    }
    // Stats: gold picks blocked by the robber — a 6th counter alongside the
    // five resource buckets. Initialized lazily so existing saves don't break.
    if (gameState.stats) {
        if (!gameState.stats.blockedGold) gameState.stats.blockedGold = {};
        for (const [pid, n] of Object.entries(blockedGoldRaw)) {
            gameState.stats.blockedGold[pid] = (gameState.stats.blockedGold[pid] || 0) + n;
        }
    }

    const suppressed = new Set();
    for (const [res, d] of Object.entries(demand)) {
        if (d <= gameState.bank[res]) continue;
        const recipients = Object.entries(gainsByPid).filter(([, bag]) => bag[res] > 0);
        if (recipients.length > 1) {
            suppressed.add(res);
        } else {
            const [pid, bag] = recipients[0];
            bag[res] = gameState.bank[res];
            let remaining = bag[res];
            for (const distribution of rawDistributions) {
                if (distribution.playerId !== pid || distribution.resource !== res) continue;
                distribution.count = Math.min(distribution.count, remaining);
                remaining -= distribution.count;
            }
        }
    }

    const gainedByPid = {};
    for (const [pid, bag] of Object.entries(gainsByPid)) {
        const player = gameState.players.find(p => p.id === pid);
        const gained = [];
        for (const [res, n] of Object.entries(bag)) {
            if (suppressed.has(res) || n <= 0) continue;
            player.resources[res] += n;
            gameState.bank[res] -= n;
            gained.push([res, n]);
            // Stats: total production over the game per player per resource.
            if (gameState.stats?.production?.[pid]) {
                gameState.stats.production[pid][res] += n;
            }
        }
        if (gained.length) gainedByPid[pid] = gained;
    }

    const blockedByPid = {};
    for (const [pid, bag] of Object.entries(blockedRaw)) {
        blockedByPid[pid] = Object.entries(bag);
    }

    const distributions = rawDistributions.filter(d => d.count > 0 && !suppressed.has(d.resource));
    return {
        gainedByPid, suppressed: [...suppressed],
        blockedByPid, blockedGoldByPid: blockedGoldRaw,
        distributions, goldByPid,
    };
}

export function handleRollDice(gameState, current, { rng }) {
    let d1, d2, total;
    if (gameState.diceBalance) {
        ({ d1, d2, total } = rollBalanced(gameState.diceBalance, rng));
    } else {
        d1 = Math.floor(rng() * 6) + 1;
        d2 = Math.floor(rng() * 6) + 1;
        total = d1 + d2;
    }
    // `seq` monotonically increments per roll so the client can detect a new
    // roll even when d1/d2 land on the same faces as last time → tumble animation.
    const seq = (gameState.diceRoll?.seq ?? 0) + 1;
    gameState.diceRoll = { d1, d2, total, seq };
    gameState.turnFlags.hasRolled = true;
    // Stats: append to roll history for end-of-game distribution.
    if (gameState.stats) gameState.stats.diceRolls.push({ d1, d2, total });

    const messages = [catanEntry('rolled', { name: current.name, d1, d2 }, `{{dice}} ${current.name} 掷出 ${total} (${d1}+${d2})`)];

    if (total === 7) {
        const limit = gameState.settings?.discardLimit ?? 7;
        const pending = {};
        for (const p of gameState.players) {
            const hand = totalCards(p.resources);
            if (hand > limit) pending[p.id] = Math.floor(hand / 2);
        }
        if (Object.keys(pending).length > 0) {
            gameState.pendingDiscards = pending;
            gameState.phase = PHASES.WAIT_DISCARD;
            messages.push(catanEntry('robberDiscard', { limit }, `{{robber}} 强盗! 手牌过 ${limit} 的玩家必须弃 ⌊一半⌋`));
        } else {
            messages.push(catanEntry('robber', {}, '{{robber}} 强盗!'));
            messages.push(...enterMoveRobber(gameState, current));
        }
        return { success: true, chatMessages: messages };
    }

    const { gainedByPid, suppressed, blockedByPid, blockedGoldByPid, distributions, goldByPid } = produceResources(gameState, total);
    // Per-hex production descriptors for the client's flying-card animation.
    // Public information (card counts change anyway); not redacted.
    gameState.lastProduction = { seq, distributions };
    for (const p of gameState.players) {
        const g = gainedByPid[p.id];
        if (!g) continue;
        const parts = g.map(([res, n]) => `{{${res.toLowerCase()}}}×${n}`);
        messages.push(catanEntry('produced', { name: p.name, gained: Object.fromEntries(g) }, `${p.name} 获得 ${parts.join(' ')}`));
    }
    // Announce production that the robber blocked — players whose buildings
    // would have produced this roll but the robber is parked on the hex.
    for (const p of gameState.players) {
        const blocked = blockedByPid[p.id];
        const goldBlocked = blockedGoldByPid?.[p.id] || 0;
        if ((!blocked || blocked.length === 0) && goldBlocked === 0) continue;
        const parts = (blocked || []).map(([res, n]) => `{{${res.toLowerCase()}}}×${n}`);
        if (goldBlocked > 0) parts.push(`金矿×${goldBlocked}`);
        messages.push(catanEntry('blocked', { name: p.name, lost: Object.fromEntries(blocked || []), gold: goldBlocked }, `{{robber}} ${p.name} 被强盗挡住 ${parts.join(' ')}`));
    }
    if (suppressed.length > 0) {
        const sup = suppressed.map(r => `{{${r.toLowerCase()}}}`).join(' ');
        messages.push(catanEntry('bankShort', { resources: suppressed }, `银行 ${sup} 不足 — 本轮跳过该资源`));
    }
    // Fog Island: announce any gold picks owed this roll.
    if (goldByPid) {
        for (const [pid, count] of Object.entries(goldByPid)) {
            const p = gameState.players.find(pp => pp.id === pid);
            if (!p || count <= 0) continue;
            messages.push(catanEntry('goldProduced', { name: p.name, count }, `{{robber}} ${p.name} 金矿产出 — 任选 ${count} 种资源`));
        }
    }
    gameState.phase = PHASES.MAIN_PHASE;
    return { success: true, chatMessages: messages };
}

export function handleDiscardCards(gameState, player, payload) {
    const required = gameState.pendingDiscards?.[player.id];
    if (typeof required !== 'number') return { error: ERRORS.INVALID_DISCARD };

    const discards = payload?.discards;
    if (!discards || typeof discards !== 'object' || Array.isArray(discards)) return { error: ERRORS.INVALID_DISCARD };

    let total = 0;
    for (const [res, n] of Object.entries(discards)) {
        if (!isResource(res) || !Number.isSafeInteger(n) || n < 0) {
            return { error: ERRORS.INVALID_DISCARD };
        }
        if ((player.resources[res] || 0) < n) return { error: ERRORS.INSUFFICIENT_RESOURCES };
        total += n;
    }
    if (total !== required) return { error: ERRORS.INVALID_DISCARD };

    for (const [res, n] of Object.entries(discards)) {
        player.resources[res] -= n;
        gameState.bank[res] += n;
    }
    const e = econOf(gameState, player.id);
    if (e) e.discarded += required;
    delete gameState.pendingDiscards[player.id];

    const shown = Object.fromEntries(Object.entries(discards).filter(([, n]) => n > 0));
    const messages = [catanEntry('discarded', { name: player.name, count: required, cards: shown }, `{{robber}} ${player.name} 弃了 ${required} 张：${bagToTokens(shown)}`)];
    if (Object.keys(gameState.pendingDiscards).length === 0) {
        delete gameState.pendingDiscards;
        const current = gameState.players[gameState.currentPlayerIndex];
        messages.push(...enterMoveRobber(gameState, current));
    }
    return { success: true, chatMessages: messages };
}

/** Opponents who have ≥1 card AND a building at any vertex of `hex`. */
function stealCandidates(gameState, currentPid, hex) {
    const buildings = [...gameState.settlements, ...gameState.cities];
    const out = new Map();
    for (let v = 0; v < 6; v++) {
        const vk = vertexKey(hex.q, hex.r, v);
        for (const b of buildings) {
            if (vertexKey(b.q, b.r, b.vertex) !== vk) continue;
            const player = gameState.players.find(p => p.color === b.color);
            if (!player || player.id === currentPid) continue;
            if (totalCards(player.resources) === 0) continue;
            if (!out.has(player.id)) out.set(player.id, player);
        }
    }
    return [...out.values()];
}

/** Transfer one uniformly-random card from victim → thief. Mutates resources. */
function stealOneCard(thief, victim, rng) {
    const cards = [];
    for (const [res, n] of Object.entries(victim.resources)) {
        for (let i = 0; i < n; i++) cards.push(res);
    }
    const stolen = cards[Math.floor(rng() * cards.length)];
    victim.resources[stolen] -= 1;
    thief.resources[stolen] += 1;
    return stolen;
}

/** Stats: record a 1-card steal (thief took, victim lost). */
function recordSteal(gameState, thiefId, victimId) {
    const t = econOf(gameState, thiefId);
    if (t) t.robberTook += 1;
    const v = econOf(gameState, victimId);
    if (v) v.robberLost += 1;
}

/**
 * Private reveal of a steal — only the thief and the victim learn which card
 * moved. The public chat line stays vague ("偷取 1 张资源"). Returned as
 * `privateMessages` so the server delivers each line to just its `playerIds`.
 */
function stealPrivateMessages(thief, victim, res) {
    const tok = `{{${res.toLowerCase()}}}×1`;
    return [
        { playerIds: [thief.id], ...catanEntry('youStole', { victim: victim.name, resource: res }, `{{robber}} 你偷到了 ${victim.name} 的 ${tok}`) },
        { playerIds: [victim.id], ...catanEntry('stolenFromYou', { name: thief.name, resource: res }, `{{robber}} ${thief.name} 偷走了你的 ${tok}`) },
    ];
}

export function handleMoveRobber(gameState, current, payload, { rng }) {
    if (gameState.pendingSteal) return { error: ERRORS.WRONG_PHASE };

    const { q, r } = payload || {};
    if (typeof q !== 'number' || typeof r !== 'number') {
        return { error: ERRORS.INVALID_ROBBER_HEX };
    }
    const targetHex = gameState.map.find(h => h.q === q && h.r === r);
    if (!targetHex) return { error: ERRORS.INVALID_ROBBER_HEX };
    if (gameState.robberHex.q === q && gameState.robberHex.r === r) {
        return { error: ERRORS.INVALID_ROBBER_HEX };
    }
    // Fog Island: unrevealed fog tiles are sealed off — robber can't land
    // there. Frontend drag layer also gates this via isLegalRobberTarget,
    // but the engine enforces as source of truth.
    if (targetHex.terrain === TERRAINS.FOG) {
        return { error: ERRORS.INVALID_ROBBER_HEX };
    }
    // Strict friendly robber: can't park on a hex touching a protected opponent.
    if (!isFriendlyRobberLegal(gameState, current.id, q, r)) {
        return { error: ERRORS.FRIENDLY_ROBBER_PROTECTED };
    }

    gameState.robberHex = { q, r };
    const candidates = stealCandidates(gameState, current.id, { q, r });
    const messages = [catanEntry('robberMoved', { name: current.name, terrain: targetHex.terrain }, `{{robber}} ${current.name} 把强盗移到 ${TERRAIN_LABEL[targetHex.terrain] || ''}`)];

    if (candidates.length === 0) {
        popPhaseOrMain(gameState);
        return { success: true, chatMessages: messages };
    }
    if (candidates.length === 1) {
        const stolen = stealOneCard(current, candidates[0], rng);
        recordSteal(gameState, current.id, candidates[0].id);
        popPhaseOrMain(gameState);
        messages.push(catanEntry('stole', { name: current.name, victim: candidates[0].name }, `{{robber}} ${current.name} 从 ${candidates[0].name} 偷取 1 张资源`));
        return {
            success: true,
            chatMessages: messages,
            privateMessages: stealPrivateMessages(current, candidates[0], stolen),
        };
    }
    gameState.pendingSteal = { candidates: candidates.map(c => c.id) };
    return { success: true, chatMessages: messages };
}

export function handleStealFrom(gameState, current, payload, { rng }) {
    if (!gameState.pendingSteal) return { error: ERRORS.WRONG_PHASE };
    const { targetId } = payload || {};
    if (!gameState.pendingSteal.candidates.includes(targetId)) {
        return { error: ERRORS.INVALID_STEAL_TARGET };
    }
    const victim = gameState.players.find(p => p.id === targetId);
    if (!victim || totalCards(victim.resources) === 0) {
        return { error: ERRORS.INVALID_STEAL_TARGET };
    }
    const stolen = stealOneCard(current, victim, rng);
    recordSteal(gameState, current.id, victim.id);
    delete gameState.pendingSteal;
    popPhaseOrMain(gameState);
    return {
        success: true,
        chatMessages: [catanEntry('stole', { name: current.name, victim: victim.name }, `{{robber}} ${current.name} 从 ${victim.name} 偷取 1 张资源`)],
        privateMessages: stealPrivateMessages(current, victim, stolen),
    };
}

/**
 * Transition into MOVE_ROBBER for `current`. Returns chat messages.
 *
 * Strict friendly robber edge case: if there is no legal hex anywhere to move
 * the robber to (every non-current hex touches a protected opponent), the
 * robber stays put and the turn proceeds — popPhaseOrMain unwinds to the source
 * phase (knight → TURN_START/MAIN_PHASE; roll-of-7 → MAIN_PHASE). This is
 * practically unreachable on a full board but is handled so the turn can never
 * deadlock waiting for a move that has no legal target.
 */
export function enterMoveRobber(gameState, current) {
    if (hasLegalRobberTarget(gameState, current.id)) {
        gameState.phase = PHASES.MOVE_ROBBER;
        return [catanEntry('robberMoveStarted', { name: current.name }, `{{robber}} ${current.name} 移动强盗`)];
    }
    popPhaseOrMain(gameState);
    return [catanEntry('robberStuck', {}, '{{robber}} 没有合法的强盗落点，强盗留在原地')];
}

export function handleEndTurn(gameState) {
    if (!gameState.turnFlags?.hasRolled) return { error: ERRORS.WRONG_PHASE };
    // Block end-of-turn while any gold picks remain unresolved.
    if (hasPendingGold(gameState)) return { error: ERRORS.GOLD_PICK_PENDING };

    const current = gameState.players[gameState.currentPlayerIndex];
    // Cards bought this turn become playable on the player's next turn.
    if (current) {
        for (const c of current.devCards) c.boughtThisTurn = false;
    }

    const N = gameState.players.length;
    gameState.currentPlayerIndex = (gameState.currentPlayerIndex + 1) % N;
    gameState.turnFlags = { hasRolled: false, devCardPlayed: false };
    // diceRoll intentionally preserved — keep previous roll visible until next ROLL_DICE
    gameState.phase = PHASES.TURN_START;
    delete gameState.pendingSteal;
    delete gameState.pendingDiscards;
    delete gameState.pendingTrade;
    const next = gameState.players[gameState.currentPlayerIndex];
    const messages = [catanEntry('turnStarted', { name: next.name }, `{{dice}} ${next.name} 的回合`)];
    return {
        success: true,
        chatMessages: messages,
    };
}
