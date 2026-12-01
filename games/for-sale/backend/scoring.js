import { PHASES } from '../shared/constants.js';
import { FOR_SALE_RECORD_CODES as RECORDS } from '../shared/feedback.js';
import { publicRecord } from './feedback.js';

export function buildFinalScores(players) {
    return players.map(player => {
        const checks = [...player.checks].sort((a, b) => a - b);
        const checkTotal = checks.reduce((sum, value) => sum + value, 0);
        return {
            playerId: player.id,
            name: player.name,
            seatIndex: player.seatIndex,
            checks,
            checkTotal,
            bills: player.bills,
            total: checkTotal + player.bills,
        };
    }).sort((a, b) => b.total - a.total || b.bills - a.bills || a.seatIndex - b.seatIndex);
}

export function getWinnerIds(finalScores) {
    if (!finalScores.length) return [];
    const best = finalScores[0];
    return finalScores
        .filter(row => row.total === best.total && row.bills === best.bills)
        .map(row => row.playerId);
}

export function finishGame(gameState) {
    gameState.phase = PHASES.GAME_OVER;
    gameState.finalScores = buildFinalScores(gameState.players);
    gameState.winnerIds = getWinnerIds(gameState.finalScores);
    const winnerNames = gameState.finalScores
        .filter(row => gameState.winnerIds.includes(row.playerId))
        .map(row => row.name);
    const winnerLabel = winnerNames.length === 1
        ? `${winnerNames[0]} wins`
        : `${winnerNames.slice(0, -1).join(', ')} and ${winnerNames.at(-1)} tie`;
    gameState.log.push(publicRecord(`Game over — ${winnerLabel}.`,
        winnerNames.length === 1 ? RECORDS.WINNER : RECORDS.TIED_WINNERS,
        winnerNames.length === 1 ? { name: winnerNames[0] } : { names: winnerNames }));
    return gameState;
}
