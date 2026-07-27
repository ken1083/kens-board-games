// platform/web/src/lib/dev/liveSession.js
// DEV-only. Creates a real room, spawns deterministic bots, starts the game,
// then seeds it with a replay-derived final state (real ids baked in → no remap).
import { io as ioc } from 'socket.io-client';
import { socket } from '@services/socket';
import { CLIENT_EVENTS, SERVER_EVENTS } from '@shared/events';
import { runScenario } from './engineRunner.js';
import { assignIds } from './devRegistry.js';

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
export async function startLiveSession(scenario, { hostPlayerId, seed, speed = 700 }) {
  const seatCount = scenario.seats.length;
  const botCount = seatCount - 1;

  const created = await emitAck(socket, CLIENT_EVENTS.JOIN_OR_CREATE_ROOM, { roomId: null, playerName: 'Debug Host', gameType: scenario.gameId });
  if (!created?.success) throw new Error(created?.error || 'Create failed');
  const roomId = created.room.id;

  const settled = waitFor(socket, SERVER_EVENTS.ROOM_UPDATED);
  socket.emit(CLIENT_EVENTS.CHANGE_SETTINGS, { maxPlayers: seatCount });
  await settled;

  const baseUrl = window.location.origin;
  const bots = [];
  for (let i = 0; i < botCount; i++) {
    const response = await fetch('/api/dev/session');
    if (!response.ok) throw new Error(`Bot session failed: ${response.status}`);
    const { playerId: botId, session } = await response.json();
    const sock = ioc(baseUrl, { auth: { developmentSession: session }, transports: ['websocket'], forceNew: true, reconnection: false });
    await new Promise((resolve, reject) => { const t = setTimeout(() => reject(new Error(`Bot ${i} connect timeout`)), 3000); sock.once('connect', () => { clearTimeout(t); resolve(); }); sock.once('connect_error', reject); });
    const jr = await emitAck(sock, CLIENT_EVENTS.JOIN_OR_CREATE_ROOM, { roomId, playerName: `Bot ${i + 1}`, gameType: scenario.gameId });
    if (!jr?.success) { sock.disconnect(); throw new Error(`Bot ${i} join failed: ${jr?.error}`); }
    await emitAck(sock, CLIENT_EVENTS.TAKE_SEAT, { seatIndex: i + 1 });
    bots.push({ sock, botId });
  }

  await emitAck(socket, CLIENT_EVENTS.TAKE_SEAT, { seatIndex: 0 });
  const started = waitFor(socket, SERVER_EVENTS.GAME_STARTED, 5000);
  const startAck = await emitAck(socket, CLIENT_EVENTS.START_GAME, {});
  if (!startAck?.success) throw new Error(startAck?.error || 'Start failed');
  const startedPayload = await started;
  let finalState = startedPayload.gameState;
  let room = startedPayload.room;

  // Seed (replay-derived; real ids already in place).
  if (scenario.seed?.replay || scenario.seed?.state) {
    const ids = assignIds(seatCount, { mode: 'live', myId: hostPlayerId, botIds: bots.map((b) => b.botId) });
    // redact:false — this becomes the server's AUTHORITATIVE gameState; the server
    // redacts per player on broadcast. A redacted seed would strip devDeck / zero
    // opponent resources and corrupt live play.
    const { finalState: seeded } = await runScenario(scenario.gameId, scenario, { ids, viewerId: hostPlayerId, seed, redact: false });
    const echo = waitFor(socket, SERVER_EVENTS.GAME_STATE_UPDATED, 3000);
    socket.emit(CLIENT_EVENTS.DEV_SEED_STATE, { roomId, gameType: scenario.gameId, gameState: seeded });
    finalState = await echo;
  }

  // Wire bot reactors after seeding. Bot i (0-based) occupies seat i+1.
  for (let i = 0; i < bots.length; i++) {
    const b = bots[i];
    const script = scenario.bots?.[i + 1] || {};
    const reactor = makeReactor(b.sock, b.botId, scenario.presets, script, speed);
    b.reactor = reactor;
    b.sock.on(SERVER_EVENTS.GAME_STATE_UPDATED, (s) => reactor.onState(s));
  }

  return {
    roomId, room, gameState: finalState,
    stop() { for (const b of bots) { try { b.reactor?.cancel(); } catch { /* noop */ } try { b.sock.removeAllListeners(); b.sock.disconnect(); } catch { /* noop */ } } },
  };
}
