import { afterEach, beforeEach, expect, it, vi } from 'vitest';
import { CLIENT_EVENTS, SERVER_EVENTS } from '@shared/events';

const harness = vi.hoisted(() => ({ sockets: [], members: [], failObserver: false, destroyed: vi.fn() }));
vi.mock('@services/socket', () => ({
  socket: {
    once: (...args) => harness.host.once(...args),
    emit: (...args) => harness.host.emit(...args),
  },
  emitSocketMaintenance: (...args) => harness.destroyed(...args),
}));
vi.mock('socket.io-client', () => ({ io: () => {
  const sock = harness.makeSocket(`guest-${harness.sockets.length}`);
  harness.sockets.push(sock);
  queueMicrotask(() => sock.deliver('connect'));
  return sock;
} }));
vi.mock('./engineRunner.js', () => ({ runScenario: async (_game, scenario, { ids }) => ({
  finalState: { players: ids.map((id, i) => ({ id, name: scenario.seats[i].name })) },
}) }));

import { startLiveSession } from './liveSession.js';

afterEach(() => vi.unstubAllGlobals());

beforeEach(() => {
  vi.clearAllMocks();
  harness.sockets = []; harness.members = []; harness.failObserver = false; harness.onObserverJoin = null;
  harness.makeSocket = id => {
    const listeners = new Map();
    const sock = {
      calls: [], disconnect: vi.fn(), removeAllListeners: vi.fn(() => listeners.clear()),
      on: vi.fn((event, callback) => { listeners.set(event, callback); }),
      once: (event, callback) => { listeners.set(event, (...args) => { listeners.delete(event); callback(...args); }); },
      deliver: (event, payload) => listeners.get(event)?.(payload),
      emit: (event, payload, ack) => {
        sock.calls.push({ event, payload });
        if (event === CLIENT_EVENTS.JOIN_OR_CREATE_ROOM) {
          if (harness.failObserver && payload.playerName === 'Observer 1') {
            ack({ success: false, error: 'full' }); return;
          }
          harness.members.push({ playerId: id, name: payload.playerName, seated: false });
          if (payload.playerName === 'Observer 1') harness.onObserverJoin?.();
          ack({ success: true, room: { id: 'ROOM' } });
        } else if (event === CLIENT_EVENTS.CHANGE_SETTINGS) {
          queueMicrotask(() => harness.host.deliver(SERVER_EVENTS.ROOM_UPDATED, {}));
        } else if (event === CLIENT_EVENTS.TAKE_SEAT) {
          Object.assign(harness.members.find(p => p.playerId === id), { seated: true, seatIndex: payload.seatIndex });
          ack({ success: true });
        } else if (event === CLIENT_EVENTS.START_GAME) {
          ack({ success: true });
          queueMicrotask(() => harness.host.deliver(SERVER_EVENTS.GAME_STARTED, {
            room: { id: 'ROOM', players: harness.members.map(p => ({ ...p })) }, gameState: {},
          }));
        } else if (event === CLIENT_EVENTS.DEV_SEED_STATE) {
          queueMicrotask(() => harness.host.deliver(SERVER_EVENTS.GAME_STATE_UPDATED, payload.gameState));
        }
      },
    };
    return sock;
  };
  harness.host = harness.makeSocket('host');
  vi.stubGlobal('window', { location: { origin: 'http://localhost' } });
  vi.stubGlobal('fetch', vi.fn(async () => ({ ok: true, json: async () => ({
    playerId: `guest-${harness.sockets.length}`, session: 'development-token',
  }) })));
});

const scenario = {
  gameId: 'catan', seats: [{ name: 'You' }, { name: 'Bot 1' }],
  observers: [{ name: 'Observer 1' }, { name: 'Observer 2' }],
  seed: { state: () => ({}) }, bots: { 1: {} },
};

it('joins real observers without seating them or attaching action reactors', async () => {
  const session = await startLiveSession(scenario, { hostPlayerId: 'host' });
  expect(session.room.players.filter(p => p.seated)).toHaveLength(2);
  expect(session.room.players.filter(p => !p.seated).map(p => p.name)).toEqual(['Observer 1', 'Observer 2']);
  expect(session.gameState.players.map(p => p.id)).toEqual(['host', 'guest-0']);
  expect(harness.sockets).toHaveLength(3);
  for (const observer of harness.sockets.slice(1)) {
    expect(observer.calls.some(c => c.event === CLIENT_EVENTS.TAKE_SEAT)).toBe(false);
    expect(observer.on).not.toHaveBeenCalled();
  }
  session.stop(); session.stop();
  expect(harness.destroyed).toHaveBeenCalledOnce();
  for (const guest of harness.sockets) expect(guest.disconnect).toHaveBeenCalledOnce();
});

it('cleans up already created guests when an observer cannot join', async () => {
  harness.failObserver = true;
  await expect(startLiveSession(scenario, { hostPlayerId: 'host' })).rejects.toThrow('full');
  expect(harness.destroyed).toHaveBeenCalledOnce();
  expect(harness.sockets).toHaveLength(2);
  for (const guest of harness.sockets) expect(guest.disconnect).toHaveBeenCalledOnce();
});

it('destroys the old room and all guests when reconfiguration aborts an observer join', async () => {
  const controller = new AbortController();
  harness.onObserverJoin = () => controller.abort();
  await expect(startLiveSession(scenario, { hostPlayerId: 'host', signal: controller.signal }))
    .rejects.toMatchObject({ name: 'AbortError' });
  expect(harness.destroyed).toHaveBeenCalledOnce();
  expect(harness.sockets).toHaveLength(2);
  for (const guest of harness.sockets) expect(guest.disconnect).toHaveBeenCalledOnce();
  expect(harness.host.calls.some(call => call.event === CLIENT_EVENTS.START_GAME)).toBe(false);
});
