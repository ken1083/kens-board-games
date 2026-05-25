import { longestRoadFor } from '../../../backend/longestRoad.js';

export function getPlayerRoadLength(gameState, color) {
    if (!gameState) return 0;
    return longestRoadFor(gameState, color);
}
