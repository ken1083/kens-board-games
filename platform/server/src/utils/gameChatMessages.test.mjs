import { expect, it } from 'vitest';
import { sendGameChatMessages } from './gameChatMessages.js';

it('delivers validated public records with legacy text and strips unrelated parameters', () => {
    const sent = [];
    sendGameChatMessages((...args) => sent.push(args), { gameType: 'for-sale', id: 'AB01' }, [{
        text: 'Ken bid $3,000.', message: { code: 'forSaleBidPlaced', params: { name: 'Ken', amount: 3, secret: 18 } },
    }]);
    expect(sent).toEqual([['for-sale:AB01', 'Ken bid $3,000.', { isSystem: true,
        message: { code: 'forSaleBidPlaced', params: { name: 'Ken', amount: 3 } },
    }]]);
});

it('preserves ordinary engine strings and only publishes typed initial For Sale records', () => {
    const sent = [];
    const send = (...args) => sent.push(args);
    const room = { gameType: 'for-sale', id: 'AB01' };
    sendGameChatMessages(send, room, ['Old history', { text: 'Game started.', message: { code: 'forSaleGameStarted' } }], { initial: true });
    expect(sent).toEqual([['for-sale:AB01', 'Game started.', { isSystem: true, message: { code: 'forSaleGameStarted' } }]]);
    sent.length = 0;
    sendGameChatMessages(send, { gameType: 'catan', id: 'CD01' }, ['Public Catan record']);
    expect(sent).toEqual([['catan:CD01', 'Public Catan record', { isSystem: true }]]);
    sent.length = 0;
    sendGameChatMessages(send, { gameType: 'catan', id: 'CD01' }, [{ text: 'Other game', message: { code: 'forSaleGameStarted' } }], { initial: true });
    expect(sent).toEqual([]);
});
