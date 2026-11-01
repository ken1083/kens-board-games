import { useEffect, useLayoutEffect, useMemo, useRef, useState } from 'react';
import { Link, useNavigate, useParams, useSearchParams } from 'react-router';
import { AlertTriangle } from 'lucide-react';
import { getEnabledGames } from '@shared/game-registry';
import { SERVER_EVENTS } from '@shared/events';
import { useIdentity } from '@hooks/useIdentity';
import { setPreviewMode } from '../core/services/socket';
import {
    assignIds,
    findCanonicalGame,
    getInitialScenarioFrameIndex,
    getScenario,
    getScenarioModes,
    normalizeScenarioSearchParams,
    resolveScenarioMembers,
} from '../lib/dev/devRegistry.js';
import { runScenario } from '../lib/dev/engineRunner.js';
import { injectInbound } from '../lib/dev/devChannel.js';
import { scheduleLiveStart, startLiveSession } from '../lib/dev/liveSession.js';
import GameMount from '../components/GameMount';
import { DevScenarioControls } from '../components/DevScenarioControls.jsx';
import { getLazyGameComponent } from '../lib/lazyGameComponent';

const actionClass = 'min-h-11 rounded-xl px-4 inline-flex items-center justify-center text-sm font-semibold focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-red-500';

export function DevScenarioError({ message, onRetry }) {
    return (
        <main className="min-h-[100dvh] bg-slate-100 px-4 flex items-center justify-center dark:bg-slate-950">
            <section className="w-full max-w-lg rounded-2xl border border-red-200 bg-white p-6 text-center shadow-sm dark:border-red-900/60 dark:bg-slate-900">
                <AlertTriangle size={30} aria-hidden="true" className="mx-auto mb-3 text-red-600 dark:text-red-400" />
                <h1 className="text-xl font-bold text-slate-950 dark:text-white">Dev scenario error</h1>
                <pre className="my-4 whitespace-pre-wrap break-words font-mono text-sm text-slate-600 dark:text-slate-300">{message}</pre>
                <div className="flex flex-wrap justify-center gap-2">
                    <Link to="/dev" className={`${actionClass} bg-slate-900 text-white dark:bg-slate-100 dark:text-slate-900`}>Back to workbench</Link>
                    <button type="button" onClick={onRetry} className={`${actionClass} border border-slate-300 text-slate-800 dark:border-slate-600 dark:text-slate-100`}>Retry</button>
                </div>
            </section>
        </main>
    );
}

export default function DevScenario() {
    const { gameId, scenarioId } = useParams();
    const [params, setParams] = useSearchParams();
    const navigate = useNavigate();
    const myId = useIdentity();
    const games = useMemo(() => getEnabledGames(), []);
    const gameDef = useMemo(() => findCanonicalGame(games, gameId), [games, gameId]);
    const baseScenario = useMemo(() => (gameDef ? getScenario(gameDef.id, scenarioId) : null), [gameDef, scenarioId]);
    const paramsKey = params.toString();
    const normalized = baseScenario
        ? normalizeScenarioSearchParams(baseScenario, params)
        : { options: { mode: 'view', seat: 0, seed: undefined, speed: 700 }, params };
    const options = normalized.options;
    const canonicalParamsKey = normalized.params.toString();
    const { mode, seat, seed, speed, players, observers } = options;
    const scenario = useMemo(() => baseScenario
        ? resolveScenarioMembers(baseScenario, { mode, seat, players, observers })
        : null, [baseScenario, mode, seat, players, observers]);

    const [error, setError] = useState(null);
    const [ready, setReady] = useState(false);
    const [mount, setMount] = useState(null);
    const [frameIndex, setFrameIndex] = useState(0);
    const [frameCount, setFrameCount] = useState(1);
    const [isPlaying, setIsPlaying] = useState(false);
    const [runKey, setRunKey] = useState(0);
    const requestKey = JSON.stringify([gameId, scenarioId, paramsKey, runKey, myId]);
    const previewMode = mode !== 'live';
    const liveRef = useRef(null);
    const timerRef = useRef(null);
    const kickoffRef = useRef(null);
    const stepperRef = useRef(null);

    // Keep preview protection active across replay reloads and before any
    // game's passive socket subscriptions run. Only mode/route exit changes it.
    useLayoutEffect(() => {
        setPreviewMode(previewMode);
        return () => setPreviewMode(false);
    }, [previewMode]);

    useEffect(() => {
        let cancelled = false;
        const abortController = new AbortController();
        clearInterval(timerRef.current);
        kickoffRef.current?.();
        kickoffRef.current = null;
        setError(null);
        setReady(false);
        setMount(null);
        setFrameIndex(0);
        setFrameCount(1);
        setIsPlaying(false);

        if (gameDef && gameDef.id !== gameId) {
            navigate(`/dev/${gameDef.id}/${scenarioId}?${paramsKey}`, { replace: true });
            return undefined;
        }
        if (!gameDef || !scenario) {
            setError(`Unknown scenario ${gameId}/${scenarioId}`);
            return undefined;
        }
        if (canonicalParamsKey !== paramsKey) {
            setParams(canonicalParamsKey, { replace: true });
            return undefined;
        }

        async function load() {
            try {
                if (mode === 'live') {
                    const session = await startLiveSession(scenario, {
                        hostPlayerId: myId, seed, speed, signal: abortController.signal,
                    });
                    if (cancelled) {
                        session.stop();
                        return;
                    }
                    liveRef.current = session;
                    setMount({
                        requestKey,
                        gameDef,
                        initialGameState: session.gameState,
                        initialRoomData: session.room,
                    });
                    setReady(true);
                    return;
                }

                const ids = assignIds(scenario.seats.length, { mode, seat, myId });
                const observers = scenario.observers
                    .map((observer, index) => ({
                        ...observer, playerId: seat === 'spectator' && index === 0 ? myId : `dev-observer-${index}`,
                        seated: false, seatIndex: null, online: observer.online !== false,
                    }));
                const room = {
                    id: 'DEV', gameType: gameDef.id, status: 'playing',
                    hostId: observers.find(observer => observer.isHost)?.playerId ?? ids[0],
                    settings: { ...scenario.seed?.replay?.settings, maxPlayers: players },
                    players: [...scenario.seats.map((player, index) => ({
                        playerId: ids[index], name: player.name, seated: true, seatIndex: index, online: true,
                    })), ...observers],
                };
                const { frames } = await runScenario(gameDef.id, scenario, {
                    ids, viewerId: seat === 'spectator' ? myId : ids[seat], seed,
                });
                if (cancelled) return;

                let index = getInitialScenarioFrameIndex(mode, frames.length);
                const pause = () => {
                    clearInterval(timerRef.current);
                    setIsPlaying(false);
                };
                const apply = (requestedIndex) => {
                    index = Math.max(0, Math.min(frames.length - 1, requestedIndex));
                    injectInbound(SERVER_EVENTS.GAME_STATE_UPDATED, frames[index]);
                    setFrameIndex(index);
                    if (index === frames.length - 1) pause();
                };
                const play = (delay = speed) => {
                    pause();
                    if (index >= frames.length - 1) apply(0);
                    if (delay === 0) {
                        apply(frames.length - 1);
                        return;
                    }
                    setIsPlaying(true);
                    timerRef.current = setInterval(() => apply(index + 1), delay);
                };

                stepperRef.current = { apply, play, pause };
                window.__dev = {
                    get frames() { return frames; },
                    get index() { return index; },
                    getState: () => frames[index],
                    seek: apply,
                    step: (amount = 1) => apply(index + amount),
                    play,
                    pause,
                    inject: injectInbound,
                };

                setMount({ requestKey, gameDef, initialGameState: frames[index], initialRoomData: room });
                setFrameCount(frames.length);
                setReady(true);
                kickoffRef.current = scheduleLiveStart(() => {
                    injectInbound(SERVER_EVENTS.GAME_STATE_UPDATED, frames[index]);
                    if (mode === 'animate' && frames.length > 1) play(speed);
                });
            } catch (caught) {
                if (!cancelled) setError(caught.message || String(caught));
            }
        }
        if (mode === 'live') kickoffRef.current = scheduleLiveStart(load);
        else load();

        return () => {
            cancelled = true;
            abortController.abort();
            clearInterval(timerRef.current);
            kickoffRef.current?.();
            try { liveRef.current?.stop(); } catch { /* noop */ }
            liveRef.current = null;
            stepperRef.current = null;
            delete window.__dev;
        };
    }, [canonicalParamsKey, gameDef, gameId, mode, myId, navigate, paramsKey, players, requestKey, runKey, scenario, scenarioId, seat, seed, setParams, speed]);

    const changeOptions = (updates) => {
        const next = new URLSearchParams(params);
        for (const [key, value] of Object.entries(updates)) {
            if (value == null || value === '') next.delete(key);
            else next.set(key, String(value));
        }
        setParams(next);
    };

    if (error) return <DevScenarioError message={error} onRetry={() => setRunKey(value => value + 1)} />;
    if (!scenario || !ready || !mount || mount.requestKey !== requestKey) {
        return <div className="min-h-[100dvh] flex items-center justify-center bg-slate-100 font-mono text-sm text-slate-500 dark:bg-slate-950 dark:text-slate-400">Running scenario...</div>;
    }

    return (
        <>
            <GameMount
                GameComponent={getLazyGameComponent(gameDef.id)}
                gameDef={mount.gameDef}
                initialRoomData={mount.initialRoomData}
                initialGameState={mount.initialGameState}
                previewMode={previewMode}
                onBackToLobby={() => navigate('/dev')}
                onBackToRoom={() => navigate('/dev')}
            />
            <DevScenarioControls
                scenario={scenario}
                mode={mode}
                seat={seat}
                seed={seed}
                speed={speed}
                players={players}
                observers={observers}
                availableModes={getScenarioModes(scenario)}
                frameIndex={frameIndex}
                frameCount={frameCount}
                isPlaying={isPlaying}
                onOptionsChange={changeOptions}
                onRestart={() => setRunKey(value => value + 1)}
                onSeek={(index) => stepperRef.current?.apply(index)}
                onPlay={() => stepperRef.current?.play(speed)}
                onPause={() => stepperRef.current?.pause()}
            />
        </>
    );
}
