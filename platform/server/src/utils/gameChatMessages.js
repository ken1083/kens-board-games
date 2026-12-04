import { readForSaleRecord } from '../../../../games/for-sale/shared/feedback.js';
import { readNoThanksRecord } from '../../../../games/no-thanks/shared/feedback.js';
import { readHighSocietyRecord } from '../../../../games/high-society/shared/feedback.js';
import { BATTLE_LINE_PRIVATE_RECORD, readPublicBattleLineRecord } from '../../../../games/battle-line/shared/feedback.js';
import { CATAN_PRIVATE_RECORDS, readPublicCatanRecord } from '../../../../games/catan/shared/feedback.js';

export function sendGameChatMessages(sendSystemChat, room, entries, { initial = false } = {}) {
    if (!Array.isArray(entries)) return;
    const readRecord = room.gameType === 'for-sale' ? readForSaleRecord
        : room.gameType === 'no-thanks' ? readNoThanksRecord
            : room.gameType === 'high-society' ? readHighSocietyRecord
                : room.gameType === 'battle-line' ? readPublicBattleLineRecord
                    : room.gameType === 'catan' ? readPublicCatanRecord : null;
    for (const entry of entries) {
        if (room.gameType === 'battle-line' && entry?.message?.code === BATTLE_LINE_PRIVATE_RECORD) continue;
        if (room.gameType === 'catan' && CATAN_PRIVATE_RECORDS.includes(entry?.message?.code)) continue;   // never public
        const message = readRecord?.(entry?.message);
        if (initial && !message) continue;
        const text = typeof entry === 'string' ? entry : typeof entry?.text === 'string' ? entry.text : '';
        if (!text && !message) continue;
        sendSystemChat(`${room.gameType}:${room.id}`, text, { isSystem: true, ...(message && { message }) });
    }
}
