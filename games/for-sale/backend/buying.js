import { ERRORS, PHASES, RESOLUTION_KINDS } from '../shared/constants.js';
import { recordResolution } from './resolution.js';
import { startSelling } from './selling.js';

const formatBillAmount = bills => `$${(bills * 1000).toLocaleString('en-US')}`;

export function revealProperties(gameState) {
    gameState.propertiesInPlay = gameState.propertyDeck
        .splice(0, gameState.players.length)
        .sort((a, b) => a - b);
    gameState.log.push(`Houses revealed: ${gameState.propertiesInPlay.join(', ')}.`);
    return gameState;
}

function nextActiveIndex(gameState, fromIndex) {
    for (let step = 1; step <= gameState.players.length; step++) {
        const index = (fromIndex + step) % gameState.players.length;
        if (!gameState.passedSeatIndexes.includes(index)) return index;
    }
    return fromIndex;
}

export function handleBid(gameState, player, amount) {
    if (gameState.phase !== PHASES.BUYING) return { error: ERRORS.WRONG_PHASE };
    if (!Number.isSafeInteger(amount) || amount <= 0) return { error: ERRORS.INVALID_BID };
    if (amount <= gameState.highestBid) return { error: ERRORS.BID_NOT_HIGHER };
    if (amount > player.bills + player.bid) return { error: ERRORS.NOT_ENOUGH_BILLS };

    player.bills -= amount - player.bid;
    player.bid = amount;
    gameState.highestBid = amount;
    gameState.currentPlayerIndex = nextActiveIndex(gameState, player.seatIndex);
    const bidLabel = formatBillAmount(amount);
    gameState.log.push(`${player.name} bid ${bidLabel}.`);
    return { success: true };
}

export function handlePass(gameState, player) {
    if (gameState.phase !== PHASES.BUYING) return { error: ERRORS.WRONG_PHASE };

    const property = gameState.propertiesInPlay.shift();
    player.properties.push(property);
    player.properties.sort((a, b) => a - b);

    const refund = Math.floor(player.bid / 2);
    player.bills += refund;
    const refundLabel = formatBillAmount(refund);
    const paid = player.bid - refund;
    const paidLabel = formatBillAmount(paid);
    gameState.log.push(`${player.name} passed and took House ${property}. Refunded ${refundLabel} and paid ${paidLabel} to the bank.`);
    player.bid = 0;
    gameState.passedSeatIndexes.push(player.seatIndex);
    const awards = [{ playerId: player.id, property }];

    const remaining = gameState.players.filter(
        candidate => !gameState.passedSeatIndexes.includes(candidate.seatIndex),
    );
    if (remaining.length > 1) {
        recordResolution(gameState, RESOLUTION_KINDS.PROPERTY_AWARDS, awards);
        gameState.currentPlayerIndex = nextActiveIndex(gameState, player.seatIndex);
        return { success: true };
    }

    // last player standing, takes the highest value property without refund
    const winner = remaining[0];
    const winningProperty = gameState.propertiesInPlay.pop();
    winner.properties.push(winningProperty);
    winner.properties.sort((a, b) => a - b);
    awards.push({ playerId: winner.id, property: winningProperty });
    const winningBidLabel = formatBillAmount(winner.bid);
    gameState.log.push(`${winner.name} won House ${winningProperty} and paid ${winningBidLabel} to the bank.`);
    winner.bid = 0;
    recordResolution(gameState, RESOLUTION_KINDS.PROPERTY_AWARDS, awards);
    gameState.starterIndex = winner.seatIndex;
    gameState.currentPlayerIndex = winner.seatIndex;
    gameState.highestBid = 0;
    gameState.passedSeatIndexes = [];
    gameState.players.forEach(candidate => { candidate.bid = 0; });

    if (gameState.propertyDeck.length === 0) startSelling(gameState);
    else revealProperties(gameState);
    return { success: true };
}
