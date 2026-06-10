import { socket } from '@services/socket';
import { CLIENT_EVENTS } from '@shared/events';

export function PlayerAction({ gameState, playerId, isSetupPhase, isMyTurn, currentPlayer, inGameSelection, onConfirmInGameAction }) {
    if (gameState.winner) return null;

    return (
        <div className="w-full max-w-[550px] flex flex-col items-center justify-center shrink-0 pb-20 lg:pb-6 gap-4">
            <div className="w-full flex justify-center">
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
                    <div className="text-sm font-bold text-neutral-700 bg-white/80 px-6 py-2.5 rounded-xl shadow-sm border border-neutral-200/50 backdrop-blur-md animate-pulse">
                        👉 {currentPlayer?.name}，请选择{gameState.phase === 'PLACE_X' ? '要放置障碍的格子' : '要移动的格子'}
                    </div>
                ) : (
                    <div className="text-sm font-bold text-neutral-400 bg-white/50 px-6 py-2.5 rounded-xl border border-neutral-100">
                        ⏳ 等待 {currentPlayer?.name} 行动...
                    </div>
                )}
            </div>
            
            {/* 确认按钮 */}
            {isSetupPhase && ((gameState.playerConfigCount && gameState.playerConfigCount[playerId]) ?? 0) < 2 && (gameState.setupTempSelection && gameState.setupTempSelection[playerId]) && (
                <button
                    onClick={() => {
                        socket.emit(CLIENT_EVENTS.GAME_ACTION, { type: 'CONFIRM_SETUP_SELECTION', payload: {} });
                    }}
                    className="px-6 py-2 bg-emerald-500 hover:bg-emerald-600 text-white font-black text-md rounded-xl shadow-[0_8px_24px_rgba(16,185,129,0.4)] transition-all flex items-center gap-2 animate-bounce cursor-pointer border-[2px] border-emerald-400 active:scale-95"
                >
                    {gameState.playerConfigCount[playerId] === 0 ? '确认藏宝点' : '确认出发点'}
                </button>
            )}
            
            {isMyTurn && inGameSelection && !isSetupPhase && !gameState.winner && (
                <button
                    onClick={onConfirmInGameAction}
                    className="px-6 py-2 bg-emerald-500 hover:bg-emerald-600 text-white font-black text-md rounded-xl shadow-[0_8px_24px_rgba(16,185,129,0.4)] transition-all flex items-center gap-2 animate-bounce cursor-pointer border-[2px] border-emerald-400 active:scale-95"
                >
                    确认{gameState.phase === 'PLACE_X' ? '放置障碍' : '移动至此'}
                </button>
            )}
        </div>
    );
}
