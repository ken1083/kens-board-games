export function sortedCards(cards = []) {
    return [...cards].sort((a, b) => a - b);
}

export function getScoringRuns(cards = []) {
    const sorted = sortedCards(cards);
    const runs = [];

    for (const card of sorted) {
        const lastRun = runs[runs.length - 1];
        const lastCard = lastRun?.cards[lastRun.cards.length - 1];

        if (lastRun && card === lastCard + 1) {
            lastRun.cards.push(card);
            lastRun.end = card;
        } else {
            runs.push({
                start: card,
                end: card,
                cards: [card],
                score: card,
            });
        }
    }

    return runs;
}

export function calculateCardScore(cards = []) {
    return getScoringRuns(cards).reduce((sum, run) => sum + run.score, 0);
}

export function calculatePlayerScore(player) {
    return calculateCardScore(player.cards) - (player.chips || 0);
}

export function refreshPlayerScores(players) {
    for (const player of players) {
        player.score = calculatePlayerScore(player);
    }
}

export function buildFinalScores(players) {
    return players
        .map(player => ({
            playerId: player.id,
            name: player.name,
            cards: sortedCards(player.cards),
            chips: player.chips,
            runs: getScoringRuns(player.cards),
            cardScore: calculateCardScore(player.cards),
            score: calculatePlayerScore(player),
        }))
        .sort((a, b) => a.score - b.score || a.cardScore - b.cardScore || b.chips - a.chips);
}

export function getWinnerIds(finalScores) {
    if (!finalScores.length) return [];
    const bestScore = finalScores[0].score;
    return finalScores.filter(row => row.score === bestScore).map(row => row.playerId);
}
