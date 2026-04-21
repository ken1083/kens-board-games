import { cn } from '@utils/utils';

export function PlayerIntel({ gameState, playerId, isSetupPhase, initialRoomData }) {
    if (isSetupPhase) {
        return (
            <div className="bg-white/80 p-5 rounded-[2rem] shadow-sm border border-neutral-100 flex-1 flex flex-col min-h-0">
                <div className="space-y-4 text-sm text-neutral-600">
                    <div className="p-4 bg-blue-50/80 rounded-2xl border border-blue-200">
                        <p className="font-bold text-blue-900">配置进度</p>
                        <div className="mt-3 space-y-3">
                            <p className="text-sm">
                                {(() => {
                                    const myIdx = gameState.players.findIndex(p => p.id === playerId);
                                    const targetPlayer = myIdx !== -1 ? gameState.players[(myIdx + 1) % gameState.players.length] : null;
                                    const targetName = targetPlayer ? targetPlayer.name : '玩家';
                                    const myConfig = (gameState.playerConfigCount && gameState.playerConfigCount[playerId]) ?? 0;
                                    if (myConfig === 0) return (
                                        <span>
                                            👉 请为 <span style={{ color: targetPlayer?.color }} className="font-bold text-base">{targetName}</span> 预选<span className="font-black"> 藏宝点</span>
                                        </span>
                                    );
                                    if (myConfig === 1) return (
                                        <span>
                                            👉 请为 <span style={{ color: targetPlayer?.color }} className="font-bold text-base">{targetName}</span> 预选<span className="font-black"> 出发点</span>
                                        </span>
                                    );
                                    if (myConfig === 2) return "✅ 当前配置已完成，等待其他玩家...";
                                    return "❌ 异常状态";
                                })()}
                            </p>
                        </div>
                    </div>

                    {/* 已保存配置日志 */}
                    {(() => {
                        const myConfig = (gameState.playerConfigCount && gameState.playerConfigCount[playerId]) ?? 0;
                        if (myConfig === 0) return null;
                        const pIdx = gameState.players.findIndex(p => p.id === playerId);
                        if (pIdx === -1) return null;
                        const targetP = gameState.players[(pIdx + 1) % gameState.players.length];
                        return (
                            <div className="space-y-2 pt-3 border-t border-neutral-100">
                                <h4 className="text-[10px] font-black text-neutral-400 uppercase tracking-widest pl-1 mb-2">你的进度...</h4>
                                {myConfig >= 1 && (
                                    <div className="flex items-start gap-2 text-xs font-bold text-blue-800 bg-blue-50/50 p-3 rounded-xl border border-blue-100">
                                        <span className="text-blue-500">✅</span>
                                        <span>你已为 <span style={{ color: targetP.color }}>{targetP.name}</span> 选择字母 <span className="text-[13px]">{targetP.targetName}</span> 作为<span className="font-black"> 藏宝点</span></span>
                                    </div>
                                )}
                                {myConfig >= 2 && targetP.startPos && (
                                    <div className="flex items-start gap-2 text-xs font-bold text-blue-800 bg-blue-50/50 p-3 rounded-xl border border-blue-100">
                                        <span className="text-blue-500">✅</span>
                                        <span>你已为 <span style={{ color: targetP.color }}>{targetP.name}</span> 选择字母 <span className="text-[13px]">{gameState.board[targetP.startPos.r][targetP.startPos.c]}</span> 作为<span className="font-black"> 出发点</span></span>
                                    </div>
                                )}
                            </div>
                        );
                    })()}
                </div>
            </div>
        );
    }

    return (
        <div className="bg-white/80 p-5 rounded-[2rem] shadow-sm border border-neutral-100 flex-1 flex flex-col min-h-0">
            <div className="space-y-3 flex-1 overflow-y-auto pl-1 pr-1 pt-1 pb-1">
                {gameState.players.map((p, idx) => {
                    const isMyNext = idx === ((gameState.players.findIndex(pl => pl.id === playerId) + 1) % gameState.players.length);
                    return (
                        <div key={p.id} className={cn("p-3 rounded-2xl border-2 transition-all relative overflow-hidden", gameState.turnIndex === idx ? "border-blue-500 bg-blue-50/50 shadow-[0_0_15px_rgba(37,99,235,0.1)] scale-[1.02]" : "border-neutral-100 bg-neutral-50/50")}>
                            <div className="flex items-center justify-between mb-2.5">
                                <div className="flex items-center gap-2">
                                    <div className="w-3.5 h-3.5 rounded-full shadow-sm" style={{ backgroundColor: p.color }}></div>
                                    <span className="font-bold text-sm text-neutral-800 truncate max-w-[100px]">{p.name}</span>
                                </div>
                                <div className="flex gap-1.5 flex-wrap justify-end pl-2">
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
