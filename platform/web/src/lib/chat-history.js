import { CHAT_HISTORY_LIMIT } from '@shared/constants';

export function latestChatCursor(messages) {
    return Math.max(0, ...messages.filter(message => !message.isSystem).map((message, index) => message.seq ?? index + 1));
}

export function unreadChatCount(messages, cursor) {
    const value = typeof cursor === 'number' ? cursor : cursor.historyId === chatHistoryId(messages) ? cursor.value : 0;
    return messages.filter(message => !message.isSystem).filter((message, index) =>
        !message.isHistorical && (message.seq ?? index + 1) > value).length;
}

export function chatHistoryId(messages) {
    return messages.find(message => message.historyId)?.historyId ?? '';
}

// Display groups retain original indices: filtering must not join records across hidden chat.
export function chatDisplayEntries(messages, filter = 'all', folded = false) {
    const entries = [];
    let previousVisible;
    messages.forEach((message, index) => {
        const restart = message.isSystem && !message.isPrivate && message.systemType === 'restart';
        if (filter !== 'all' && !restart && (filter === 'chat' ? message.isSystem : !message.isSystem)) return;
        const divider = Number.isFinite(message.time) && (!previousVisible || !Number.isFinite(previousVisible.time)
            || new Date(message.time).toDateString() !== new Date(previousVisible.time).toDateString()
            || message.time - previousVisible.time >= 15 * 60 * 1000);
        const last = entries.at(-1);
        const lastIndex = last?.indices.at(-1);
        const previous = messages[lastIndex];
        if (folded && !divider && message.isSystem && !message.isPrivate && !restart
            && lastIndex === index - 1 && previous?.isSystem && !previous.isPrivate && previous.systemType !== 'restart') {
            last.indices.push(index);
        } else entries.push({ indices: [index], divider });
        previousVisible = message;
    });
    return entries;
}

export function mergeChatMessages(previous, incoming, {
    historical = false,
    firstSeq = Math.max(1, Math.max(0, ...incoming.map(message => message.seq ?? 0)) - CHAT_HISTORY_LIMIT + 1),
    historyId = chatHistoryId(incoming) || undefined,
} = {}) {
    const entries = new Map(previous.filter(message => (message.seq ?? 0) >= firstSeq
        && (!historyId || message.historyId === historyId)).map(message => [message.id, message]));
    let localSeq = Math.max(0, ...previous.map(message => message.seq ?? 0));
    for (const payload of incoming) {
        const message = payload.id ? payload : { ...payload, id: `local:${++localSeq}`, seq: localSeq };
        if (!entries.has(message.id)) entries.set(message.id, historical ? { ...message, isHistorical: true } : message);
    }
    const sorted = [...entries.values()].sort((a, b) => a.seq - b.seq);
    const truncated = firstSeq > 1 || sorted.length > CHAT_HISTORY_LIMIT
        || ((!historyId || chatHistoryId(previous) === historyId) && previous[0]?.historyTruncated);
    const result = sorted.slice(-CHAT_HISTORY_LIMIT).map(message => ({ ...message, historyTruncated: false }));
    if (truncated && result.length) result[0].historyTruncated = true;
    return result;
}
