import { scorePlayer } from '../shared/scoring.js';

const compare = (a, b) => b.score - a.score || b.cash - a.cash || b.highestLuxury - a.highestLuxury;

export function getRankings(view) {
    if (view.phase !== 'ENDED') return [];
    const rows = view.players.map(player => ({
        id: player.id, name: player.name, castOut: player.castOut, rank: null,
        score: scorePlayer(player),
        cash: player.money.reduce((sum, value) => sum + value, 0),
        highestLuxury: Math.max(0, ...player.tableau.filter(card => card.type === 'LUXURY').map(card => card.value)),
    }));
    const survivors = rows.filter(row => !row.castOut).sort(compare);
    let rank = 0;
    survivors.forEach((row, index) => {
        if (index === 0 || compare(row, survivors[index - 1]) !== 0) rank = index + 1;
        row.rank = rank;
    });
    return [...survivors, ...rows.filter(row => row.castOut)];
}
