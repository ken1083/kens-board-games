import { useEffect, useRef, useState, useSyncExternalStore } from 'react';
import { Link } from 'react-router';
import { ChevronLeft, ChevronRight, Eye, LayoutGrid, Pause, Play, RotateCcw, Wrench } from 'lucide-react';
import { useLocale } from '../core/contexts/LocaleContext.jsx';
import { SCENARIO_MODES, getScenarioPlayerLimits, localizeScenarioText, readDockPrefs, saveDockPrefs, workbenchReturnPath } from '../lib/dev/devRegistry.js';
import { workbenchText } from '../pages/devWorkbenchCopy.js';

// The bar sits at the chosen corner and its pop-ups open away from the screen edge.
// bottom-24 keeps a bottom-right dock above the mobile GameHub button (fixed bottom-6 right-6, hidden from lg/xl).
const dockCorners = {
    tl: { name: 'dockTl', arrow: '↖', place: 'top-3 left-3 flex-col items-start', cap: 'max-h-[calc(100dvh-5rem)]' },
    tr: { name: 'dockTr', arrow: '↗', place: 'top-3 right-3 flex-col items-end', cap: 'max-h-[calc(100dvh-5rem)]' },
    bl: { name: 'dockBl', arrow: '↙', place: 'bottom-3 left-3 flex-col-reverse items-start', cap: 'max-h-[calc(100dvh-5rem)]' },
    // The raised offset (6rem) also comes off the pop-up's height so its top stays on short screens.
    br: { name: 'dockBr', arrow: '↘', place: 'bottom-24 right-3 xl:bottom-3 flex-col-reverse items-end', cap: 'max-h-[calc(100dvh-10.5rem)] xl:max-h-[calc(100dvh-5rem)]' },
};
// One row always; the wider it can be, the more of it needs no pop-up. First match wins, phones are the rest.
const layoutQueries = { desk: '(min-width: 64rem) and (pointer: fine)', wide: '(min-width: 42rem)' };
const currentLayout = () => Object.keys(layoutQueries).find(key => window.matchMedia(layoutQueries[key]).matches) ?? 'phone';
const watchLayout = notify => {
    const queries = Object.values(layoutQueries).map(query => window.matchMedia(query));
    for (const query of queries) query.addEventListener('change', notify);
    return () => { for (const query of queries) query.removeEventListener('change', notify); };
};
const boxClass = 'rounded-xl border border-slate-600 bg-slate-950/95 text-slate-100 shadow-2xl backdrop-blur';
const focusClass = 'focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-emerald-400';
const buttonClass = `inline-flex items-center justify-center gap-1 rounded-lg border border-transparent px-1.5 text-[13px] font-semibold transition-colors hover:bg-slate-800 ${focusClass} disabled:cursor-not-allowed disabled:opacity-40 aria-pressed:border-emerald-400 aria-pressed:bg-emerald-950 aria-pressed:text-emerald-300 aria-expanded:border-emerald-400 aria-expanded:bg-emerald-950 aria-expanded:text-emerald-300`;

export function DevScenarioControls({
    scenario,
    mode,
    seat,
    seed,
    speed,
    players = scenario.seats.length,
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
    const { locale } = useLocale();
    const t = (key, vars) => workbenchText(locale, key, vars);
    const hasTimeline = frameCount > 1;
    const playerLimits = getScenarioPlayerLimits(scenario);
    const gameName = localizeScenarioText(scenario.gameName, locale);
    const label = localizeScenarioText(scenario.label, locale) || scenario.id;
    const modeLabel = value => localizeScenarioText(SCENARIO_MODES[value], locale);
    const scenarioTitle = `DEV · ${gameName} · ${label} · ${modeLabel(mode)}`;

    const [dock, setDock] = useState(() => readDockPrefs(scenario.gameId));
    const updateDock = next => { setDock(next); saveDockPrefs(scenario.gameId, next); };
    const [menu, setMenu] = useState(''); // '', 'panel' or 'seats'
    const layout = useSyncExternalStore(watchLayout, currentLayout);
    const [desk, phone] = [layout === 'desk', layout === 'phone'];
    const dockRef = useRef(null);
    const wrenchRef = useRef(null);
    const seatRef = useRef(null);
    // The focused control leaves with its pop-up, so hand focus to the button that opened it.
    const closeMenu = () => { (menu === 'seats' ? seatRef : wrenchRef).current?.focus(); setMenu(''); };
    // One button for the panel's size: minimised, one row, full, then minimised again.
    const cycleSize = () => {
        if (dock.bar && menu !== 'panel') return setMenu('panel');
        setMenu('');
        updateDock({ ...dock, bar: !dock.bar });
    };
    useEffect(() => {
        if (!menu) return undefined;
        // click, not pointerdown: a number being typed is applied on blur, which must come first.
        const close = event => { if (!dockRef.current?.contains(event.target)) setMenu(''); };
        document.addEventListener('click', close, true);
        return () => document.removeEventListener('click', close, true);
    }, [menu]);

    const { place, cap } = dockCorners[dock.corner];
    const description = localizeScenarioText(scenario.description, locale);
    const perspectives = [...scenario.seats.map((player, index) => ({ value: index, number: index + 1, name: player.name, text: `${index + 1} ${player.name}` })),
        { value: 'spectator', number: <Eye size={16} aria-hidden="true" />, name: t('spectator'), text: t('spectator') }];
    const current = perspectives.find(({ value }) => value === seat);
    const reason = localizeScenarioText(playerLimits.reason, locale);
    // Offer only what does something here; a seed carried by a link stays visible so it can be cleared.
    const showSeed = scenario.seedable || seed !== undefined;
    const showSpeed = hasTimeline || mode === 'live';
    // A new seed reloads the scenario, so wait until the whole number is typed.
    const numberInput = (name, value) => {
        const current = String(value ?? '');
        const apply = ({ currentTarget: target }) => {
            const { value: typed, validity: { valid } } = target;
            const next = typed && String(Number(typed)); // 0700 and 1e3 reach the URL as plain numbers
            target.value = current; // an accepted number comes back through ref
            if (valid && next !== current) onOptionsChange({ [name]: next });
        };
        return {
            type: 'number', name, onBlur: apply,
            onKeyDown: event => { if (event.key === 'Enter') apply(event); },
            // Follow a new value without remounting, which would drop focus, or overwriting what is being typed.
            ref: node => {
                if (!node || node.dataset.applied === current) return;
                node.dataset.applied = node.value = current;
            },
        };
    };

    const size = desk ? 'min-h-8 min-w-8' : 'min-h-11 min-w-11';
    const button = `${buttonClass} ${size}`;
    const field = `${size} ${phone ? 'w-16' : 'w-20'} rounded-lg border border-slate-600 bg-slate-900 px-2 text-[13px] text-slate-100 ${focusClass}`;
    const counter = `${frameIndex + 1}/${frameCount}`;
    // Controls that sit in the bar when it has room and in a pop-up otherwise.
    const slider = hasTimeline && (
        <input type="range" aria-label={t('frame')} aria-valuetext={`${frameIndex + 1} / ${frameCount}`} min={0} max={frameCount - 1} value={frameIndex} onChange={event => onSeek(Number(event.target.value))} className={`${size} ${desk ? 'w-24' : 'w-full'} cursor-pointer accent-emerald-400 ${focusClass}`} />
    );
    const modeAndRestart = (
        <div className="flex items-center gap-0.5">
            {availableModes.length > 1 && (
                <div role="group" aria-label={t('mode')} className="flex gap-0.5">
                    {availableModes.map(value => <button key={value} type="button" aria-pressed={mode === value} onClick={() => onOptionsChange({ mode: value })} className={button}>{modeLabel(value)}</button>)}
                </div>
            )}
            <button type="button" aria-label={t('restart')} title={t('restart')} onClick={onRestart} className={button}><RotateCcw size={16} aria-hidden="true" /></button>
        </div>
    );
    const seats = (
        <div role="group" aria-label={t('perspective')} className={desk ? 'flex gap-0.5' : 'grid gap-0.5 [@media(max-height:30rem)]:grid-cols-2'}>
            {perspectives.map(({ value, number, name, text }) => (
                <button key={value} type="button" aria-label={text} title={text} aria-pressed={seat === value} disabled={mode === 'live' && seat !== value} onClick={() => { onOptionsChange({ seat: value }); if (!desk) closeMenu(); }} className={`${button} ${desk ? '' : '!justify-start'}`}>
                    {number}{(!desk || seat === value) && <span className={`truncate ${desk ? 'max-w-[5.5rem]' : ''}`}>{name}</span>}
                </button>
            ))}
        </div>
    );
    const liveNote = mode === 'live' && <p className="px-1 text-xs leading-5 text-slate-400">{t('liveSeat')}</p>;
    const divider = <span aria-hidden="true" className="mx-0.5 h-5 w-px shrink-0 bg-slate-700" />;

    return (
        // z-80 clears side panels such as Catan's (z-70); the GameHub dialog (chat, rules) mounts only while open and owns the screen.
        <div data-dev-dock ref={dockRef} onKeyDown={event => { if (event.key === 'Escape' && menu) { event.stopPropagation(); closeMenu(); } }} className={`fixed z-[80] flex max-w-[calc(100vw-1.5rem)] gap-1 [body:has(.gamehub-modal)_&]:hidden ${place}`}>
            <div className={`${boxClass} flex max-w-full items-center gap-0.5 p-[3px]`}>
                <button ref={wrenchRef} type="button" aria-expanded={dock.bar && menu === 'panel'} aria-controls={dock.bar ? 'dev-scenario-panel' : undefined} title={scenarioTitle} aria-label={t('dockToggle', { title: scenarioTitle })}
                    onClick={cycleSize} className={button}>
                    <Wrench size={16} className="text-emerald-400" aria-hidden="true" />
                </button>
                {dock.bar && hasTimeline && (
                    <>
                        <button type="button" aria-label={t('previousFrame')} title={t('previousFrame')} onClick={() => onSeek(frameIndex - 1)} disabled={frameIndex === 0} className={button}><ChevronLeft size={18} aria-hidden="true" /></button>
                        <button type="button" aria-label={t(isPlaying ? 'pause' : 'play')} title={t(isPlaying ? 'pause' : 'play')} onClick={isPlaying ? onPause : onPlay} className={`${button} flex-col !gap-0.5`}>
                            {isPlaying ? <Pause size={16} aria-hidden="true" /> : <Play size={16} aria-hidden="true" />}
                            {phone && <span className="font-mono text-[10px] font-normal leading-none tabular-nums text-slate-300">{counter}</span>}
                        </button>
                        <button type="button" aria-label={t('nextFrame')} title={t('nextFrame')} onClick={() => onSeek(frameIndex + 1)} disabled={frameIndex === frameCount - 1} className={button}><ChevronRight size={18} aria-hidden="true" /></button>
                        {desk && slider}
                        {!phone && <span className="px-1 font-mono text-[11px] tabular-nums text-slate-300">{counter}</span>}
                        {!phone && divider}
                    </>
                )}
                {dock.bar && (desk ? seats : (
                    <button ref={seatRef} type="button" aria-expanded={menu === 'seats'} aria-controls="dev-scenario-seats" aria-label={t('currentSeat', { seat: current?.text })} title={current?.text} onClick={() => setMenu(menu === 'seats' ? '' : 'seats')} className={`${button} ${phone && hasTimeline ? 'flex-col !gap-0.5' : ''}`}>
                        {current?.number}
                        {phone && hasTimeline
                            ? <span className="text-[10px] font-normal leading-none text-slate-300">{t('seat')}</span>
                            : <span className="max-w-[5.5rem] truncate">{current?.name}</span>}
                    </button>
                ))}
                {dock.bar && !phone && <>{divider}{modeAndRestart}</>}
            </div>
            {dock.bar && menu === 'seats' && !desk && (
                <div id="dev-scenario-seats" className={`${boxClass} ${cap} w-52 max-w-full overflow-y-auto p-1.5 [@media(max-height:30rem)]:w-80`}>{seats}{liveNote}</div>
            )}
            {dock.bar && menu === 'panel' && (
                <div id="dev-scenario-panel" className={`${boxClass} ${cap} ${layout === 'wide' ? 'w-[28.75rem]' : 'w-[21.5rem]'} grid max-w-full gap-1.5 overflow-y-auto p-1.5 text-xs`}>
                    <div className="px-1 leading-[18px]">
                        <p className="font-semibold">{gameName} · {label}</p>
                        {description && <p data-dev-description className="text-slate-300">{description}</p>}
                    </div>
                    {desk && liveNote}
                    {!desk && slider}
                    {phone && modeAndRestart}
                    {playerLimits.min < playerLimits.max && (
                        <div>
                            <div role="group" aria-label={t('playerCount')} aria-describedby={reason ? 'dev-player-count-reason' : undefined} className="flex flex-wrap items-center gap-px">
                                <span className="mr-auto pl-1 text-slate-400">{t('playerCount')}</span>
                                {Array.from({ length: playerLimits.max - playerLimits.min + 1 }, (_, i) => playerLimits.min + i).map(value => (
                                    <button key={value} type="button" aria-pressed={players === value} onClick={() => onOptionsChange({ players: value })} className={button}>{value}</button>
                                ))}
                            </div>
                            {reason && <p id="dev-player-count-reason" className="px-1 leading-[18px] text-slate-400">{reason}</p>}
                        </div>
                    )}
                    {(showSeed || showSpeed) && (
                        <div className="flex flex-wrap items-center gap-1">
                            {showSeed && <label className="flex flex-1 items-center justify-between gap-1 whitespace-nowrap pl-1 text-slate-400">{t('seed')}<input {...numberInput('seed', seed)} className={field} /></label>}
                            {showSpeed && <label className="flex flex-1 items-center justify-between gap-1 whitespace-nowrap pl-1 text-slate-400">{t('speed')}<input min="0" {...numberInput('speed', speed)} className={field} /></label>}
                        </div>
                    )}
                    <div className="flex flex-wrap items-center gap-0.5">
                        <div role="group" aria-label={t('dockPosition')} className="flex gap-0.5">
                            {['tl', 'tr', 'bl', 'br'].map(corner => (
                                <button key={corner} type="button" aria-label={t(dockCorners[corner].name)} title={t(dockCorners[corner].name)} aria-pressed={dock.corner === corner} onClick={() => updateDock({ ...dock, corner })} className={button}>{dockCorners[corner].arrow}</button>
                            ))}
                        </div>
                        <Link to={workbenchReturnPath()} className={button}><LayoutGrid size={16} aria-hidden="true" />{t('workbench')}</Link>
                    </div>
                </div>
            )}
        </div>
    );
}
