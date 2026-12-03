import { randomUUID } from 'node:crypto';
import { CHAT_HISTORY_LIMIT } from '../../../../shared/constants.js';
import { readSystemChatMessage } from '../../../../shared/system-chat-message.js';
import { readTreasureHuntStateRecord } from '../../../../games/treasure-hunt/shared/feedback.js';
import { readMarrakechStateRecord } from '../../../../games/marrakech/shared/feedback.js';
import { NO_THANKS_RECORD_CODES, readNoThanksStateRecord } from '../../../../games/no-thanks/shared/feedback.js';
import { BATTLE_LINE_PRIVATE_RECORD, readPublicBattleLineRecord } from '../../../../games/battle-line/shared/feedback.js';
import { readCatanStateRecord } from '../../../../games/catan/shared/feedback.js';

// Transient room history stays outside serialized room/game state, especially private records.
const histories = new WeakMap();
function historyFor(room) {
    if (!histories.has(room)) histories.set(room, { epoch: randomUUID(), seq: 0, entries: [] });
    return histories.get(room);
}

export function appendChatMessage(room, payload, recipientIds = null) {
    const { message: candidate, ...entry } = payload;
    const descriptor = entry.isSystem ? readSystemChatMessage(candidate) : null;
    if (descriptor?.code === BATTLE_LINE_PRIVATE_RECORD && !entry.isPrivate) return null;
    if ((!entry.text && !descriptor) || (entry.isPrivate && !recipientIds?.length)) return null;
    const history = historyFor(room);
    const seq = ++history.seq;
    const message = { ...entry, ...(descriptor && { message: descriptor }), id: `${history.epoch}:${seq}`, historyId: history.epoch, seq, time: Date.now(), roomId: room.id, gameId: room.gameType };
    history.entries.push({ message, recipientIds: entry.isPrivate ? [...recipientIds] : null });
    if (history.entries.length > CHAT_HISTORY_LIMIT) history.entries.shift();
    return message;
}

export function getChatHistory(room, playerId) {
    const history = historyFor(room);
    return {
        roomId: room.id, gameId: room.gameType, historyId: history.epoch,
        firstSeq: history.entries[0]?.message.seq ?? 1, latestSeq: history.seq,
        messages: history.entries.filter(entry => !entry.recipientIds || entry.recipientIds.includes(playerId))
            .map(entry => entry.message),
    };
}

export function recordStateMessage(room) {
    const history = historyFor(room);
    const state = room.gameState;
    const text = state?.message;
    const reader = room.gameType === 'treasure-hunt' ? readTreasureHuntStateRecord
        : room.gameType === 'marrakech' ? readMarrakechStateRecord
            : room.gameType === 'no-thanks' ? readNoThanksStateRecord
                : room.gameType === 'battle-line' ? state => readPublicBattleLineRecord(state?.messageDescriptor)
                    : room.gameType === 'catan' ? readCatanStateRecord : null;
    const descriptor = reader ? state?.messageDescriptor : undefined;
    if (history.state === state && history.stateText === text && history.stateDescriptor === descriptor) return null;
    history.state = state;
    history.stateText = text;
    history.stateDescriptor = descriptor;
    const message = descriptor ? reader(state) : null;
    // No Thanks action results publish their own records before broadcasting the state.
    if (room.gameType === 'no-thanks' && message && message.code !== NO_THANKS_RECORD_CODES.started) return null;
    // The action result already carries the ordered events. Only initialization comes from state.
    if (room.gameType === 'battle-line' && descriptor && message?.code !== 'battleLine.started') return null;
    return text || message ? appendChatMessage(room, { sender: '系统', text, isSystem: true, message }) : null;
}
