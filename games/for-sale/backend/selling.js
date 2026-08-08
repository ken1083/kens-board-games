import { ERRORS, PHASES } from '../shared/constants.js';
import { finishGame } from './scoring.js';

export function revealChecks(gameState) {
    gameState.checksInPlay = gameState.checkDeck
        .splice(0, gameState.players.length)
        .sort((a, b) => a - b);
    gameState.log.push(`Revealed Checks: ${gameState.checksInPlay.join(', ') * 1000}.`);
    return gameState;
}

export function startSelling(gameState) {
    gameState.phase = PHASES.SELLING;
    gameState.propertiesInPlay = [];
    gameState.currentPlayerIndex = null;
    gameState.highestBid = 0;
    gameState.passedSeatIndexes = [];
    gameState.players.forEach(player => {
        player.bid = 0;
        player.playedProperty = null;
    });
    gameState.log.push('Buying ended. Selling started.');
    return revealChecks(gameState);
}

export function handlePlayProperty(gameState, player, property) {
    if (gameState.phase !== PHASES.SELLING) return { error: ERRORS.WRONG_PHASE };
    if (player.playedProperty !== null) return { error: ERRORS.ALREADY_PLAYED };
    if (!Number.isSafeInteger(property)) return { error: ERRORS.PROPERTY_NOT_OWNED };
    const propertyIndex = player.properties.indexOf(property);
    if (propertyIndex < 0) return { error: ERRORS.PROPERTY_NOT_OWNED };

    player.properties.splice(propertyIndex, 1);
    player.playedProperty = property;
    if (gameState.players.every(candidate => candidate.playedProperty !== null)) {
        resolveSale(gameState);
    }
    return { success: true };
}

function resolveSale(gameState) {
    const orderedPlayers = [...gameState.players]
        .sort((a, b) => a.playedProperty - b.playedProperty);
    gameState.lastSale = orderedPlayers.map((player, index) => {
        const check = gameState.checksInPlay[index];
        player.checks.push(check);
        return { playerId: player.id, property: player.playedProperty, check };
    });
    gameState.log.push(`Sale resolved: ${gameState.lastSale
        .map(result => `${result.playerId} sold ${result.property} for ${result.check}`)
        .join('. ')}.`);
    gameState.players.forEach(player => { player.playedProperty = null; });
    gameState.checksInPlay = [];
    if (gameState.checkDeck.length === 0) finishGame(gameState);
    else revealChecks(gameState);
}
