// DevPanel — DEV-only unified lobby panel. Lists every game's dev scenarios;
// each row links to the three /dev modes (view / animate / live). Replaces the
// old DevPreviewPanel + DebugGamePanel.
import { useMemo, useState } from 'react';
import { Link } from 'react-router-dom';
import { Wrench } from 'lucide-react';
import { listScenarios } from '../lib/dev/devRegistry.js';

export function DevPanel() {
    // Hooks first (unconditional) — the dev gate happens after, so this stays
    // compliant with the rules of hooks.
    const [seat, setSeat] = useState(0);
    const scenarios = useMemo(() => listScenarios(), []);

    if (!import.meta.env.DEV || scenarios.length === 0) return null;

    return (
        <div className="mt-8">
            <div className="mb-3 flex items-center gap-2 text-amber-700 dark:text-amber-400">
                <Wrench size={16} />
                <span className="text-sm font-bold uppercase tracking-wider">Dev Scenarios</span>
                <span className="text-[10px] font-bold px-1.5 py-0.5 rounded bg-amber-100 text-amber-700 dark:bg-amber-950 dark:text-amber-400">dev only</span>
                <label className="ml-auto text-xs flex items-center gap-1">视角座位:
                    <input
                        type="number"
                        min={0}
                        value={seat}
                        onChange={(e) => setSeat(Math.max(0, Number(e.target.value) || 0))}
                        className="w-12 px-1 py-0.5 rounded border border-amber-400/40 bg-white dark:bg-neutral-900"
                    />
                </label>
            </div>
            <div className="grid grid-cols-1 sm:grid-cols-2 gap-2 sm:gap-3">
                {scenarios.map((sc) => {
                    const base = `/dev/${sc.gameId}/${sc.id}?seat=${seat}`;
                    return (
                        <div key={`${sc.gameId}:${sc.id}`} className="flex flex-col gap-1 px-4 py-3 rounded-xl border border-dashed border-amber-400/50 dark:border-amber-500/30">
                            <div className="flex items-center gap-2">
                                <span className="text-xl">{sc.gameIcon}</span>
                                <div className="min-w-0 flex-1">
                                    <div className="text-sm font-bold truncate">{sc.gameName}</div>
                                    <div className="text-xs text-amber-700 dark:text-amber-400 truncate">{sc.label || sc.id}</div>
                                </div>
                            </div>
                            {sc.description && <div className="text-[11px] text-neutral-500 leading-snug line-clamp-2">{sc.description}</div>}
                            <div className="flex gap-2 mt-1 text-xs font-bold">
                                <Link to={`${base}&mode=view`} className="px-2 py-1 rounded bg-amber-100 dark:bg-amber-950/40 text-amber-800 dark:text-amber-300">👁 View</Link>
                                <Link to={`${base}&mode=animate`} className="px-2 py-1 rounded bg-amber-100 dark:bg-amber-950/40 text-amber-800 dark:text-amber-300">🎬 Animate</Link>
                                {sc.bots && <Link to={`${base}&mode=live`} className="px-2 py-1 rounded bg-emerald-100 dark:bg-emerald-950/40 text-emerald-800 dark:text-emerald-300">🤖 Play</Link>}
                            </div>
                        </div>
                    );
                })}
            </div>
        </div>
    );
}
