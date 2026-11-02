import { Link } from 'react-router';
import { ChevronLeft, ChevronRight, Pause, Play, RotateCcw, Wrench } from 'lucide-react';
import { MAX_ROOM_MEMBERS } from '@shared/constants';
import { getScenarioPlayerLimits } from '../lib/dev/devRegistry.js';

const modeLabels = { view: 'View', animate: 'Animate', live: 'Live' };
const controlClass = 'min-h-11 rounded-lg border border-slate-600 bg-slate-800 px-3 text-sm font-semibold text-slate-100 transition-colors hover:bg-slate-700 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-emerald-400 disabled:cursor-not-allowed disabled:opacity-40';

export function DevScenarioControls({
    scenario,
    mode,
    seat,
    seed,
    speed,
    players = scenario.seats.length,
    observers = scenario.observers?.length ?? 0,
    availableModes,
    frameIndex,
    frameCount,
    isPlaying,
    onOptionsChange,
    onRestart,
    onSeek,
    onPlay,
    onPause,
}) {
    const hasTimeline = frameCount > 1;
    const playerLimits = getScenarioPlayerLimits(scenario);
    const observerMin = seat === 'spectator' ? 1 : 0;
    const observerMax = MAX_ROOM_MEMBERS - players;
    const scenarioTitle = `DEV · ${scenario.gameName} · ${scenario.label || scenario.id} · ${modeLabels[mode]}`;

    return (
        <details className="group/dev fixed bottom-3 left-3 z-[80] w-fit max-w-[calc(100vw-6rem)] open:right-3 open:w-auto open:max-w-md rounded-xl border border-slate-600 bg-slate-950/95 text-slate-100 shadow-2xl backdrop-blur sm:right-auto sm:max-w-md">
            <summary title={scenarioTitle} aria-label={`展开或收起开发场景控制：${scenarioTitle}`} className="min-h-11 min-w-11 cursor-pointer list-none overflow-hidden text-ellipsis whitespace-nowrap rounded-xl p-3 text-center group-open/dev:px-4 group-open/dev:text-left font-mono text-xs font-semibold tracking-tight focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-emerald-400">
                <span className="group-open/dev:hidden">DEV</span>
                <span className="hidden group-open/dev:inline">{scenarioTitle}</span>
            </summary>
            <div className="max-h-[calc(100dvh-6rem)] overflow-y-auto border-t border-slate-700 p-3">
                <div className="mb-3 flex items-center gap-2">
                    <Wrench size={16} className="text-emerald-400" aria-hidden="true" />
                    <span className="font-mono text-xs uppercase tracking-wider text-slate-400">Scenario controls</span>
                    <Link to="/dev" className={`${controlClass} ml-auto inline-flex items-center`}>Workbench</Link>
                </div>

                <div className="grid grid-cols-2 gap-2">
                    <label className="text-xs text-slate-400">
                        Players · {playerLimits.min === playerLimits.max ? `固定 ${playerLimits.min}` : `${playerLimits.min}–${playerLimits.max}`}
                        <select aria-label="Player count" aria-describedby={playerLimits.reason ? 'dev-player-count-reason' : undefined} value={players} disabled={playerLimits.min === playerLimits.max} onChange={event => onOptionsChange({ players: Number(event.target.value) })} className={`${controlClass} mt-1 w-full`}>
                            {Array.from({ length: playerLimits.max - playerLimits.min + 1 }, (_, i) => playerLimits.min + i).map(value => <option key={value} value={value}>{value}</option>)}
                        </select>
                        {playerLimits.reason && <span id="dev-player-count-reason" className="mt-1 block text-xs leading-relaxed text-slate-400">{playerLimits.reason}</span>}
                    </label>
                    <label className="text-xs text-slate-400">
                        Spectators · {observerMin}–{observerMax}
                        <select aria-label="Spectator count" value={observers} onChange={event => onOptionsChange({ observers: Number(event.target.value) })} className={`${controlClass} mt-1 w-full`}>
                            {Array.from({ length: observerMax - observerMin + 1 }, (_, i) => observerMin + i).map(value => <option key={value} value={value}>{value}</option>)}
                        </select>
                    </label>
                    <label className="text-xs text-slate-400">
                        Mode
                        <select aria-label="Scenario mode" value={mode} onChange={(event) => onOptionsChange({ mode: event.target.value })} className={`${controlClass} mt-1 w-full`}>
                            {availableModes.map(value => <option key={value} value={value}>{modeLabels[value]}</option>)}
                        </select>
                    </label>
                    <label className="text-xs text-slate-400">
                        Perspective
                        <select aria-label="Perspective seat" value={seat} disabled={mode === 'live'} onChange={(event) => onOptionsChange({ seat: event.target.value === 'spectator' ? 'spectator' : Number(event.target.value) })} className={`${controlClass} mt-1 w-full`}>
                            {scenario.seats.map((player, index) => <option key={index} value={index}>Seat {index + 1} · {player.name}</option>)}
                            {mode !== 'live' && <option value="spectator">Spectator · 观战</option>}
                        </select>
                    </label>
                    <label className="text-xs text-slate-400">
                        Seed
                        <input aria-label="Scenario seed" type="number" value={seed ?? ''} onChange={(event) => onOptionsChange({ seed: event.target.value })} className={`${controlClass} mt-1 w-full`} />
                    </label>
                    <label className="text-xs text-slate-400">
                        Speed (ms)
                        <input aria-label="Scenario speed" type="number" min="0" value={speed} onChange={(event) => onOptionsChange({ speed: event.target.value })} className={`${controlClass} mt-1 w-full`} />
                    </label>
                </div>

                <div className="mt-3 flex items-center gap-2">
                    <button type="button" onClick={onRestart} className={`${controlClass} inline-flex items-center gap-2`}>
                        <RotateCcw size={16} aria-hidden="true" /> Restart
                    </button>
                    {hasTimeline && (
                        <>
                            <button type="button" aria-label="Previous frame" onClick={() => onSeek(frameIndex - 1)} disabled={frameIndex === 0} className={controlClass}><ChevronLeft size={18} aria-hidden="true" /></button>
                            <button type="button" aria-label={isPlaying ? 'Pause scenario' : 'Play scenario'} onClick={isPlaying ? onPause : onPlay} className={controlClass}>{isPlaying ? <Pause size={18} aria-hidden="true" /> : <Play size={18} aria-hidden="true" />}</button>
                            <button type="button" aria-label="Next frame" onClick={() => onSeek(frameIndex + 1)} disabled={frameIndex === frameCount - 1} className={controlClass}><ChevronRight size={18} aria-hidden="true" /></button>
                            <span className="ml-auto font-mono text-xs tabular-nums text-slate-300">{frameIndex + 1} / {frameCount}</span>
                        </>
                    )}
                </div>
            </div>
        </details>
    );
}
