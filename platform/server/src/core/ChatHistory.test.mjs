import { expect, it } from 'vitest';
import { appendChatMessage, getChatHistory, recordStateMessage } from './ChatHistory.js';

it('bounds all message types to 500, preserves multiline entries, filters original private recipients and keeps sequence across restarts', () => {
    const room = { id: 'TEST', gameType: 'catan', gameState: { message: '开始' } };
    const first = recordStateMessage(room);
    expect(recordStateMessage(room)).toBeNull();
    const privateMessage = appendChatMessage(room, { text: 'wood\nonly you', isSystem: true, isPrivate: true }, ['a']);
    expect(getChatHistory(room, 'a').messages).toContainEqual(privateMessage);
    expect(getChatHistory(room, 'b').messages).not.toContainEqual(privateMessage);
    expect(JSON.stringify(room)).not.toContain('only you');
    for (let i = 0; i < 499; i++) appendChatMessage(room, { text: String(i), isSystem: true });
    expect(getChatHistory(room, 'a')).toMatchObject({ firstSeq: 2, latestSeq: 501 });
    expect(getChatHistory(room, 'a').messages).toHaveLength(500);
    expect(getChatHistory(room, 'a').messages[0].text).toBe('wood\nonly you');
    room.gameState = { message: '开始' };
    expect(recordStateMessage(room).seq).toBe(502);
    expect(getChatHistory(room, 'a').messages).toHaveLength(500);
    const replacement = appendChatMessage({ id: 'TEST', gameType: 'catan' }, { text: 'new room' });
    expect(replacement.seq).toBe(1);
    expect(replacement.id).not.toBe(first.id);
});
