/** Game participants come from the engine state, not the room's host or seats. */
export function getGameViewer(gameState, playerId) {
    if (!gameState?.players || !playerId) return { role: 'pending', player: null };
    const players = Array.isArray(gameState.players)
        ? gameState.players : Object.values(gameState.players);
    const player = players.find(candidate => candidate?.id === playerId) ?? null;
    return { role: player ? 'participant' : 'spectator', player };
}
