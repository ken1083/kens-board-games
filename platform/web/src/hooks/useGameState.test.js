import { beforeEach, expect, test, vi } from 'vitest';
import { CLIENT_EVENTS, SERVER_EVENTS } from '@shared/events';
import { useGameState } from './useGameState.js';

const harness = vi.hoisted(() => ({
    cleanup: null,
    emitCallback: null,
    lastRoomContext: null,
    rejoin: null,
    listeners: new Map(),
    setErrorMsg: vi.fn(),
    setErrorEvent: vi.fn(),
    setChatLog: vi.fn(),
    socket: {
        connected: false,
        connect: vi.fn(() => {
            harness.socket.connected = true;
            if (harness.lastRoomContext) {
                if (harness.rejoin) harness.rejoin();
                else harness.socket.emit(CLIENT_EVENTS.REJOIN_ROOM, harness.lastRoomContext);
            }
        }),
        timeout: vi.fn(() => harness.socket),
        emit: vi.fn((event, _payload, callback) => {
            if (event === CLIENT_EVENTS.REJOIN_ROOM && typeof callback === 'function') {
                harness.emitCallback = callback;
            }
        }),
        off: vi.fn(),
        on: vi.fn((event, handler) => harness.listeners.set(event, handler)),
    },
}));

vi.mock('react', () => ({
    default: {},
    createContext: vi.fn(() => ({ Provider: 'room-provider' })),
    useCallback: vi.fn(callback => callback),
    useContext: vi.fn(),
    useEffect: vi.fn(effect => { harness.cleanup = effect(); }),
    useEffectEvent: vi.fn(callback => callback),
    useRef: vi.fn(value => ({ current: value })),
    useState: vi.fn(initial => [
        typeof initial === 'function' ? initial() : initial,
        initial === '' ? harness.setErrorMsg : initial === null ? harness.setErrorEvent : typeof initial === 'function' ? harness.setChatLog : vi.fn(),
    ]),
}));

vi.mock('@services/socket', () => ({
    isPreviewMode: () => false,
    clearLastRoomContext: vi.fn(() => { harness.lastRoomContext = null; harness.rejoin = null; }),
    setLastRoomContext: vi.fn((context, rejoin) => { harness.lastRoomContext = context; harness.rejoin = rejoin; }),
    SOCKET_ACK_TIMEOUT_MS: 8_000,
    socket: harness.socket,
}));

vi.mock('../core/services/socket', () => ({
    isPreviewMode: () => false,
    clearLastRoomContext: vi.fn(() => { harness.lastRoomContext = null; harness.rejoin = null; }),
    setLastRoomContext: vi.fn((context, rejoin) => { harness.lastRoomContext = context; harness.rejoin = rejoin; }),
    SOCKET_ACK_TIMEOUT_MS: 8_000,
    socket: harness.socket,
}));

vi.mock('@hooks/useIdentity', () => ({ useIdentity: () => 'player-1' }));

import { RoomProvider } from '../core/contexts/RoomContext.jsx';

vi.mock('../i18n/useCopy.js', () => ({ useCopy: () => key => key }));

beforeEach(() => {
    harness.cleanup = null;
    harness.emitCallback = null;
    harness.lastRoomContext = null;
    harness.rejoin = null;
    harness.listeners.clear();
    harness.socket.connected = true;
    vi.clearAllMocks();
});

test('chat remains unsent while disconnected and is never queued for reconnect', async () => {
    harness.socket.connected = false;
    const { sendChat } = useGameState({ roomId: 'ABCD', gameId: 'for-sale', initialGameState: {} });
    harness.socket.emit.mockClear();
    expect(await sendChat('断线草稿', 'send-1')).toEqual({ success: false, code: 'offline' });
    expect(harness.socket.emit).not.toHaveBeenCalled();
});

test('chat waits for server acknowledgement and reports a timeout without claiming success', async () => {
    const { sendChat } = useGameState({ roomId: 'ABCD', gameId: 'for-sale', initialGameState: {} });
    harness.socket.connected = true;
    harness.socket.volatile = harness.socket;
    const sending = sendChat('待确认消息', 'send-1');
    const [, payload, ack] = harness.socket.emit.mock.calls.find(([event]) => event === CLIENT_EVENTS.CHAT_MESSAGE);
    expect(payload).toEqual({ text: '待确认消息', requestId: 'send-1' });
    ack(new Error('timeout'));
    expect(await sending).toEqual({ success: false, code: 'timeout' });
    const retry = sendChat('待确认消息', 'send-1');
    const retryAck = harness.socket.emit.mock.calls.at(-1)[2];
    retryAck(null, { success: true });
    expect(await retry).toEqual({ success: true });
});

test('receiving chat leaves scroll position to the visible chat panel', () => {
    vi.useFakeTimers();
    try {
        const result = useGameState({ roomId: 'ABCD', gameId: 'marrakech', initialGameState: {}, onBackToLobby: vi.fn() });
        const scroller = { scrollTop: 120, scrollHeight: 800 };
        result.chatContainerRef.current = scroller;
        harness.listeners.get(SERVER_EVENTS.NEW_CHAT_MESSAGE)({ sender: 'Mei', text: '新消息', time: 1 });
        vi.runAllTimers();
        expect(scroller.scrollTop).toBe(120);
        harness.cleanup();
    } finally { vi.useRealTimers(); }
});

test.each([
    ['different errors', '牌桌已更新', '不是你的回合'],
    ['the same error twice', '牌桌已更新', '牌桌已更新'],
])('%s restarts the four-second error window', (_name, first, second) => {
    vi.useFakeTimers();
    try {
        useGameState({ roomId: 'ABCD', gameId: 'no-thanks', initialGameState: {} });
        const error = harness.listeners.get(SERVER_EVENTS.GAME_ERROR);
        error(first);
        vi.advanceTimersByTime(3000);
        error(second);
        harness.setErrorMsg.mockClear();
        vi.advanceTimersByTime(3999);
        expect(harness.setErrorMsg).not.toHaveBeenCalled();
        vi.advanceTimersByTime(1);
        expect(harness.setErrorMsg).toHaveBeenCalledExactlyOnceWith('');
    } finally { harness.cleanup?.(); vi.useRealTimers(); }
});

test('leaving a game cancels its error dismissal', () => {
    vi.useFakeTimers();
    try {
        useGameState({ roomId: 'ABCD', gameId: 'no-thanks', initialGameState: {} });
        harness.listeners.get(SERVER_EVENTS.GAME_ERROR)('牌桌已更新');
        harness.cleanup();
        harness.setErrorMsg.mockClear();
        vi.advanceTimersByTime(4000);
        expect(harness.setErrorMsg).not.toHaveBeenCalled();
    } finally { vi.useRealTimers(); }
});

test.each([SERVER_EVENTS.GAME_STATE_UPDATED, SERVER_EVENTS.GAME_STARTED])(
    '%s clears the toast and cancels its old dismissal', event => {
        vi.useFakeTimers();
        try {
            const { setErrorMsg } = useGameState({ roomId: 'ABCD', gameId: 'no-thanks', initialGameState: {} });
            harness.listeners.get(SERVER_EVENTS.GAME_ERROR)('牌桌已更新');
            vi.advanceTimersByTime(1000);
            harness.setErrorMsg.mockClear();
            harness.listeners.get(event)(event === SERVER_EVENTS.GAME_STARTED
                ? { roomId: 'ABCD', gameState: {} } : { roomId: 'ABCD' });
            expect(harness.setErrorMsg).toHaveBeenCalledExactlyOnceWith('');
            setErrorMsg('新的连接提示');
            harness.setErrorMsg.mockClear();
            vi.advanceTimersByTime(4000);
            expect(harness.setErrorMsg).not.toHaveBeenCalled();
        } finally { harness.cleanup?.(); vi.useRealTimers(); }
    },
);

test('initial history is quiet, reconnect recovery adds unseen chat once and state replay adds no duplicate', () => {
    useGameState({ roomId: 'ABCD', gameId: 'for-sale', initialGameState: { message: 'start' } });
    const entry = seq => ({ id: `epoch:${seq}`, seq, text: 'same', roomId: 'ABCD', gameId: 'for-sale' });
    const history = harness.listeners.get(SERVER_EVENTS.CHAT_HISTORY);
    history({ roomId: 'OTHER', gameId: 'for-sale', messages: [entry(9)], firstSeq: 1 });
    expect(harness.setChatLog).not.toHaveBeenCalled();
    history({ roomId: 'ABCD', gameId: 'for-sale', messages: [entry(1)], firstSeq: 1 });
    harness.listeners.get(SERVER_EVENTS.NEW_CHAT_MESSAGE)(entry(3));
    history({ roomId: 'ABCD', gameId: 'for-sale', messages: [entry(1), entry(2), entry(3)], firstSeq: 1 });
    harness.listeners.get(SERVER_EVENTS.GAME_STARTED)({ gameState: { message: 'start' }, roomId: 'ABCD' });
    let log = [];
    for (const [update] of harness.setChatLog.mock.calls) log = update(log);
    expect(log.map(message => message.seq)).toEqual([1, 2, 3]);
    expect(log[0].isHistorical).toBe(true);
    expect(log.slice(1).every(message => !message.isHistorical)).toBe(true);
    harness.cleanup();
    expect(harness.socket.off).toHaveBeenCalledWith(SERVER_EVENTS.CHAT_HISTORY, history);
});

test('registers the game recovery callback before the initial acknowledgement', () => {
    const onBackToLobby = vi.fn();
    const onBackToRoom = vi.fn();

    useGameState({
        roomId: 'ABCD',
        gameId: 'marrakech',
        initialGameState: {},
        onBackToLobby,
        onBackToRoom,
    });

    expect(harness.socket.connect).not.toHaveBeenCalled();
    expect(harness.socket.timeout).toHaveBeenCalledWith(8_000);
    expect(harness.socket.emit).toHaveBeenCalledWith(
        CLIENT_EVENTS.REJOIN_ROOM,
        { roomId: 'ABCD', gameId: 'marrakech' },
        expect.any(Function),
    );
    expect(harness.socket.connect).not.toHaveBeenCalled();
    expect(harness.emitCallback).toEqual(expect.any(Function));
    expect(harness.lastRoomContext).toEqual({ roomId: 'ABCD', gameId: 'marrakech' });
    expect(harness.rejoin).toEqual(expect.any(Function));

    harness.emitCallback(null, { success: true });
    expect(harness.lastRoomContext).toEqual({ roomId: 'ABCD', gameId: 'marrakech' });

    const handler = harness.listeners.get(SERVER_EVENTS.REJOIN_FAILED);
    expect(handler).toEqual(expect.any(Function));
    handler();
    expect(onBackToRoom).toHaveBeenCalledOnce();
    expect(onBackToLobby).not.toHaveBeenCalled();

    harness.cleanup();
    expect(harness.socket.off).toHaveBeenCalledWith(SERVER_EVENTS.REJOIN_FAILED, handler);
});

test('live dev routes rejoin the room identified by their initial game state', () => {
    useGameState({
        gameId: 'catan',
        initialGameState: { roomId: 'abcd' },
        onBackToLobby: vi.fn(),
    });

    expect(harness.socket.emit).toHaveBeenCalledWith(
        CLIENT_EVENTS.REJOIN_ROOM,
        { roomId: 'ABCD', gameId: 'catan' },
        expect.any(Function),
    );
});

test('shows an error when initial rejoin acknowledgement times out', () => {
    useGameState({
        roomId: 'ABCD',
        gameId: 'marrakech',
        initialGameState: {},
        onBackToLobby: vi.fn(),
        onBackToRoom: vi.fn(),
    });

    harness.emitCallback(new Error('operation has timed out'));

    expect(harness.setErrorMsg).toHaveBeenCalledWith(
        { key: 'common:gameFeedback.restoreTimeout' },
    );
    expect(harness.lastRoomContext).toEqual({ roomId: 'ABCD', gameId: 'marrakech' });
});

test('retains each repeated server error event even when the inline error is cleared', () => {
    const result = useGameState({
        roomId: 'ABCD',
        gameId: 'marrakech',
        initialGameState: {},
        onBackToLobby: vi.fn(),
        onBackToRoom: vi.fn(),
    });
    const handleError = harness.listeners.get(SERVER_EVENTS.GAME_ERROR);

    handleError('非法操作');
    handleError('非法操作');
    result.setErrorMsg('');

    expect(harness.setErrorMsg).toHaveBeenCalledTimes(3);
    expect(harness.setErrorEvent).toHaveBeenCalledTimes(2);
    const event = harness.setErrorEvent.mock.calls.reduce(
        (current, [update]) => update(current),
        null,
    );
    expect(event).toEqual({ message: '非法操作', revision: 2 });
});

test('keeps For Sale error descriptors scoped to their game and unknown codes as legacy text', () => {
    useGameState({ roomId: 'ABCD', gameId: 'for-sale', initialGameState: {} });
    harness.listeners.get(SERVER_EVENTS.GAME_ERROR)('Legacy turn error', 'for_sale_not_your_turn');
    expect(harness.setErrorMsg).toHaveBeenLastCalledWith({ key: 'for-sale:errors.notYourTurn' });
    harness.listeners.get(SERVER_EVENTS.GAME_ERROR)('Unknown fallback', 'for_sale_future_error');
    expect(harness.setErrorMsg).toHaveBeenLastCalledWith('Unknown fallback');
    harness.cleanup();
    useGameState({ roomId: 'ABCD', gameId: 'marrakech', initialGameState: {} });
    harness.listeners.get(SERVER_EVENTS.GAME_ERROR)('Other game fallback', 'for_sale_not_your_turn');
    expect(harness.setErrorMsg).toHaveBeenLastCalledWith('Other game fallback');
    harness.cleanup();
});

test('routes a shared error by code and gives game callbacks its translation', () => {
    const onGameError = vi.fn();
    useGameState({ roomId: 'ABCD', gameId: 'for-sale', initialGameState: {}, onGameError });
    const handleError = harness.listeners.get(SERVER_EVENTS.GAME_ERROR);
    const message = { key: 'common:gameFeedback.errors.action_expired' };
    handleError('操作计时已结束，请重试', 'action_expired');
    expect(onGameError).toHaveBeenLastCalledWith(message.key); // the mocked t returns the key
    expect(harness.setErrorMsg).toHaveBeenCalledWith(message);
    expect(harness.setErrorEvent.mock.lastCall[0](null)).toEqual({ message, revision: 1 });
    handleError('Unknown fallback', 'new_error');
    expect(harness.setErrorMsg).toHaveBeenLastCalledWith('Unknown fallback');
    expect(onGameError).toHaveBeenLastCalledWith('Unknown fallback');
    handleError('BANK_OUT_OF_RESOURCE'); // engine codes reach the game unchanged
    expect(onGameError).toHaveBeenLastCalledWith('BANK_OUT_OF_RESOURCE');
    harness.cleanup();
});

test('shows an acknowledgement-only restore rejection and keeps recovery registered', () => {
    useGameState({
        roomId: 'ABCD',
        gameId: 'marrakech',
        initialGameState: {},
        onBackToLobby: vi.fn(),
        onBackToRoom: vi.fn(),
    });

    harness.emitCallback(null, { success: false, code: 'server_request_failed' });

    expect(harness.setErrorMsg).toHaveBeenCalledWith({ key: 'room:feedback.serverRequestFailed' });
    expect(harness.lastRoomContext).toEqual({ roomId: 'ABCD', gameId: 'marrakech' });
    harness.cleanup();
});

test('reconnects before the first restore acknowledgement and ignores the older attempt', () => {
    useGameState({ roomId: 'ABCD', gameId: 'marrakech', initialGameState: {} });
    const firstAck = harness.emitCallback;
    harness.socket.connected = false;
    harness.socket.connect();
    expect(harness.socket.emit).toHaveBeenCalledTimes(2);
    const secondAck = harness.emitCallback;
    secondAck(null, { success: true });
    harness.setErrorMsg.mockClear();
    firstAck(new Error('old timeout'));
    expect(harness.setErrorMsg).not.toHaveBeenCalled();
    harness.cleanup();
    expect(harness.rejoin).toBeNull();
});

test('leaves a dropped restore acknowledgement to the shared disconnect notice', () => {
    useGameState({ roomId: 'ABCD', gameId: 'high-society', initialGameState: {} });
    const acknowledge = harness.emitCallback;
    harness.socket.connected = false;
    acknowledge(new Error('socket has been disconnected'));
    expect(harness.setErrorMsg).not.toHaveBeenCalled();
    harness.cleanup();
});

test('ignores a successful initial rejoin acknowledgement after unmount', () => {
    useGameState({
        roomId: 'ABCD',
        gameId: 'marrakech',
        initialGameState: {},
        onBackToLobby: vi.fn(),
        onBackToRoom: vi.fn(),
    });

    harness.cleanup();
    harness.emitCallback(null, { success: true });

    expect(harness.lastRoomContext).toBeNull();
});

test('ignores a timed-out initial rejoin acknowledgement after unmount', () => {
    useGameState({
        roomId: 'ABCD',
        gameId: 'marrakech',
        initialGameState: {},
        onBackToLobby: vi.fn(),
        onBackToRoom: vi.fn(),
    });

    harness.cleanup();
    harness.emitCallback(new Error('operation has timed out'));

    expect(harness.setErrorMsg).not.toHaveBeenCalled();
});

test('a disconnected game route under RoomProvider emits exactly one initial rejoin', () => {
    harness.socket.connected = false;
    useGameState({
        roomId: 'ABCD',
        gameId: 'marrakech',
        initialGameState: {},
        onBackToLobby: vi.fn(),
        onBackToRoom: vi.fn(),
    });

    RoomProvider({ children: null });

    expect(harness.socket.connect).toHaveBeenCalledOnce();
    expect(harness.socket.emit).toHaveBeenCalledTimes(1);
    expect(harness.socket.emit).toHaveBeenCalledWith(
        CLIENT_EVENTS.REJOIN_ROOM,
        { roomId: 'ABCD', gameId: 'marrakech' },
        expect.any(Function),
    );
});
