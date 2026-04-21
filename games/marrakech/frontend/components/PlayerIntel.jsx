import { cn } from '@utils/utils';
import { Layers, Trophy } from 'lucide-react';
import { THEME } from '../theme';

export function PlayerIntel({ gameState, playerId, initialRoomData }) {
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

    return (
        <div className="bg-white/80 p-5 rounded-[2rem] shadow-sm border border-neutral-100 flex-1 flex flex-col min-h-0">
            <div className="space-y-3 flex-1 overflow-y-auto pl-1 pr-1 pt-1 pb-1">
                {gameState.players.map((p, idx) => {
                    const isBankrupt = p.isBankrupt;
                    const rugCells = getVisibleRugCellsCount(p.id);
                    const finalScore = isBankrupt ? 0 : (p.dirhams + rugCells);

                    return (
                        <div
                            key={p.id}
                            className={cn(
                                "p-3 rounded-2xl border-2 transition-all relative overflow-hidden",
                                gameState.turnIndex === idx ? "border-amber-500 border-2 bg-amber-50/50 shadow-[0_0_15px_rgba(245,158,11,0.1)] scale-[1.02]" : "border-amber-100 border-1 bg-amber-50/30",
                                isBankrupt && "opacity-50 grayscale"
                            )}
                        >
                            <div className="flex items-center justify-between mb-2.5">
                                <div className="flex items-center gap-2">
                                    <div className="w-3.5 h-3.5 rounded-full shadow-sm" style={{ backgroundColor: p.color }}></div>
                                    <span className={cn("font-bold text-sm text-neutral-800 truncate max-w-[100px]", isBankrupt && "line-through text-neutral-500")}>
                                        {p.name}
                                    </span>
                                    {isBankrupt && <span className="text-[10px] text-red-500 font-bold ml-1">破产</span>}
                                </div>
                                <div className="flex gap-1.5 flex-wrap justify-end pl-2">
                                    {p.id === playerId && <span className="text-[10px] bg-amber-100/80 border border-amber-200/80 text-amber-600 px-1.5 py-0.5 rounded font-black tracking-wide">YOU</span>}
                                    {p.id === initialRoomData?.hostId && <span className="text-[10px] bg-stone-100/80 border border-stone-200/80 text-stone-600 px-1.5 py-0.5 rounded font-black tracking-wide">HOST</span>}
                                </div>
                            </div>

                            <div className="rounded-xl text-xs font-bold grid grid-cols-2 gap-y-3 mt-4 px-1">
                                <div className="text-yellow-700 flex items-center gap-1.5">
                                    <span className="text-[14px] leading-none">🪙</span>
                                    <span className="text-[12px] font-black">迪拉姆：{p.dirhams}</span>
                                </div>
                                <div className="flex items-center justify-end">
                                    <div className={cn(
                                        "flex items-center gap-1.5 rounded-full text-[12px] font-black transition-colors",
                                        gameState.phase === 'GAME_OVER' ? "text-indigo-700" : "text-neutral-400"
                                    )}>
                                        <Trophy size={14} strokeWidth={2.5} />
                                        <span>得分：{gameState.phase === 'GAME_OVER' ? finalScore : '-'}</span>
                                    </div>
                                </div>

                                <div className="text-orange-700 flex items-center justify-start gap-2 px-0.5 col-span-2">
                                    <Layers size={14} className="text-orange-600" strokeWidth={2.5} />
                                    <span className="text-[12px] font-black">地毯：{p.rugsRemaining}</span>
                                    {/* Rug Pattern Previews (Symmetric 1x2 representation) */}
                                    <div className="flex gap-1.5 overflow-x-auto">
                                        {(p.assignedColors || [p.color]).map((c, cIdx) => THEME.rugAssets[c] && (
                                            <div key={cIdx} className="w-7 h-3.5 rounded-sm shadow-sm overflow-hidden flex flex-shrink-0 gap-0">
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
                                        ))}
                                    </div>
                                </div>
                            </div>
                        </div>
                    );
                })}
            </div>
        </div>
    );
}
