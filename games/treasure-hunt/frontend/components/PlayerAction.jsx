import { socket } from '@services/socket';
import { CLIENT_EVENTS } from '@shared/events';

export function PlayerAction({ gameState, playerId, isSetupPhase, isMyTurn, currentPlayer, inGameSelection, onConfirmInGameAction, onCancelInGameAction }) {
    if (gameState.winner) return null;

    const setupSelection = gameState.setupTempSelection?.[playerId];
    const selectedSetupLetter = setupSelection ? gameState.board?.[setupSelection.r]?.[setupSelection.c] : '';

    return (
        <div className="w-full max-w-[550px] min-h-32 shrink-0 flex flex-col items-center justify-center gap-3" aria-live="polite">
            <div className="flex min-h-14 w-full items-center justify-center">
                {isSetupPhase ? (
                    <div className="text-sm font-bold text-neutral-500 bg-white/80 px-6 py-2.5 rounded-xl shadow-sm border border-neutral-200/50 backdrop-blur-md">
                        {(() => {
                            const myIdx = gameState.players.findIndex(p => p.id === playerId);
                            const targetPlayer = myIdx !== -1 ? gameState.players[(myIdx + 1) % gameState.players.length] : null;
                            const targetName = targetPlayer ? targetPlayer.name : '未知玩家';
                            const myConfig = (gameState.playerConfigCount && gameState.playerConfigCount[playerId]) ?? 0;
                            if (myConfig === 0) return (
                                <span>
                                    👉 请点击字母格预选 <span style={{ color: targetPlayer?.color }} className="px-1 text-base">{targetName}</span> 的<span className="font-black"> 藏宝点</span>
                                </span>
                            );
                            if (myConfig === 1) return (
                                <span>
                                    👉 请点击字母格预选 <span style={{ color: targetPlayer?.color }} className="px-1 text-base">{targetName}</span> 的<span className="font-black"> 出发点</span>
                                </span>
                            );
                            return "等待其他玩家完成配置...";
                        })()}
                    </div>
                ) : isMyTurn ? (
                    <div className="text-sm font-bold text-neutral-700 bg-white/80 px-6 py-2.5 rounded-xl shadow-sm border border-neutral-200/50 backdrop-blur-md">
                        👉 {currentPlayer?.name}，请选择{gameState.phase === 'PLACE_X' ? '要放置障碍的格子' : '要移动的格子'}
                    </div>
                ) : (
                    <div className="text-sm font-bold text-neutral-400 bg-white/50 px-6 py-2.5 rounded-xl border border-neutral-100">
                        ⏳ 等待 {currentPlayer?.name} 行动...
                    </div>
                )}
            </div>
            
            <div className="flex min-h-10 flex-wrap items-center justify-center gap-2">
            {isSetupPhase && ((gameState.playerConfigCount && gameState.playerConfigCount[playerId]) ?? 0) < 2 && setupSelection && (
                <button
                    type="button"
                    onClick={() => {
                        socket.emit(CLIENT_EVENTS.GAME_ACTION, { type: 'CONFIRM_SETUP_SELECTION', payload: {} });
                    }}
                    className="min-h-11 whitespace-nowrap rounded-xl border-2 border-emerald-600 bg-emerald-400 px-6 py-2 text-md font-black text-emerald-950 shadow-sm transition-colors hover:bg-emerald-500 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-emerald-700 focus-visible:ring-offset-2 motion-safe:active:scale-[0.98]"
                >
                    {gameState.playerConfigCount[playerId] === 0
                        ? `确认藏宝点${selectedSetupLetter ? ` ${selectedSetupLetter}` : ''}`
                        : `确认出发点${selectedSetupLetter ? ` ${selectedSetupLetter}` : ''}`}
                </button>
            )}
            
            {isMyTurn && inGameSelection && !isSetupPhase && !gameState.winner && (
                <>
                    <span className="rounded-lg border border-[#d7c9b4] bg-white/70 px-3 py-2 text-sm font-black text-neutral-700">
                        [{inGameSelection.r},{inGameSelection.c}]
                    </span>
                    <button
                        type="button"
                        onClick={onCancelInGameAction}
                        className="whitespace-nowrap rounded-xl border border-[#a89574] bg-white px-4 py-2 text-sm font-bold text-neutral-700 transition-colors hover:bg-[#f4ebd8] focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#705020] focus-visible:ring-offset-2 motion-safe:active:scale-[0.98]"
                    >
                        取消
                    </button>
                    <button
                        type="button"
                        onClick={onConfirmInGameAction}
                        className="whitespace-nowrap rounded-xl border-2 border-emerald-400 bg-emerald-700 px-6 py-2 text-md font-black text-white shadow-sm transition-colors hover:bg-emerald-800 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-emerald-700 focus-visible:ring-offset-2 motion-safe:active:scale-[0.98]"
                    >
                        确认{gameState.phase === 'PLACE_X' ? '放置障碍' : '移动至此'}
                    </button>
                </>
            )}
            </div>
        </div>
    );
}
