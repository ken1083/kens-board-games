import { readForSaleRecord } from '../games/for-sale/shared/feedback.js';
import { readTreasureHuntRecord } from '../games/treasure-hunt/shared/feedback.js';
import { readMarrakechRecord } from '../games/marrakech/shared/feedback.js';
import { readNoThanksRecord } from '../games/no-thanks/shared/feedback.js';
import { readHighSocietyRecord } from '../games/high-society/shared/feedback.js';
import { readBattleLineRecord } from '../games/battle-line/shared/feedback.js';
import { readCatanRecord } from '../games/catan/shared/feedback.js';

export const SYSTEM_CHAT_CODES = Object.freeze({
    RESTART: 'restart',
    PLAYER_REENTERED: 'playerReentered',
});

export function readSystemChatMessage(value) {
    if (value?.code === SYSTEM_CHAT_CODES.RESTART) return { code: SYSTEM_CHAT_CODES.RESTART };
    if (value?.code === SYSTEM_CHAT_CODES.PLAYER_REENTERED) {
        const name = value.params?.playerName;
        if (typeof name === 'string' && name.trim()) {
            return { code: SYSTEM_CHAT_CODES.PLAYER_REENTERED, params: { playerName: name } };
        }
    }
    return readForSaleRecord(value) ?? readTreasureHuntRecord(value) ?? readMarrakechRecord(value)
        ?? readNoThanksRecord(value) ?? readHighSocietyRecord(value) ?? readBattleLineRecord(value)
        ?? readCatanRecord(value);
}
