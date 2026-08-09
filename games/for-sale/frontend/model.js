export function getBidLimits(gameState, player) {
    return {
        min: (gameState?.highestBid ?? 0) + 1,
        max: (player?.bills ?? 0) + (player?.bid ?? 0),
    };
}

export function getPropertyTier(value) {
    if (value <= 10) return 'low';
    if (value <= 20) return 'mid';
    return 'high';
}

export function formatCheckValue(value) {
    return value === 0 ? '$0' : `$${value.toLocaleString('en-US')},000`;
}

export function withRanks(finalScores = []) {
    let rank = 0;
    let previousKey;
    return finalScores.map((row, index) => {
        const key = `${row.total}:${row.bills}`;
        if (key !== previousKey) rank = index + 1;
        previousKey = key;
        return { ...row, rank };
    });
}
