import { cn } from '@utils/utils';

function CompactPlayerIntel({ t, gameState, playerId, isSetupPhase, configuredPlayerIndex }) {
    return (
        <section className="th-player-intel" aria-label={t('intel.label')}>
            <div className={cn(
                'th-intel-list grid gap-2',
                gameState.players.length === 3 ? 'grid-cols-3' : 'grid-cols-2',
            )}>
                {gameState.players.map((player, index) => {
                    const count = gameState.playerConfigCount?.[player.id] ?? 0;
                    const isCurrent = gameState.turnIndex === index;
                    const canSeeTarget = index === configuredPlayerIndex || Boolean(gameState.winner);
                    const currentPosition = player.currentPos ? `[${player.currentPos.r},${player.currentPos.c}]` : '?';
                    const targetName = canSeeTarget && player.targetName && player.targetName !== '???' && player.targetName !== '?'
                        ? player.targetName
                        : '?';
                    const isYou = player.id === playerId;

                    return (
                        <article key={player.id} data-current-turn={isCurrent || undefined} className="th-intel-player min-w-0 px-1 text-center">
                            <div className="th-player-ring relative mx-auto flex h-8 w-8 items-center justify-center rounded-full border-2 text-sm font-black text-[#5D4037]" style={{ borderColor: player.color, backgroundColor: `${player.color}22` }} aria-label={t('intel.playerColor', { name: player.name })}>
                                {player.name?.slice(0, 1) || '?'}
                                {isYou && <span data-treasure-you="" className="th-ring-badge th-ring-badge-you absolute left-0 -translate-x-1/2 -top-1 rounded border border-blue-200 bg-blue-100 px-0.5 text-[7px] font-black leading-3 text-blue-600">{t('intel.you')}</span>}
                            </div>
                            <strong className="th-player-name mt-1 block text-xs leading-tight text-neutral-800">{player.name}</strong>
                            {isSetupPhase ? (
                                <div className="th-player-details mx-auto mt-1 w-full max-w-[6.5rem] flex justify-center text-center text-[10px] font-semibold leading-tight text-neutral-600">
                                    <span>{t('intel.setupProgress', { count })}</span>
                                </div>
                            ) : (
                                <div className={cn(
                                    'th-player-details mx-auto mt-1 grid w-max max-w-full grid-cols-[max-content_max-content] gap-x-1.5 gap-y-0.5 whitespace-nowrap text-[10px] font-semibold leading-tight',
                                    gameState.players.length === 3 && 'max-[420px]:grid-cols-[max-content] max-[420px]:text-left max-[420px]:[&>span]:col-span-1 max-[420px]:[&>span]:justify-self-start',
                                )}>
                                    <span className="justify-self-start text-stone-500 font-black">{t('intel.start', { value: player.startName || '?' })}</span>
                                    <span className="justify-self-end text-orange-900 font-black">{t('intel.target', { value: targetName })}</span>
                                    <span className="col-span-2 justify-self-start text-orange-500 font-black">{t('intel.position', { value: currentPosition })}</span>
                                </div>
                            )}
                        </article>
                    );
                })}
            </div>
        </section>
    );
}

export function PlayerIntel({ t, gameState, playerId, isSetupPhase, compact = false }) {
    const viewerIndex = gameState.players.findIndex(player => player.id === playerId);
    const configuredPlayerIndex = viewerIndex === -1
        ? -1
        : (viewerIndex + 1) % gameState.players.length;

    if (compact) return CompactPlayerIntel({ t, gameState, playerId, isSetupPhase, configuredPlayerIndex });

    if (isSetupPhase) {
        return (
            <div className="bg-white/80 p-5 rounded-[2rem] shadow-sm border border-neutral-100 flex-1 flex flex-col min-h-0">
                <div className="space-y-3 text-sm text-neutral-600">
                    {gameState.players.map(player => {
                        const count = gameState.playerConfigCount?.[player.id] ?? 0;
                        return (
                            <div key={player.id} className="flex min-w-0 items-center justify-between rounded-xl border border-blue-100 bg-blue-50/50 p-3">
                                <span className="th-player-name font-bold text-neutral-800">{player.name}</span>
                                <span className="shrink-0 font-black text-blue-800">{t('intel.setupProgress', { count })}</span>
                            </div>
                        );
                    })}
                </div>
            </div>
        );
    }

    return (
        <div className="bg-white/80 p-5 rounded-[2rem] shadow-sm border border-neutral-100 flex-1 flex flex-col min-h-0">
            <div className="space-y-3 flex-1 overflow-y-auto pl-1 pr-1 pt-1 pb-1">
                {gameState.players.map((p, idx) => {
                    const isMyNext = idx === configuredPlayerIndex;
                    return (
                        <div key={p.id} className={cn("p-3 rounded-2xl border-2 transition-all relative overflow-hidden", gameState.turnIndex === idx ? "border-blue-500 bg-blue-50/50 shadow-[0_0_15px_rgba(37,99,235,0.1)] scale-[1.02]" : "border-neutral-100 bg-neutral-50/50")}>
                            <div className="flex min-w-0 items-center justify-between mb-2.5">
                                <div className="flex min-w-0 items-center gap-2">
                                    <div className="w-3.5 h-3.5 shrink-0 rounded-full shadow-sm" style={{ backgroundColor: p.color }} />
                                    <span className="th-player-name font-bold text-sm text-neutral-800">{p.name}</span>
                                </div>
                                <div className="flex shrink-0 gap-1.5 flex-wrap justify-end pl-2">
                                    {p.id === playerId && <span data-treasure-you="" className="text-[10px] bg-blue-100/80 border border-blue-200/80 text-blue-600 px-1.5 py-0.5 rounded font-black tracking-wide">{t('intel.you')}</span>}
                                </div>
                            </div>
                            <div className="rounded-xl text-xs font-bold grid grid-cols-2 gap-y-2 mt-5">
                                <div className="text-stone-500 flex items-center"><span className="inline-flex items-center justify-start text-[13px] rounded text-stone-500 font-black">{t('intel.start', { value: p.startPos ? p.startName : '?' })}</span></div>
                                <div className="text-orange-900 flex justify-end"><span className="inline-flex items-center justify-start text-[13px] rounded text-orange-900 font-black">{t('intel.target', { value: (isMyNext || gameState.winner) ? p.targetName : '?' })}</span></div>
                                {p.currentPos && <div className="col-span-2 text-orange-600 pt-1 pb-1 flex items-center justify-start font-black"><span className="text-orange-600 text-[13px] font-black">{t('intel.position', { value: `[${p.currentPos.r},${p.currentPos.c}]` })}</span></div>}
                            </div>
                        </div>
                    );
                })}
            </div>
        </div>
    );
}
