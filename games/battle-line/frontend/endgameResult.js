import { FLAG_ENVIRONMENT, GAME_CONFIG } from '../shared/constants.js';
import { compareFormations, evaluateFormation } from '../shared/validators.js';
import { readBattleLineFormation } from '../shared/feedback.js';

export function getVictory(gameState) {
    const { winner, flags, isDraw, result } = gameState;
    if (isDraw || result?.reason === 'draw') return { reason: 'draw', winningFlags: [] };
    if (!winner) return { winningFlags: [] };

    const owned = flags.flatMap((flag, index) => flag.claimedBy === winner ? [index + 1] : []);
    if (result?.reason === 'fiveFlags' || (!result && owned.length >= GAME_CONFIG.WIN_FLAGS_TOTAL)) {
        return { reason: 'fiveFlags', decidingFlag: result?.decidingFlag, winningFlags: owned };
    }

    const size = GAME_CONFIG.WIN_FLAGS_ADJACENT;
    const runs = owned.map((_, index) => owned.slice(index, index + size))
        .filter(run => run.length === size && run.at(-1) - run[0] === size - 1);
    const winningFlags = runs.find(run => run.includes(result?.decidingFlag)) ?? runs[0];
    if (winningFlags) return { reason: 'threeAdjacent', decidingFlag: result?.decidingFlag, winningFlags };
    return { winningFlags: [] };
}

export function getFlagDetails(flag, playerIds) {
    const environment = [FLAG_ENVIRONMENT.FOG, FLAG_ENVIRONMENT.MUD].find(value => flag.environment?.includes(value));
    const required = environment === FLAG_ENVIRONMENT.MUD ? GAME_CONFIG.CARDS_PER_FLAG_MUD : GAME_CONFIG.CARDS_PER_FLAG;
    const formations = playerIds.map(playerId => {
        const cards = flag.cards[playerId] ?? [];
        const formation = cards.length === required ? evaluateFormation(cards, environment) : null;
        return { playerId, cards, formation: formation && { ...formation, playerId } };
    });

    let reason = flag.claimMethod;
    if (flag.claimedBy && formations.every(side => side.formation) && (!reason || reason === 'formation')) {
        const own = formations.find(side => side.playerId === flag.claimedBy)?.formation;
        const other = formations.find(side => side.playerId !== flag.claimedBy)?.formation;
        if (own && other && compareFormations(own, other, flag.completedOrder ?? []) > 0) {
            reason = own.type.id !== other.type.id ? 'betterFormation' : own.sum !== other.sum ? 'higherTotal' : 'completedFirst';
        }
    }

    const claimProof = reason === 'proof' && flag.claimedBy ? readBattleLineFormation(flag.claimProof) : undefined;
    const hasCompleteProof = claimProof && (claimProof.cards.length === 0 || claimProof.cards.length === required);
    return { environment, required, formations, reason, claimProof: hasCompleteProof ? claimProof : undefined };
}
