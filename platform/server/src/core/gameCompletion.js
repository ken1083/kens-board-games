export function getGameCompletionReason(state) {
    if (!state) return null;
    if (state.winner || state.winnerId || (Array.isArray(state.winnerIds) && state.winnerIds.length > 0)) {
        return 'winner_declared';
    }
    return ['GAME_OVER', 'END_GAME', 'ENDED', 'FINISHED'].includes(state.phase)
        ? 'game_finished'
        : null;
}
