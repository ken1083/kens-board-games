import { useEffect, useLayoutEffect, useMemo, useRef, useState } from 'react';
import { Link, useLocation, useNavigationType, useSearchParams } from 'react-router';
import { ArrowUp, ChevronDown, Eye, Film, Radio, Search, Users } from 'lucide-react';
import { GAME_REGISTRY } from '@shared/game-registry';
import DevHeader from '../components/DevHeader.jsx';
import { useLocale } from '../core/contexts/LocaleContext.jsx';
import {
    SCENARIO_MODES, SCENARIO_SOURCES, SCENARIO_STAGES, SCENARIO_TAG_HINTS, SCENARIO_TOPICS,
    filterScenarios, gameNames, getScenarioModes, getScenarioPlayerLimits, getScenarioSource, listScenarios,
    localizeScenarioText, readWorkbenchFilters, rememberWorkbenchSearch, workbenchScrollKey,
} from '../lib/dev/devRegistry.js';
import { workbenchText } from './devWorkbenchCopy.js';
import { designPages } from './devDesignPages.js';

const modeMeta = {
    view: { Icon: Eye, className: 'bg-sky-500/10 text-sky-700 dark:text-sky-300' },
    animate: { Icon: Film, className: 'bg-amber-500/10 text-amber-700 dark:text-amber-300' },
    live: { Icon: Radio, className: 'bg-emerald-500/10 text-emerald-700 dark:text-emerald-300' },
};

const games = GAME_REGISTRY.map(game => [game.id, gameNames(game)]);
const gameIds = games.map(([id]) => id);
const chipClass = 'min-h-11 rounded-xl border px-3 text-sm font-semibold transition-colors focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-emerald-500';
const chipOff = 'border-slate-300 bg-white text-slate-700 hover:border-emerald-500 dark:border-slate-600 dark:bg-slate-950 dark:text-slate-200';
// The filter's name in one column, its choices in the other.
const filterRow = 'grid grid-cols-[3rem_minmax(0,1fr)] items-start gap-2 text-xs font-semibold text-slate-600 dark:text-slate-300';
const filterName = 'flex min-h-11 items-center sm:min-h-0';
const badgeClass = 'inline-flex items-center rounded-md px-2 py-1 font-medium';
// One colour per tag type; sky / amber / emerald stay with the View / Animate / Live badges.
const tagTone = {
    stage: { on: 'border-violet-600 bg-violet-600 text-white dark:border-violet-400 dark:bg-violet-400 dark:text-slate-950', badge: 'bg-violet-500/10 text-violet-700 dark:text-violet-300' },
    topic: { on: 'border-rose-600 bg-rose-600 text-white dark:border-rose-400 dark:bg-rose-400 dark:text-slate-950', badge: 'bg-rose-500/10 text-rose-700 dark:text-rose-300' },
    source: { on: 'border-slate-700 bg-slate-700 text-white dark:border-slate-300 dark:bg-slate-300 dark:text-slate-950', badge: 'bg-slate-500/10 text-slate-700 dark:text-slate-300' },
};
const tagGroups = [['stage', SCENARIO_STAGES], ['topic', SCENARIO_TOPICS], ['source', SCENARIO_SOURCES]];

// Scroll position and collapsed games, saved when a scenario opens.
const readVisit = (key) => {
    try { return { y: 0, closed: [], ...JSON.parse(window.sessionStorage.getItem(key)) }; } catch { return { y: 0, closed: [] }; }
};
const saveVisit = (key, closed) => {
    try { window.sessionStorage.setItem(key, JSON.stringify({ y: window.scrollY, closed })); } catch { /* Private mode: skip restore. */ }
};

export default function DevWorkbench() {
    const scenarios = useMemo(() => listScenarios(), []);
    const [params, setParams] = useSearchParams();
    const { search } = useLocation();
    const navigationType = useNavigationType();
    const { locale } = useLocale();
    const filters = readWorkbenchFilters(params, gameIds);
    const { query, gameId, mode } = filters;
    const visible = filterScenarios(scenarios, filters);
    const scrollKey = workbenchScrollKey(search);
    const text = value => localizeScenarioText(value, locale);
    const t = (key, vars) => workbenchText(locale, key, vars);
    // BrowserRouter commits URL changes in a transition, so the input keeps its own value;
    // only browser back/forward copies the URL query back in.
    const [draft, setDraft] = useState(query);
    useEffect(() => {
        if (navigationType === 'POP') setDraft(query);
    }, [navigationType, query]);

    const [closed, setClosed] = useState(() => readVisit(scrollKey).closed);
    // Restore only on arrival; later filter changes must not jump to an older saved position.
    const restored = useRef(false);
    useLayoutEffect(() => {
        if (restored.current) return;
        restored.current = true;
        const { y } = readVisit(scrollKey);
        if (y) window.scrollTo(0, y);
    }, [scrollKey]);

    const filtersRef = useRef(null);
    const [pastFilters, setPastFilters] = useState(false);
    useEffect(() => {
        // The bottom margin counts filters below the fold as visible, so jumping straight past them still fires.
        const observer = new IntersectionObserver(([entry]) => setPastFilters(!entry.isIntersecting),
            { rootMargin: '0px 0px 1000000px 0px' });
        observer.observe(filtersRef.current);
        return () => observer.disconnect();
    }, []);
    const backToFilters = () => {
        filtersRef.current.scrollIntoView();
        filtersRef.current.focus({ preventScroll: true });
    };

    const setFilter = (key, value, options) => {
        const next = new URLSearchParams(params);
        if (!value || value === 'all') next.delete(key);
        else next.set(key, value);
        setParams(next, options);
    };
    const chipRow = (label, key, vocabulary, active) => (
        <div role="group" aria-label={label} className={filterRow}>
            <span className="flex min-h-11 items-center">{label}</span>
            <div className="flex flex-wrap gap-2">
                {Object.entries(vocabulary).map(([value, names]) => (
                    <button key={value} type="button" aria-pressed={active === value} title={text(SCENARIO_TAG_HINTS[key][value])}
                        onClick={() => setFilter(key, active === value ? 'all' : value)}
                        className={`${chipClass} ${active === value ? tagTone[key].on : chipOff}`}>
                        {text(names)}
                    </button>
                ))}
            </div>
        </div>
    );
    const groups = visible.reduce((result, scenario) => {
        (result[scenario.gameId] ||= []).push(scenario);
        return result;
    }, {});

    return (
        <main className="min-h-[100dvh] bg-slate-100 px-3 pb-20 pt-4 text-slate-950 dark:bg-slate-950 dark:text-slate-50 sm:px-8 sm:pt-8">
            <div className="mx-auto max-w-7xl">
                <div className="mb-3"><DevHeader current="/dev" /></div>
                <h1 className="sr-only">{t('title')}</h1>

                <section ref={filtersRef} tabIndex={-1} aria-label={t('filters')} className="mb-3 grid scroll-mt-4 gap-3 rounded-2xl border border-slate-300 bg-white p-3 shadow-sm focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-emerald-500 dark:border-slate-700 dark:bg-slate-900 sm:grid-cols-[minmax(0,1fr)_12rem_10rem]">
                    <label className="text-xs font-semibold text-slate-600 dark:text-slate-300">
                        <span className="sr-only sm:not-sr-only">{t('search')}</span>
                        <span className="relative block sm:mt-1">
                            <Search size={16} aria-hidden="true" className="pointer-events-none absolute left-3 top-1/2 -translate-y-1/2 text-slate-400" />
                            <input type="search" value={draft} onChange={(event) => { setDraft(event.target.value); setFilter('q', event.target.value, { replace: true }); }} placeholder={t('searchPlaceholder')} className="min-h-11 w-full rounded-xl border border-slate-300 bg-white pl-9 pr-3 text-sm focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-emerald-500 dark:border-slate-600 dark:bg-slate-950" />
                        </span>
                    </label>
                    <label className={`${filterRow} sm:block`}>
                        <span className={filterName}>{t('game')}</span>
                        <select value={gameId} onChange={(event) => setFilter('game', event.target.value)} className="min-h-11 sm:mt-1 w-full rounded-xl border border-slate-300 bg-white px-3 text-sm focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-emerald-500 dark:border-slate-600 dark:bg-slate-950">
                            <option value="all">{t('allGames')}</option>
                            {games.map(([id, names]) => <option key={id} value={id}>{text(names)}</option>)}
                        </select>
                    </label>
                    <label className={`${filterRow} sm:block`}>
                        <span className={filterName}>{t('mode')}</span>
                        <select value={mode} onChange={(event) => setFilter('mode', event.target.value)} className="min-h-11 sm:mt-1 w-full rounded-xl border border-slate-300 bg-white px-3 text-sm focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-emerald-500 dark:border-slate-600 dark:bg-slate-950">
                            <option value="all">{t('allModes')}</option>
                            {Object.entries(SCENARIO_MODES).map(([value, label]) => <option key={value} value={value}>{text(label)}</option>)}
                        </select>
                    </label>
                    <div className="grid gap-3 sm:col-span-3 sm:gap-2">
                        {chipRow(t('stage'), 'stage', SCENARIO_STAGES, filters.stage)}
                        {chipRow(t('topic'), 'topic', SCENARIO_TOPICS, filters.topic)}
                        {chipRow(t('source'), 'source', SCENARIO_SOURCES, filters.source)}
                    </div>
                </section>

                <details data-tag-guide className="group/guide mb-2 rounded-xl border border-slate-300 bg-white text-sm dark:border-slate-700 dark:bg-slate-900">
                    <summary className="flex min-h-11 cursor-pointer list-none items-center justify-between gap-2 rounded-xl px-4 py-2 font-semibold focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-emerald-500 [&::-webkit-details-marker]:hidden">
                        {t('tagGuide')}
                        <ChevronDown size={16} aria-hidden="true" className="text-slate-500 transition-transform group-open/guide:rotate-180 motion-reduce:transition-none" />
                    </summary>
                    <div className="grid gap-4 px-4 pb-4 sm:grid-cols-3">
                        {tagGroups.map(([group, vocabulary]) => (
                            <div key={group} className="grid content-start gap-1.5">
                                <p id={`tag-guide-${group}`} className="text-xs font-semibold text-slate-600 dark:text-slate-300">{t(group)}</p>
                                <dl aria-labelledby={`tag-guide-${group}`} className="grid gap-1.5">
                                    {Object.entries(vocabulary).map(([value, names]) => (
                                        <div key={value} className="grid grid-cols-[auto_minmax(0,1fr)] items-baseline gap-2">
                                            <dt className={`${badgeClass} text-xs ${tagTone[group].badge}`}>{text(names)}</dt>
                                            <dd className="text-xs leading-5 text-slate-600 dark:text-slate-400">{text(SCENARIO_TAG_HINTS[group][value])}</dd>
                                        </div>
                                    ))}
                                </dl>
                            </div>
                        ))}
                    </div>
                </details>

                <nav data-design-pages aria-label={t('designPages')} className="mb-2 grid grid-cols-[auto_minmax(0,1fr)] gap-x-4 px-1 text-sm">
                    <span className="flex min-h-11 items-center self-start text-xs font-semibold text-slate-600 dark:text-slate-300">{t('designPages')}</span>
                    <div className="flex flex-wrap gap-x-4">{designPages.map(page => (
                        <Link key={page.path} to={page.path} title={text(page.hint)} className="inline-flex min-h-11 items-center rounded underline underline-offset-4 hover:text-emerald-700 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-emerald-500 dark:hover:text-emerald-300">{text(page.name)}</Link>
                    ))}</div>
                </nav>

                <div className="mb-3 flex items-center justify-between gap-3 font-mono text-xs text-slate-500 dark:text-slate-400">
                    <span>{t('count', { shown: visible.length, total: scenarios.length })}</span>
                    <span className="text-right">{t('shareable')}</span>
                </div>

                {visible.length === 0 ? (
                    <section className="rounded-2xl border border-dashed border-slate-400 px-6 py-16 text-center dark:border-slate-700">
                        <h2 className="font-semibold">{t('noMatch')}</h2>
                        <button type="button" onClick={() => { setDraft(''); setParams(new URLSearchParams()); }} className="mt-3 min-h-11 rounded-xl bg-slate-900 px-4 text-sm font-semibold text-white focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-emerald-500 dark:bg-slate-100 dark:text-slate-900">{t('clearFilters')}</button>
                    </section>
                ) : Object.entries(groups).map(([id, gameScenarios]) => (
                    <details key={id} open={!closed.includes(id)} className="group mb-7"
                        onToggle={({ currentTarget: { open } }) => setClosed(ids => (open ? ids.filter(other => other !== id) : [...new Set([...ids, id])]))}>
                        <summary className="mb-2 min-h-11 cursor-pointer list-none rounded-xl px-2 flex items-center gap-2 transition-colors hover:bg-slate-200/70 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-emerald-500 dark:hover:bg-slate-800/70">
                            <span className="text-2xl" aria-hidden="true">{gameScenarios[0].gameIcon}</span>
                            <span className="text-lg font-bold">
                                {localizeScenarioText(gameScenarios[0].gameName, locale)}
                                {locale !== 'en' && gameScenarios[0].gameName?.en && <span className="text-sm font-medium text-slate-500 dark:text-slate-400"> · {gameScenarios[0].gameName.en}</span>}
                            </span>
                            <span className="font-mono text-xs text-slate-500">{gameScenarios.length}</span>
                            <ChevronDown size={18} aria-hidden="true" className="ml-auto text-slate-500 transition-transform group-open:rotate-180 motion-reduce:transition-none" />
                        </summary>
                        <div className="overflow-hidden rounded-2xl border border-slate-300 bg-white divide-y divide-slate-200 dark:border-slate-700 dark:bg-slate-900 dark:divide-slate-800">
                            {gameScenarios.map((scenario) => {
                                const modes = getScenarioModes(scenario);
                                const limits = getScenarioPlayerLimits(scenario);
                                const seatsLabel = limits.min === limits.max ? t('seatsFixed', { count: limits.min })
                                    : t('seatsRange', { min: limits.min, max: limits.max, fallback: limits.default ?? scenario.seats.length });
                                return (
                                    <article key={scenario.id} className="grid gap-3 p-4 sm:grid-cols-[minmax(0,1fr)_auto] sm:items-center">
                                        <div className="min-w-0">
                                            <div className="flex flex-wrap items-center gap-2">
                                                <h3 className="font-semibold">{text(scenario.label) || scenario.id}</h3>
                                                <code className="rounded bg-slate-100 px-1.5 py-0.5 text-[11px] text-slate-600 dark:bg-slate-800 dark:text-slate-300">{scenario.id}</code>
                                            </div>
                                            {text(scenario.description) && <p className="mt-1 max-w-3xl text-sm leading-5 text-slate-600 dark:text-slate-400">{text(scenario.description)}</p>}
                                            <div className="mt-2 flex flex-wrap items-center gap-2 text-xs">
                                                <span className="inline-flex items-center gap-1 text-slate-500"><Users size={14} aria-hidden="true" /> {seatsLabel}</span>
                                                {[['stage', scenario.stage], ...(scenario.topics ?? []).map(topic => ['topic', topic]), ['source', getScenarioSource(scenario)]]
                                                    .filter(([, value]) => value).map(([group, value]) => (
                                                        <span key={`${group}-${value}`} title={text(SCENARIO_TAG_HINTS[group][value])} className={`${badgeClass} ${tagTone[group].badge}`}>
                                                            {text(Object.fromEntries(tagGroups)[group][value])}
                                                        </span>
                                                    ))}
                                                {modes.map(value => {
                                                    const { Icon, className } = modeMeta[value];
                                                    return <span key={value} className={`inline-flex items-center gap-1 rounded-md px-2 py-1 font-medium ${className}`}><Icon size={13} aria-hidden="true" />{text(SCENARIO_MODES[value])}</span>;
                                                })}
                                            </div>
                                        </div>
                                        <div className="flex flex-wrap gap-2 sm:justify-end">
                                            {modes.map(value => {
                                                const { Icon } = modeMeta[value];
                                                return (
                                                    <Link key={value} to={`/dev/${scenario.gameId}/${scenario.id}?mode=${value}&seat=0`} onClick={() => { saveVisit(scrollKey, closed); rememberWorkbenchSearch(search); }} className="min-h-11 rounded-xl border border-slate-300 px-3 inline-flex items-center gap-2 text-sm font-semibold transition-colors hover:border-emerald-500 hover:bg-emerald-50 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-emerald-500 dark:border-slate-600 dark:hover:border-emerald-400 dark:hover:bg-emerald-950/30">
                                                        <Icon size={16} aria-hidden="true" /> {text(SCENARIO_MODES[value])}
                                                    </Link>
                                                );
                                            })}
                                        </div>
                                    </article>
                                );
                            })}
                        </div>
                    </details>
                ))}
            </div>
            {pastFilters && (
                <button type="button" aria-label={t('backToFilters')} title={t('backToFilters')} onClick={backToFilters} className="fixed bottom-4 right-4 z-20 inline-flex min-h-11 min-w-11 items-center justify-center gap-2 rounded-full bg-slate-900 sm:px-4 text-sm font-semibold text-white shadow-lg transition-colors hover:bg-slate-700 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-emerald-500 dark:bg-slate-100 dark:text-slate-900 dark:hover:bg-white sm:bottom-6 sm:right-1/2 sm:translate-x-1/2">
                    <ArrowUp size={16} aria-hidden="true" /> <span className="hidden sm:inline">{t('backToFilters')}</span>
                </button>
            )}
        </main>
    );
}
