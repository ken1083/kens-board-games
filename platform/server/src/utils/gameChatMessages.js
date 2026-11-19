import { readForSaleRecord } from '../../../../games/for-sale/shared/feedback.js';

export function sendGameChatMessages(sendSystemChat, room, entries, { initial = false } = {}) {
    if (!Array.isArray(entries)) return;
    for (const entry of entries) {
        const message = room.gameType === 'for-sale' ? readForSaleRecord(entry?.message) : null;
        if (initial && !message) continue;
        const text = typeof entry === 'string' ? entry : typeof entry?.text === 'string' ? entry.text : '';
        if (!text && !message) continue;
        sendSystemChat(`${room.gameType}:${room.id}`, text, { isSystem: true, ...(message && { message }) });
    }
}
