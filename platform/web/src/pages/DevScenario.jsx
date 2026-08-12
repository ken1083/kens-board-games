// platform/web/src/pages/DevScenario.jsx
// DEV-only route: /dev/:gameId/:scenarioId?mode=view|animate|live&seat=0&seed=&speed=
import { useEffect, useRef, useState } from 'react';
import { useParams, useSearchParams, useNavigate } from 'react-router';
import { getEnabledGames } from '@shared/game-registry';
import { setPreviewMode } from '../core/services/socket';
import { useIdentity } from '@hooks/useIdentity';
import { getScenario, assignIds } from '../lib/dev/devRegistry.js';
import { runScenario } from '../lib/dev/engineRunner.js';
import { injectInbound } from '../lib/dev/devChannel.js';
import { startLiveSession } from '../lib/dev/liveSession.js';
import GameMount from '../components/GameMount';
import { getLazyGameComponent } from '../lib/lazyGameComponent';

const ErrorBox = ({ msg, onBack }) => (
    <div className="min-h-screen flex items-center justify-center bg-neutral-100">
        <div className="text-center max-w-lg">
            <h1 className="text-2xl font-bold text-red-700 mb-3">Dev scenario error</h1>
            <pre className="text-sm text-neutral-700 whitespace-pre-wrap mb-6">{msg}</pre>
            <button onClick={onBack} className="px-6 py-3 bg-blue-600 text-white rounded-xl font-bold">返回大厅</button>
        </div>
    </div>
);

export default function DevScenario() {
    const { gameId, scenarioId } = useParams();
    const [params] = useSearchParams();
    const navigate = useNavigate();
    const myId = useIdentity();

    const mode = params.get('mode') || 'view';
    const seat = Number(params.get('seat') || 0);
    const seed = params.get('seed') != null ? Number(params.get('seed')) : undefined;
    const requestedSpeed = params.get('speed') != null ? Number(params.get('speed')) : null;

    const [error, setError] = useState(null);
    const [ready, setReady] = useState(false);
    const [mount, setMount] = useState(null);   // { gameDef, initialGameState, initialRoomData }
    const liveRef = useRef(null);
    const timerRef = useRef(null);

    useEffect(() => {
        let cancelled = false;
        const gameDef = getEnabledGames().find((g) => g.id === gameId);
        const scenario = getScenario(gameId, scenarioId);
        if (!gameDef || !scenario) { setError(`Unknown scenario ${gameId}/${scenarioId}`); return undefined; }
        const speed = requestedSpeed ?? (mode === 'animate' ? scenario.animateSpeed ?? 900 : 700);

        const room = {
            id: mode === 'live' ? undefined : 'DEV', hostId: undefined, gameId, status: 'playing',
            settings: scenario.seed?.replay?.settings || {},
            players: scenario.seats.map((s, i) => ({ playerId: `seat-${i}`, name: s.name, seated: true })),
        };

        async function go() {
            try {
                if (mode === 'live') {
                    const session = await startLiveSession(scenario, { hostPlayerId: myId, seed, speed });
                    if (cancelled) { session.stop(); return; }
                    liveRef.current = session;
                    navigate(`/${gameId}/${session.roomId}/play`, { state: { gameState: session.gameState, room: session.room } });
                    return;
                }
                setPreviewMode(true);
                const ids = assignIds(scenario.seats.length, { mode, seat, myId });
                const viewerId = ids[seat];
                const { frames } = await runScenario(gameId, scenario, { ids, viewerId, seed });
                if (cancelled) return;
                setMount({ gameDef, initialGameState: frames[0], initialRoomData: room });
                setReady(true);

                // window.__dev stepper — lets a browser agent drive frames deterministically.
                let index = 0;
                const apply = (i) => {
                    index = Math.max(0, Math.min(frames.length - 1, i));
                    injectInbound('GAME_STATE_UPDATED', frames[index]);
                };
                window.__dev = {
                    get frames() { return frames; },
                    get index() { return index; },
                    getState: () => frames[index],
                    seek: apply,
                    step: (n = 1) => apply(index + n),
                    play: (ms = speed) => {
                        clearInterval(timerRef.current);
                        timerRef.current = setInterval(() => {
                            if (index >= frames.length - 1) { clearInterval(timerRef.current); return; }
                            apply(index + 1);
                        }, ms);
                    },
                    pause: () => clearInterval(timerRef.current),
                    // Generic: dispatch an arbitrary inbound socket event to the
                    // mounted game (e.g. PLAYER_REACTION) for previewing UI that
                    // isn't driven by frames.
                    inject: injectInbound,
                };
                // First frame after mount; auto-play in animate mode.
                setTimeout(() => {
                    injectInbound('GAME_STATE_UPDATED', frames[0]);
                    if (mode === 'animate' && frames.length > 1) window.__dev.play(speed);
                }, 0);
            } catch (e) {
                if (!cancelled) setError(e.message || String(e));
            }
        }
        go();

        return () => {
            cancelled = true;
            clearInterval(timerRef.current);
            try { liveRef.current?.stop(); } catch { /* noop */ }
            delete window.__dev;
            setPreviewMode(false);
        };
    }, [gameId, scenarioId, mode, seat, seed, requestedSpeed, myId, navigate]);

    if (error) return <ErrorBox msg={error} onBack={() => navigate('/')} />;
    if (!ready || !mount) return <div className="min-h-screen flex items-center justify-center text-neutral-500">运行场景中…</div>;

    return (
        <GameMount
            GameComponent={getLazyGameComponent(gameId)}
            gameDef={mount.gameDef}
            initialRoomData={mount.initialRoomData}
            initialGameState={mount.initialGameState}
            previewMode
            onBackToLobby={() => navigate('/')}
            onBackToRoom={() => navigate('/')}
        />
    );
}
