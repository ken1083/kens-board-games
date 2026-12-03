// ─── Shared engine helpers ─────────────────────────────────────────────────
// Leaf module: state/bank/econ/cost/score utilities, terrain maps, victory
// check and the phase-stack pop. Imported by every other engine module —
// must not import any of them back.

import { catanEntry } from '../shared/feedback.js';
import {
    PHASES, RESOURCES, DEV_CARDS, TERRAINS, getVpToWin,
} from '../shared/constants.js';

// ─── Initial-state helpers ───────────────────────────────────────────────

export function emptyResourceBag() {
    return {
        [RESOURCES.WOOD]: 0,
        [RESOURCES.BRICK]: 0,
        [RESOURCES.SHEEP]: 0,
        [RESOURCES.WHEAT]: 0,
        [RESOURCES.ORE]: 0,
    };
}

export function emptyEcon() {
    return {
        setupGained: 0,   // 开局第 2 轮发牌（张数）
        yopGained: 0,     // 丰收卡获得
        monoGained: 0,    // 自己垄断掠取
        monoLost: 0,      // 被他人垄断夺走
        robberTook: 0,    // 偷取他人（张数）
        robberLost: 0,    // 被偷（张数）
        tradeInCards: 0,  // 交易换入的牌（张数）
        tradeOutCards: 0, // 交易换出的牌（张数）
        discarded: 0,     // 七点弃牌（张数）
        build: { road: 0, settlement: 0, city: 0, devCard: 0 },  // 建造/买卡支出
        tradeCount: { player: 0, bank: 0 },                      // 交易次数
    };
}

/** Safe per-player econ accessor — null if stats absent (e.g. preview state). */
export function econOf(gameState, pid) {
    return gameState.stats?.econ?.[pid] || null;
}

export function initialBank() {
    return {
        [RESOURCES.WOOD]: 19,
        [RESOURCES.BRICK]: 19,
        [RESOURCES.SHEEP]: 19,
        [RESOURCES.WHEAT]: 19,
        [RESOURCES.ORE]: 19,
    };
}

export function shuffle(arr, rng = Math.random) {
    const a = arr.slice();
    for (let i = a.length - 1; i > 0; i--) {
        const j = Math.floor(rng() * (i + 1));
        [a[i], a[j]] = [a[j], a[i]];
    }
    return a;
}

export function initialDevDeck(rng = Math.random) {
    const deck = [
        ...Array(14).fill(DEV_CARDS.KNIGHT),
        ...Array(5).fill(DEV_CARDS.VP),
        ...Array(2).fill(DEV_CARDS.ROAD_BUILDING),
        ...Array(2).fill(DEV_CARDS.YEAR_OF_PLENTY),
        ...Array(2).fill(DEV_CARDS.MONOPOLY),
    ];
    return shuffle(deck, rng);
}

// ─── Terrain maps ─────────────────────────────────────────────────────────

export const TERRAIN_TO_RESOURCE = {
    [TERRAINS.FOREST]: RESOURCES.WOOD,
    [TERRAINS.HILLS]: RESOURCES.BRICK,
    [TERRAINS.PASTURE]: RESOURCES.SHEEP,
    [TERRAINS.FIELDS]: RESOURCES.WHEAT,
    [TERRAINS.MOUNTAINS]: RESOURCES.ORE,
};

export const TERRAIN_LABEL = {
    [TERRAINS.FOREST]: '森林',
    [TERRAINS.HILLS]: '丘陵',
    [TERRAINS.PASTURE]: '牧场',
    [TERRAINS.FIELDS]: '农田',
    [TERRAINS.MOUNTAINS]: '山脉',
    [TERRAINS.DESERT]: '沙漠',
    [TERRAINS.GOLD]: '金矿',
    [TERRAINS.FOG]: '迷雾',
};

// ─── Resource-bag utilities ──────────────────────────────────────────────

export function totalCards(resources) {
    return Object.values(resources).reduce((a, b) => a + b, 0);
}

/** True if `player.resources` covers every (res, n) in `cost`. */
export function canAfford(player, cost) {
    for (const [res, n] of Object.entries(cost)) {
        if ((player.resources[res] || 0) < n) return false;
    }
    return true;
}

/** Move resources from player → bank. Caller has already checked canAfford. */
export function payCost(gameState, player, cost) {
    for (const [res, n] of Object.entries(cost)) {
        player.resources[res] -= n;
        gameState.bank[res] += n;
    }
}

export function isResource(value) {
    return typeof value === 'string' && Object.hasOwn(RESOURCES, value);
}

// Validate a resource-count bag: non-empty, all RESOURCES keys, positive ints.
export function isValidResBag(bag) {
    if (!bag || typeof bag !== 'object' || Array.isArray(bag)) return false;
    const entries = Object.entries(bag);
    if (entries.length === 0) return false;
    for (const [res, n] of entries) {
        if (!isResource(res)) return false;
        if (!Number.isSafeInteger(n) || n <= 0) return false;
    }
    return true;
}

export function hasAllResources(player, bag) {
    for (const [res, n] of Object.entries(bag)) {
        if ((player.resources[res] || 0) < n) return false;
    }
    return true;
}

export function transferBag(from, to, bag) {
    for (const [res, n] of Object.entries(bag)) {
        from.resources[res] -= n;
        to.resources[res] = (to.resources[res] || 0) + n;
    }
}

export function bagToTokens(bag) {
    return Object.entries(bag)
        .map(([res, n]) => `{{${res.toLowerCase()}}}×${n}`)
        .join(' ');
}

// ─── Score / victory ─────────────────────────────────────────────────────

/**
 * Hidden VP dev cards count toward victory but are kept off `player.score`
 * so that score stays a public field (Phase 9 will redact devCards directly).
 */
export function effectiveScore(player) {
    const vpCards = (player.devCards || []).filter(c => c.type === DEV_CARDS.VP).length;
    return player.score + vpCards;
}

/**
 * End-of-game statistics: dice histogram, total production, and a
 * per-player VP source breakdown. Computed once on victory and stored
 * at gameState.endGameStats so the frontend can render an overlay
 * without rebuilding the data each render.
 */
export function computeFinalStats(gameState) {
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
            trade: e.tradeOutCards || 0,   // absent in games saved before this field existed
        };
        exp.total = exp.road + exp.settlement + exp.city + exp.devCard
            + exp.discard + exp.mono + exp.stolen + exp.trade;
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
 * Finalize a successful action, after all bookkeeping, for manual and timeout paths.
 * All players reaching the target in the completed action win together.
 */
export function finalizeAction(gameState, result) {
    if (!result?.success || gameState.phase === PHASES.END_GAME
        || gameState.phase === PHASES.SETUP_ROUND_1 || gameState.phase === PHASES.SETUP_ROUND_2) return result;
    // goalVp variant: a fixed host-set target overrides the player-count default;
    // null (auto) falls back to getVpToWin.
    const target = gameState.settings?.goalVp ?? getVpToWin(gameState.players.length);
    const winners = gameState.players.filter(player => effectiveScore(player) >= target);
    if (!winners.length) return result;
    gameState.phase = PHASES.END_GAME;
    gameState.winnerIds = winners.map(player => player.id);
    gameState.winnerId = winners.length === 1 ? winners[0].id : null;
    // Victory ends resource decisions, including gold revealed by the winning road.
    delete gameState.pendingGoldChoices;
    delete gameState.pendingRoadBuilding;
    gameState.endGameStats = computeFinalStats(gameState);
    const outcome = winners.length > 1 ? '共同获胜' : '赢得游戏';
    return { ...result, chatMessages: [...(result.chatMessages || []), catanEntry('won', { names: winners.map(player => player.name), target },
        `{{vp}} ${winners.map(player => player.name).join('、')} 达到 ${target} 分，${outcome}!`)] };
}

// ─── Phase-stack helpers ─────────────────────────────────────────────────

/**
 * After MOVE_ROBBER / STEAL_FROM resolves, return to the source phase:
 *   • Knight pushes the source phase (TURN_START or MAIN_PHASE) onto phaseStack.
 *   • Roll-of-7 pushes nothing → falls back to MAIN_PHASE.
 * A completed victory stays terminal even when a free-road interrupt finishes.
 */
export function popPhaseOrMain(gameState) {
    if (gameState.phase === PHASES.END_GAME) return;
    if (gameState.phaseStack && gameState.phaseStack.length > 0) {
        gameState.phase = gameState.phaseStack.pop();
    } else {
        gameState.phase = PHASES.MAIN_PHASE;
    }
}

/**
 * Advance the snake-order setup turn (round 1 → forward, round 2 → backward;
 * the last player of round 1 places twice). Shared by the setup placement
 * handlers and the gold-pick resolution (a setup road revealing gold defers
 * the advance until the pick resolves). Returns chat messages.
 */
export function advanceSetupTurn(gameState) {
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
        return [catanEntry('setupDone', { name: starterName }, `{{dice}} 开局摆放完成，${starterName} 先掷骰`)];
    }
    gameState.currentPlayerIndex = (cur - 1 + N) % N;
    return [];
}
