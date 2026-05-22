import { PHASES, RESOURCES, DEV_CARDS, PLAYER_COLOR_ORDER } from '../shared/constants.js';
import { generateBoard } from './mapGenerator.js';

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

    // eslint-disable-next-line no-unused-vars
    processAction(gameState, playerId, action) {
        // Phases 3-9: setup, main loop, robber, build, dev cards, trade — not yet implemented.
        return { error: 'NOT_IMPLEMENTED' };
    }
}

export default new CatanEngine();
