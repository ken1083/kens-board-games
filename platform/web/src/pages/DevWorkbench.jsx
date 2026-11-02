import { useMemo, useState } from 'react';
import { Link } from 'react-router';
import { ArrowLeft, ChevronDown, Eye, Film, Radio, Search, Users, Wrench } from 'lucide-react';
import { GAME_REGISTRY } from '@shared/game-registry';
import ThemeToggle from '../components/ThemeToggle';
import { filterScenarios, getScenarioModes, getScenarioPlayerLimits, listScenarios } from '../lib/dev/devRegistry.js';

const modeMeta = {
    view: { label: 'View', Icon: Eye, className: 'bg-sky-500/10 text-sky-700 dark:text-sky-300' },
    animate: { label: 'Animate', Icon: Film, className: 'bg-amber-500/10 text-amber-700 dark:text-amber-300' },
    live: { label: 'Live', Icon: Radio, className: 'bg-emerald-500/10 text-emerald-700 dark:text-emerald-300' },
};

const games = GAME_REGISTRY.map(game => [game.id, game.name_en || game.name_ch]);

export default function DevWorkbench() {
    const scenarios = useMemo(() => listScenarios(), []);
    const [query, setQuery] = useState('');
    const [gameId, setGameId] = useState('all');
    const [mode, setMode] = useState('all');
    const visible = useMemo(() => filterScenarios(scenarios, { query, gameId, mode }), [scenarios, query, gameId, mode]);
    const groups = visible.reduce((result, scenario) => {
        (result[scenario.gameId] ||= []).push(scenario);
        return result;
    }, {});

    return (
        <main className="min-h-[100dvh] bg-slate-100 px-4 py-5 text-slate-950 dark:bg-slate-950 dark:text-slate-50 sm:px-8 sm:py-8">
            <div className="mx-auto max-w-6xl">
                <header className="mb-6 flex items-start gap-3">
                    <Link to="/" aria-label="Back to lobby" className="min-h-11 min-w-11 rounded-xl border border-slate-300 bg-white inline-flex items-center justify-center transition-colors hover:bg-slate-50 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-emerald-500 dark:border-slate-700 dark:bg-slate-900 dark:hover:bg-slate-800">
                        <ArrowLeft size={20} aria-hidden="true" />
                    </Link>
                    <div className="min-w-0 flex-1">
                        <div className="mb-1 flex items-center gap-2 font-mono text-xs font-semibold uppercase tracking-widest text-emerald-700 dark:text-emerald-400">
                            <Wrench size={15} aria-hidden="true" /> Development only
                        </div>
                        <h1 className="text-2xl font-bold tracking-tight sm:text-3xl">Scenario workbench</h1>
                        <p className="mt-1 max-w-2xl text-sm leading-6 text-slate-600 dark:text-slate-400">Find a reproducible game state, choose a useful mode, and open it directly.</p>
                    </div>
                    <ThemeToggle className="min-h-11 min-w-11" />
                </header>

                <Link to="/dev-ui/rules" className="mb-6 flex min-h-11 flex-wrap items-center justify-between gap-2 rounded-xl border border-emerald-300 bg-emerald-50 px-4 py-3 text-sm text-emerald-950 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-emerald-500 dark:border-emerald-800 dark:bg-emerald-950 dark:text-emerald-100">
                    <span className="font-semibold">Catan · 规则阅读原型 ↗</span>
                    <span className="text-xs">布局 / 搜索 / 字号 / 高亮</span>
                </Link>

                <section aria-label="Scenario filters" className="sticky top-0 z-20 mb-6 grid gap-3 rounded-2xl border border-slate-300 bg-white/95 p-3 shadow-sm backdrop-blur dark:border-slate-700 dark:bg-slate-900/95 sm:grid-cols-[minmax(0,1fr)_12rem_10rem]">
                    <label className="text-xs font-semibold text-slate-600 dark:text-slate-300">
                        Search scenarios
                        <span className="relative mt-1 block">
                            <Search size={16} aria-hidden="true" className="pointer-events-none absolute left-3 top-1/2 -translate-y-1/2 text-slate-400" />
                            <input type="search" value={query} onChange={(event) => setQuery(event.target.value)} placeholder="Name, state, or description" className="min-h-11 w-full rounded-xl border border-slate-300 bg-white pl-9 pr-3 text-sm focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-emerald-500 dark:border-slate-600 dark:bg-slate-950" />
                        </span>
                    </label>
                    <label className="text-xs font-semibold text-slate-600 dark:text-slate-300">
                        Game
                        <select value={gameId} onChange={(event) => setGameId(event.target.value)} className="mt-1 min-h-11 w-full rounded-xl border border-slate-300 bg-white px-3 text-sm focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-emerald-500 dark:border-slate-600 dark:bg-slate-950">
                            <option value="all">All games</option>
                            {games.map(([id, name]) => <option key={id} value={id}>{name}</option>)}
                        </select>
                    </label>
                    <label className="text-xs font-semibold text-slate-600 dark:text-slate-300">
                        Capability
                        <select value={mode} onChange={(event) => setMode(event.target.value)} className="mt-1 min-h-11 w-full rounded-xl border border-slate-300 bg-white px-3 text-sm focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-emerald-500 dark:border-slate-600 dark:bg-slate-950">
                            <option value="all">All modes</option>
                            <option value="view">View</option>
                            <option value="animate">Animate</option>
                            <option value="live">Live</option>
                        </select>
                    </label>
                </section>

                <div className="mb-3 flex items-center justify-between gap-3 font-mono text-xs text-slate-500 dark:text-slate-400">
                    <span>{visible.length} of {scenarios.length} scenarios</span>
                    <span className="text-right">URLs are deterministic and shareable</span>
                </div>

                {visible.length === 0 ? (
                    <section className="rounded-2xl border border-dashed border-slate-400 px-6 py-16 text-center dark:border-slate-700">
                        <h2 className="font-semibold">No matching scenarios</h2>
                        <button type="button" onClick={() => { setQuery(''); setGameId('all'); setMode('all'); }} className="mt-3 min-h-11 rounded-xl bg-slate-900 px-4 text-sm font-semibold text-white focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-emerald-500 dark:bg-slate-100 dark:text-slate-900">Clear filters</button>
                    </section>
                ) : Object.entries(groups).map(([id, gameScenarios]) => (
                    <details key={id} open className="group mb-7">
                        <summary className="mb-2 min-h-11 cursor-pointer list-none rounded-xl px-2 flex items-center gap-2 transition-colors hover:bg-slate-200/70 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-emerald-500 dark:hover:bg-slate-800/70">
                            <span className="text-2xl" aria-hidden="true">{gameScenarios[0].gameIcon}</span>
                            <span className="text-lg font-bold">
                                {gameScenarios[0].gameNameCh || gameScenarios[0].gameName}
                                {gameScenarios[0].gameNameEn && <span className="text-sm font-medium text-slate-500 dark:text-slate-400"> · {gameScenarios[0].gameNameEn}</span>}
                            </span>
                            <span className="font-mono text-xs text-slate-500">{gameScenarios.length}</span>
                            <ChevronDown size={18} aria-hidden="true" className="ml-auto text-slate-500 transition-transform group-open:rotate-180 motion-reduce:transition-none" />
                        </summary>
                        <div className="overflow-hidden rounded-2xl border border-slate-300 bg-white divide-y divide-slate-200 dark:border-slate-700 dark:bg-slate-900 dark:divide-slate-800">
                            {gameScenarios.map((scenario) => {
                                const modes = getScenarioModes(scenario);
                                const limits = getScenarioPlayerLimits(scenario);
                                const seatsLabel = limits.min === limits.max ? `${limits.min} seats`
                                    : `${limits.min}–${limits.max} seats · default ${limits.default ?? scenario.seats.length}`;
                                return (
                                    <article key={scenario.id} className="grid gap-3 p-4 sm:grid-cols-[minmax(0,1fr)_auto] sm:items-center">
                                        <div className="min-w-0">
                                            <div className="flex flex-wrap items-center gap-2">
                                                <h3 className="font-semibold">{scenario.label || scenario.id}</h3>
                                                <code className="rounded bg-slate-100 px-1.5 py-0.5 text-[11px] text-slate-600 dark:bg-slate-800 dark:text-slate-300">{scenario.id}</code>
                                            </div>
                                            {scenario.description && <p className="mt-1 max-w-3xl text-sm leading-5 text-slate-600 dark:text-slate-400">{scenario.description}</p>}
                                            <div className="mt-2 flex flex-wrap items-center gap-2 text-xs">
                                                <span className="inline-flex items-center gap-1 text-slate-500"><Users size={14} aria-hidden="true" /> {seatsLabel}</span>
                                                {modes.map(value => {
                                                    const { Icon, label, className } = modeMeta[value];
                                                    return <span key={value} className={`inline-flex items-center gap-1 rounded-md px-2 py-1 font-medium ${className}`}><Icon size={13} aria-hidden="true" />{label}</span>;
                                                })}
                                            </div>
                                        </div>
                                        <div className="flex flex-wrap gap-2 sm:justify-end">
                                            {modes.map(value => {
                                                const { Icon, label } = modeMeta[value];
                                                return (
                                                    <Link key={value} to={`/dev/${scenario.gameId}/${scenario.id}?mode=${value}&seat=0`} className="min-h-11 rounded-xl border border-slate-300 px-3 inline-flex items-center gap-2 text-sm font-semibold transition-colors hover:border-emerald-500 hover:bg-emerald-50 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-emerald-500 dark:border-slate-600 dark:hover:border-emerald-400 dark:hover:bg-emerald-950/30">
                                                        <Icon size={16} aria-hidden="true" /> {label}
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
        </main>
    );
}
