import { TERRAINS, PHASES } from '../shared/constants.js';

function shuffle(array) {
    for (let i = array.length - 1; i > 0; i--) {
        const j = Math.floor(Math.random() * (i + 1));
        [array[i], array[j]] = [array[j], array[i]];
    }
    return array;
}

function generateMap() {
    const terrainCounts = {
        [TERRAINS.FOREST]: 4,
        [TERRAINS.PASTURE]: 4,
        [TERRAINS.FIELDS]: 4,
        [TERRAINS.HILLS]: 3,
        [TERRAINS.MOUNTAINS]: 3,
        [TERRAINS.DESERT]: 1
    };

    let bag = [];
    for (const [t, count] of Object.entries(terrainCounts)) {
        for (let i = 0; i < count; i++) bag.push(t);
    }
    bag = shuffle(bag);

    let numberTokens = [2, 3, 3, 4, 4, 5, 5, 6, 6, 8, 8, 9, 9, 10, 10, 11, 11, 12];
    numberTokens = shuffle(numberTokens);

    const hexes = [];
    for (let q = -2; q <= 2; q++) {
        for (let r = -2; r <= 2; r++) {
            for (let s = -2; s <= 2; s++) {
                if (q + r + s === 0) {
                    const terrain = bag.pop();
                    const number = terrain === TERRAINS.DESERT ? null : numberTokens.pop();
                    hexes.push({ q, r, s, terrain, number });
                }
            }
        }
    }
    return hexes;
}

class CatanEngine {
    initializeGame(players) {
        return {
            phase: PHASES.SETUP_ROUND_1,
            map: generateMap(),
            players: players.map(p => ({
                id: p.playerId,
                name: p.name,
                score: 0,
                resources: {},
                devCards: []
            })),
            currentPlayerIndex: 0,
            message: "游戏即将开始..."
        };
    }

    processAction(gameState, socketId, action) {
        return { success: true };
    }
}

export default new CatanEngine();
