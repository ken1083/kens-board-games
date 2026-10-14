import { expect, it } from 'vitest';
import { mergeChatMessages, latestChatCursor, unreadChatCount, chatDisplayEntries } from './chat-history.js';

it('merges snapshot/live races by ID and server sequence, preserves repeat text, bounds history and keeps unread correct after eviction', () => {
    const entry = seq => ({ id: `room:${seq}`, seq, text: 'same', time: 1000 - seq });
    let log = mergeChatMessages([entry(502)], [entry(500), entry(501), entry(502)], { historical: true, firstSeq: 500 });
    expect(log.map(message => message.seq)).toEqual([500, 501, 502]);
    expect(unreadChatCount(log, 499)).toBe(1);
    log = mergeChatMessages(log, Array.from({ length: 501 }, (_, i) => entry(i + 503)));
    expect(log).toHaveLength(500);
    expect(log[0].seq).toBe(504);
    expect(latestChatCursor(log)).toBe(1003);
    expect(unreadChatCount(log, 1002)).toBe(1);
    expect(unreadChatCount([...log, { id: 'sys', seq: 1004, isSystem: true }], 1003)).toBe(0);
});

it('drops a previous room/server history epoch and never reuses its read cursor', () => {
    const previous = [{ id: 'old:500', historyId: 'old', seq: 500, text: 'old room' }];
    const incoming = [{ id: 'new:1', historyId: 'new', seq: 1, text: 'new room' }];
    const log = mergeChatMessages(previous, incoming, { historyId: 'new' });
    expect(log.map(message => message.text)).toEqual(['new room']);
    expect(unreadChatCount(log, { historyId: 'old', value: 500 })).toBe(1);
    expect(mergeChatMessages(previous, incoming).map(message => message.text)).toEqual(['new room']);
});

it('expires records outside the global server window even when intervening private messages were invisible', () => {
    const log = mergeChatMessages([{ id: 'room:1', seq: 1, text: 'old public' }], [{ id: 'room:600', seq: 600, text: 'new public' }]);
    expect(log.map(message => message.seq)).toEqual([600]);
    expect(log[0].historyTruncated).toBe(true);
});

it('filters display without mutating history and folds only consecutive public records across no divider or hidden chat', () => {
    const time = new Date(2026, 9, 8, 23, 30).getTime();
    const log = [
        { isSystem: true, time }, { isSystem: true, time: time + 1 },
        { senderId: 'peer', time: time + 2 },
        { isSystem: true, time: time + 3 }, { isSystem: true, time: time + 4 },
        { isSystem: true, isPrivate: true, time: time + 5 },
        { isSystem: true, systemType: 'restart', time: time + 6 },
        { isSystem: true, time: time + 7 }, { isSystem: true, time: time + 900007 },
        { isSystem: true, time: time + 1800000 },
    ];
    const original = structuredClone(log);
    expect(chatDisplayEntries(log, 'all', false).map(entry => entry.indices)).toEqual(log.map((_, i) => [i]));
    expect(chatDisplayEntries(log, 'system', true).map(entry => entry.indices)).toEqual([[0, 1], [3, 4], [5], [6], [7], [8], [9]]);
    expect(chatDisplayEntries(log, 'system', true).filter(entry => entry.divider).map(entry => entry.indices[0])).toEqual([0, 8, 9]);
    expect(chatDisplayEntries(log, 'chat', true)).toEqual([{ indices: [2], divider: true }, { indices: [6], divider: false }]);
    expect(log).toEqual(original);
});
