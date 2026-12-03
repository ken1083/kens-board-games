import { expect, it } from 'vitest';
import { GAME_PHASES } from '../../../../games/marrakech/shared/constants.js';
import noThanks from '../../../../games/no-thanks/backend/engine.js';
import { ACTIONS } from '../../../../games/no-thanks/shared/constants.js';
import { NO_THANKS_RECORD_CODES as R } from '../../../../games/no-thanks/shared/feedback.js';
import { sendGameChatMessages } from '../utils/gameChatMessages.js';
import catan from '../../../../games/catan/backend/engine.js';
import { appendChatMessage, getChatHistory, recordStateMessage } from './ChatHistory.js';

it('keeps one No Thanks start and one record per public event after a card is taken', () => {
    const gameState = noThanks.initializeGame(['Ada', 'June', 'Lee'].map(name => ({ playerId: name, name })), {}, { rng: () => 0 });
    const room = { id: 'TEST', gameType: 'no-thanks', gameState };
    expect(recordStateMessage(room).message.code).toBe(R.started);
    expect(recordStateMessage(room)).toBeNull();

    const actor = gameState.players[gameState.currentPlayerIndex];
    const action = { type: ACTIONS.TAKE_CARD, payload: { roundId: gameState.roundId, actionSeq: gameState.actionSeq } };
    const { chatMessages } = noThanks.processAction(gameState, actor.id, action);
    sendGameChatMessages((_roomKey, text, options) => appendChatMessage(room, { text, ...options }), room, chatMessages);

    expect(recordStateMessage(room)).toBeNull();
    expect(getChatHistory(room, 'spectator').messages.map(entry => entry.message.code))
        .toEqual([R.started, R.took, R.revealed]);
});

it('records the Catan opening once, with a descriptor each viewer translates', () => {
    const gameState = catan.initializeGame(['Ada', 'June', 'Lee'].map(name => ({ playerId: name, name })), {}, { rng: () => 0 });
    const room = { id: 'TEST', gameType: 'catan', gameState };
    const record = recordStateMessage(room);
    expect(record.message).toEqual({ code: 'catan.started', params: {} });
    expect(record.text).toBe('游戏即将开始 — 第 1 轮摆放');   // legacy text for older clients
    expect(recordStateMessage(room)).toBeNull();

    // A replaced message (for example a dev scenario hint) is shown as written, not as the stale opening record.
    gameState.message = 'Scenario hint';
    const hint = recordStateMessage(room);
    expect(hint.text).toBe('Scenario hint');
    expect(hint.message).toBeUndefined();
});

it('keeps typed public record identity and sanitized parameters across repeated history reads', () => {
    const room = { id: 'TEST', gameType: 'for-sale' };
    const saved = appendChatMessage(room, { isSystem: true, text: 'Legacy fallback', message: {
        code: 'forSaleBidPlaced', params: { name: 'Ken', amount: 3, privateHand: [18] },
    } });
    expect(saved.message).toEqual({ code: 'forSaleBidPlaced', params: { name: 'Ken', amount: 3 } });
    expect(getChatHistory(room, 'Ken').messages).toEqual([saved]);
    expect(getChatHistory(room, 'spectator').messages[0].id).toBe(saved.id);
});

it('captures only public Treasure Hunt record fields and does not append a repeated state', () => {
    const room = { id: 'TEST', gameType: 'treasure-hunt', gameState: {
        message: 'Alice 已确认 Bob 的藏宝点。',
        messageDescriptor: { code: 'treasureHuntTreasureConfirmed', params: { name: 'Alice', target: 'Bob', letter: 'H', row: 9 } },
    } };
    const record = recordStateMessage(room);
    expect(record.message).toEqual({ code: 'treasureHuntTreasureConfirmed', params: { name: 'Alice', target: 'Bob' } });
    expect(recordStateMessage(room)).toBeNull();
    expect(getChatHistory(room, 'spectator').messages).toEqual([record]);
});

it('keeps a terminal Marrakech record and its public last action for spectators', () => {
    const room = { id: 'TEST', gameType: 'marrakech', gameState: {
        phase: GAME_PHASES.GAME_OVER,
        message: 'Alice 支付了 1 迪拉姆并破产。Bob 获胜。',
        messageDescriptor: { code: 'marrakechGameEnded', params: {
            winners: ['Bob'], lastPlayerStanding: true,
            scores: [{ name: 'Bob', points: 34, dirhams: 31, rugCells: 3, rugInventory: ['yellow'] }],
            lastAction: { code: 'marrakechBankrupt', params: {
                name: 'Alice', recipient: 'Bob', amount: 1, rugInventory: ['red'],
            } },
        } },
    } };
    const record = recordStateMessage(room);
    expect(record.text).toBe(room.gameState.message);
    expect(record.message.params).toEqual({
        winners: ['Bob'], lastPlayerStanding: true,
        scores: [{ name: 'Bob', points: 34, dirhams: 31, rugCells: 3 }],
        lastAction: { code: 'marrakechBankrupt', params: { name: 'Alice', recipient: 'Bob', amount: 1 } },
    });
    expect(recordStateMessage(room)).toBeNull();
    expect(getChatHistory(room, 'spectator').messages).toEqual([record]);
});

it('stores a validated system message outside room state and filters it for its original recipients', () => {
    const room = { id: 'TEST', gameType: 'catan' };
    const descriptor = { code: 'playerReentered', params: { playerName: 'Alex', unrelated: 'secret' } };
    const record = appendChatMessage(room, { isSystem: true, isPrivate: true, message: descriptor }, ['a']);
    descriptor.params.playerName = 'Later name';
    expect(getChatHistory(room, 'a').messages).toEqual([expect.objectContaining({
        id: record.id, message: { code: 'playerReentered', params: { playerName: 'Alex' } },
    })]);
    expect(getChatHistory(room, 'b').messages).toEqual([]);
    expect(JSON.stringify(room)).not.toContain('Alex');
    expect(appendChatMessage(room, { isSystem: true, message: { code: 'playerReentered' } })).toBeNull();
    expect(appendChatMessage(room, { isSystem: true, text: 'Legacy', message: { code: 'futureCode' } }))
        .toEqual(expect.not.objectContaining({ message: expect.anything() }));
});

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
