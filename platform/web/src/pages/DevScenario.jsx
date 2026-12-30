import { useEffect, useEffectEvent, useLayoutEffect, useMemo, useRef, useState } from 'react';
import { Link, useNavigate, useParams, useSearchParams } from 'react-router';
import { AlertTriangle } from 'lucide-react';
import { getEnabledGames } from '@shared/game-registry';
import { SERVER_EVENTS } from '@shared/events';
import { useIdentity } from '@hooks/useIdentity';
import { useDialog } from '../core/contexts/DialogContext';
import { useLocale } from '../core/contexts/LocaleContext.jsx';
import { setPreviewMode } from '../core/services/socket';
import {
    assignIds,
    findCanonicalGame,
    getInitialScenarioFrameIndex,
    getScenario,
    getScenarioModes,
    normalizeScenarioSearchParams,
    resolveScenarioMembers,
    workbenchReturnPath,
} from '../lib/dev/devRegistry.js';
import { runScenario } from '../lib/dev/engineRunner.js';
import { injectInbound } from '../lib/dev/devChannel.js';
import { scheduleLiveStart, startLiveSession } from '../lib/dev/liveSession.js';
import GameMount from '../components/GameMount';
import { DevScenarioControls } from '../components/DevScenarioControls.jsx';
import { getLazyGameComponent } from '../lib/lazyGameComponent';
import { workbenchText } from './devWorkbenchCopy.js';

const without = (params, ...keys) => new URLSearchParams([...new URLSearchParams(params)].filter(([key]) => !keys.includes(key))).toString();

const actionClass = 'min-h-11 rounded-xl px-4 inline-flex items-center justify-center text-sm font-semibold focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-red-500';

export function DevScenarioError({ message, onRetry, t }) {
    return (
        <main className="min-h-[100dvh] bg-slate-100 px-4 flex items-center justify-center dark:bg-slate-950">
            <section className="w-full max-w-lg rounded-2xl border border-red-200 bg-white p-6 text-center shadow-sm dark:border-red-900/60 dark:bg-slate-900">
                <AlertTriangle size={30} aria-hidden="true" className="mx-auto mb-3 text-red-600 dark:text-red-400" />
                <h1 className="text-xl font-bold text-slate-950 dark:text-white">{t('errorTitle')}</h1>
                <pre className="my-4 whitespace-pre-wrap break-words font-mono text-sm text-slate-600 dark:text-slate-300">{message}</pre>
                <div className="flex flex-wrap justify-center gap-2">
                    <Link to={workbenchReturnPath()} className={`${actionClass} bg-slate-900 text-white dark:bg-slate-100 dark:text-slate-900`}>{t('backToWorkbench')}</Link>
                    <button type="button" onClick={onRetry} className={`${actionClass} border border-slate-300 text-slate-800 dark:border-slate-600 dark:text-slate-100`}>{t('retry')}</button>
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
    const { locale } = useLocale();
    const { showToast } = useDialog();
    const t = (key, vars) => workbenchText(locale, key, vars);
    const games = useMemo(() => getEnabledGames(), []);
    const gameDef = useMemo(() => findCanonicalGame(games, gameId), [games, gameId]);
    const baseScenario = useMemo(() => (gameDef ? getScenario(gameDef.id, scenarioId) : null), [gameDef, scenarioId]);
    const frameParam = params.get('frame');
    const paramsKey = without(params, 'frame');
    const { options, canonicalParamsKey } = useMemo(() => {
        if (!baseScenario) return { options: { mode: 'view', seat: 0, seed: undefined, speed: 700 }, canonicalParamsKey: paramsKey };
        const normalized = normalizeScenarioSearchParams(baseScenario, new URLSearchParams(paramsKey));
        return { options: normalized.options, canonicalParamsKey: normalized.params.toString() };
    }, [baseScenario, paramsKey]);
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
    const previewMode = mode !== 'live';
    // Frame and playback speed act on the loaded replay, so changing them must not reload it.
    // Live hands its speed to the bots when the room starts. A URL that still needs correcting keeps its speed
    // in the key, so the corrected one runs the load effect again.
    const requestKey = JSON.stringify([gameId, scenarioId,
        previewMode && canonicalParamsKey === paramsKey ? without(paramsKey, 'speed') : paramsKey, runKey, myId]);
    const botSpeed = previewMode ? undefined : speed;
    const liveRef = useRef(null);
    const timerRef = useRef(null);
    const kickoffRef = useRef(null);
    const stepperRef = useRef(null);
    const fromStartRef = useRef(false);

    const showFrameInUrl = useEffectEvent(frame => {
        const next = new URLSearchParams(window.location.search);
        if (frame == null) next.delete('frame');
        else next.set('frame', frame);
        setParams(next, { replace: true });
    });
    const canonicalizeUrl = useEffectEvent(() => {
        if (gameDef && gameDef.id !== gameId) navigate(`/dev/${gameDef.id}/${scenarioId}?${params}`, { replace: true });
        else if (scenario && canonicalParamsKey !== paramsKey) {
            const next = new URLSearchParams(canonicalParamsKey);
            if (frameParam != null) next.set('frame', frameParam);
            setParams(next, { replace: true });
        } else return false;
        return true;
    });
    const takeStartFrame = useEffectEvent(() => {
        const fromStart = fromStartRef.current;
        fromStartRef.current = false;
        return fromStart ? null : frameParam;
    });
    const currentSpeed = useEffectEvent(() => speed);
    const replayAtSpeed = useEffectEvent(() => { if (isPlaying) stepperRef.current?.play(speed); });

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
        setIsPlaying(false);
        // Previews keep the old frame count until the new replay is ready, so the dock's buttons stay in place.
        if (mode === 'live') {
            setFrameIndex(0);
            setFrameCount(1);
        }

        if (canonicalizeUrl()) return undefined;
        if (!gameDef || !scenario) {
            setError(`${gameId}/${scenarioId}`); // shown as "Unknown scenario …" below
            return undefined;
        }
        const startFrame = takeStartFrame();

        async function load() {
            try {
                if (mode === 'live') {
                    const session = await startLiveSession(scenario, {
                        hostPlayerId: myId, seed, speed: botSpeed, signal: abortController.signal,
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

                let index = getInitialScenarioFrameIndex(mode, frames.length, startFrame);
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
                const play = (delay = currentSpeed()) => {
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
                setFrameIndex(index);
                setFrameCount(frames.length);
                setReady(true);
                kickoffRef.current = scheduleLiveStart(() => {
                    // Animate waits on frame 0; the dock's Play button or window.__dev.play() starts it.
                    injectInbound(SERVER_EVENTS.GAME_STATE_UPDATED, frames[index]);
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
    }, [botSpeed, gameDef, gameId, mode, myId, players, requestKey, runKey, scenario, scenarioId, seat, seed]);

    // Share and refresh keep the visible frame. Playback writes once, when it pauses.
    const loaded = ready && mount?.requestKey === requestKey;
    useEffect(() => {
        if (!loaded || isPlaying) return;
        const shown = frameIndex === getInitialScenarioFrameIndex(mode, frameCount) ? null : String(frameIndex);
        if (frameParam !== shown) showFrameInUrl(shown);
    }, [frameCount, frameIndex, frameParam, isPlaying, loaded, mode]);
    useEffect(() => replayAtSpeed(), [speed]);

    const changeOptions = (updates) => {
        // Start from the live URL: leaving a number field and clicking a button change it twice before React re-renders.
        const next = new URLSearchParams(window.location.search);
        // Another seat or speed shows the same replay; a new mode, count or seed builds a different one.
        if (!('seat' in updates || 'speed' in updates)) next.delete('frame');
        else if (isPlaying) next.set('frame', String(frameIndex)); // the URL gets the frame only when playback pauses
        for (const [key, value] of Object.entries(updates)) {
            if (value == null || value === '') next.delete(key);
            else next.set(key, String(value));
        }
        setParams(next);
    };

    if (error) return <DevScenarioError t={t} message={scenario ? error : t('unknownScenario', { path: error })} onRetry={() => setRunKey(value => value + 1)} />;
    const board = loaded ? (
        <GameMount
            GameComponent={getLazyGameComponent(gameDef.id)}
            gameDef={mount.gameDef}
            initialRoomData={mount.initialRoomData}
            initialGameState={mount.initialGameState}
            previewMode={previewMode}
            onBackToLobby={() => navigate(workbenchReturnPath())}
            onBackToRoom={room => {
                // No room means the rejoin failed: the server closed this Live room when the connection dropped.
                if (!room) {
                    setReady(false); // unmount the board, or it also reports the failed rejoin as "room not found"
                    showToast(t('liveRoomClosed'), 'error');
                }
                navigate(workbenchReturnPath());
            }}
        />
    ) : (
        <div className="min-h-[100dvh] flex items-center justify-center bg-slate-100 font-mono text-sm text-slate-500 dark:bg-slate-950 dark:text-slate-400">{t('running')}</div>
    );
    if (!scenario) return board;

    // The dock stays mounted while a scenario reloads, so a click or keyboard focus inside it survives.
    return (
        <>
            {board}
            <DevScenarioControls
                scenario={scenario}
                mode={mode}
                seat={seat}
                seed={seed}
                speed={speed}
                players={players}
                availableModes={getScenarioModes(scenario)}
                frameIndex={frameIndex}
                frameCount={frameCount}
                isPlaying={isPlaying}
                onOptionsChange={changeOptions}
                onRestart={() => { fromStartRef.current = true; setRunKey(value => value + 1); }}
                onSeek={(index) => stepperRef.current?.apply(index)}
                onPlay={() => stepperRef.current?.play(speed)}
                onPause={() => stepperRef.current?.pause()}
            />
        </>
    );
}
