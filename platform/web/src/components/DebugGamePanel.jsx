/**
 * DebugGamePanel — DEV-only lobby panel: spawn a real game with scripted
 * bot opponents.
 *
 * Sibling of DevPreviewPanel — preview is static (no server), debug is
 * dynamic (real server + bots). One click here orchestrates:
 *   1. Create a room as the human host
 *   2. CHANGE_SETTINGS maxPlayers to 1 + botCount
 *   3. Spawn N bot sockets that auto-join + take seats
 *   4. Human takes seat 0
 *   5. START_GAME and await GAME_STARTED
 *   6. If scenario has a seed, emit DEV_SEED_STATE so the game jumps to
 *      the target snapshot
 *   7. Navigate to the game page; bots continue reacting in the background
 *
 * Bots stay alive until the user clicks "Stop bots" or starts a new debug
 * session (module-level singleton).
 */

import { useEffect, useMemo, useState } from 'react';
import { useNavigate } from 'react-router-dom';
import { Bot, X } from 'lucide-react';
import { GAME_REGISTRY } from '@shared/game-registry';
import { socket } from '@services/socket';
import { useIdentity } from '@hooks/useIdentity';
import { listDebugScenarios, spawnDebugSession, buildSeedState, expectedSeatCount } from '@/lib/debugBots';

// Module-level so a navigation away + back doesn't lose handle to running bots.
let runningSession = null;

function emitAck(event, payload, timeoutMs = 4000) {
    return new Promise((resolve, reject) => {
        const t = setTimeout(() => reject(new Error(`Ack timeout: ${event}`)), timeoutMs);
        socket.emit(event, payload, (resp) => { clearTimeout(t); resolve(resp); });
    });
}
function waitFor(event, timeoutMs = 4000) {
    return new Promise((resolve, reject) => {
        const t = setTimeout(() => reject(new Error(`Timeout: ${event}`)), timeoutMs);
        socket.once(event, (d) => { clearTimeout(t); resolve(d); });
    });
}

export function DebugGamePanel() {
    if (!import.meta.env.DEV) return null;

    const navigate = useNavigate();
    const hostPlayerId = useIdentity();

    // Only games with a debugBot.js show up here.
    const supportedGames = useMemo(
        () => GAME_REGISTRY.filter(g => listDebugScenarios(g.id).length > 0),
        []
    );

    const [gameId, setGameId] = useState(supportedGames[0]?.id || '');
    const scenarios = useMemo(() => listDebugScenarios(gameId), [gameId]);
    const [scenarioId, setScenarioId] = useState(scenarios[0]?.id || '');
    const [botCount, setBotCount] = useState(1);
    const [status, setStatus] = useState('idle');     // 'idle' | 'starting' | 'running' | 'error'
    const [error, setError] = useState(null);
    // re-render flag so the "Stop bots" button reflects module-level state
    const [, setTick] = useState(0);

    // Keep scenario selection in sync when gameId changes.
    useEffect(() => {
        if (!scenarios.find(s => s.id === scenarioId)) {
            setScenarioId(scenarios[0]?.id || '');
        }
    }, [scenarios, scenarioId]);

    // If the selected scenario has a seed, botCount is fixed by the seed's
    // player array length (seedSeats - 1). Lock the input in that case.
    const seedSeats = expectedSeatCount(gameId, scenarioId);
    const lockedBotCount = seedSeats != null ? seedSeats - 1 : null;
    useEffect(() => {
        if (lockedBotCount != null && botCount !== lockedBotCount) {
            setBotCount(lockedBotCount);
        }
    }, [lockedBotCount, botCount]);

    const stopRunning = () => {
        if (runningSession) {
            try { runningSession.stop(); } catch { /* noop */ }
            runningSession = null;
        }
        setStatus('idle');
        setTick(t => t + 1);
    };

    const start = async () => {
        if (status === 'starting') return;
        stopRunning();
        setError(null);
        setStatus('starting');
        try {
            const playerName = `Debug Host`;
            const created = await emitAck('JOIN_OR_CREATE_ROOM', {
                roomId: null, playerName, gameType: gameId,
            });
            if (!created?.success) throw new Error(created?.error || 'Create failed');
            const roomId = created.room.id;

            // Resize room then wait for the broadcast that confirms it.
            const settled = waitFor('ROOM_UPDATED');
            socket.emit('CHANGE_SETTINGS', { maxPlayers: 1 + botCount });
            await settled;

            const session = await spawnDebugSession({
                gameId, scenarioId, botCount, hostRoomId: roomId, hostPlayerId,
            });
            runningSession = session;

            await emitAck('TAKE_SEAT', { seatIndex: 0 });
            const started = waitFor('GAME_STARTED', 5000);
            const startAck = await emitAck('START_GAME', {});
            if (!startAck?.success) throw new Error(startAck?.error || 'Start failed');
            const startedPayload = await started;
            let finalState = startedPayload.gameState;

            // Optional state seed — wait for the broadcast triggered by it so
            // the navigation hands Game.jsx the post-seed state, not the
            // pre-seed one (avoids a brief flicker of the unseeded board).
            const seed = buildSeedState({
                gameId, scenarioId, hostPlayerId,
                botIds: session.botIds,
            });
            if (seed) {
                const seedBroadcast = waitFor('GAME_STATE_UPDATED', 2000);
                socket.emit('DEV_SEED_STATE', { roomId, gameType: gameId, gameState: seed });
                finalState = await seedBroadcast;
            }

            setStatus('running');
            // Match Room.jsx's hand-off contract — Game.jsx pulls
            // initialGameState + initialRoomData from location.state.
            navigate(`/${gameId}/${roomId}/play`, {
                state: { gameState: finalState, room: startedPayload.room },
            });
        } catch (e) {
            console.error('[debug-game] start failed', e);
            setError(e.message || String(e));
            stopRunning();
            setStatus('error');
        }
    };

    if (supportedGames.length === 0) {
        return null;   // no game has a debugBot.js — hide panel entirely
    }

    return (
        <div className="mt-6">
            <div className="mb-3 flex items-center gap-2 text-emerald-700 dark:text-emerald-400">
                <Bot size={16} />
                <span className="text-sm font-bold uppercase tracking-wider">Debug Game · 真实引擎 + 脚本机器人</span>
                <span className="text-[10px] font-bold px-1.5 py-0.5 rounded bg-emerald-100 text-emerald-700 dark:bg-emerald-950 dark:text-emerald-400">
                    dev only
                </span>
            </div>

            <div className="rounded-xl border border-dashed border-emerald-400/50 dark:border-emerald-500/30 p-4 bg-white/40 dark:bg-emerald-950/10">
                <div className="grid grid-cols-1 sm:grid-cols-3 gap-3 mb-3">
                    <label className="flex flex-col gap-1 text-xs font-bold text-neutral-700 dark:text-neutral-300">
                        游戏
                        <select
                            value={gameId}
                            onChange={(e) => setGameId(e.target.value)}
                            className="px-2 py-1.5 rounded-lg border border-neutral-300 bg-white text-sm font-normal dark:bg-neutral-900 dark:border-neutral-700 dark:text-neutral-200"
                        >
                            {supportedGames.map(g => (
                                <option key={g.id} value={g.id}>{g.icon} {g.name_ch}</option>
                            ))}
                        </select>
                    </label>
                    <label className="flex flex-col gap-1 text-xs font-bold text-neutral-700 dark:text-neutral-300 sm:col-span-2">
                        场景
                        <select
                            value={scenarioId}
                            onChange={(e) => setScenarioId(e.target.value)}
                            className="px-2 py-1.5 rounded-lg border border-neutral-300 bg-white text-sm font-normal dark:bg-neutral-900 dark:border-neutral-700 dark:text-neutral-200"
                        >
                            {scenarios.map(s => (
                                <option key={s.id} value={s.id}>{s.label || s.id}</option>
                            ))}
                        </select>
                    </label>
                </div>
                <div className="flex items-center gap-3 mb-3">
                    <label className="flex items-center gap-2 text-xs font-bold text-neutral-700 dark:text-neutral-300">
                        机器人:
                        <input
                            type="number"
                            min={1} max={3}
                            value={botCount}
                            disabled={lockedBotCount != null}
                            onChange={(e) => setBotCount(Math.max(1, Math.min(3, Number(e.target.value) || 1)))}
                            className="w-14 px-2 py-1 rounded-lg border border-neutral-300 bg-white text-sm font-normal disabled:opacity-60 disabled:cursor-not-allowed dark:bg-neutral-900 dark:border-neutral-700 dark:text-neutral-200"
                        />
                    </label>
                    {scenarios.find(s => s.id === scenarioId)?.seedScenarioId && (
                        <span className="text-[10px] text-emerald-700 dark:text-emerald-400 italic">
                            ⤷ 跳过开局，直接 seed（机器人数由 seed 锁定）
                        </span>
                    )}
                </div>
                {scenarios.find(s => s.id === scenarioId)?.description && (
                    <div className="text-[11px] text-neutral-500 dark:text-neutral-500 mb-3 leading-snug">
                        {scenarios.find(s => s.id === scenarioId).description}
                    </div>
                )}
                <div className="flex items-center gap-2">
                    <button
                        type="button"
                        onClick={start}
                        disabled={status === 'starting' || !scenarioId}
                        className="px-4 py-1.5 rounded-lg bg-emerald-600 hover:bg-emerald-700 text-white text-sm font-bold disabled:opacity-50 disabled:cursor-not-allowed transition-colors"
                    >
                        {status === 'starting' ? '启动中…' : '🚀 开局'}
                    </button>
                    {runningSession && (
                        <button
                            type="button"
                            onClick={stopRunning}
                            className="px-3 py-1.5 rounded-lg border border-emerald-300 text-emerald-700 hover:bg-emerald-50 dark:border-emerald-700 dark:text-emerald-400 dark:hover:bg-emerald-950/40 text-xs font-bold flex items-center gap-1 transition-colors"
                            title="断开所有机器人"
                        >
                            <X size={12} /> 停止机器人
                        </button>
                    )}
                </div>
                {error && (
                    <div className="mt-2 text-xs text-red-600 dark:text-red-400 font-medium">
                        {error}
                    </div>
                )}
            </div>
        </div>
    );
}
