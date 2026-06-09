// ─────────────────────────────────────────────────────────────────────────
// Strict friendly-robber rules — shared by the engine (move validation) and
// the frontend (RobberDragLayer drop gating) so there is one source of truth.
//
// Strict friendly robber: a player whose PUBLIC score is ≤ the threshold is
// "protected". The robber may not be placed on any hex that touches a
// protected opponent's building. Public score (settlements/cities/longest
// road/largest army) is used deliberately — never effectiveScore — so hidden
// VP dev cards can't leak through robber legality.
// ─────────────────────────────────────────────────────────────────────────

import { vertexKey } from './hexGeometry.js';
import { TERRAINS } from './constants.js';

export const FRIENDLY_ROBBER_VP_THRESHOLD = 2;

/** A player is protected when their public score is at or below the threshold. */
export const isProtected = (player) => player.score <= FRIENDLY_ROBBER_VP_THRESHOLD;

/** Vertex keys of all six corners of hex (q, r). */
function hexVertexKeys(q, r) {
    const keys = new Set();
    for (let v = 0; v < 6; v++) keys.add(vertexKey(q, r, v));
    return keys;
}

/**
 * True if placing the robber on (q, r) is allowed under the friendly-robber
 * rule. Friendly off → always true. Friendly on → false when the hex touches
 * any building owned by a protected player. The rule applies to ALL members,
 * INCLUDING the active player: if they are themselves protected (≤ threshold),
 * their own hexes are off-limits too. `currentPlayerId` is kept for signature
 * stability with isLegalRobberTarget but no longer narrows the set.
 */
export function isFriendlyRobberLegal(gameState, currentPlayerId, q, r) {
    if (!gameState.settings?.friendlyRobber) return true;

    const protectedColors = new Set(
        gameState.players
            .filter(p => isProtected(p))
            .map(p => p.color)
    );
    if (protectedColors.size === 0) return true;

    const corners = hexVertexKeys(q, r);
    const buildings = [...gameState.settlements, ...gameState.cities];
    for (const b of buildings) {
        if (!protectedColors.has(b.color)) continue;
        if (corners.has(vertexKey(b.q, b.r, b.vertex))) return false;
    }
    return true;
}

/**
 * True if (q, r) is a legal robber target overall:
 *   • the hex exists on the map,
 *   • it is not the robber's current hex (the robber must move),
 *   • it is not an unrevealed FOG tile (Fog Island only — fog hexes are
 *     sealed off until a road reveals them, so the robber can't land there
 *     either; this no-ops on Classic boards), and
 *   • it satisfies the friendly-robber rule.
 */
export function isLegalRobberTarget(gameState, currentPlayerId, q, r) {
    const tile = gameState.map?.find(h => h.q === q && h.r === r);
    if (!tile) return false;
    if (gameState.robberHex && gameState.robberHex.q === q && gameState.robberHex.r === r) {
        return false;
    }
    if (tile.terrain === TERRAINS.FOG) return false;
    return isFriendlyRobberLegal(gameState, currentPlayerId, q, r);
}

/** True if any hex on the board is a legal robber target. */
export function hasLegalRobberTarget(gameState, currentPlayerId) {
    return (gameState.map || []).some(h => isLegalRobberTarget(gameState, currentPlayerId, h.q, h.r));
}
