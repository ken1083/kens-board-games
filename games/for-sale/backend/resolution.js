export function recordResolution(gameState, kind, awards) {
    const id = (gameState.resolutionId ?? 0) + 1;
    gameState.resolutionId = id;
    gameState.lastResolution = { id, kind, awards: awards.map(award => ({ ...award })) };
    return gameState.lastResolution;
}
