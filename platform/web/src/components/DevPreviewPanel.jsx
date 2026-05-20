/**
 * DevPreviewPanel — dev-only Lobby panel that lists every game's preview scenarios.
 *
 * Hidden in production (gated by import.meta.env.DEV). Vite tree-shakes the
 * preview registry + scenario factories out of prod builds when this gate is false.
 *
 * Behavior:
 *   - Reads "my" playerId from useIdentity()
 *   - Tracks perspective ('A' | 'B') in localStorage so the toggle persists
 *   - Lists every scenario from every game with a previewState.js
 *   - Clicking a scenario navigates to /<gameId>/PREVIEW/play with location.state
 *     populated, including `preview: true` which Game.jsx uses to enable
 *     preview mode (no-op socket emits server-side).
 */

import { useState, useMemo } from 'react';
import { useNavigate } from 'react-router-dom';
import { Wrench, Users } from 'lucide-react';
import { useIdentity } from '@hooks/useIdentity';
import { getAllPreviewScenarios } from '@/lib/previewRegistry';

const PERSPECTIVE_KEY = 'previewPerspective';

function readPerspective() {
    const stored = typeof localStorage !== 'undefined' && localStorage.getItem(PERSPECTIVE_KEY);
    return stored === 'B' ? 'B' : 'A';
}

function writePerspective(value) {
    if (typeof localStorage !== 'undefined') localStorage.setItem(PERSPECTIVE_KEY, value);
}

export function DevPreviewPanel() {
    if (!import.meta.env.DEV) return null;

    const navigate = useNavigate();
    const myPlayerId = useIdentity();
    const [perspective, setPerspective] = useState(readPerspective);

    const scenarios = useMemo(
        () => getAllPreviewScenarios(myPlayerId, perspective),
        [myPlayerId, perspective]
    );

    const togglePerspective = () => {
        const next = perspective === 'A' ? 'B' : 'A';
        setPerspective(next);
        writePerspective(next);
    };

    const openScenario = (sc) => {
        navigate(`/${sc.gameId}/PREVIEW/play`, {
            state: {
                gameState: sc.gameState,
                room: sc.room,
                preview: true,
            },
        });
    };

    return (
        <div className="mt-8 sm:mt-12">
            <div className="mb-3 flex items-center justify-between gap-2 flex-wrap">
                <div className="flex items-center gap-2 text-amber-700 dark:text-amber-400">
                    <Wrench size={16} />
                    <span className="text-sm font-bold uppercase tracking-wider">UI Previews</span>
                    <span className="text-[10px] font-bold px-1.5 py-0.5 rounded bg-amber-100 text-amber-700 dark:bg-amber-950 dark:text-amber-400">
                        dev only
                    </span>
                </div>
                <button
                    onClick={togglePerspective}
                    className="flex items-center gap-1.5 px-3 py-1 rounded-lg text-xs font-medium border border-amber-400/40 text-amber-700 hover:bg-amber-50 dark:border-amber-500/40 dark:text-amber-400 dark:hover:bg-amber-950/30 transition-colors"
                    title="切换视角：从座位 A 或 B 看战局"
                >
                    <Users size={13} />
                    <span>视角：</span>
                    <span className={`px-1.5 rounded ${perspective === 'A' ? 'bg-amber-400 text-amber-950' : 'text-amber-600/60'}`}>A</span>
                    <span className="text-amber-400/40">·</span>
                    <span className={`px-1.5 rounded ${perspective === 'B' ? 'bg-amber-400 text-amber-950' : 'text-amber-600/60'}`}>B</span>
                </button>
            </div>

            {scenarios.length === 0 ? (
                <div className="text-center text-xs text-neutral-500 dark:text-neutral-500 py-4 border border-dashed border-amber-400/30 rounded-xl">
                    暂无 preview — 在 <code className="text-[11px] bg-neutral-200 dark:bg-neutral-800 px-1.5 py-0.5 rounded">games/&lt;id&gt;/frontend/previewState.js</code> 添加 <code className="text-[11px] bg-neutral-200 dark:bg-neutral-800 px-1.5 py-0.5 rounded">getPreviewScenarios</code> 即可
                </div>
            ) : (
                <div className="grid grid-cols-1 sm:grid-cols-2 gap-2 sm:gap-3">
                    {scenarios.map((sc) => (
                        <button
                            key={`${sc.gameId}:${sc.id}`}
                            onClick={() => openScenario(sc)}
                            title={sc.description}
                            className="flex flex-col gap-1 px-4 py-3 rounded-xl border border-dashed border-amber-400/50 text-left hover:bg-amber-50 hover:border-amber-500 transition-all dark:border-amber-500/30 dark:hover:bg-amber-950/30 group"
                        >
                            <div className="flex items-center gap-2">
                                <span className="text-xl">{sc.gameIcon}</span>
                                <div className="min-w-0 flex-1">
                                    <div className="text-sm font-bold text-neutral-800 dark:text-neutral-200 truncate">{sc.gameName}</div>
                                    <div className="text-xs text-amber-700 dark:text-amber-400 truncate">{sc.label}</div>
                                </div>
                            </div>
                            {sc.description && (
                                <div className="text-[11px] text-neutral-500 dark:text-neutral-500 leading-snug line-clamp-2">
                                    {sc.description}
                                </div>
                            )}
                            <div className="text-[10px] text-neutral-400 dark:text-neutral-600 mt-0.5">
                                视角：{sc.viewerSeatLabel}
                            </div>
                        </button>
                    ))}
                </div>
            )}
        </div>
    );
}
