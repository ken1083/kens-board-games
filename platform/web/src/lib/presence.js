import { getGameViewer } from '@shared/game-viewer';
import { getPlayerColor } from '@shared/player-colors';

// ─────────────────────────────────────────────────────────────────────────
// Presence selectors — derive who is "away" from a room's player list.
//
// Used by the in-game offline banner (OfflinePlayersBanner). Kept as a pure
// function so it can be unit-tested in the node test env (no jsdom needed).
// ─────────────────────────────────────────────────────────────────────────

/**
 * Seated players whose socket is known to be offline.
 *
 * Only SEATED players count mid-game — a spectator dropping off is irrelevant
 * to the players at the table. We require an explicit `online === false`
 * (rather than `!online`) so a player object missing the field never raises a
 * false "X 掉线了" alarm; the banner is prominent and should only fire on a
 * state we positively know to be offline.
 *
 * @param {Array<{seated?: boolean, online?: boolean}>} players
 * @returns {Array} the subset that is seated AND offline (input order preserved)
 */
export function selectOfflineSeated(players) {
    if (!Array.isArray(players)) return [];
    return players.filter(p => p && p.seated && p.online === false);
}

/** Only public roster fields enter the shared member dialog. */
export function selectRoomMembers(room, gameState, gameType = room?.gameType) {
    if (!Array.isArray(room?.players)) return null;
    const players = Object.values(gameState?.players || {});
    return room.players.map(member => {
        const { player } = getGameViewer(gameState, member.playerId);
        return {
            id: member.playerId,
            name: member.name,
            role: player ? 'participant' : 'spectator',
            color: getPlayerColor(gameType, player?.color, players.indexOf(player)),
            isHost: member.playerId === room.hostId,
            online: member.online !== false,
        };
    });
}
