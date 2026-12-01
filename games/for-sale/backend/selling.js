import { PHASES, RESOLUTION_KINDS } from '../shared/constants.js';
import { FOR_SALE_RECORD_CODES as RECORDS } from '../shared/feedback.js';
import { failure, publicRecord } from './feedback.js';
import { recordResolution } from './resolution.js';
import { finishGame } from './scoring.js';

const formatCheckAmount = check => `$${(check * 1000).toLocaleString('en-US')}`;

export function revealChecks(gameState) {
    gameState.checksInPlay = gameState.checkDeck
        .splice(0, gameState.players.length)
        .sort((a, b) => a - b);
    gameState.log.push(publicRecord(`Checks revealed: ${gameState.checksInPlay
        .map(formatCheckAmount)
        .join(', ')}.`, RECORDS.CHECKS_REVEALED, { checks: gameState.checksInPlay }));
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
    gameState.log.push(publicRecord('Buying phase complete. Selling phase started.', RECORDS.SELLING_STARTED));
    return revealChecks(gameState);
}

export function handlePlayProperty(gameState, player, property) {
    if (gameState.phase !== PHASES.SELLING) return failure('WRONG_PHASE');
    if (player.playedProperty !== null) return failure('ALREADY_PLAYED');
    if (!Number.isSafeInteger(property) || property < 1 || property > 30) {
        return failure('PROPERTY_NOT_OWNED');
    }
    const propertyIndex = player.properties.indexOf(property);
    if (propertyIndex < 0) return failure('PROPERTY_NOT_OWNED');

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
        player.checks.sort((a, b) => a - b);
        return { playerId: player.id, property: player.playedProperty, check };
    });
    recordResolution(gameState, RESOLUTION_KINDS.SALE, gameState.lastSale);
    gameState.log.push(publicRecord(`Selling round results\n${orderedPlayers
        .map((player, index) => `${player.name} — House ${player.playedProperty} → ${formatCheckAmount(gameState.checksInPlay[index])} Check`)
        .join('\n')}`, RECORDS.SALE_RESULTS, { rows: orderedPlayers.map((player, index) => ({
        name: player.name, property: player.playedProperty, amount: gameState.checksInPlay[index],
    })) }));
    gameState.players.forEach(player => { player.playedProperty = null; });
    gameState.checksInPlay = [];
    if (gameState.checkDeck.length === 0) finishGame(gameState);
    else revealChecks(gameState);
}
