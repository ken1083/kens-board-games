import { PHASES } from '../shared/constants.js';

export function getPublicState(gameState, viewerPlayerId) {
    if (!gameState) return gameState;
    const { deck, players, discard, ...rest } = gameState;
    const isEnded = gameState.phase === PHASES.ENDED;

    const viewPlayers = Array.isArray(players)
        ? players.map(p => redactPlayer(p, viewerPlayerId, isEnded))
        : players;

    return {
        ...rest,
        actionSeq: gameState.actionSeq ?? 0,
        currentPlayerIndex: gameState.active,
        // Spent card faces stay private. Public history records payment totals,
        // but never publishes the raw owner/denomination discard ledger.
        discard: Array.isArray(discard)
            ? discard.filter(card => typeof card.status === 'string').map(card => ({ status: card.status }))
            : [],
        players: viewPlayers,
        deckRemaining: Array.isArray(deck) ? deck.length : 0,
    };
}

function redactPlayer(p, viewerPlayerId, isEnded) {
    const isSelf = p.id === viewerPlayerId;
    const out = { ...p };
    // 终局亮牌：判定逐出需要公开所有人剩余的钱。
    if (isSelf || isEnded) return out;
    // 对手游戏中：抹掉剩余手牌，只留数量供 UI 显示。
    const moneyCount = Array.isArray(p.money) ? p.money.length : 0;
    delete out.money;
    out.moneyCount = moneyCount;
    return out;
}
