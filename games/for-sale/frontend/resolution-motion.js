import { RESOLUTION_KINDS } from '../shared/constants.js';

export const RESOLUTION_FLIGHT_MS = 1000;
export const RESOLUTION_STEP_GAP_MS = 150;
export const RESOLUTION_WATCHDOG_BUFFER_MS = 250;

export function shouldPresentResolution({
    previousId,
    nextId,
    hasSnapshot,
    hidden,
    reducedMotion,
    active,
}) {
    return Number.isSafeInteger(previousId)
        && Number.isSafeInteger(nextId)
        && nextId === previousId + 1
        && hasSnapshot
        && !hidden
        && !reducedMotion
        && !active;
}

export function resolutionWatchdogMs(stepCount) {
    return stepCount * (RESOLUTION_FLIGHT_MS + RESOLUTION_STEP_GAP_MS)
        + RESOLUTION_WATCHDOG_BUFFER_MS;
}

export function buildResolutionSnapshot(gameState, resolution, viewerId) {
    if (resolution?.kind !== RESOLUTION_KINDS.SALE) return gameState;
    const award = resolution.awards?.find(item => item.playerId === viewerId);
    if (!award) return gameState;

    return {
        ...gameState,
        players: gameState.players.map(player => player.id === viewerId
            ? {
                ...player,
                properties: (player.properties ?? []).filter(value => value !== award.property),
                playedProperty: award.property,
            }
            : player),
    };
}

export function buildResolutionSteps(resolution, anchors) {
    if (!resolution?.awards?.length) return [];
    const awards = resolution.kind === RESOLUTION_KINDS.SALE
        ? [...resolution.awards].sort((a, b) => a.property - b.property)
        : resolution.awards;
    return awards.flatMap((award, index) => {
        const from = resolution.kind === RESOLUTION_KINDS.SALE
            ? anchors.checkByIndex[index]
            : anchors.propertyByValue.get(award.property);
        const to = anchors.playerById.get(award.playerId);
        if (!from || !to) return [];
        return [{
            id: `${resolution.id}-${index}`,
            kind: resolution.kind === RESOLUTION_KINDS.SALE ? 'check' : 'property',
            value: resolution.kind === RESOLUTION_KINDS.SALE ? award.check : award.property,
            playerId: award.playerId,
            ...(resolution.kind === RESOLUTION_KINDS.SALE ? { sourceIndex: index } : {}),
            from,
            to,
        }];
    });
}
