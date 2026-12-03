// platform/web/src/lib/dev/liveSession.js
// DEV-only. Creates a real room, spawns deterministic bots, starts the game,
// then seeds it with a replay-derived final state (real ids baked in → no remap).
import { io as ioc } from 'socket.io-client';
import { emitSocketMaintenance, socket } from '@services/socket';
import { CLIENT_EVENTS, SERVER_EVENTS } from '@shared/events';
import { runScenario } from './engineRunner.js';
import { assignIds } from './devRegistry.js';

export function scheduleLiveStart(start) {
  const handle = setTimeout(start, 0);
  return () => clearTimeout(handle);
}

const emitAck = (sock, event, payload, ms = 4000) => new Promise((resolve, reject) => {
  const t = setTimeout(() => reject(new Error(`Ack timeout: ${event}`)), ms);
  sock.emit(event, payload, (resp) => { clearTimeout(t); resolve(resp); });
});
const waitFor = (sock, event, ms = 5000) => new Promise((resolve, reject) => {
  const t = setTimeout(() => reject(new Error(`Timeout: ${event}`)), ms);
  sock.once(event, (d) => { clearTimeout(t); resolve(d); });
});

function makeReactor(sock, botId, presets, script, delayMs) {
  let lastSig = null; let pending = null;
  const pick = (kind, name) => presets?.[kind]?.[name] || null;
  const actionFor = (state) => {
    if (!state?.players) return null;
    // discard interrupt
    if (state.pendingDiscards?.[botId]) { const fn = pick('discard', script.onDiscard || 'highest'); return fn ? fn(state, botId) : null; }
    const pt = state.pendingTrade;
    if (pt && pt.proposerId !== botId && (!pt.targetIds || pt.targetIds.includes(botId))) {
      const fn = pick('trade', script.onTradeOffer || 'reject'); return fn ? fn(state, botId) : null;
    }
    const current = Array.isArray(state.players) ? state.players[state.currentPlayerIndex] : null;
    const isMyTurn = current ? current.id === botId : state.turn === botId;
    if (!isMyTurn) return null;
    if (state.phase === 'SETUP_ROUND_1' || state.phase === 'SETUP_ROUND_2') { const fn = pick('setup', script.onSetup || 'first-legal'); return fn ? fn(state, botId) : null; }
    const fn = pick('turn', script.onMyTurn || 'minimal'); return fn ? fn(state, botId) : null;
  };
  return {
    onState(state) {
      if (pending) return;
      const action = actionFor(state); if (!action) return;
      const sig = JSON.stringify(action); if (sig === lastSig) return; lastSig = sig;
      pending = setTimeout(() => { pending = null; try { sock.emit(CLIENT_EVENTS.GAME_ACTION, action); } catch (e) { console.warn('[liveSession] emit failed', e); } }, delayMs);
    },
    cancel() { if (pending) { clearTimeout(pending); pending = null; } },
  };
}

/**
 * @param scenario  resolved scenario (from devRegistry.getScenario)
 * @param opts      { hostPlayerId, seed, speed }
 * @returns         { roomId, room, gameState, stop() }
 */
export async function startLiveSession(scenario, { hostPlayerId, seed, speed = 700, signal }) {
  const seatCount = scenario.seats.length;
  const botCount = seatCount - 1;
  const observerCount = scenario.observers?.length ?? 0;
  let roomId = null;
  const bots = [];
  const guests = [];
  let stopped = false;
  const stop = () => {
    if (stopped) return;
    stopped = true;
    if (roomId) emitSocketMaintenance(CLIENT_EVENTS.DEV_DESTROY_ROOM, {
      gameType: scenario.gameId,
      roomId,
    });
    for (const guest of guests) {
      try { guest.reactor?.cancel(); } catch { /* noop */ }
      try { guest.sock.removeAllListeners(); guest.sock.disconnect(); } catch { /* noop */ }
    }
  };
  const checkAborted = () => {
    if (!signal?.aborted) return;
    const error = new Error('Live scenario cancelled');
    error.name = 'AbortError';
    throw error;
  };
  const checked = async (promise) => {
    const value = await promise;
    checkAborted();
    return value;
  };

  try {
    checkAborted();
    const created = await emitAck(socket, CLIENT_EVENTS.JOIN_OR_CREATE_ROOM, { roomId: null, playerName: scenario.seats[0].name, gameType: scenario.gameId, devScenario: true });
    if (!created?.success) throw new Error(created?.error || 'Create failed');
    roomId = created.room.id;
    checkAborted();

    const settled = waitFor(socket, SERVER_EVENTS.ROOM_UPDATED);
    // Keep the real room's variants/mode consistent with the replay seed, so
    // a restart of a live scenario uses the same rules as its displayed state.
    socket.emit(CLIENT_EVENTS.CHANGE_SETTINGS, { ...scenario.seed?.replay?.settings, maxPlayers: seatCount });
    await checked(settled);

    const baseUrl = window.location.origin;
    for (let i = 0; i < botCount + observerCount; i++) {
      const isBot = i < botCount;
      const playerName = isBot ? scenario.seats[i + 1].name : scenario.observers[i - botCount].name;
      const response = await checked(fetch('/api/dev/session'));
      if (!response.ok) throw new Error(`Guest session failed: ${response.status}`);
      const { playerId: botId, session } = await checked(response.json());
      const sock = ioc(baseUrl, { auth: { developmentSession: session }, transports: ['websocket'], forceNew: true, reconnection: false });
      const bot = { sock, botId };
      guests.push(bot);
      if (isBot) bots.push(bot);
      await checked(new Promise((resolve, reject) => {
        const timer = setTimeout(() => reject(new Error(`Guest ${i} connect timeout`)), 3000);
        sock.once('connect', () => { clearTimeout(timer); resolve(); });
        sock.once('connect_error', (error) => { clearTimeout(timer); reject(error); });
      }));
      const joined = await checked(emitAck(sock, CLIENT_EVENTS.JOIN_OR_CREATE_ROOM, { roomId, playerName, gameType: scenario.gameId }));
      if (!joined?.success) throw new Error(`Guest ${i} join failed: ${joined?.error}`);
      if (isBot) {
        const seated = await checked(emitAck(sock, CLIENT_EVENTS.TAKE_SEAT, { seatIndex: i + 1 }));
        if (!seated?.success) throw new Error(`Bot ${i} seat failed: ${seated?.error}`);
      }
    }

    const hostSeated = await checked(emitAck(socket, CLIENT_EVENTS.TAKE_SEAT, { seatIndex: 0 }));
    if (!hostSeated?.success) throw new Error(hostSeated?.error || 'Host seat failed');
    const [startAck, startedPayload] = await checked(Promise.all([
      emitAck(socket, CLIENT_EVENTS.START_GAME, {}),
      waitFor(socket, SERVER_EVENTS.GAME_STARTED, 5000),
    ]));
    if (!startAck?.success) throw new Error(startAck?.error || 'Start failed');
    let finalState = startedPayload.gameState;
    const room = startedPayload.room;

    if (scenario.seed?.replay || scenario.seed?.state) {
      const ids = assignIds(seatCount, { mode: 'live', myId: hostPlayerId, botIds: bots.map((bot) => bot.botId) });
      // redact:false: this becomes authoritative server state and is redacted on broadcast.
      const { finalState: seeded } = await checked(runScenario(scenario.gameId, scenario, { ids, viewerId: hostPlayerId, seed, redact: false }));
      const echo = waitFor(socket, SERVER_EVENTS.GAME_STATE_UPDATED, 3000);
      socket.emit(CLIENT_EVENTS.DEV_SEED_STATE, { roomId, gameType: scenario.gameId, gameState: seeded });
      finalState = await checked(echo);
    }

    for (let i = 0; i < bots.length; i++) {
      const bot = bots[i];
      const script = scenario.bots?.[i + 1] || {};
      const reactor = makeReactor(bot.sock, bot.botId, scenario.presets, script, speed);
      bot.reactor = reactor;
      bot.sock.on(SERVER_EVENTS.GAME_STATE_UPDATED, (state) => reactor.onState(state));
    }

    return { roomId, room, gameState: finalState, stop };
  } catch (error) {
    stop();
    throw error;
  }
}
