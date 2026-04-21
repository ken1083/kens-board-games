import { useState, useEffect } from 'react';
import { socket } from '@services/socket';
import { GAME_PHASES } from '../../shared/constants';
import { cn } from '@utils/utils';

export function PlayerAction({ gameState, playerId, isMyTurn, currentPlayer, inGameSelection, setInGameSelection, tempAssamDir, setTempAssamDir }) {
    const [isRolling, setIsRolling] = useState(false);

    // Reset temp direction when not in turn phase so it doesn't linger
    useEffect(() => {
        if (gameState.phase !== GAME_PHASES.MOVE_ASSAM_TURN) {
            if (setTempAssamDir) setTempAssamDir(null);
        }
    }, [gameState.phase, setTempAssamDir]);

    // ==========================================
    // Phase 1: Turn Assam
    // ==========================================
    const renderTurnActions = () => {
        if (!isMyTurn || gameState.phase !== GAME_PHASES.MOVE_ASSAM_TURN || !gameState.assam) return null;
        
        const currentDir = gameState.assam.direction;
        const leftDir = (currentDir + 3) % 4;
        const straightDir = currentDir;
        const rightDir = (currentDir + 1) % 4;
        
        const isSelected = (dir) => tempAssamDir === dir;

        return (
            <div className="flex flex-col items-center justify-center space-y-4">
                <div className="bg-amber-50 border border-amber-200 text-amber-900 font-bold text-lg px-4 py-2 rounded-xl shadow-sm">
                    请选择阿萨姆的移动方向
                </div>
                
                <div className="flex gap-4">
                    {[
                        { dir: leftDir, label: '↪️ 左转' },
                        { dir: straightDir, label: '⬆️ 直行' },
                        { dir: rightDir, label: '右转 ↩️' }
                    ].map(({ dir, label }) => (
                        <button 
                            key={label}
                            onClick={() => setTempAssamDir(dir)} 
                            className={cn(
                                "border-2 font-bold py-2 px-6 rounded-xl transition-all active:scale-95",
                                isSelected(dir)
                                    ? "bg-amber-100 border-amber-500 shadow-[0_0_10px_rgba(245,158,11,0.5)] text-amber-800 scale-105"
                                    : "bg-white border-amber-100 text-amber-600 hover:bg-amber-50 hover:border-amber-500"
                            )}
                        >
                            {label}
                        </button>
                    ))}
                </div>

                {/* Confirm Selection Button */}
                <div className={cn("transition-all duration-300 transform", tempAssamDir !== null ? "scale-100 opacity-100" : "scale-90 opacity-0 pointer-events-none")}>
                    <button 
                        onClick={() => {
                            if (tempAssamDir !== null) {
                                socket.emit('GAME_ACTION', { type: 'TURN_ASSAM', payload: { direction: tempAssamDir } });
                                setTempAssamDir(null);
                            }
                        }}
                        className="bg-amber-500 hover:bg-amber-600 border border-amber-600 text-white font-bold py-2 px-10 rounded-xl shadow-lg shadow-amber-500/30 transition-all active:scale-95"
                    >
                        ✅ 确认方向
                    </button>
                </div>
            </div>
        );
    };

    // ==========================================
    // Phase 2: Roll Dice
    // ==========================================
    const handleRollClick = () => {
        if (!isMyTurn || gameState.phase !== GAME_PHASES.MOVE_ASSAM_ROLL || isRolling) return;
        setIsRolling(true);
        
        // 模拟动画时间
        setTimeout(() => {
            socket.emit('GAME_ACTION', { type: 'ROLL_DICE' });
            setIsRolling(false);
        }, 800);
    };

    const renderDice = () => {
        const canRoll = isMyTurn && gameState.phase === GAME_PHASES.MOVE_ASSAM_ROLL;
        // Check if we just want to display the static dice result alongside other phases
        const isDisplayOnly = !canRoll && gameState.latestDiceRoll;
        
        // Don't render static dice if there's no latest roll, and we aren't in rolling phase
        if (!canRoll && !isDisplayOnly) return null;
        
        return (
            <div className="flex flex-col items-center justify-center w-full h-full my-auto transition-all">
                <div 
                    className={cn(
                        "relative transition-transform duration-100 ease-linear",
                        isDisplayOnly ? "w-16 h-16 opacity-100 pointer-events-none drop-shadow-lg" : "w-24 h-24",
                        isRolling ? "animate-[spin_0.5s_linear_infinite]" : "",
                        canRoll && !isRolling ? "cursor-pointer hover:scale-110 drop-shadow-[0_10px_10px_rgba(0,0,0,0.3)]" : ""
                    )}
                    style={{ perspective: isDisplayOnly ? '600px' : '800px' }}
                    onClick={handleRollClick}
                >
                    {/* A pseudo-3D wooden dice using CSS */}
                    <div className={cn(
                        "w-full h-full relative transition-transform duration-700 pointer-events-none",
                        isRolling ? "rotate-x-[180deg] rotate-y-[360deg] scale-125" : (isDisplayOnly ? "rotate-x-[-15deg] rotate-y-[20deg]" : "rotate-x-[20deg] rotate-y-[-20deg]")
                    )} style={{ transformStyle: 'preserve-3d' }}>
                        
                        {/* Front Face */}
                        <div className="absolute inset-0 bg-[#A65E2E] border-[4px] border-[#5A3114] rounded-2xl shadow-[inset_0_0_15px_rgba(0,0,0,0.6)] flex items-center justify-center" style={{ transform: isDisplayOnly ? 'translateZ(32px)' : 'translateZ(48px)' }}>
                           {/* Wood grain */}
                           <div className="absolute inset-0 opacity-20 mix-blend-multiply bg-[url('data:image/svg+xml,%3Csvg viewBox=%220 0 200 200%22 xmlns=%22http://www.w3.org/2000/svg%22%3E%3Cfilter id=%22n%22%3E%3CfeTurbulence type=%22fractalNoise%22 baseFrequency=%220.5%22 numOctaves=%222%22/%3E%3C/filter%3E%3Crect width=%22100%25%22 height=%22100%25%22 filter=%22url(%23n)%22/%3E%3C/svg%3E')]"></div>
                           
                           {/* Dots (Slippers): If showing a result vs a static face */}
                           {gameState.latestDiceRoll && !isRolling && !canRoll && gameState.phase !== GAME_PHASES.MOVE_ASSAM_ROLL ? (
                               <div className={cn("font-extrabold text-[#D97706] drop-shadow-[0_2px_2px_rgba(0,0,0,0.8)] z-10", isDisplayOnly ? "text-4xl" : "text-5xl")}>{gameState.latestDiceRoll}</div>
                           ) : (
                               <div className="w-[50%] h-[50%] bg-[#D97706] rounded-full shadow-[inset_0_4px_4px_rgba(0,0,0,0.6)] z-10 flex items-center justify-center">
                                    <svg viewBox="0 0 24 24" className="w-[60%] h-[60%] text-[#78350F] drop-shadow-sm" fill="currentColor">
                                        <path d="M5,12 C5,2 15,2 15,12 C15,22 20,27 20,27 L0,27 C0,27 5,22 5,12 Z" />
                                    </svg>
                               </div>
                           )}
                        </div>
                        
                        {/* Abstracted side faces for the 3D block to give thickness */}
                        <div className="absolute inset-0 bg-[#78350F] border-[4px] border-[#5A3114] rounded-2xl flex items-center justify-center" style={{ transform: `rotateY(90deg) translateZ(${isDisplayOnly ? 32 : 48}px)` }}></div>
                        <div className="absolute inset-0 bg-[#5A3114] border-[4px] border-[#3a1d08] rounded-2xl" style={{ transform: `rotateY(-90deg) translateZ(${isDisplayOnly ? 32 : 48}px)` }}></div>
                        <div className="absolute inset-0 bg-[#D97706] border-[4px] border-[#5A3114] rounded-2xl" style={{ transform: `rotateX(90deg) translateZ(${isDisplayOnly ? 32 : 48}px)` }}></div>
                        <div className="absolute inset-0 bg-[#451A03] border-[4px] border-[#1c0a00] rounded-2xl" style={{ transform: `rotateX(-90deg) translateZ(${isDisplayOnly ? 32 : 48}px)` }}></div>
                        <div className="absolute inset-0 bg-[#311100] border-[4px] border-[#0a0400] rounded-2xl" style={{ transform: `rotateY(180deg) translateZ(${isDisplayOnly ? 32 : 48}px)` }}></div>
                    </div>
                </div>
                {canRoll && !isRolling && (
                    <div className="mt-6 font-bold text-amber-700 bg-amber-100 px-4 py-1 rounded-full border border-amber-300 shadow-sm animate-pulse">👆 请点击掷出骰子</div>
                )}
                {isDisplayOnly && (
                    <div className="mt-2 text-xs font-bold text-amber-700/80 tracking-wide uppercase">
                        最近掷出
                    </div>
                )}
            </div>
        );
    };

    // ==========================================
    // Phase 2.5: Pay Tax
    // ==========================================
    const renderPayTaxActions = () => {
        if (!isMyTurn || gameState.phase !== GAME_PHASES.PAY_TAX) return null;

        const handlePay = () => {
            socket.emit('GAME_ACTION', { type: 'CONFIRM_PAYMENT' });
        };
        
        return (
            <div className="flex w-full items-center justify-between px-6">
                <div className="flex-shrink-0">
                    {renderDice()}
                </div>
                <div className="flex flex-col items-center justify-center flex-grow p-4">
                     <div className="text-red-900 font-bold text-base md:text-lg mb-4 bg-red-50 border border-red-200 px-6 py-3 rounded-xl shadow-sm text-center">
                        {gameState.message}
                    </div>
                    <button onClick={handlePay} className="bg-red-500 hover:bg-red-600 border border-red-700 text-white font-bold py-3 px-12 rounded-2xl shadow-lg shadow-red-500/30 transition-all active:scale-95 text-lg">
                        💸 确认支付 💸
                    </button>
                </div>
                <div className="flex-shrink-0 w-16"></div>
            </div>
        );
    };

    // ==========================================
    // Phase 3: Place Rug (Confirm/Cancel buttons)
    // ==========================================
    const handleConfirmRug = () => {
        if (inGameSelection && inGameSelection.length === 2) {
            socket.emit('GAME_ACTION', { 
                type: 'PLACE_RUG', 
                payload: { rugC1: inGameSelection[0], rugC2: inGameSelection[1] } 
            });
            setInGameSelection(null);
        }
    };

    const handleCancelRug = () => {
        setInGameSelection(null);
    };

    const renderPlaceRugActions = () => {
        if (!isMyTurn || gameState.phase !== GAME_PHASES.PLACE_RUG) return null;
        
        const selectedCount = Array.isArray(inGameSelection) ? inGameSelection.length : 0;
        
        return (
            <div className="flex w-full items-center justify-between px-6">
                {/* Visual indicator of previous roll on the left side */}
                <div className="flex-shrink-0">
                    {renderDice()}
                </div>
            
                <div className="flex flex-col items-center justify-center flex-grow p-4">
                    <div className="text-amber-900 font-bold text-lg mb-2 bg-amber-50 border border-amber-200 px-4 py-2 rounded-xl shadow-sm">
                        {selectedCount === 0 && "请在棋盘上选择地毯的第一个格子"}
                        {selectedCount === 1 && "请在棋盘上选择相邻的地毯第二个格子"}
                        {selectedCount === 2 && "已选择地毯位置，请确认铺设"}
                    </div>
                    
                    {selectedCount === 2 ? (
                        <div className="flex gap-4 animate-in fade-in zoom-in duration-300">
                            <button onClick={handleCancelRug} className="bg-white hover:bg-neutral-100 border-2 border-neutral-300 text-neutral-600 font-bold py-2 px-6 rounded-xl shadow-sm transition-all active:scale-95">
                                ❌ 重新选择
                            </button>
                            <button onClick={handleConfirmRug} className="bg-amber-500 hover:bg-amber-600 border border-amber-600 text-white font-bold py-2 px-8 rounded-xl shadow-lg shadow-amber-500/30 transition-all active:scale-95">
                                ✅ 确认铺设
                            </button>
                        </div>
                    ) : (
                        <div className="h-[44px]"></div> // Placeholder spacer to avoid layout jump
                    )}
                </div>

                {/* Empty block on the right to keep center content perfectly centered */}
                <div className="flex-shrink-0 w-16"></div>
            </div>
        );
    };

    return (
        <div className="w-full h-[220px] flex items-center justify-center bg-[#fdf8f5] rounded-3xl border-4 border-amber-900/10 shadow-xl overflow-hidden relative">
            {/* Ambient Background */}
            <div className="absolute inset-0 opacity-20 mix-blend-multiply bg-[url('data:image/svg+xml,%3Csvg viewBox=%220 0 200 200%22 xmlns=%22http://www.w3.org/2000/svg%22%3E%3Cfilter id=%22n%22%3E%3CfeTurbulence type=%22fractalNoise%22 baseFrequency=%220.3%22 numOctaves=%222%22/%3E%3C/filter%3E%3Crect width=%22100%25%22 height=%22100%25%22 filter=%22url(%23n)%22/%3E%3C/svg%3E')]"></div>
            
            <div className="relative z-10 w-full flex items-center justify-center pointer-events-auto h-full px-2 py-4">
                {gameState.phase === GAME_PHASES.MOVE_ASSAM_ROLL && renderDice()}
                {gameState.phase === GAME_PHASES.MOVE_ASSAM_TURN && isMyTurn ? renderTurnActions() : null}
                {gameState.phase === GAME_PHASES.PAY_TAX && isMyTurn ? renderPayTaxActions() : null}
                {gameState.phase === GAME_PHASES.PLACE_RUG && isMyTurn ? renderPlaceRugActions() : null}
                
                {/* Fallback View for Non-Active Players or other unhandled states / just viewing messages */}
                {(!isMyTurn || (gameState.phase !== GAME_PHASES.MOVE_ASSAM_ROLL && gameState.phase !== GAME_PHASES.MOVE_ASSAM_TURN && gameState.phase !== GAME_PHASES.PLACE_RUG && gameState.phase !== GAME_PHASES.PAY_TAX)) && (
                    <div className="flex w-full items-center justify-center px-8 relative">
                        {/* Static Dice Display if exists */}
                        {gameState.latestDiceRoll && gameState.phase !== GAME_PHASES.MOVE_ASSAM_ROLL && (
                            <div className="absolute left-8">
                                {renderDice()}
                            </div>
                        )}
                        <div className="text-center bg-white/70 backdrop-blur-sm px-6 py-4 rounded-xl border border-white max-w-[80%] shadow-sm ml-auto mr-auto">
                            <div className="text-amber-900 font-bold text-lg">{gameState.message}</div>
                        </div>
                    </div>
                )}
            </div>
        </div>
    );
}
