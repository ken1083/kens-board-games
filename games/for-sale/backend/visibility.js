import { PHASES } from '../shared/constants.js';

export function getPublicState(gameState, viewerPlayerId) {
    if (!gameState) return gameState;
    const { propertyDeck, checkDeck, players, ...publicState } = gameState;
    const revealAll = gameState.phase === PHASES.GAME_OVER;
    return {
        ...publicState,
        players: players.map(player => redactPlayer(player, viewerPlayerId, revealAll)),
        propertyDeckRemaining: propertyDeck.length,
        checkDeckRemaining: checkDeck.length,
    };
}

function redactPlayer(player, viewerPlayerId, revealAll) {
    const view = {
        ...player,
        properties: [...player.properties],
        checks: [...player.checks],
    };
    if (revealAll || player.id === viewerPlayerId) return view;
    view.propertyCount = player.properties.length;
    view.checkCount = player.checks.length;
    view.hasPlayedProperty = player.playedProperty !== null;
    delete view.bills;
    delete view.properties;
    delete view.checks;
    delete view.playedProperty;
    return view;
}
