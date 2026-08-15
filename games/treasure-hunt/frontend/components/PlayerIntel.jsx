import { cn } from '@utils/utils';

function CompactPlayerIntel({ gameState, playerId, isSetupPhase, configuredPlayerIndex, initialRoomData }) {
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
                    const currentPosition = player.currentPos ? `[${player.currentPos.r},${player.currentPos.c}]` : '?';
                    const targetName = canSeeTarget && player.targetName && player.targetName !== '???' && player.targetName !== '?'
                        ? player.targetName
                        : '?';
                    const isYou = player.id === playerId;
                    const isHost = player.id === initialRoomData?.hostId;

                    return (
                        <article key={player.id} data-current-turn={isCurrent || undefined} className="th-intel-player min-w-0 px-1 text-center">
                            <div className="th-player-ring relative mx-auto flex h-8 w-8 items-center justify-center rounded-full border-2 text-sm font-black text-[#5D4037]" style={{ borderColor: player.color, backgroundColor: `${player.color}22` }} aria-label={`${player.name} 的玩家颜色`}>
                                {player.name?.slice(0, 1) || '?'}
                                {isYou && <span className="th-ring-badge th-ring-badge-you absolute -left-3.5 -bottom-1 rounded border border-blue-200 bg-blue-100 px-0.5 text-[7px] font-black leading-3 text-blue-600">YOU</span>}
                                {isHost && <span className="th-ring-badge th-ring-badge-host absolute -top-1 left-5 rounded border border-amber-200 bg-amber-100 px-0.5 text-[7px] font-black leading-3 text-amber-700">HOST</span>}
                            </div>
                            <strong className="th-player-name mt-1 block text-xs leading-tight text-neutral-800">{player.name}</strong>
                            {isSetupPhase ? (
                                <div className="th-player-details mx-auto mt-1 w-full max-w-[6.5rem] flex justify-center text-center text-[10px] font-semibold leading-tight text-neutral-600">
                                    <span>配置：{count}/2</span>
                                </div>
                            ) : (
                                <div className="th-player-details mx-auto mt-1 w-full max-w-[6.5rem] grid grid-cols-2 gap-x-1 gap-y-0.5 text-[10px] font-semibold leading-tight">
                                    <span className="justify-self-start text-stone-500 font-black">起点：{player.startName || '?'}</span>
                                    <span className="justify-self-end text-orange-900 font-black">终点：{targetName || '?'}</span>
                                    <span className="col-span-2 justify-self-start text-orange-500 font-black">当前：{currentPosition}</span>
                                </div>
                            )}
                        </article>
                    );
                })}
            </div>
        </section>
    );
}

export function PlayerIntel({ gameState, playerId, isSetupPhase, initialRoomData, compact = false }) {
    const viewerIndex = gameState.players.findIndex(player => player.id === playerId);
    const configuredPlayerIndex = viewerIndex === -1
        ? -1
        : (viewerIndex + 1) % gameState.players.length;

    if (compact) return CompactPlayerIntel({ gameState, playerId, isSetupPhase, configuredPlayerIndex, initialRoomData });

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
                                <div className="text-orange-900 flex justify-end"><span className="inline-flex items-center justify-start text-[13px] rounded text-orange-900 font-black">藏宝点：{(isMyNext || gameState.winner) ? p.targetName : '?'}</span></div>
                                {p.currentPos && <div className="col-span-2 text-orange-600 pt-1 pb-1 flex items-center justify-start font-black"><span className="text-orange-600 text-[13px] font-black">当前位置：</span> [{p.currentPos.r},{p.currentPos.c}]</div>}
                            </div>
                        </div>
                    );
                })}
            </div>
        </div>
    );
}
