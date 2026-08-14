import { cn } from '@utils/utils';

export function PlayerIntel({ gameState, playerId, isSetupPhase, initialRoomData, compact = false }) {
    const viewerIndex = gameState.players.findIndex(player => player.id === playerId);
    const configuredPlayerIndex = viewerIndex === -1
        ? -1
        : (viewerIndex + 1) % gameState.players.length;

    if (compact) {
        return (
            <section className="th-player-intel" aria-label="玩家信息">
                <div className={cn(
                    'th-intel-list grid gap-2',
                    gameState.players.length === 3 ? 'grid-cols-3' : 'grid-cols-2',
                )}>
                    {gameState.players.map((player, index) => {
                        const count = gameState.playerConfigCount?.[player.id] ?? 0;
                        const isCurrent = gameState.turnIndex === index;
                        const canSeeTarget = index === configuredPlayerIndex || Boolean(gameState.winner);
                        const currentPosition = player.currentPos
                            ? `[${player.currentPos.r},${player.currentPos.c}]`
                            : '?';
                        const targetName = canSeeTarget ? player.targetName : '???';

                        return (
                            <article
                                key={player.id}
                                data-current-turn={isCurrent || undefined}
                                className="min-w-0 rounded-xl border border-[#d7c9b4] bg-white/70 p-2"
                            >
                                <div className="flex min-w-0 items-center gap-1.5">
                                    <span
                                        className="h-3 w-3 shrink-0 rounded-full"
                                        style={{ backgroundColor: player.color }}
                                    />
                                    <strong className="th-player-name min-w-0 text-sm leading-tight text-neutral-800">{player.name}</strong>
                                </div>
                                {isSetupPhase ? (
                                    <span className="mt-1 block text-xs text-neutral-600">配置 {count}/2</span>
                                ) : (
                                    <div className="mt-1 grid gap-0.5 text-xs text-neutral-600">
                                        <span>当前位置：{currentPosition}</span>
                                        <span>出发点：{player.startName || '?'}</span>
                                        <span>藏宝点：{targetName || '???'}</span>
                                    </div>
                                )}
                            </article>
                        );
                    })}
                </div>
            </section>
        );
    }

    if (isSetupPhase) {
        return (
            <div className="bg-white/80 p-5 rounded-[2rem] shadow-sm border border-neutral-100 flex-1 flex flex-col min-h-0">
                <div className="space-y-3 text-sm text-neutral-600">
                    {gameState.players.map(player => {
                        const count = gameState.playerConfigCount?.[player.id] ?? 0;
                        return (
                            <div key={player.id} className="flex min-w-0 items-center justify-between rounded-xl border border-blue-100 bg-blue-50/50 p-3">
                                <span className="th-player-name font-bold text-neutral-800">{player.name}</span>
                                <span className="shrink-0 font-black text-blue-800">配置 {count}/2</span>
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
                                    {p.id === playerId && <span className="text-[10px] bg-blue-100/80 border border-blue-200/80 text-blue-600 px-1.5 py-0.5 rounded font-black tracking-wide">YOU</span>}
                                    {p.id === initialRoomData?.hostId && <span className="text-[10px] bg-amber-100/80 border border-amber-200/80 text-amber-700 px-1.5 py-0.5 rounded font-black tracking-wide">HOST</span>}
                                </div>
                            </div>
                            <div className="rounded-xl text-xs font-bold grid grid-cols-2 gap-y-2 mt-5">
                                <div className="text-stone-500 flex items-center"><span className="inline-flex items-center justify-start text-[13px] rounded text-stone-500 font-black">出发点：</span> {p.startPos ? p.startName : '?'}</div>
                                <div className="text-orange-900 flex justify-end"><span className="inline-flex items-center justify-start text-[13px] rounded text-orange-900 font-black">藏宝点：{(isMyNext || gameState.winner) ? p.targetName : '???'}</span></div>
                                {p.currentPos && <div className="text-orange-600 pt-1 pb-1 flex items-center justify-start font-black"><span className="text-orange-600 text-[13px] font-black">当前位置：</span> [{p.currentPos.r},{p.currentPos.c}]</div>}
                            </div>
                        </div>
                    );
                })}
            </div>
        </div>
    );
}
