import { PLAYER_COLORS } from './constants.js';
import { PLAYER_COLORS as CATAN_COLORS, PLAYER_COLOR_ORDER } from '../games/catan/shared/constants.js';

/** Resolve public engine colors for chat and member avatars; spectators stay neutral. */
export function getPlayerColor(gameType, color, seatIndex) {
    if (!Number.isInteger(seatIndex) || seatIndex < 0) return '#64748b';
    if (gameType === 'catan') {
        return CATAN_COLORS[color || PLAYER_COLOR_ORDER[seatIndex % PLAYER_COLOR_ORDER.length]]?.fill ?? '#64748b';
    }
    return color || PLAYER_COLORS[seatIndex % PLAYER_COLORS.length];
}
