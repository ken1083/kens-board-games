import {
    PHASES, PHASE_ACTIONS, ACTIONS, ERRORS,
    RESOURCES, DEV_CARDS, PLAYER_COLOR_ORDER, TERRAINS,
} from '../shared/constants.js';
import { generateBoard } from './mapGenerator.js';
import { canPlaceSettlement, canPlaceSetupRoad } from '../shared/placementRules.js';
import { hexesAtVertex } from '../shared/hexGeometry.js';

// ─── Initial-state helpers ───────────────────────────────────────────────

function emptyResourceBag() {
    return {
        [RESOURCES.WOOD]:  0,
        [RESOURCES.BRICK]: 0,
        [RESOURCES.SHEEP]: 0,
        [RESOURCES.WHEAT]: 0,
        [RESOURCES.ORE]:   0,
    };
}

function initialBank() {
    return {
        [RESOURCES.WOOD]:  19,
        [RESOURCES.BRICK]: 19,
        [RESOURCES.SHEEP]: 19,
        [RESOURCES.WHEAT]: 19,
        [RESOURCES.ORE]:   19,
    };
}

function shuffle(arr) {
    const a = arr.slice();
    for (let i = a.length - 1; i > 0; i--) {
        const j = Math.floor(Math.random() * (i + 1));
        [a[i], a[j]] = [a[j], a[i]];
    }
    return a;
}

function initialDevDeck() {
    const deck = [
        ...Array(14).fill(DEV_CARDS.KNIGHT),
        ...Array(5).fill(DEV_CARDS.VP),
        ...Array(2).fill(DEV_CARDS.ROAD_BUILDING),
        ...Array(2).fill(DEV_CARDS.YEAR_OF_PLENTY),
        ...Array(2).fill(DEV_CARDS.MONOPOLY),
    ];
    return shuffle(deck);
}

// ─── Setup-phase handlers ────────────────────────────────────────────────

const TERRAIN_TO_RESOURCE = {
    [TERRAINS.FOREST]:    RESOURCES.WOOD,
    [TERRAINS.HILLS]:     RESOURCES.BRICK,
    [TERRAINS.PASTURE]:   RESOURCES.SHEEP,
    [TERRAINS.FIELDS]:    RESOURCES.WHEAT,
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
    for (const hex of hexesAtVertex(q, r, vertex)) {
        const tile = gameState.map.find(t => t.q === hex.q && t.r === hex.r);
        if (!tile) continue;
        const res = TERRAIN_TO_RESOURCE[tile.terrain];
        if (!res) continue;
        if (gameState.bank[res] <= 0) continue;
        gameState.bank[res] -= 1;
        current.resources[res] = (current.resources[res] || 0) + 1;
        gained[res] = (gained[res] || 0) + 1;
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

    gameState.roads.push({ q, r, edge, color: current.color });
    gameState.pendingSetupRoad = null;

    const messages = [`{{road}} ${current.name} 放置了道路`];
    const extra = advanceSetupTurn(gameState);
    messages.push(...extra);

    return { success: true, chatMessages: messages };
}

// ─── Engine ──────────────────────────────────────────────────────────────

class CatanEngine {
    /**
     * @param {Array<{playerId:string, name:string}>} players
     * @param {object} [roomData]  Pulls roomData.settings.catan for Phase 11.5 variants.
     */
    /**
     * @param {Array<{playerId:string, name:string}>} players
     * @param {object} [roomData]                Pulls roomData.settings.catan for Phase 11.5 variants.
     * @param {object} [opts]
     * @param {() => number} [opts.rng]          Injectable RNG (defaults to Math.random) — used to pick the random starting player.
     */
    initializeGame(players, roomData = {}, { rng = Math.random } = {}) {
        const settings = roomData?.settings?.catan ?? {};
        const {
            redTokensNotAdjacent = true,
        } = settings;

        const { map, ports, robberHex } = generateBoard({ redTokensNotAdjacent });

        const N = players.length;
        const startPlayerIndex = Math.floor(rng() * N);

        return {
            phase: PHASES.SETUP_ROUND_1,
            phaseStack: [],
            map,
            ports,
            robberHex,
            settlements: [],
            cities: [],
            roads: [],
            bank: initialBank(),
            devDeck: initialDevDeck(),
            dice: null,
            longestRoad: { holderId: null, length: 0 },
            largestArmy: { holderId: null, count: 0 },
            settings: { redTokensNotAdjacent },
            players: players.map((p, idx) => ({
                id:             p.playerId,
                name:           p.name,
                seatIndex:      idx,
                color:          PLAYER_COLOR_ORDER[idx % PLAYER_COLOR_ORDER.length],
                score:          0,
                resources:      emptyResourceBag(),
                devCards:       [],
                playedDevCards: [],
                knightsPlayed:  0,
                ports:          [],
            })),
            startPlayerIndex,
            currentPlayerIndex: startPlayerIndex,
            pendingSetupRoad: null,
            message: '游戏即将开始 — 第 1 轮摆放',
        };
    }

    processAction(gameState, playerId, action) {
        // ── pre-gate ─────────────────────────────────────────────────
        if (!action || typeof action !== 'object' || typeof action.type !== 'string') {
            return { error: ERRORS.WRONG_PHASE };
        }
        const allowed = PHASE_ACTIONS[gameState.phase] || [];
        if (!allowed.includes(action.type)) {
            return { error: ERRORS.WRONG_PHASE };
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
        return { error: ERRORS.WRONG_PHASE };
    }
}

export default new CatanEngine();
