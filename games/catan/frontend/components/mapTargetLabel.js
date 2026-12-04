import { formatRoomNames } from '@/i18n/roomCopy.js';
import { hexesAtEdge, hexesAtVertex, vertexKey } from '../../shared/hexGeometry.js';
import { TERRAINS } from '../../shared/constants.js';
import { totalResources } from './hud/playerHelpers.js';

// Screen-reader location cue for one map target: terrain + number, and for the robber who could be robbed.
export function mapTargetPlace(target, gameState, currentPlayerId, t, locale) {
    const tileAt = ({ q, r }) => gameState.map?.find(h => h.q === q && h.r === r && h.terrain !== TERRAINS.OCEAN);
    // Only the robber label says "no number": it is what a robber move blocks.
    const hex = (tile, robber = false) => {
        const terrain = t(`map.terrain.${tile.terrain}`);
        if (tile.number) return t('map.hex', { terrain, number: tile.number });
        return robber && tile.terrain !== TERRAINS.FOG ? t('map.hexNoNumber', { terrain }) : terrain;
    };
    if (target.kind === 'robber') {
        const corners = new Set([0, 1, 2, 3, 4, 5].map(v => vertexKey(target.q, target.r, v)));
        // Mirrors the engine's stealCandidates: an opponent with a building on a corner and at least one card.
        const names = gameState.players.filter(player => player.id !== currentPlayerId && totalResources(player) > 0
            && [...gameState.settlements, ...gameState.cities].some(b => b.color === player.color
                && corners.has(vertexKey(b.q, b.r, b.vertex)))).map(player => player.name);
        const victims = names.length ? t('map.canRob', { names: formatRoomNames(names, locale) }) : t('map.noVictim');
        return t('map.robberPlace', { hex: hex(tileAt(target), true), victims });
    }
    if (target.kind === 'road') {
        const [a, b] = hexesAtEdge(target.q, target.r, target.edge).map(tileAt).filter(Boolean);
        return b ? t('map.between', { a: hex(a), b: hex(b) }) : t('map.coast', { hex: hex(a) });
    }
    return hexesAtVertex(target.q, target.r, target.vertex).map(tileAt).filter(Boolean).map(tile => hex(tile)).join(t('map.listSeparator'));
}
