// ─────────────────────────────────────────────────────────────────────────
// Debug bots — DEV-only framework that spawns scripted opponents
// ─────────────────────────────────────────────────────────────────────────
// Each "bot" is a real socket.io-client connection in this browser tab. The
// server treats them like any other player; no production code path changes.
//
// Per-game logic lives in `games/<id>/frontend/debugBot.js` (auto-discovered
// via Vite glob). The framework just routes state updates to the right
// preset name on the right trigger.
//
// Public API:
//   spawnDebugSession({ gameId, scenarioId, botCount, hostRoomId })  →  { stop }
//   listDebugScenarios(gameId)  →  Array<{ id, label, description }>
//   getDebugBot(gameId)         →  per-game module (or null)
//
// All callers are gated by `import.meta.env.DEV`; Vite tree-shakes the
// glob and this module out of production builds when unused.

import { io as ioc } from 'socket.io-client';
import { getAllPreviewScenarios } from './previewRegistry.js';

// Match previewRegistry's relative climb.
const BOT_MODULES = import.meta.glob('../../../../games/*/frontend/debugBot.js', { eager: true });

function folderFromPath(p) {
    const m = p.match(/games\/([^/]+)\//);
    return m ? m[1] : null;
}
function gameIdToFolder(gameId) {
    // Folder names use hyphens; registry IDs may use underscores.
    return gameId.replace(/_/g, '-');
}

/** Returns the per-game bot module (default export) or null. */
export function getDebugBot(gameId) {
    const folder = gameIdToFolder(gameId);
    for (const [path, mod] of Object.entries(BOT_MODULES)) {
        if (folderFromPath(path) === folder) return mod.default || null;
    }
    return null;
}

/** Returns [{ id, label, description, seedScenarioId, botScript }] for a game. */
export function listDebugScenarios(gameId) {
    const bot = getDebugBot(gameId);
    if (!bot?.scenarios) return [];
    return Object.entries(bot.scenarios).map(([id, sc]) => ({ id, ...sc }));
}

/**
 * Number of seats the seeded snapshot expects (host + bots).
 * Returns null when the scenario has no seed — caller is free to pick botCount.
 *
 * Important: a seeded snapshot has a fixed `players.length`. If the live room
 * is smaller, the extra slots in the seed are "ghost" players whose turns
 * will never advance. So when a seed is present, botCount MUST equal
 * seatCount - 1.
 */
export function expectedSeatCount(gameId, scenarioId) {
    const bot = getDebugBot(gameId);
    const sc = bot?.scenarios?.[scenarioId];
    if (!sc?.seedScenarioId) return null;
    const previews = getAllPreviewScenarios('debug-placeholder', 'A')
        .filter(p => p.gameId === gameId);
    const match = previews.find(p => p.id === sc.seedScenarioId);
    return match?.gameState?.players?.length || null;
}

// ─── Internals ───────────────────────────────────────────────────────────

const ACTION_DELAY_MS = 700;   // gap between bot actions for visibility

function makeBotId(seatIndex, roomId) {
    const slug = String(roomId || 'x').slice(0, 8);
    return `bot-${seatIndex}-${slug}`;
}

function emitAck(sock, event, payload, timeoutMs = 3000) {
    return new Promise((resolve, reject) => {
        const t = setTimeout(() => reject(new Error(`Ack timeout: ${event}`)), timeoutMs);
        sock.emit(event, payload, (resp) => { clearTimeout(t); resolve(resp); });
    });
}

/**
 * Resolve the preset function for a given trigger from the game's bot module.
 * `kind` is one of 'turn' | 'trade' | 'discard' | 'setup'.
 */
function preset(bot, kind, name) {
    return bot?.presets?.[kind]?.[name] || null;
}

/**
 * Returns true if this bot is the one the engine is currently waiting on.
 * Decides which preset bucket to invoke.
 */
function botActionFor(state, botId, botModule, script) {
    if (!state || !state.players) return null;
    const phase = state.phase;
    const current = state.players[state.currentPlayerIndex];
    const isMyTurn = current?.id === botId;

    // ── Interrupts directed at me, regardless of whose turn it is ──
    if (phase === 'WAIT_DISCARD' && state.pendingDiscards?.[botId]) {
        const fn = preset(botModule, 'discard', script.onDiscard || 'random');
        return fn ? fn(state, botId) : null;
    }
    const pt = state.pendingTrade;
    if (pt && pt.proposerId !== botId &&
        (!pt.targetIds || pt.targetIds.includes(botId))) {
        const fn = preset(botModule, 'trade', script.onTradeOffer || 'reject');
        return fn ? fn(state, botId) : null;
    }

    // ── My own turn ──
    if (!isMyTurn) return null;
    if (phase === 'SETUP_ROUND_1' || phase === 'SETUP_ROUND_2') {
        const fn = preset(botModule, 'setup', script.onSetup || 'first-legal');
        return fn ? fn(state, botId) : null;
    }
    const fn = preset(botModule, 'turn', script.onMyTurn || 'minimal');
    return fn ? fn(state, botId) : null;
}

/** A bot's per-event reactor, instantiated per spawned bot. */
function makeBotReactor(sock, botId, botModule, script) {
    // Skip if we already responded to the action that produced this state — keeps
    // the bot from re-firing on its own broadcast echo (state shape changes after
    // engine processing, but if the bot's preset is idempotent and the engine
    // rejected the last action, we'd spin). Stamp = type-q-r-vertex-edge.
    let lastSig = null;
    let pending = null;   // setTimeout handle, cleared on stop

    return {
        onState(state) {
            if (pending) return;   // already queued an action
            const action = botActionFor(state, botId, botModule, script);
            if (!action) return;
            const sig = JSON.stringify(action);
            if (sig === lastSig) return;
            lastSig = sig;
            pending = setTimeout(() => {
                pending = null;
                try { sock.emit('GAME_ACTION', action); }
                catch (e) { console.warn('[debugBot] emit failed', e); }
            }, ACTION_DELAY_MS);
        },
        cancel() {
            if (pending) { clearTimeout(pending); pending = null; }
        },
    };
}

// ─── Public entrypoint ──────────────────────────────────────────────────

/**
 * Spawn `botCount` scripted bots that auto-join the room at `hostRoomId` and
 * follow the per-game scenario's bot script. Returns a `stop()` cleanup fn.
 *
 * After bots are seated, the caller (lobby UI) is expected to navigate to
 * the room page and click START_GAME normally. Once the game is in 'playing',
 * the framework will (a) optionally seed state via DEV_SEED_STATE if the
 * scenario has a seedScenarioId, then (b) the bots start reacting.
 *
 * @param {object} args
 * @param {string} args.gameId         — registry game id, e.g. 'catan'
 * @param {string} args.scenarioId     — key from per-game scenarios map
 * @param {number} args.botCount       — N (between 1 and maxPlayers-1)
 * @param {string} args.hostRoomId     — room id the human just created
 * @param {string} args.hostPlayerId   — human's playerId (for seed remapping)
 * @returns {Promise<{ stop: () => void }>}
 */
export async function spawnDebugSession({
    gameId, scenarioId, botCount, hostRoomId, hostPlayerId,
}) {
    if (!import.meta.env.DEV) {
        throw new Error('Debug bots are only available in dev builds');
    }
    const botModule = getDebugBot(gameId);
    if (!botModule) throw new Error(`No debugBot.js for game '${gameId}'`);
    const scenario = botModule.scenarios?.[scenarioId];
    if (!scenario) throw new Error(`Unknown scenario '${scenarioId}' for ${gameId}`);

    const baseUrl = window.location.origin;
    const bots = [];

    // 1. Spawn N bot connections + join the room.
    for (let i = 0; i < botCount; i++) {
        const botId = makeBotId(i + 1, hostRoomId);
        const sock = ioc(baseUrl, {
            auth: { playerId: botId },
            transports: ['websocket'],
            forceNew: true,
            reconnection: false,
        });
        await new Promise((resolve, reject) => {
            const t = setTimeout(() => reject(new Error(`Bot ${i} connect timeout`)), 3000);
            sock.once('connect', () => { clearTimeout(t); resolve(); });
            sock.once('connect_error', (e) => { clearTimeout(t); reject(e); });
        });
        const joinResp = await emitAck(sock, 'JOIN_OR_CREATE_ROOM', {
            roomId: hostRoomId,
            playerName: `Bot ${i + 1}`,
            gameType: gameId,
        });
        if (!joinResp?.success) {
            try { sock.disconnect(); } catch { /* noop */ }
            throw new Error(`Bot ${i} join failed: ${joinResp?.error}`);
        }
        // Bots take the lowest unoccupied seat. Seat 0 is the host (human).
        await emitAck(sock, 'TAKE_SEAT', { seatIndex: i + 1 });
        bots.push({ sock, botId, reactor: null });
    }

    // 2. Wire each bot's reactor — but DO NOT start emitting until GAME_STARTED.
    //    Seeding (if requested) happens after GAME_STARTED on the host side.
    let started = false;
    for (const b of bots) {
        b.reactor = makeBotReactor(b.sock, b.botId, botModule, scenario.botScript);
        b.sock.on('GAME_STARTED', () => {
            started = true;
            // Defer first reaction to give the host time to send DEV_SEED_STATE,
            // which produces another GAME_STATE_UPDATED that we'll react to.
        });
        b.sock.on('GAME_STATE_UPDATED', (state) => {
            if (!started) return;
            b.reactor.onState(state);
        });
    }

    // 3. Return cleanup handle. Seeding is the panel's job (it has the
    //    human's socket which is the host) via DEV_SEED_STATE.
    return {
        botIds: bots.map(b => b.botId),
        stop() {
            for (const b of bots) {
                try { b.reactor?.cancel(); } catch { /* noop */ }
                try { b.sock.removeAllListeners(); b.sock.disconnect(); } catch { /* noop */ }
            }
        },
    };
}

/**
 * Build a seeded gameState by remapping a preview scenario's player IDs to the
 * real session player IDs. Returns null if the scenario has no seed.
 *
 * Preview scenarios are constructed with two abstract seats ({ A, B }) per
 * `getPreviewScenarios({ A, B })`. For debug bots, seat 0 is the human and
 * seats 1..N are bots. We bind seat 0 → A, seat 1 → B, and assign any extra
 * seats (≥ 2) by remapping any remaining placeholder IDs in the scenario's
 * players[] array (those are the C/D slots present in 3-4 player scenarios).
 */
export function buildSeedState({ gameId, scenarioId, hostPlayerId, botIds }) {
    const botModule = getDebugBot(gameId);
    const seedId = botModule?.scenarios?.[scenarioId]?.seedScenarioId;
    if (!seedId) return null;
    // Re-derive preview scenarios bound to seat 0 = host, seat 1 = first bot.
    const previews = getAllPreviewScenarios(hostPlayerId, 'A')
        .filter(p => p.gameId === gameId);
    const match = previews.find(p => p.id === seedId);
    if (!match) return null;
    const state = JSON.parse(JSON.stringify(match.gameState));

    // The preview's player[0] was bound to hostPlayerId via { A: host }, so
    // its players[0].id should match. Remap the remaining slots so each
    // expected bot is on seat (index 1..N).
    if (Array.isArray(state.players)) {
        for (let i = 0; i < state.players.length; i++) {
            if (i === 0) continue;   // host — already bound
            const realId = botIds[i - 1];
            if (!realId) continue;
            state.players[i].id = realId;
        }
    }
    // Some scenarios stash IDs in subfields (longestRoad.holderId, pendingTrade,
    // endGameStats.vpBreakdown). Best-effort substitute by traversing top-level
    // fields and remapping any matching preview-* placeholders.
    const oldIds = (match.gameState.players || []).map(p => p.id);
    const newIds = state.players.map(p => p.id);
    const mapId = (id) => {
        const idx = oldIds.indexOf(id);
        return idx >= 0 ? newIds[idx] : id;
    };
    const remap = (obj) => {
        if (!obj || typeof obj !== 'object') return;
        for (const k of Object.keys(obj)) {
            const v = obj[k];
            if (typeof v === 'string' && oldIds.includes(v)) obj[k] = mapId(v);
            else if (typeof v === 'object') remap(v);
        }
    };
    remap(state);
    return state;
}
