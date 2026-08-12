import { RESOLUTION_KINDS } from '../shared/constants.js';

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
            from,
            to,
        }];
    });
}
