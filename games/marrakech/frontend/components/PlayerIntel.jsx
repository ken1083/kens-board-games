import { cn } from '@utils/utils';
import { Layers, Trophy } from 'lucide-react';
import { THEME } from '../theme';
import { GAME_PHASES } from '../../shared/constants';

export function PlayerIntel({ t, gameState, playerId, compact = false }) {
    const isGameOver = gameState.phase === GAME_PHASES.GAME_OVER;
    // 简单的全图遍历函数来查点这名玩家在场上的地毯格子数（用于算分）
    const getVisibleRugCellsCount = (targetPlayerId) => {
        if (!gameState || !gameState.board) return 0;
        let count = 0;
        for (let r = 0; r < gameState.board.length; r++) {
            for (let c = 0; c < gameState.board[r].length; c++) {
                const cell = gameState.board[r][c];
                if (cell && cell.ownerId === targetPlayerId) {
                    count++;
                }
            }
        }
        return count;
    };

    if (compact) {
        return (
            <section className="marrakech-player-intel" aria-label={t('intel.label')} data-player-count={String(gameState.players.length)}>
                <div className="marrakech-intel-list">
                    {gameState.players.map((p, idx) => {
                        const isCurrentTurn = !isGameOver && gameState.turnIndex === idx;
                        const assignedColors = p.assignedColors?.length ? p.assignedColors : [p.color].filter(Boolean);
                        const finalScore = isGameOver ? (p.isBankrupt ? 0 : p.dirhams + getVisibleRugCellsCount(p.id)) : null;
                        const initial = String(p.name ?? '').trim().charAt(0).toUpperCase() || '?';

                        return (
                            <article
                                key={p.id}
                                className="marrakech-intel-player"
                                data-current-turn={String(isCurrentTurn)}
                                data-bankrupt={String(Boolean(p.isBankrupt))}
                            >
                                <header className="marrakech-intel-identity">
                                    <div className="marrakech-player-ring-wrap">
                                        <span
                                            className="marrakech-player-ring"
                                            style={{ borderColor: p.color, backgroundColor: `${p.color}40` }}
                                            aria-hidden="true"
                                        >
                                            {initial}
                                        </span>
                                        {p.id === playerId && <span className="marrakech-intel-badge marrakech-badge-you">{t('common:you')}</span>}
                                        {p.isBankrupt && (
                                            <span
                                                className="marrakech-intel-badge marrakech-bankrupt-badge"
                                                data-bankrupt-badge={true}
                                                aria-label={t('intel.playerBankrupt', { name: p.name })}
                                            >
                                                {t('intel.bankrupt')}
                                            </span>
                                        )}
                                    </div>
                                    <strong className="marrakech-player-name">{p.name}</strong>
                                    {isCurrentTurn && <span className="sr-only">{t('intel.currentTurn')}</span>}
                                </header>
                                <div className="marrakech-intel-resources">
                                    <div className="marrakech-dirhams" title={t('intel.dirhams')} aria-label={t('intel.dirhamCount', { count: p.dirhams })}>
                                        <span className="marrakech-dirham-icon" aria-hidden="true">🪙</span>
                                        <strong>{p.dirhams}</strong>
                                    </div>
                                    <div className="marrakech-rug-list" data-rug-count={String(assignedColors.length)}>
                                        {assignedColors.map(color => {
                                            const asset = THEME.rugAssets[color];
                                            const colorKey = THEME.rugThemes[color]?.nameKey;
                                            const count = (p.currentRugColor === color ? 1 : 0) + (p.rugCountsRemaining?.[color] ?? 0);
                                            const isCurrentRug = isCurrentTurn && p.currentRugColor === color;

                                            return asset && colorKey && (
                                                <div
                                                    key={color}
                                                    className="marrakech-rug-resource"
                                                    data-rug-color={color}
                                                    data-current-rug={String(isCurrentRug)}
                                                    role="group"
                                                    aria-label={t('intel.rugsRemaining', { count, color: t(colorKey) })}
                                                >
                                                    <span className="marrakech-rug-surface">
                                                        <span className="marrakech-rug-icon" aria-hidden="true">
                                                            <span className="marrakech-rug-half" style={{ backgroundImage: `url('${asset}')`, transform: 'rotate(-90deg)' }} />
                                                            <span className="marrakech-rug-half" style={{ backgroundImage: `url('${asset}')`, transform: 'rotate(90deg)' }} />
                                                        </span>
                                                        <span className="marrakech-rug-count">
                                                            <strong aria-hidden="true">{count}</strong>
                                                            {isCurrentRug && <span className="marrakech-rug-next" data-rug-next={true}>{t('intel.next')}</span>}
                                                        </span>
                                                    </span>
                                                </div>
                                            );
                                        })}
                                    </div>
                                </div>
                                {isGameOver && <span className="marrakech-final-score">{t('intel.finalScore', { score: finalScore })}</span>}
                            </article>
                        );
                    })}
                </div>
            </section>
        );
    }

    return (
        <section aria-label={t('intel.label')} className="bg-white/80 p-5 rounded-[2rem] shadow-sm border border-neutral-100 flex-1 flex flex-col min-h-0">
            <div className="space-y-3 flex-1 overflow-y-auto pl-1 pr-1 pt-1 pb-1">
                {gameState.players.map((p, idx) => {
                    const isBankrupt = p.isBankrupt;
                    const isCurrentTurn = !isGameOver && gameState.turnIndex === idx;
                    const rugCells = getVisibleRugCellsCount(p.id);
                    const finalScore = isBankrupt ? 0 : (p.dirhams + rugCells);

                    return (
                        <div
                            key={p.id}
                            data-desktop-player-intel={true}
                            data-current-turn={String(isCurrentTurn)}
                            className={cn(
                                "p-3 rounded-2xl border-2 transition-all relative overflow-hidden",
                                isCurrentTurn ? "border-amber-500 border-2 bg-amber-50/50 shadow-[0_0_15px_rgba(245,158,11,0.1)] scale-[1.02]" : "border-amber-100 border-1 bg-amber-50/30"
                            )}
                        >
                            <div className="flex items-center justify-between mb-2.5">
                                <div className="flex min-w-0 items-center gap-2 overflow-hidden">
                                    <div className="w-3.5 h-3.5 shrink-0 aspect-square rounded-full shadow-sm" style={{ backgroundColor: p.color }}></div>
                                    <span className="marrakech-desktop-player-name min-w-0 max-w-[100px] overflow-x-auto overflow-y-hidden whitespace-nowrap text-sm font-bold text-neutral-800" tabIndex={0} title={p.name}>
                                        {p.name}
                                    </span>
                                </div>
                                <div className="flex gap-1.5 flex-wrap justify-end pl-2">
                                    {p.id === playerId && <span className="text-[10px] bg-amber-100/80 border border-amber-200/80 text-amber-600 px-1.5 py-0.5 rounded font-black tracking-wide">{t('common:you')}</span>}
                                </div>
                            </div>

                            <div className="rounded-xl text-xs font-bold grid grid-cols-2 gap-y-3 mt-4 px-1">
                                <div className="text-yellow-700 flex items-center gap-1.5">
                                    <span className="text-[14px] leading-none">🪙</span>
                                    <span className="text-[12px] font-black">{t('intel.balance', { amount: p.dirhams })}</span>
                                </div>
                                <div className="flex items-center justify-end">
                                    <div className={cn(
                                        "flex items-center gap-1.5 rounded-full text-[12px] font-black transition-colors",
                                        isGameOver ? "text-indigo-700" : "text-neutral-400"
                                    )}>
                                        <Trophy size={14} strokeWidth={2.5} />
                                        <span>{t('intel.score', { value: isGameOver ? finalScore : '—' })}</span>
                                    </div>
                                </div>

                                <div className="text-orange-700 flex flex-col gap-2 px-0.5 col-span-2 border-t border-amber-500/10 pt-3 mt-1">
                                    <div className="flex items-center justify-between">
                                        <div className="flex items-center gap-2">
                                            <Layers size={14} className="text-orange-600" strokeWidth={2.5} />
                                            <span className="text-[11px] font-black uppercase tracking-wider text-orange-800/60">{t('intel.remaining')}</span>
                                        </div>
                                        <span className="text-[10px] font-bold text-orange-600/50 bg-orange-50 px-1.5 py-0.5 rounded-md">{t('intel.total', { count: p.rugsRemaining })}</span>
                                    </div>
                                    <div className="flex flex-wrap gap-2.5">
                                        {(p.assignedColors || [p.color]).map((c, cIdx) => {
                                            // C5: read the public per-color counter kept in sync by the engine.
                                            const colorKey = THEME.rugThemes[c]?.nameKey;
                                            const inInventory = p.rugCountsRemaining?.[c] ?? 0;
                                            const colorCount = (p.currentRugColor === c ? 1 : 0) + inInventory;
                                            const isCurrent = p.currentRugColor === c && isCurrentTurn;

                                            return THEME.rugAssets[c] && colorKey && (
                                                <div key={cIdx} role="group"
                                                    aria-label={t('intel.rugsRemaining', { count: colorCount, color: t(colorKey) })}
                                                    className={cn(
                                                    "flex items-center gap-2 p-1.5 rounded-xl transition-all",
                                                    isCurrent
                                                        ? "bg-amber-100 border-amber-300 shadow-sm scale-105"
                                                        : ""
                                                )}>
                                                    <div className={cn(
                                                        "w-8 h-4 rounded-sm overflow-hidden flex flex-shrink-0 gap-0",
                                                        isCurrent ? "border-amber-400" : ""
                                                    )}>
                                                        <div
                                                            className="w-1/2 h-full"
                                                            style={{
                                                                backgroundImage: `url('${THEME.rugAssets[c]}')`,
                                                                backgroundSize: '100% 100%',
                                                                transform: 'rotate(-90deg)'
                                                            }}
                                                        />
                                                        <div
                                                            className="w-1/2 h-full -ml-[0.5px]"
                                                            style={{
                                                                backgroundImage: `url('${THEME.rugAssets[c]}')`,
                                                                backgroundSize: '100% 100%',
                                                                transform: 'rotate(90deg)'
                                                            }}
                                                        />
                                                    </div>
                                                    <div className="flex flex-col items-center justify-center leading-none min-w-[12px]">
                                                        <span aria-hidden="true" className={cn("text-[13px] font-black", isCurrent ? "text-amber-800" : "text-neutral-700")}>
                                                            {colorCount}
                                                        </span>
                                                        {isCurrent && (
                                                            <span className="text-[7px] font-black text-amber-600 mt-0.5 animate-pulse">{t('intel.next')}</span>
                                                        )}
                                                    </div>
                                                </div>
                                            );
                                        })}
                                    </div>
                                </div>
                            </div>
                            {isBankrupt && (
                                <span
                                    className="marrakech-intel-badge marrakech-desktop-bankrupt-badge"
                                    data-desktop-bankrupt-badge={true}
                                    aria-label={t('intel.playerBankrupt', { name: p.name })}
                                >
                                    {t('intel.bankrupt')}
                                </span>
                            )}
                        </div>
                    );
                })}
            </div>
        </section>
    );
}
