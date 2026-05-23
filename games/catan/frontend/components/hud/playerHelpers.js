// ─────────────────────────────────────────────────────────────────────────
// Catan · player / score helpers (pure JS, no React)
// ─────────────────────────────────────────────────────────────────────────
// Used by HUD components to derive view-state from a normalized gameState.

import { RES_LIST } from '../resources.jsx';
import { DEV_CARDS } from '../../../shared/constants.js';

/** Look up a player by their stable playerId (UUID). */
export function getPlayerById(gameState, playerId) {
    return gameState?.players?.find(p => p.id === playerId) || null;
}

/** Look up a player by piece color. */
export function getPlayerByColor(gameState, color) {
    return gameState?.players?.find(p => p.color === color) || null;
}

/** The player whose turn it is right now. */
export function getCurrentPlayer(gameState) {
    if (!gameState?.players) return null;
    const idx = gameState.currentPlayerIndex ?? 0;
    return gameState.players[idx] || null;
}

/**
 * Total resource cards in hand (sum of WOOD/BRICK/SHEEP/WHEAT/ORE).
 *
 * For opponents the engine redacts individual resource counts (Phase 9) and
 * exposes only `player.cardCount`. We prefer that when present so the HUD
 * shows the correct hand size for opponents while still summing for self.
 */
export function totalResources(player) {
    if (!player) return 0;
    if (typeof player.cardCount === 'number') return player.cardCount;
    if (!player.resources) return 0;
    return RES_LIST.reduce((sum, r) => sum + (player.resources[r] || 0), 0);
}

/**
 * Visible victory points (settlements + cities + revealed bonuses).
 * Hidden VP dev cards in hand are intentionally excluded — only the holder
 * sees them; opponents must not. The engine reveals them at game end.
 */
export function calcVP(gameState, color) {
    let vp = 0;
    for (const s of gameState?.settlements || []) if (s.color === color) vp += 1;
    for (const c of gameState?.cities      || []) if (c.color === color) vp += 2;
    if (gameState?.longestRoadOwner === color) vp += 2;
    if (gameState?.largestArmyOwner === color) vp += 2;
    return vp;
}

/**
 * VP including own hidden VP dev cards — for displaying YOUR own score.
 * Pass the viewer player so we only add hidden VP cards from their own hand.
 */
export function calcTotalVP(gameState, viewer) {
    let vp = calcVP(gameState, viewer?.color);
    for (const d of viewer?.devCards || []) {
        if (d.kind === DEV_CARDS.VP) vp += 1;
    }
    return vp;
}

/** Number of dev cards played count of a specific kind (e.g. KNIGHT). */
export function devCardsPlayedOfKind(player, kind) {
    return player?.knightsPlayed && kind === DEV_CARDS.KNIGHT
        ? player.knightsPlayed
        : 0;
}
