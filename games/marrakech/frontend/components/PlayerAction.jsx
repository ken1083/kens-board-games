import { useState, useEffect, useRef } from 'react';
import { socket } from '@services/socket';
import { CLIENT_EVENTS } from '@shared/events';
import { GAME_PHASES } from '../../shared/constants';
import { cn } from '@utils/utils';
import { Dice } from './Dice';
import { THEME } from '../theme';

export function PlayerAction({ gameState, playerId, isMyTurn, currentPlayer, inGameSelection, setInGameSelection, tempAssamDir, setTempAssamDir, errorMsg }) {
    const [isRolling, setIsRolling] = useState(false);
    const rollTimerRef = useRef(null);

    useEffect(() => () => {
        if (rollTimerRef.current !== null) {
            if (rollTimerRef.current !== true) clearTimeout(rollTimerRef.current);
            rollTimerRef.current = null;
        }
        setIsRolling(false);
    }, [errorMsg, gameState.phase, gameState.turnIndex]);

    // Reset temp direction when not in turn phase so it doesn't linger
    useEffect(() => {
        if (gameState.phase !== GAME_PHASES.MOVE_ASSAM_TURN) {
            if (setTempAssamDir) setTempAssamDir(null);
        }
    }, [gameState.phase, setTempAssamDir]);

    // Active player's upcoming rug color — shown across all turn phases
    const renderRugPreview = () => {
        const currentRugColor = currentPlayer?.currentRugColor;
        if (!isMyTurn || !currentRugColor || !THEME.rugAssets[currentRugColor]) return null;
        return (
            <div className="flex items-center gap-2 animate-in fade-in slide-in-from-bottom-2">
                <span className="text-[10px] font-black text-amber-800/40 uppercase tracking-widest">铺设颜色</span>
                <div className="w-12 h-6 rounded shadow-md overflow-hidden flex flex-shrink-0 gap-0">
                    <div
                        className="w-1/2 h-full"
                        style={{
                            backgroundImage: `url('${THEME.rugAssets[currentRugColor]}')`,
                            backgroundSize: '100% 100%',
                            transform: 'rotate(-90deg)'
                        }}
                    />
                    <div
                        className="w-1/2 h-full -ml-[0.5px]"
                        style={{
                            backgroundImage: `url('${THEME.rugAssets[currentRugColor]}')`,
                            backgroundSize: '100% 100%',
                            transform: 'rotate(90deg)'
                        }}
                    />
                </div>
            </div>
        );
    };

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
            <div className="flex flex-col items-center justify-center space-y-3">
                {renderRugPreview()}
                <div className="text-amber-900 font-bold text-md sm:text-lg px-4 py-0 sm:py-1 rounded-xl">
                    {currentPlayer.name}, 请选择阿萨姆的移动方向
                </div>

                <div className="flex gap-4">
                    {[
                        { dir: leftDir, label: '向左' },
                        { dir: straightDir, label: '向前看' },
                        { dir: rightDir, label: '向右' }
                    ].map(({ dir, label }) => (
                        <button
                            type="button"
                            aria-pressed={isSelected(dir)}
                            key={label}
                            onClick={() => setTempAssamDir(dir)}
                            className={cn(
                                "min-h-11 border-2 font-bold py-2 px-6 text-sm sm:text-md rounded-xl transition-colors focus-visible:outline-none focus-visible:ring-4 focus-visible:ring-amber-700 focus-visible:ring-offset-2",
                                isSelected(dir)
                                    ? "bg-amber-100 border-amber-500 shadow-[0_0_10px_rgba(245,158,11,0.5)] text-amber-800"
                                    : "bg-amber-50 border-amber-200 text-amber-600 hover:bg-amber-50 hover:border-amber-500"
                            )}
                        >
                            {label}
                        </button>
                    ))}
                </div>

                {/* Confirm Selection Button */}
                <div
                    aria-hidden={tempAssamDir === null}
                    className={cn("transition-opacity duration-200", tempAssamDir !== null ? "opacity-100" : "opacity-0 pointer-events-none")}
                >
                    <button
                        type="button"
                        tabIndex={tempAssamDir === null ? -1 : 0}
                        onClick={() => {
                            if (tempAssamDir !== null) {
                                socket.emit(CLIENT_EVENTS.GAME_ACTION, { type: 'TURN_ASSAM', payload: { direction: tempAssamDir } });
                                setTempAssamDir(null);
                            }
                        }}
                        className="min-h-11 bg-amber-500 hover:bg-amber-600 border border-amber-600 text-white text-sm sm:text-md font-bold py-2.5 px-8 sm:px-9 rounded-xl shadow-lg shadow-amber-500/30 transition-colors focus-visible:outline-none focus-visible:ring-4 focus-visible:ring-amber-700 focus-visible:ring-offset-2"
                    >
                        确认方向
                    </button>
                </div>
            </div>
        );
    };

    // ==========================================
    // Phase 2: Roll Dice
    // ==========================================
    const handleRollClick = () => {
        if (!isMyTurn || gameState.phase !== GAME_PHASES.MOVE_ASSAM_ROLL || isRolling || rollTimerRef.current !== null) return;

        if (typeof window !== 'undefined' && window.matchMedia?.('(prefers-reduced-motion: reduce)').matches) {
            rollTimerRef.current = true;
            setIsRolling(true);
            socket.emit(CLIENT_EVENTS.GAME_ACTION, { type: 'ROLL_DICE' });
            return;
        }

        setIsRolling(true);

        rollTimerRef.current = setTimeout(() => {
            rollTimerRef.current = null;
            socket.emit(CLIENT_EVENTS.GAME_ACTION, { type: 'ROLL_DICE' });
            setIsRolling(false);
        }, 800);
    };

    const renderDice = () => {
        const canRoll = isMyTurn && gameState.phase === GAME_PHASES.MOVE_ASSAM_ROLL;
        const isDisplayOnly = !canRoll && gameState.latestDiceRoll;

        if (!canRoll && !isDisplayOnly) return null;

        return (
            <div className={cn(
                "flex flex-col items-center justify-center transition-opacity",
                isDisplayOnly ? "w-fit" : "w-full"
            )}>
                <Dice
                    value={gameState.latestDiceRoll}
                    isRolling={isRolling}
                    onClick={canRoll ? handleRollClick : undefined}
                    size={isDisplayOnly ? 'small' : 'large'}
                    className={cn(
                        isDisplayOnly ? "shadow-lg" : "shadow-xl",
                        "scale-75 sm:scale-100"
                    )}
                />

                {canRoll && !isRolling && (
                    <div className="mt-5 sm:mt-8 flex flex-col items-center animate-in fade-in duration-200">
                        <div className="text-amber-800 font-bold text-xs sm:text-sm uppercase tracking-wider">
                            点击投掷骰子
                        </div>
                    </div>
                )}
                {isDisplayOnly && (
                    <div className="mt-1 sm:mt-2 text-xs font-bold text-amber-700/80 tracking-wide uppercase whitespace-nowrap">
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
            socket.emit(CLIENT_EVENTS.GAME_ACTION, { type: 'CONFIRM_PAYMENT' });
        };

        return (
            <div className="flex flex-row w-full items-center justify-between px-2 sm:px-6 gap-2">
                <div className="flex-shrink-0">
                    {renderDice()}
                </div>
                <div className="flex flex-col items-center justify-center flex-grow p-0 gap-2">
                    {renderRugPreview()}
                    <div className="text-red-900 font-bold text-sm sm:text-base md:text-lg mb-0 sm:mb-4 px-6 py-3 rounded-xl text-center">
                        {gameState.message.split('\n').map((line, index) => (
                            <div key={index}>{line}</div>
                        ))}
                    </div>
                    <button type="button" onClick={handlePay} className="min-h-11 bg-red-500 hover:bg-red-700 border border-red-700 text-white font-bold py-2.5 px-9 rounded-2xl shadow-lg shadow-red-500/30 transition-colors focus-visible:outline-none focus-visible:ring-4 focus-visible:ring-red-700 focus-visible:ring-offset-2 text-md sm:text-lg">
                        确认支付
                    </button>
                </div>
                <div className="hidden sm:block flex-shrink-0 w-16"></div>
            </div>
        );
    };

    // ==========================================
    // Phase 3: Place Rug (Confirm/Cancel buttons)
    // ==========================================
    const handleConfirmRug = () => {
        if (inGameSelection && inGameSelection.length === 2) {
            socket.emit(CLIENT_EVENTS.GAME_ACTION, {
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
            <div className="flex flex-row w-full items-center justify-between px-4 sm:px-6 gap-2 sm:gap-4">
                {/* Visual indicator of previous roll on the left side */}
                <div className="flex-shrink-0">
                    {renderDice()}
                </div>

                <div className="flex flex-col items-center justify-center flex-grow p-2 sm:p-4 gap-3">
                    {renderRugPreview()}

                    <div className="text-amber-900 font-bold text-md sm:text-lg mb-2 px-4 rounded-xl text-center">
                        {selectedCount === 0 && "请在棋盘上选择开始位置"}
                        {selectedCount === 1 && "请点击相邻空格完成放置"}
                        {selectedCount === 2 && "已选择地毯位置，请确认"}
                    </div>

                    {selectedCount === 2 ? (
                        <div className="flex gap-3 sm:gap-4 animate-in fade-in zoom-in duration-300">
                            <button type="button" onClick={handleCancelRug} className="min-h-11 bg-white hover:bg-neutral-100 border-2 border-neutral-300 text-neutral-600 font-bold py-2 px-4 sm:px-8 rounded-xl shadow-sm transition-colors focus-visible:outline-none focus-visible:ring-4 focus-visible:ring-amber-700 focus-visible:ring-offset-2">
                                重新选择
                            </button>
                            <button type="button" onClick={handleConfirmRug} className="min-h-11 bg-amber-500 hover:bg-amber-600 border border-amber-600 text-white font-bold py-2 px-4 sm:px-8 rounded-xl shadow-lg shadow-amber-500/30 transition-colors focus-visible:outline-none focus-visible:ring-4 focus-visible:ring-amber-700 focus-visible:ring-offset-2">
                                确认铺设
                            </button>
                        </div>
                    ) : ("")}
                </div>

                {/* Empty block on the right to keep center content perfectly centered */}
                <div className="hidden sm:block flex-shrink-0 w-24"></div>
            </div>
        );
    };

    const renderGameOver = () => (
        <div className="flex flex-col items-center gap-2 px-6 py-4 text-center">
            <div className="text-amber-900 font-black text-lg">{gameState.winner}</div>
            <div className="text-amber-900 font-bold text-sm sm:text-lg">
                {gameState.message?.split('\n').map((line, index) => <div key={index}>{line}</div>)}
            </div>
        </div>
    );

    return (
        <div aria-live="polite" className="w-full max-w-[800px] h-fit min-h-[175px] sm:min-h-[160px] flex-shrink-0 mt-3 flex flex-col items-center bg-[#fdf8f5] rounded-3xl border-4 border-amber-900/10 shadow-xl relative transition-all duration-300">
            {/* Ambient Background */}
            <div className="absolute inset-0 opacity-20 mix-blend-multiply bg-[url('data:image/svg+xml,%3Csvg viewBox=%220 0 200 200%22 xmlns=%22http://www.w3.org/2000/svg%22%3E%3Cfilter id=%22n%22%3E%3CfeTurbulence type=%22fractalNoise%22 baseFrequency=%220.3%22 numOctaves=%222%22/%3E%3C/filter%3E%3Crect width=%22100%25%22 height=%22100%25%22 filter=%22url(%23n)%22/%3E%3C/svg%3E')]"></div>

            <div className="relative z-10 w-full flex flex-col items-center pointer-events-auto h-auto py-6 px-4">
                {gameState.phase === GAME_PHASES.MOVE_ASSAM_ROLL && (
                    <div className="flex flex-col items-center gap-3">
                        {renderRugPreview()}
                        {renderDice()}
                    </div>
                )}
                {gameState.phase === GAME_PHASES.MOVE_ASSAM_TURN && isMyTurn ? renderTurnActions() : null}
                {gameState.phase === GAME_PHASES.PAY_TAX && isMyTurn ? renderPayTaxActions() : null}
                {gameState.phase === GAME_PHASES.PLACE_RUG && isMyTurn ? renderPlaceRugActions() : null}
                {gameState.phase === GAME_PHASES.GAME_OVER ? renderGameOver() : null}

                {/* Fallback View for Non-Active Players or other unhandled states / just viewing messages */}
                {gameState.phase !== GAME_PHASES.GAME_OVER && (!isMyTurn || (gameState.phase !== GAME_PHASES.MOVE_ASSAM_ROLL && gameState.phase !== GAME_PHASES.MOVE_ASSAM_TURN && gameState.phase !== GAME_PHASES.PLACE_RUG && gameState.phase !== GAME_PHASES.PAY_TAX)) && (
                    <div className="flex w-full items-center justify-center px-2 sm:px-8 relative">
                        {gameState.latestDiceRoll && gameState.phase !== GAME_PHASES.MOVE_ASSAM_ROLL && (
                            <div className="flex items-center h-full">
                                {renderDice()}
                            </div>
                        )}
                        <div className="text-center backdrop-blur-sm px-6 py-4 rounded-xl ml-auto mr-auto">
                            <div className="text-amber-900 font-bold text-sm sm:text-lg">
                                {gameState.message.split('\n').map((line, index) => (
                                    <div key={index}>{line}</div>
                                ))}
                            </div>
                        </div>
                    </div>
                )}
            </div>
        </div>
    );
}
