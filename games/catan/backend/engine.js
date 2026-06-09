import {
    PHASES, PHASE_ACTIONS, ACTIONS, ERRORS,
    RESOURCES, DEV_CARDS, PLAYER_COLOR_ORDER, TERRAINS,
    BUILD_COSTS, getVpToWin,
} from '../shared/constants.js';
import { generateBoard } from './mapGenerator.js';
import {
    canPlaceSettlement, canPlaceSetupRoad, canPlaceRoad, canPlaceCity,
} from '../shared/placementRules.js';
import {
    hexesAtVertex, vertexKey, verticesOfEdge, allLandVertices, allLandEdges,
} from '../shared/hexGeometry.js';
import { updateLongestRoad } from './longestRoad.js';
import { updateLargestArmy } from './largestArmy.js';

// ─── Turn-timer constants ─────────────────────────────────────────────────
// Out-of-turn / trivial actions get fixed short timers; the active player's
// substantive decisions use the configured `settings.turnLimitSec`.
const ROLL_TIMER_SEC = 15;        // TURN_START — one click
const INTERRUPT_TIMER_SEC = 30;   // WAIT_DISCARD & gold-pick — out-of-turn, may hit others
import { defaultVariants } from '../shared/variants.js';
import { isFriendlyRobberLegal, hasLegalRobberTarget, isLegalRobberTarget } from '../shared/robberRules.js';
import { createDiceBalance, rollBalanced } from '../shared/balancedDice.js';
import { bucketize } from '../shared/bankVisibility.js';

// Map an exact bank/dev-deck count to its broadcast representation under the
// chosen hide mode. Used by getStateForPlayer; see that comment for shapes.
function redactBankCount(n, mode) {
    if (mode === 'range') {
        const b = bucketize(n);
        return { available: b.available, bucket: b.idx, label: b.label };
    }
    // 'full' (or any other non-'off' truthy value): null = some/hidden, 0 = empty
    return n > 0 ? null : 0;
}

// ─── Initial-state helpers ───────────────────────────────────────────────

function emptyResourceBag() {
    return {
        [RESOURCES.WOOD]: 0,
        [RESOURCES.BRICK]: 0,
        [RESOURCES.SHEEP]: 0,
        [RESOURCES.WHEAT]: 0,
        [RESOURCES.ORE]: 0,
    };
}

function emptyEcon() {
    return {
        setupGained: 0,   // 开局第 2 轮发牌（张数）
        yopGained: 0,     // 丰收卡获得
        monoGained: 0,    // 自己垄断掠取
        monoLost: 0,      // 被他人垄断夺走
        robberTook: 0,    // 偷取他人（张数）
        robberLost: 0,    // 被偷（张数）
        tradeInCards: 0,  // 交易换入的牌（张数）
        discarded: 0,     // 七点弃牌（张数）
        build: { road: 0, settlement: 0, city: 0, devCard: 0 },  // 建造/买卡支出
        tradeCount: { player: 0, bank: 0 },                      // 交易次数
    };
}

/** Safe per-player econ accessor — null if stats absent (e.g. preview state). */
function econOf(gameState, pid) {
    return gameState.stats?.econ?.[pid] || null;
}

function initialBank() {
    return {
        [RESOURCES.WOOD]: 19,
        [RESOURCES.BRICK]: 19,
        [RESOURCES.SHEEP]: 19,
        [RESOURCES.WHEAT]: 19,
        [RESOURCES.ORE]: 19,
    };
}

function shuffle(arr, rng = Math.random) {
    const a = arr.slice();
    for (let i = a.length - 1; i > 0; i--) {
        const j = Math.floor(rng() * (i + 1));
        [a[i], a[j]] = [a[j], a[i]];
    }
    return a;
}

function initialDevDeck(rng = Math.random) {
    const deck = [
        ...Array(14).fill(DEV_CARDS.KNIGHT),
        ...Array(5).fill(DEV_CARDS.VP),
        ...Array(2).fill(DEV_CARDS.ROAD_BUILDING),
        ...Array(2).fill(DEV_CARDS.YEAR_OF_PLENTY),
        ...Array(2).fill(DEV_CARDS.MONOPOLY),
    ];
    return shuffle(deck, rng);
}

// ─── Setup-phase handlers ────────────────────────────────────────────────

const TERRAIN_TO_RESOURCE = {
    [TERRAINS.FOREST]: RESOURCES.WOOD,
    [TERRAINS.HILLS]: RESOURCES.BRICK,
    [TERRAINS.PASTURE]: RESOURCES.SHEEP,
    [TERRAINS.FIELDS]: RESOURCES.WHEAT,
    [TERRAINS.MOUNTAINS]: RESOURCES.ORE,
};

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

function settlementMessage(playerName, resourcesGained) {
    if (!resourcesGained || resourcesGained.length === 0) {
        return `{{settlement}} ${playerName} 放置了村庄`;
    }
    const parts = resourcesGained.map(([res, n]) => `{{${res.toLowerCase()}}}×${n}`);
    return `{{settlement}} ${playerName} 放置了村庄，获得 ${parts.join(' ')}`;
}

function handlePlaceSettlement(gameState, current, payload) {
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
        chatMessages: [settlementMessage(current.name, resourcesGained)],
    };
}

function advanceSetupTurn(gameState) {
    const N = gameState.players.length;
    const start = gameState.startPlayerIndex;
    const cur = gameState.currentPlayerIndex;

    if (gameState.phase === PHASES.SETUP_ROUND_1) {
        const lastInRound1 = (start - 1 + N) % N;
        if (cur === lastInRound1) {
            // Switch to round 2; same player goes again (snake order).
            gameState.phase = PHASES.SETUP_ROUND_2;
            return [];
        }
        gameState.currentPlayerIndex = (cur + 1) % N;
        return [];
    }

    // SETUP_ROUND_2
    if (cur === start) {
        // End of setup. The random starter rolls first.
        gameState.phase = PHASES.TURN_START;
        gameState.currentPlayerIndex = start;
        const starterName = gameState.players[start].name;
        return [`{{dice}} 开局摆放完成，${starterName} 先掷骰`];
    }
    gameState.currentPlayerIndex = (cur - 1 + N) % N;
    return [];
}

function handlePlaceRoad(gameState, current, payload) {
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

    const messages = [`{{road}} ${current.name} 放置了道路`];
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

// ─── Turn-loop handlers (Phase 4) ────────────────────────────────────────

const TERRAIN_LABEL = {
    [TERRAINS.FOREST]: '森林',
    [TERRAINS.HILLS]: '丘陵',
    [TERRAINS.PASTURE]: '牧场',
    [TERRAINS.FIELDS]: '农田',
    [TERRAINS.MOUNTAINS]: '山脉',
    [TERRAINS.DESERT]: '沙漠',
    [TERRAINS.GOLD]: '金矿',
    [TERRAINS.FOG]: '迷雾',
};

// ─── Fog Island helpers ──────────────────────────────────────────────────

/**
 * Increment a pending gold-pick counter for `pid`. Created lazily on first
 * use — keeps the field absent on Classic maps (so older test fixtures and
 * preview states never see it).
 */
function queueGoldPick(gameState, pid, count = 1) {
    if (!gameState.pendingGoldChoices) gameState.pendingGoldChoices = {};
    gameState.pendingGoldChoices[pid] = (gameState.pendingGoldChoices[pid] || 0) + count;
}

/** True iff any player has an outstanding gold pick. */
function hasPendingGold(gameState) {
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
function revealFogAroundRoad(gameState, road, owner) {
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
                messages.push(`{{robber}} ${owner.name} 揭开 ${label} — 任选 1 种资源`);
            } else if (revealedTerrain === TERRAINS.DESERT) {
                messages.push(`{{robber}} ${owner.name} 揭开 ${label}`);
            } else {
                const res = TERRAIN_TO_RESOURCE[revealedTerrain];
                if (res && gameState.bank[res] > 0) {
                    gameState.bank[res] -= 1;
                    owner.resources[res] = (owner.resources[res] || 0) + 1;
                    if (gameState.stats?.production?.[owner.id]) {
                        gameState.stats.production[owner.id][res] += 1;
                    }
                    messages.push(`{{robber}} ${owner.name} 揭开 ${label}，获得 {{${res.toLowerCase()}}}×1`);
                } else {
                    messages.push(`{{robber}} ${owner.name} 揭开 ${label} — 银行无 {{${(res || '').toLowerCase()}}}`);
                }
            }
        }
    }
    return messages;
}

function totalCards(resources) {
    return Object.values(resources).reduce((a, b) => a + b, 0);
}

/**
 * For each non-robber land hex matching `total`, accumulate per-player gains
 * (settlement = 1, city = 2). If total demand for a resource exceeds the bank
 * stock, that resource is fully suppressed this roll (5th-ed official).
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
        if (d > gameState.bank[res]) suppressed.add(res);
    }

    const gainedByPid = {};
    for (const [pid, bag] of Object.entries(gainsByPid)) {
        const player = gameState.players.find(p => p.id === pid);
        const gained = [];
        for (const [res, n] of Object.entries(bag)) {
            if (suppressed.has(res)) continue;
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

    const distributions = rawDistributions.filter(d => !suppressed.has(d.resource));
    return {
        gainedByPid, suppressed: [...suppressed],
        blockedByPid, blockedGoldByPid: blockedGoldRaw,
        distributions, goldByPid,
    };
}

function handleRollDice(gameState, current, { rng }) {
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

    const messages = [`{{dice}} ${current.name} 掷出 ${total} (${d1}+${d2})`];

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
            messages.push(`{{robber}} 强盗! 手牌过 ${limit} 的玩家必须弃 ⌊一半⌋`);
        } else {
            messages.push('{{robber}} 强盗!');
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
        messages.push(`${p.name} 获得 ${parts.join(' ')}`);
    }
    // Announce production that the robber blocked — players whose buildings
    // would have produced this roll but the robber is parked on the hex.
    for (const p of gameState.players) {
        const blocked = blockedByPid[p.id];
        const goldBlocked = blockedGoldByPid?.[p.id] || 0;
        if ((!blocked || blocked.length === 0) && goldBlocked === 0) continue;
        const parts = (blocked || []).map(([res, n]) => `{{${res.toLowerCase()}}}×${n}`);
        if (goldBlocked > 0) parts.push(`金矿×${goldBlocked}`);
        messages.push(`{{robber}} ${p.name} 被强盗挡住 ${parts.join(' ')}`);
    }
    if (suppressed.length > 0) {
        const sup = suppressed.map(r => `{{${r.toLowerCase()}}}`).join(' ');
        messages.push(`银行 ${sup} 不足 — 本轮跳过该资源`);
    }
    // Fog Island: announce any gold picks owed this roll.
    if (goldByPid) {
        for (const [pid, count] of Object.entries(goldByPid)) {
            const p = gameState.players.find(pp => pp.id === pid);
            if (!p || count <= 0) continue;
            messages.push(`{{robber}} ${p.name} 金矿产出 — 任选 ${count} 种资源`);
        }
    }
    gameState.phase = PHASES.MAIN_PHASE;
    return { success: true, chatMessages: messages };
}

function handleDiscardCards(gameState, player, payload) {
    const required = gameState.pendingDiscards?.[player.id];
    if (typeof required !== 'number') return { error: ERRORS.INVALID_DISCARD };

    const discards = payload?.discards;
    if (!discards || typeof discards !== 'object') return { error: ERRORS.INVALID_DISCARD };

    let total = 0;
    for (const [res, n] of Object.entries(discards)) {
        if (!RESOURCES[res] || typeof n !== 'number' || n < 0 || !Number.isInteger(n)) {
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
    const messages = [`{{robber}} ${player.name} 弃了 ${required} 张：${bagToTokens(shown)}`];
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
        { playerIds: [thief.id], text: `{{robber}} 你偷到了 ${victim.name} 的 ${tok}` },
        { playerIds: [victim.id], text: `{{robber}} ${thief.name} 偷走了你的 ${tok}` },
    ];
}

function handleMoveRobber(gameState, current, payload, { rng }) {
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
    const messages = [`{{robber}} ${current.name} 把强盗移到 ${TERRAIN_LABEL[targetHex.terrain] || ''}`];

    if (candidates.length === 0) {
        popPhaseOrMain(gameState);
        return { success: true, chatMessages: messages };
    }
    if (candidates.length === 1) {
        const stolen = stealOneCard(current, candidates[0], rng);
        recordSteal(gameState, current.id, candidates[0].id);
        popPhaseOrMain(gameState);
        messages.push(`{{robber}} ${current.name} 从 ${candidates[0].name} 偷取 1 张资源`);
        return {
            success: true,
            chatMessages: messages,
            privateMessages: stealPrivateMessages(current, candidates[0], stolen),
        };
    }
    gameState.pendingSteal = { candidates: candidates.map(c => c.id) };
    return { success: true, chatMessages: messages };
}

function handleStealFrom(gameState, current, payload, { rng }) {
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
        chatMessages: [`{{robber}} ${current.name} 从 ${victim.name} 偷取 1 张资源`],
        privateMessages: stealPrivateMessages(current, victim, stolen),
    };
}

// ─── Build handlers (Phase 5) ────────────────────────────────────────────

/** True if `player.resources` covers every (res, n) in `cost`. */
function canAfford(player, cost) {
    for (const [res, n] of Object.entries(cost)) {
        if ((player.resources[res] || 0) < n) return false;
    }
    return true;
}

/** Move resources from player → bank. Caller has already checked canAfford. */
function payCost(gameState, player, cost) {
    for (const [res, n] of Object.entries(cost)) {
        player.resources[res] -= n;
        gameState.bank[res] += n;
    }
}

/**
 * Hidden VP dev cards count toward victory but are kept off `player.score`
 * so that score stays a public field (Phase 9 will redact devCards directly).
 */
function effectiveScore(player) {
    const vpCards = (player.devCards || []).filter(c => c.type === DEV_CARDS.VP).length;
    return player.score + vpCards;
}

/**
 * End-of-game statistics: dice histogram, total production, and a
 * per-player VP source breakdown. Computed once on victory and stored
 * at gameState.endGameStats so the frontend can render an overlay
 * without rebuilding the data each render.
 */
function computeFinalStats(gameState) {
    const diceCounts = {};
    for (let n = 2; n <= 12; n++) diceCounts[n] = 0;
    for (const r of gameState.stats?.diceRolls || []) {
        diceCounts[r.total] = (diceCounts[r.total] || 0) + 1;
    }

    const production = {};
    for (const p of gameState.players) {
        production[p.id] = { ...(gameState.stats?.production?.[p.id] || emptyResourceBag()) };
    }

    const vpBreakdown = {};
    for (const p of gameState.players) {
        const settlements = gameState.settlements.filter(s => s.color === p.color).length;
        const cities = gameState.cities.filter(c => c.color === p.color).length;
        const longestRoad = gameState.longestRoad?.holderId === p.id ? 2 : 0;
        const largestArmy = gameState.largestArmy?.holderId === p.id ? 2 : 0;
        const devCardVp = (p.devCards || []).filter(c => c.type === DEV_CARDS.VP).length;
        vpBreakdown[p.id] = {
            settlements,                       // count × 1 VP each
            cities: cities * 2,          // count × 2 VP each
            longestRoad,                       // 0 or 2
            largestArmy,                       // 0 or 2
            devCardVp,                         // hidden VP cards (revealed at end)
            total: settlements + cities * 2 + longestRoad + largestArmy + devCardVp,
        };
    }

    const econ = gameState.stats?.econ || {};
    const blocked = gameState.stats?.blocked || {};
    const income = {};
    const expense = {};
    const trade = {};
    const robber = {};
    const dev = {};
    const countType = (arr, t) => arr.filter(c => (c?.type || c) === t).length;

    for (const p of gameState.players) {
        const e = econ[p.id] || emptyEcon();
        const dice = Object.values(production[p.id] || emptyResourceBag())
            .reduce((a, b) => a + b, 0);

        const inc = {
            dice, setup: e.setupGained, yop: e.yopGained,
            mono: e.monoGained, steal: e.robberTook, trade: e.tradeInCards,
        };
        inc.total = inc.dice + inc.setup + inc.yop + inc.mono + inc.steal + inc.trade;
        income[p.id] = inc;

        const exp = {
            road: e.build.road, settlement: e.build.settlement,
            city: e.build.city, devCard: e.build.devCard,
            discard: e.discarded, mono: e.monoLost, stolen: e.robberLost,
        };
        exp.total = exp.road + exp.settlement + exp.city + exp.devCard
            + exp.discard + exp.mono + exp.stolen;
        expense[p.id] = exp;

        trade[p.id] = { player: e.tradeCount.player, bank: e.tradeCount.bank };

        const blk = blocked[p.id] || emptyResourceBag();
        const blkGold = gameState.stats?.blockedGold?.[p.id] || 0;
        robber[p.id] = {
            blocked: { ...blk },
            blockedGold: blkGold,
            // Total counts both standard-resource cards and gold-pick opportunities
            // (one blocked gold = one lost pick, i.e. one card missed).
            blockedTotal: Object.values(blk).reduce((a, b) => a + b, 0) + blkGold,
            knights: p.knightsPlayed || 0,
            took: e.robberTook,
            lost: e.robberLost,
        };

        const played = p.playedDevCards || [];
        const hand = p.devCards || [];
        dev[p.id] = {
            bought: played.length + hand.length,
            knight: countType(played, DEV_CARDS.KNIGHT),
            road: countType(played, DEV_CARDS.ROAD_BUILDING),
            yop: countType(played, DEV_CARDS.YEAR_OF_PLENTY),
            mono: countType(played, DEV_CARDS.MONOPOLY),
            vp: countType(hand, DEV_CARDS.VP),
        };
    }

    return { diceCounts, production, vpBreakdown, income, expense, trade, robber, dev };
}

/**
 * Mutate gameState into END_GAME if `player` has reached the VP target.
 * Per Phase 4/5 decision, only the current player can trigger victory on their
 * own turn — opponents' score changes (e.g. longest-road transfer) don't end
 * the game until that player builds again on their own turn.
 * Returns the closing chat message, or null if no victory.
 */
function checkVictory(gameState, player) {
    // goalVp variant: a fixed host-set target overrides the player-count default;
    // null (auto) falls back to getVpToWin.
    const target = gameState.settings?.goalVp ?? getVpToWin(gameState.players.length);
    if (effectiveScore(player) < target) return null;
    gameState.phase = PHASES.END_GAME;
    gameState.winnerId = player.id;
    gameState.endGameStats = computeFinalStats(gameState);
    return `{{vp}} ${player.name} 达到 ${target} 分，赢得游戏!`;
}

/**
 * After MOVE_ROBBER / STEAL_FROM resolves, return to the source phase:
 *   • Knight pushes the source phase (TURN_START or MAIN_PHASE) onto phaseStack.
 *   • Roll-of-7 pushes nothing → falls back to MAIN_PHASE.
 */
function popPhaseOrMain(gameState) {
    if (gameState.phaseStack && gameState.phaseStack.length > 0) {
        gameState.phase = gameState.phaseStack.pop();
    } else {
        gameState.phase = PHASES.MAIN_PHASE;
    }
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
function enterMoveRobber(gameState, current) {
    if (hasLegalRobberTarget(gameState, current.id)) {
        gameState.phase = PHASES.MOVE_ROBBER;
        return [`{{robber}} ${current.name} 移动强盗`];
    }
    popPhaseOrMain(gameState);
    return ['{{robber}} 没有合法的强盗落点，强盗留在原地'];
}

function handleBuildRoad(gameState, current, payload) {
    const { q, r, edge } = payload || {};
    if (typeof q !== 'number' || typeof r !== 'number' || typeof edge !== 'number') {
        return { error: ERRORS.INVALID_ROAD_SPOT };
    }
    if (current.piecesLeft.ROAD <= 0) return { error: ERRORS.OUT_OF_PIECES };
    const isFree = gameState.phase === PHASES.ROAD_BUILDING;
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

    const messages = [`{{road}} ${current.name} ${isFree ? '免费放置' : '建造'}了道路`];
    // Fog Island: reveal any fog tiles the road's endpoints touch.
    messages.push(...revealFogAroundRoad(gameState, road, current));
    messages.push(...updateLongestRoad(gameState));
    const winMsg = checkVictory(gameState, current);
    if (winMsg) messages.push(winMsg);

    if (isFree) {
        gameState.pendingRoadBuilding.roadsLeft -= 1;
        if (gameState.pendingRoadBuilding.roadsLeft <= 0 || current.piecesLeft.ROAD <= 0) {
            delete gameState.pendingRoadBuilding;
            // popPhaseOrMain is safe — phaseStack was pushed on card play.
            popPhaseOrMain(gameState);
        }
    }
    return { success: true, chatMessages: messages };
}

function handleBuildSettlement(gameState, current, payload) {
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

    const messages = [`{{settlement}} ${current.name} 建造了村庄`];
    // New settlement may cut an opponent's road chain → recompute holder.
    messages.push(...updateLongestRoad(gameState));
    const winMsg = checkVictory(gameState, current);
    if (winMsg) messages.push(winMsg);
    return { success: true, chatMessages: messages };
}

function handleBuildCity(gameState, current, payload) {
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

    const messages = [`{{city}} ${current.name} 升级到城市`];
    const winMsg = checkVictory(gameState, current);
    if (winMsg) messages.push(winMsg);
    return { success: true, chatMessages: messages };
}

// ─── Dev card handlers (Phase 7) ─────────────────────────────────────────

const DEV_CARD_LABEL = {
    [DEV_CARDS.KNIGHT]: '骑士',
    [DEV_CARDS.ROAD_BUILDING]: '修路',
    [DEV_CARDS.YEAR_OF_PLENTY]: '丰收',
    [DEV_CARDS.MONOPOLY]: '垄断',
    [DEV_CARDS.VP]: '胜利点',
};

function handleBuyDevCard(gameState, current) {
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

    const messages = [`{{dice}} ${current.name} 买了一张发展卡`];
    // VP cards count toward victory immediately on purchase — check.
    if (type === DEV_CARDS.VP) {
        const winMsg = checkVictory(gameState, current);
        if (winMsg) messages.push(winMsg);
    }
    return { success: true, chatMessages: messages };
}

/**
 * Find the first card of `type` in player's devCards that is NOT boughtThisTurn.
 * Returns its index or -1.
 */
function findPlayableCard(player, type) {
    return player.devCards.findIndex(c => c.type === type && !c.boughtThisTurn);
}

function handlePlayDevCard(gameState, current, payload, { rng }) {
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

    const messages = [`{{knight}} ${current.name} 出了一张骑士卡`];
    messages.push(...enterMoveRobber(gameState, current));
    messages.push(...updateLargestArmy(gameState));
    // Largest army may have just bumped the player's score → re-check victory.
    // Note: victory triggers from largest army are allowed on the player's own turn.
    const winMsg = checkVictory(gameState, current);
    if (winMsg) messages.push(winMsg);
    return { success: true, chatMessages: messages };
}

function playRoadBuilding(gameState, current) {
    // If the player has 0 roads left in stock, the card is wasted — still consumed.
    if (current.piecesLeft.ROAD <= 0) {
        return {
            success: true,
            chatMessages: [`{{road}} ${current.name} 出了修路卡，但没有道路可放`],
        };
    }
    // Leaving MAIN_PHASE invalidates any open offer — drop it (see playKnight).
    delete gameState.pendingTrade;
    gameState.phaseStack = gameState.phaseStack || [];
    gameState.phaseStack.push(gameState.phase);
    gameState.phase = PHASES.ROAD_BUILDING;
    gameState.pendingRoadBuilding = { roadsLeft: Math.min(2, current.piecesLeft.ROAD) };
    return {
        success: true,
        chatMessages: [`{{road}} ${current.name} 出了修路卡 — 免费放置 ${gameState.pendingRoadBuilding.roadsLeft} 条道路`],
    };
}

function playYearOfPlenty(gameState, current, payload) {
    const picks = payload?.resources;
    if (!Array.isArray(picks) || picks.length !== 2) {
        return { error: ERRORS.INVALID_DEV_CARD_PLAY };
    }
    for (const r of picks) {
        if (!RESOURCES[r]) return { error: ERRORS.INVALID_DEV_CARD_PLAY };
    }
    // Check bank can cover both picks combined.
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
        chatMessages: [`{{dice}} ${current.name} 出了丰收卡，获得 ${parts.join(' ')}`],
    };
}

function playMonopoly(gameState, current, payload) {
    const res = payload?.resource;
    if (!res || !RESOURCES[res]) return { error: ERRORS.INVALID_DEV_CARD_PLAY };

    let taken = 0;
    const breakdown = [];   // per-victim "name n" for the public chat line
    for (const p of gameState.players) {
        if (p.id === current.id) continue;
        const n = p.resources[res] || 0;
        if (n > 0) {
            p.resources[res] -= n;
            current.resources[res] += n;
            taken += n;
            breakdown.push(`${p.name} ${n}`);
            const ve = econOf(gameState, p.id);
            if (ve) ve.monoLost += n;
        }
    }
    const me = econOf(gameState, current.id);
    if (me) me.monoGained += taken;
    // Show who lost how much so the table can see the full picture, e.g.
    // "独占 {{ore}}×6（Bob 4、Carol 2）". Empty when nobody had any.
    const detail = breakdown.length ? `（${breakdown.join(', ')}）` : '';
    return {
        success: true,
        chatMessages: [`{{robber}} ${current.name} 出了垄断卡，独占 {{${res.toLowerCase()}}}×${taken}${detail}`],
    };
}

// ─── Trade handlers (Phase 8) ────────────────────────────────────────────

/**
 * Best bank-trade ratio for `player` giving `giveRes`:
 *   • 2 if the player owns a building at a 2:1 port matching `giveRes`
 *   • 3 if the player owns a building at any 3:1 generic port
 *   • 4 otherwise
 * Ports are generated by mapGenerator as { q, r, edge, ratio: '3:1'|'2:1', resource }.
 */
/**
 * Per-resource bank rate map for a player — { WOOD: 4|3|2, BRICK: ..., ... }.
 * Used by getStateForPlayer to surface rates to the viewer's HUD so the trade
 * UI can show "2:1" / "3:1" badges accurately based on owned ports.
 */
function computeBankRatesFor(state, player) {
    const rates = {};
    for (const res of Object.keys(RESOURCES)) {
        rates[res] = getBestPortRatio(state, player, res);
    }
    return rates;
}

function getBestPortRatio(state, player, giveRes) {
    let ratio = 4;
    for (const port of state.ports || []) {
        const verts = verticesOfEdge(port.q, port.r, port.edge);
        const ownsPort = verts.some(v => {
            const vk = vertexKey(v.q, v.r, v.vertex);
            for (const b of [...state.settlements, ...state.cities]) {
                if (b.color === player.color && vertexKey(b.q, b.r, b.vertex) === vk) {
                    return true;
                }
            }
            return false;
        });
        if (!ownsPort) continue;
        if (port.ratio === '3:1') {
            ratio = Math.min(ratio, 3);
        } else if (port.ratio === '2:1' && port.resource === giveRes) {
            ratio = Math.min(ratio, 2);
        }
    }
    return ratio;
}

function handleTradeWithBank(gameState, current, payload) {
    // One trade at a time: a player-trade offer must be sealed or cancelled
    // before the bank/port is available.
    if (gameState.pendingTrade) {
        return { error: ERRORS.TRADE_IN_PROGRESS };
    }
    const { give, want } = payload || {};
    if (!give || !want || !RESOURCES[give] || !RESOURCES[want]) {
        return { error: ERRORS.INVALID_BANK_TRADE };
    }
    if (give === want) return { error: ERRORS.INVALID_BANK_TRADE };

    const ratio = getBestPortRatio(gameState, current, give);
    if ((current.resources[give] || 0) < ratio) {
        return { error: ERRORS.INSUFFICIENT_RESOURCES };
    }
    if ((gameState.bank[want] || 0) < 1) {
        return { error: ERRORS.INSUFFICIENT_RESOURCES };
    }
    current.resources[give] -= ratio;
    gameState.bank[give] += ratio;
    current.resources[want] += 1;
    gameState.bank[want] -= 1;

    const e = econOf(gameState, current.id);
    if (e) { e.tradeInCards += 1; e.tradeCount.bank += 1; }

    return {
        success: true,
        chatMessages: [
            `{{dice}} ${current.name} 与银行换牌：{{${give.toLowerCase()}}}×${ratio} → {{${want.toLowerCase()}}}×1 (${ratio}:1)`,
        ],
    };
}

// Validate a resource-count bag: non-empty, all RESOURCES keys, positive ints.
function isValidResBag(bag) {
    if (!bag || typeof bag !== 'object') return false;
    const entries = Object.entries(bag);
    if (entries.length === 0) return false;
    for (const [res, n] of entries) {
        if (!RESOURCES[res]) return false;
        if (!Number.isInteger(n) || n <= 0) return false;
    }
    return true;
}
function hasAllResources(player, bag) {
    for (const [res, n] of Object.entries(bag)) {
        if ((player.resources[res] || 0) < n) return false;
    }
    return true;
}
function transferBag(from, to, bag) {
    for (const [res, n] of Object.entries(bag)) {
        from.resources[res] -= n;
        to.resources[res] = (to.resources[res] || 0) + n;
    }
}
function bagToTokens(bag) {
    return Object.entries(bag)
        .map(([res, n]) => `{{${res.toLowerCase()}}}×${n}`)
        .join(' ');
}

function handleProposeTrade(gameState, current, payload) {
    // Only one negotiation at a time — finish or cancel the open offer first.
    if (gameState.pendingTrade) {
        return { error: ERRORS.TRADE_IN_PROGRESS };
    }
    const { give, want, targetIds } = payload || {};
    if (!isValidResBag(give) || !isValidResBag(want)) {
        return { error: ERRORS.INVALID_TRADE };
    }
    // Same resource on both sides is allowed (a wash trade) as long as the
    // proposer actually holds the give cards — no overlap restriction.
    if (!hasAllResources(current, give)) {
        return { error: ERRORS.INSUFFICIENT_RESOURCES };
    }
    let validTargets = null;
    if (targetIds !== null && targetIds !== undefined) {
        if (!Array.isArray(targetIds) || targetIds.length === 0) {
            return { error: ERRORS.INVALID_TRADE };
        }
        for (const id of targetIds) {
            if (id === current.id) return { error: ERRORS.INVALID_TRADE };
            if (!gameState.players.find(p => p.id === id)) return { error: ERRORS.INVALID_TRADE };
        }
        validTargets = [...targetIds];
    }
    gameState.pendingTrade = {
        proposerId: current.id,
        give,
        want,
        targetIds: validTargets,   // null = broadcast to all opponents
        responses: {},             // pid → 'accept' | 'reject' (live, until CONFIRM_TRADE)
    };
    const targetStr = validTargets
        ? validTargets.map(id => gameState.players.find(p => p.id === id)?.name).join(',')
        : '所有玩家';
    return {
        success: true,
        chatMessages: [
            `${current.name} 提议交易 → ${targetStr}：给出 ${bagToTokens(give)}，换取 ${bagToTokens(want)}`,
        ],
    };
}

/**
 * Record a responder's accept/reject stance on the open offer. This does NOT
 * execute the swap — the proposer seals it later via CONFIRM_TRADE. Responders
 * may freely change their stance (accept↔reject) until then, mirroring live
 * face-to-face haggling. Emits no chat line (only propose/confirm/cancel are
 * logged) so toggling can't spam the log.
 */
function handleRespondTrade(gameState, responder, payload) {
    const trade = gameState.pendingTrade;
    if (!trade) return { error: ERRORS.TRADE_NOT_OPEN };

    const { response } = payload || {};
    // 'reconsider' = "我再想想": an explicit walk-back to a neutral stance that
    // stays distinct from "never responded" (an absent entry). Only 'accept'
    // makes the responder confirmable.
    if (response !== 'accept' && response !== 'reject' && response !== 'reconsider') {
        return { error: ERRORS.INVALID_TRADE };
    }
    // Responder must NOT be the proposer.
    if (responder.id === trade.proposerId) return { error: ERRORS.NOT_A_TRADE_TARGET };
    // If targeted, responder must be in target list.
    if (trade.targetIds && !trade.targetIds.includes(responder.id)) {
        return { error: ERRORS.NOT_A_TRADE_TARGET };
    }
    // Can't accept what you can't afford (keeps the proposer's accepter list honest).
    if (response === 'accept' && !hasAllResources(responder, trade.want)) {
        return { error: ERRORS.INSUFFICIENT_RESOURCES };
    }

    if (!trade.responses) trade.responses = {};
    trade.responses[responder.id] = response;
    return { success: true };
}

/**
 * Proposer seals the deal with one accepter. Re-validates both sides still hold
 * the goods at confirm time (no escrow), then swaps and closes the offer.
 */
function handleConfirmTrade(gameState, current, payload) {
    const trade = gameState.pendingTrade;
    if (!trade) return { error: ERRORS.TRADE_NOT_OPEN };
    if (trade.proposerId !== current.id) return { error: ERRORS.NOT_YOUR_TURN };

    const partnerId = payload?.partnerId;
    const partner = gameState.players.find(p => p.id === partnerId);
    if (!partner || (trade.responses?.[partnerId] !== 'accept')) {
        return { error: ERRORS.TRADE_PARTNER_NOT_READY };
    }

    // Re-validate at confirm time — either side may have spent cards since.
    if (!hasAllResources(current, trade.give)) {
        // Proposer can no longer fund the offer → the whole offer is dead.
        delete gameState.pendingTrade;
        return { error: ERRORS.INSUFFICIENT_RESOURCES };
    }
    if (!hasAllResources(partner, trade.want)) {
        // Only this partner fell short → keep the offer open for other accepters,
        // but drop this partner's stale accept (badge reverts to pending).
        delete trade.responses[partnerId];
        return { error: ERRORS.INSUFFICIENT_RESOURCES };
    }

    transferBag(current, partner, trade.give);
    transferBag(partner, current, trade.want);
    const pe = econOf(gameState, current.id);
    if (pe) { pe.tradeInCards += totalCards(trade.want); pe.tradeCount.player += 1; }
    const re = econOf(gameState, partner.id);
    if (re) { re.tradeInCards += totalCards(trade.give); re.tradeCount.player += 1; }
    delete gameState.pendingTrade;
    return {
        success: true,
        chatMessages: [
            `${current.name} ↔ ${partner.name} 交易完成 (${bagToTokens(trade.give)} ↔ ${bagToTokens(trade.want)})`,
        ],
    };
}

function handleCancelTrade(gameState, current) {
    const trade = gameState.pendingTrade;
    if (!trade) return { error: ERRORS.TRADE_NOT_OPEN };
    if (trade.proposerId !== current.id) return { error: ERRORS.NOT_YOUR_TURN };
    delete gameState.pendingTrade;
    return {
        success: true,
        chatMessages: [`${current.name} 撤回了交易提议`],
    };
}

// ─── Fog Island: gold resource picker ────────────────────────────────────

function handlePickGoldResource(gameState, player, payload) {
    const owed = gameState.pendingGoldChoices?.[player.id];
    if (!owed || owed <= 0) return { error: ERRORS.NO_PENDING_GOLD };

    const resource = payload?.resource;
    if (!resource || !RESOURCES[resource]) return { error: ERRORS.INVALID_GOLD_PICK };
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

    const messages = [`{{robber}} ${player.name} 从金矿取得 {{${resource.toLowerCase()}}}×1`];

    // If the pick happened during a setup road that revealed gold, advance
    // the setup turn once the player has finished picking.
    const isSetup = gameState.phase === PHASES.SETUP_ROUND_1
        || gameState.phase === PHASES.SETUP_ROUND_2;
    if (isSetup && !hasPendingGold(gameState) && gameState.pendingSetupRoad === null) {
        messages.push(...advanceSetupTurn(gameState));
    }

    return { success: true, chatMessages: messages };
}

/**
 * Safeguard: a gold pick the bank can never pay (ALL five resources at 0)
 * would otherwise wait forever — the picker can submit nothing and the auto-
 * resolver finds no stock. Forfeit any such outstanding picks. Runs after every
 * successful action / timeout, so it catches both the producing roll emptying
 * the bank and a pick draining the last card. No-op unless the bank is fully
 * empty (practically unreachable in a normal game). Returns chat messages.
 */
function forfeitUnfulfillableGold(gameState) {
    if (!hasPendingGold(gameState)) return [];
    const bankEmpty = Object.keys(RESOURCES).every(r => (gameState.bank[r] || 0) <= 0);
    if (!bankEmpty) return [];

    const messages = [];
    for (const pid of Object.keys(gameState.pendingGoldChoices)) {
        const p = gameState.players.find(x => x.id === pid);
        if (p) messages.push(`{{robber}} 银行已空，${p.name} 放弃剩余金矿选择`);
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

function handleEndTurn(gameState) {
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
    return {
        success: true,
        chatMessages: [`{{dice}} ${next.name} 的回合`],
    };
}

// ─── Turn timer (Phase 12) ─────────────────────────────────────────────────
// Server-authoritative per-phase time limit. The engine owns the deadline
// (durationForPhase) and the per-phase auto-resolution (processTimeout); the
// platform arms a setTimeout from gameState.turnDeadline and calls these hooks.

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
function setTurnDeadline(gameState) {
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
function resolveTimeout(gameState, rng) {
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

// ─── Engine ──────────────────────────────────────────────────────────────

class CatanEngine {
    /**
     * @param {Array<{playerId:string, name:string}>} players
     * @param {object} [roomData]                Pulls roomData.settings.catan for Phase 11.5 variants.
     * @param {object} [opts]
     * @param {() => number} [opts.rng]          Injectable RNG (defaults to Math.random) — used to pick the random starting player.
     */
    initializeGame(players, roomData = {}, { rng = Math.random } = {}) {
        const settings = { ...defaultVariants(), ...(roomData?.settings?.catan ?? {}) };
        const { redTokensNotAdjacent, map: mapVariant } = settings;

        const { map, ports, robberHex } = generateBoard({
            variant: mapVariant,
            redTokensNotAdjacent,
            rng,
        });

        const N = players.length;
        const startPlayerIndex = Math.floor(rng() * N);

        const state = {
            phase: PHASES.SETUP_ROUND_1,
            phaseStack: [],
            map,
            ports,
            robberHex,
            settlements: [],
            cities: [],
            roads: [],
            bank: initialBank(),
            devDeck: initialDevDeck(rng),
            diceRoll: null,
            // Balanced-dice tracker — present only when the variant is on. The
            // roll histogram is public (every roll is announced anyway).
            ...(settings.balancedDice ? { diceBalance: createDiceBalance() } : {}),
            turnFlags: { hasRolled: false, devCardPlayed: false },
            longestRoad: { holderId: null, length: 0 },
            largestArmy: { holderId: null, count: 0 },
            settings,
            // ── Game stats (Phase 9.5) ────────────────────────────────────
            // Recorded throughout the game and surfaced at END_GAME via
            // `endGameStats` (computed by checkVictory).
            stats: {
                diceRolls: [],                                    // [{ d1, d2, total }]
                production: Object.fromEntries(                   // pid → resource bag
                    players.map(p => [p.playerId, emptyResourceBag()])
                ),
                blocked: Object.fromEntries(                      // pid → robber-blocked production
                    players.map(p => [p.playerId, emptyResourceBag()])
                ),
                econ: Object.fromEntries(                         // pid → economy counters
                    players.map(p => [p.playerId, emptyEcon()])
                ),
            },
            endGameStats: null,
            players: players.map((p, idx) => ({
                id: p.playerId,
                name: p.name,
                seatIndex: idx,
                color: PLAYER_COLOR_ORDER[idx % PLAYER_COLOR_ORDER.length],
                score: 0,
                resources: emptyResourceBag(),
                devCards: [],
                playedDevCards: [],
                knightsPlayed: 0,
                ports: [],
                piecesLeft: { ROAD: 15, SETTLEMENT: 5, CITY: 4 },
            })),
            winnerId: null,
            startPlayerIndex,
            currentPlayerIndex: startPlayerIndex,
            pendingSetupRoad: null,
            turnDeadline: null,            // set just below from the turn-limit setting
            turnTimerContext: null,        // which waiting context the deadline belongs to
            message: '游戏即将开始 — 第 1 轮摆放',
        };
        setTurnDeadline(state);            // arm the opening setup deadline if limited
        return state;
    }

    /** Recompute gameState.turnDeadline for the current phase (platform hook). */
    refreshTurnDeadline(gameState) {
        setTurnDeadline(gameState);
    }

    /**
     * Timeout hook: perform ONE legal auto-action for the current phase, then
     * re-arm the deadline. Returns { chatMessages } or null when nothing to do.
     */
    processTimeout(gameState, { rng = Math.random } = {}) {
        const result = resolveTimeout(gameState, rng);
        if (result && result.chatMessages) {
            result.chatMessages.push(...forfeitUnfulfillableGold(gameState));
        }
        setTurnDeadline(gameState);
        return result;
    }

    /**
     * Per-viewer redaction (Phase 9). Called by GameDispatcher.getStateForPlayer
     * before broadcasting. Redacts:
     *   • Opponent resources → zero bag + `cardCount` total
     *   • Opponent devCards  → empty array + `devCardCount` (unplayed cards)
     *     (playedDevCards / knightsPlayed stay public — they were announced when played)
     *   • devDeck contents   → top-level `devDeckRemaining` count, devDeck dropped
     *   • pendingTrade       → only visible to proposer, listed targets, or all if
     *                          targetIds is null (broadcast)
     * Spectators (viewerId == null) get opponent-view for all players.
     */
    getStateForPlayer(gameState, viewerId) {
        if (!gameState) return gameState;
        const out = { ...gameState };

        // Top-level deck redaction.
        out.devDeckRemaining = gameState.devDeck?.length || 0;
        delete out.devDeck;

        // Hidden Bank variant: redact bank stock and dev-deck remaining per
        // the room's chosen mode. Engine bookkeeping in gameState.bank stays
        // intact; only the broadcast is redacted, so the hide is a real
        // privacy gate (no leak via dev tools).
        //
        //   off    → no change (exact numbers)
        //   range  → { available, bucket, label } — e.g. { bucket: 3, label: '10-14' }
        //   full   → null (some, count hidden) or 0 (verifiably empty)
        //
        // Legacy boolean values (true/false) are normalized to 'full'/'off'
        // for back-compat with rooms saved under the boolean schema.
        let hideMode = gameState.settings?.hiddenBank ?? 'off';
        if (hideMode === true)  hideMode = 'full';
        if (hideMode === false) hideMode = 'off';
        if (hideMode !== 'off') {
            const bag = gameState.bank || {};
            const redacted = {};
            for (const k of Object.keys(bag)) {
                redacted[k] = redactBankCount(bag[k] || 0, hideMode);
            }
            out.bank = redacted;
            out.devDeckRemaining = redactBankCount(out.devDeckRemaining || 0, hideMode);
        }

        // Fog Island: strip what's hidden under each fog tile before broadcast
        // so clients can't peek at the underlying terrain/number until reveal.
        if (gameState.map?.some?.(t => t.terrain === TERRAINS.FOG)) {
            out.map = gameState.map.map(t => {
                if (t.terrain !== TERRAINS.FOG) return t;
                const { hiddenTerrain, hiddenNumber, ...visible } = t;
                return visible;
            });
        }

        // Mid-game running stats (dice history + per-player production) are
        // engine-only bookkeeping. Players see the consolidated `endGameStats`
        // when the game ends — no need to leak running totals mid-game.
        delete out.stats;

        // Per-player redaction.
        out.players = gameState.players.map(p => {
            if (p.id === viewerId) {
                // Self → unfiltered, plus per-resource bank rates so the trade
                // UI can display the player's actual port ratios.
                return { ...p, bankRates: computeBankRatesFor(gameState, p) };
            }
            const cardCount = Object.values(p.resources || {}).reduce((a, b) => a + b, 0);
            return {
                ...p,
                resources: emptyResourceBag(),
                cardCount,
                devCards: [],
                devCardCount: (p.devCards || []).length,
            };
        });

        // pendingTrade visibility.
        if (out.pendingTrade) {
            const t = out.pendingTrade;
            const visible = t.proposerId === viewerId
                || t.targetIds === null
                || (Array.isArray(t.targetIds) && t.targetIds.includes(viewerId));
            if (!visible) delete out.pendingTrade;
        }

        return out;
    }

    processAction(gameState, playerId, action, opts = {}) {
        const result = this._dispatchAction(gameState, playerId, action, opts);
        // Safeguard: forfeit gold picks the bank can never pay (else they wait
        // forever). No-op unless the bank is fully empty + a pick is owed.
        if (result && result.success) {
            const forfeit = forfeitUnfulfillableGold(gameState);
            if (forfeit.length) {
                result.chatMessages = [...(result.chatMessages || []), ...forfeit];
            }
        }
        return result;
    }

    _dispatchAction(gameState, playerId, action, { rng = Math.random } = {}) {
        // ── pre-gate ─────────────────────────────────────────────────
        if (!action || typeof action !== 'object' || typeof action.type !== 'string') {
            return { error: ERRORS.WRONG_PHASE };
        }
        const allowed = PHASE_ACTIONS[gameState.phase] || [];
        if (!allowed.includes(action.type)) {
            return { error: ERRORS.WRONG_PHASE };
        }

        // DISCARD_CARDS is the only action that any player (in pendingDiscards)
        // may submit out-of-turn during WAIT_DISCARD.
        if (action.type === ACTIONS.DISCARD_CARDS) {
            const player = gameState.players.find(p => p.id === playerId);
            if (!player) return { error: ERRORS.NOT_YOUR_TURN };
            return handleDiscardCards(gameState, player, action.payload);
        }

        // RESPOND_TRADE is also out-of-turn — only the proposer is the current
        // player; responders are opponents who must be allowed to accept/reject.
        if (action.type === ACTIONS.RESPOND_TRADE) {
            const responder = gameState.players.find(p => p.id === playerId);
            if (!responder) return { error: ERRORS.NOT_YOUR_TURN };
            return handleRespondTrade(gameState, responder, action.payload);
        }

        // PICK_GOLD_RESOURCE is also out-of-turn — any player owed a gold pick
        // resolves it independently (a single roll on a gold hex can owe
        // picks to multiple players).
        if (action.type === ACTIONS.PICK_GOLD_RESOURCE) {
            const player = gameState.players.find(p => p.id === playerId);
            if (!player) return { error: ERRORS.NOT_YOUR_TURN };
            return handlePickGoldResource(gameState, player, action.payload);
        }

        const current = gameState.players[gameState.currentPlayerIndex];
        if (!current || current.id !== playerId) {
            return { error: ERRORS.NOT_YOUR_TURN };
        }

        // ── setup sub-state gating ───────────────────────────────────
        const isSetup = gameState.phase === PHASES.SETUP_ROUND_1
            || gameState.phase === PHASES.SETUP_ROUND_2;
        if (isSetup) {
            if (action.type === ACTIONS.PLACE_SETTLEMENT && gameState.pendingSetupRoad !== null) {
                return { error: ERRORS.MUST_PLACE_ROAD };
            }
            if (action.type === ACTIONS.PLACE_ROAD && gameState.pendingSetupRoad === null) {
                return { error: ERRORS.MUST_PLACE_SETTLEMENT };
            }
        }

        // ── dispatch ─────────────────────────────────────────────────
        if (action.type === ACTIONS.PLACE_SETTLEMENT) {
            return handlePlaceSettlement(gameState, current, action.payload);
        }
        if (action.type === ACTIONS.PLACE_ROAD) {
            return handlePlaceRoad(gameState, current, action.payload);
        }
        if (action.type === ACTIONS.ROLL_DICE) {
            return handleRollDice(gameState, current, { rng });
        }
        if (action.type === ACTIONS.MOVE_ROBBER) {
            return handleMoveRobber(gameState, current, action.payload, { rng });
        }
        if (action.type === ACTIONS.STEAL_FROM) {
            return handleStealFrom(gameState, current, action.payload, { rng });
        }
        if (action.type === ACTIONS.BUILD_ROAD) {
            return handleBuildRoad(gameState, current, action.payload);
        }
        if (action.type === ACTIONS.BUILD_SETTLEMENT) {
            return handleBuildSettlement(gameState, current, action.payload);
        }
        if (action.type === ACTIONS.BUILD_CITY) {
            return handleBuildCity(gameState, current, action.payload);
        }
        if (action.type === ACTIONS.BUY_DEV_CARD) {
            return handleBuyDevCard(gameState, current);
        }
        if (action.type === ACTIONS.PLAY_DEV_CARD) {
            return handlePlayDevCard(gameState, current, action.payload, { rng });
        }
        if (action.type === ACTIONS.TRADE_WITH_BANK) {
            return handleTradeWithBank(gameState, current, action.payload);
        }
        if (action.type === ACTIONS.PROPOSE_TRADE) {
            return handleProposeTrade(gameState, current, action.payload);
        }
        if (action.type === ACTIONS.CONFIRM_TRADE) {
            return handleConfirmTrade(gameState, current, action.payload);
        }
        if (action.type === ACTIONS.CANCEL_TRADE) {
            return handleCancelTrade(gameState, current);
        }
        if (action.type === ACTIONS.END_TURN) {
            return handleEndTurn(gameState);
        }
        return { error: ERRORS.WRONG_PHASE };
    }
}

export default new CatanEngine();
