import { useEffect, useRef, useState } from 'react';
import { socket } from '@services/socket';
import { CLIENT_EVENTS } from '@shared/events';
import { getGameViewer } from '@shared/game-viewer.js';
import { GAME_PHASES } from '../../shared/constants';
import { cn } from '@utils/utils';
import { Dice } from './Dice';
import { THEME } from '../theme';

const BUTTON_CLASS = 'min-h-11 rounded-xl border px-3 py-2 text-sm font-black transition-colors focus-visible:outline-none focus-visible:ring-4 focus-visible:ring-amber-700/40 disabled:cursor-not-allowed disabled:border-stone-200 disabled:bg-stone-100 disabled:text-stone-400';

function renderRugPreview(player) {
    const asset = THEME.rugAssets[player?.currentRugColor];

    return (
        <div className="flex min-w-0 items-center">
            {asset ? (
                <span
                    className="flex h-7 w-14 shrink-0 overflow-hidden"
                    role="img"
                    aria-label={`当前地毯：${player.currentRugColor}`}
                >
                    <span className="h-full w-1/2" style={{ backgroundImage: `url('${asset}')`, backgroundSize: '100% 100%', transform: 'rotate(-90deg)' }} />
                    <span className="-ml-[1.5px] h-full w-1/2" style={{ backgroundImage: `url('${asset}')`, backgroundSize: '100% 100%', transform: 'rotate(90deg)' }} />
                </span>
            ) : (
                <span className="grid h-7 w-14 shrink-0 place-items-center border border-dashed border-stone-300 text-xs text-stone-400" aria-hidden="true">—</span>
            )}
        </div>
    );
}

function renderAssamCompass(assam, tempAssamDir) {
    if (!assam) return null;

    const isPreview = tempAssamDir !== null && tempAssamDir !== undefined;
    const direction = isPreview ? tempAssamDir : assam.direction;
    const rotation = (((direction ?? 0) % 4) + 4) % 4 * 90;
    const directionName = ['北方', '东方', '南方', '西方'][rotation / 90];

    return (
        <div
            className="relative ml-auto grid h-10 w-10 shrink-0 place-items-center overflow-hidden rounded-full border-2 border-amber-600/30 bg-amber-800 shadow-md"
            data-assam-compass
            role="img"
            aria-label={`${isPreview ? '预计' : '当前'}面向${directionName}`}
        >
            <div className="absolute inset-0 opacity-20" aria-hidden="true">
                {[0, 90, 180, 270].map(degrees => (
                    <span key={degrees} className="absolute inset-0 flex items-start justify-center" style={{ transform: `rotate(${degrees}deg)` }}>
                        <span className="h-1.5 w-px bg-white" />
                    </span>
                ))}
            </div>
            <svg
                viewBox="0 0 24 24"
                className="h-6 w-6 text-white transition-transform duration-500"
                fill="currentColor"
                style={{ transform: `rotate(${rotation}deg)` }}
                aria-hidden="true"
            >
                <path d="M12 4L17 19L12 16L7 19L12 4Z" />
            </svg>
        </div>
    );
}

function renderDieColumn(latestRoll, isRolling) {
    const displayValue = latestRoll ?? 1;
    const label = isRolling ? '正在掷骰' : latestRoll ? `最近点数 ${latestRoll}` : '尚未掷骰';

    return (
        <div
            className="flex flex-col items-center gap-1"
            data-dock-region="die"
            aria-label={label}
        >
            <Dice value={displayValue} isRolling={isRolling} size="small" className="shadow-lg" />
            <span className="whitespace-nowrap text-[10px] font-bold uppercase tracking-wide text-stone-500">
                {label}
            </span>
        </div>
    );
}

function renderMessageLines(message) {
    return message?.split('\n').map((line, index) => <span key={index} className="block">{line}</span>) ?? null;
}

export function PlayerAction({ gameState, playerId, isMyTurn, currentPlayer, inGameSelection, setInGameSelection, tempAssamDir, setTempAssamDir, errorMsg, onOpenRankings }) {
    const isSpectator = getGameViewer(gameState, playerId).role === 'spectator';
    const [isRolling, setIsRolling] = useState(false);
    const previousDiceRollSeqRef = useRef(gameState.diceRollSeq ?? 0);
    const rollPendingRef = useRef(false);
    const selectedCount = Array.isArray(inGameSelection) ? inGameSelection.length : 0;

    useEffect(() => {
        const sequence = gameState.diceRollSeq ?? 0;
        if (sequence === previousDiceRollSeqRef.current) return undefined;

        previousDiceRollSeqRef.current = sequence;
        rollPendingRef.current = false;
        setIsRolling(true);
        const timer = setTimeout(() => setIsRolling(false), 850);
        return () => clearTimeout(timer);
    }, [gameState.diceRollSeq]);

    useEffect(() => {
        if (!errorMsg) return;
        rollPendingRef.current = false;
        setIsRolling(false);
    }, [errorMsg]);

    useEffect(() => {
        if (gameState.phase !== GAME_PHASES.MOVE_ASSAM_TURN) setTempAssamDir?.(null);
    }, [gameState.phase, setTempAssamDir]);

    const handleRollClick = () => {
        if (!isMyTurn || gameState.phase !== GAME_PHASES.MOVE_ASSAM_ROLL || isRolling || rollPendingRef.current) return;

        rollPendingRef.current = true;
        setIsRolling(true);
        socket.emit(CLIENT_EVENTS.GAME_ACTION, { type: 'ROLL_DICE' });
    };

    const handleConfirmDirection = () => {
        if (!isMyTurn || tempAssamDir === null) return;
        socket.emit(CLIENT_EVENTS.GAME_ACTION, { type: 'TURN_ASSAM', payload: { direction: tempAssamDir } });
        setTempAssamDir(null);
    };

    const handleConfirmRug = () => {
        if (!isMyTurn || selectedCount !== 2) return;
        socket.emit(CLIENT_EVENTS.GAME_ACTION, {
            type: 'PLACE_RUG',
            payload: { rugC1: inGameSelection[0], rugC2: inGameSelection[1] },
        });
        setInGameSelection(null);
    };

    const renderPhaseText = () => {
        if (isRolling) {
            return (
                <>
                    <p className="text-[11px] font-black uppercase tracking-[0.16em] text-amber-700">掷骰子</p>
                    <p className="mt-1 text-sm font-bold leading-snug text-stone-800">正在掷骰…</p>
                </>
            );
        }

        if (gameState.phase === GAME_PHASES.GAME_OVER) {
            return (
                <>
                    <p data-final-score-heading className="text-center text-[11px] font-black uppercase tracking-[0.16em] text-amber-700">最终得分</p>
                    <div data-final-score-list className="mx-auto mt-1 w-fit max-w-full text-left text-sm leading-snug">
                        {(gameState.finalScores ?? []).map(row => (
                            <p
                                key={row.playerId}
                                data-final-score-row
                                className={row.isWinner ? 'font-black text-amber-900' : 'font-medium text-stone-700'}
                            >
                                {row.isBankrupt
                                    ? `${row.name}：0 分（破产）`
                                    : `${row.name}：${row.points} 分（${row.dirhams} 迪拉姆 + ${row.rugCells} 地毯格）`}
                            </p>
                        ))}
                    </div>
                </>
            );
        }

        const titles = {
            [GAME_PHASES.MOVE_ASSAM_TURN]: '转向 Assam',
            [GAME_PHASES.MOVE_ASSAM_ROLL]: '掷骰子',
            [GAME_PHASES.PAY_TAX]: '支付',
            [GAME_PHASES.PLACE_RUG]: '铺地毯',
        };
        let instruction = gameState.message;

        if (isMyTurn && gameState.phase === GAME_PHASES.MOVE_ASSAM_TURN) {
            instruction = tempAssamDir === null ? '选择 Assam 的移动方向，再确认。' : '方向已选择，确认后将进入掷骰阶段。';
        } else if (isMyTurn && gameState.phase === GAME_PHASES.MOVE_ASSAM_ROLL) {
            instruction = isRolling ? '正在掷骰…' : '投掷骰子，移动 Assam。';
        } else if (isMyTurn && gameState.phase === GAME_PHASES.PLACE_RUG) {
            instruction = [
                '从 Assam 相邻格开始选择地毯。',
                '已选择 1/2 格，再选一个相邻的可铺设格；也可立即清除。',
                '已选择 2/2 格，确认铺设或重新选择。',
            ][selectedCount];
        }

        return (
            <>
                <p className="text-[11px] font-black uppercase tracking-[0.16em] text-amber-700">{titles[gameState.phase] ?? '等待'}</p>
                <p className="mt-1 text-sm font-bold leading-snug text-stone-800">{renderMessageLines(instruction)}</p>
            </>
        );
    };

    const renderActions = () => {
        if (gameState.phase === GAME_PHASES.GAME_OVER) {
            return (
                <button
                    id="marrakech-ranking-trigger"
                    type="button"
                    onClick={onOpenRankings}
                    className={`${BUTTON_CLASS} w-full border-amber-700 bg-amber-600 text-white hover:bg-amber-700`}
                >
                    查看排名
                </button>
            );
        }

        if (isRolling) {
            return (
                <button
                    type="button"
                    disabled
                    aria-busy={true}
                    className={`${BUTTON_CLASS} w-full border-amber-700 bg-amber-600 text-white`}
                >
                    掷骰中…
                </button>
            );
        }

        if (gameState.phase === GAME_PHASES.MOVE_ASSAM_TURN) {
            const currentDir = gameState.assam?.direction;
            const directions = currentDir === undefined ? [] : [
                { dir: (currentDir + 3) % 4, label: '向左' },
                { dir: currentDir, label: '向前' },
                { dir: (currentDir + 1) % 4, label: '向右' },
            ];

            return (
                <div>
                    <div className="grid grid-cols-3 gap-2" data-action-row="directions">
                        {directions.map(({ dir, label }) => (
                            <button
                                key={label}
                                data-marrakech-direction={dir}
                                type="button"
                                disabled={!isMyTurn}
                                aria-pressed={tempAssamDir === dir}
                                onClick={() => setTempAssamDir(dir)}
                                className={cn(
                                    BUTTON_CLASS,
                                    tempAssamDir === dir
                                        ? 'border-amber-700 bg-amber-100 text-amber-900'
                                        : 'border-amber-300 bg-white text-amber-800 hover:border-amber-600 hover:bg-amber-50',
                                )}
                            >
                                {label}
                            </button>
                        ))}
                    </div>
                    <button
                        type="button"
                        disabled={!isMyTurn || tempAssamDir === null}
                        onClick={handleConfirmDirection}
                        data-marrakech-confirm=""
                        className={`${BUTTON_CLASS} mt-2 w-full border-amber-700 bg-amber-600 text-white hover:bg-amber-700`}
                        data-action-row="confirm"
                    >
                        确认方向
                    </button>
                </div>
            );
        }

        if (gameState.phase === GAME_PHASES.MOVE_ASSAM_ROLL) {
            return (
                <button
                    type="button"
                    disabled={!isMyTurn || isRolling}
                    aria-busy={isRolling}
                    onClick={handleRollClick}
                    data-marrakech-confirm=""
                    className={`${BUTTON_CLASS} w-full border-amber-700 bg-amber-600 text-white hover:bg-amber-700`}
                >
                    {isRolling ? '掷骰中…' : '掷骰子'}
                </button>
            );
        }

        if (gameState.phase === GAME_PHASES.PAY_TAX) {
            const amount = gameState.pendingTax?.amount;
            return (
                <button
                    type="button"
                    disabled={!isMyTurn}
                    onClick={() => socket.emit(CLIENT_EVENTS.GAME_ACTION, { type: 'CONFIRM_PAYMENT' })}
                    data-marrakech-confirm=""
                    className={`${BUTTON_CLASS} w-full border-red-700 bg-red-600 text-white hover:bg-red-700`}
                >
                    {amount ? `支付 ${amount}` : '确认支付'}
                </button>
            );
        }

        if (gameState.phase === GAME_PHASES.PLACE_RUG) {
            return (
                <div className="grid grid-cols-2 gap-2">
                    <button
                        type="button"
                        disabled={!isMyTurn || selectedCount === 0}
                        onClick={() => setInGameSelection(null)}
                        className={`${BUTTON_CLASS} border-stone-300 bg-white text-stone-700 hover:bg-stone-50`}
                    >
                        清除选择
                    </button>
                    <button
                        type="button"
                        disabled={!isMyTurn || selectedCount !== 2}
                        onClick={handleConfirmRug}
                        data-marrakech-confirm=""
                        className={`${BUTTON_CLASS} border-amber-700 bg-amber-600 text-white hover:bg-amber-700`}
                    >
                        确认铺设
                    </button>
                </div>
            );
        }

        return <span className="block text-center text-sm font-bold text-stone-500">本局已结束</span>;
    };

    const turnLabel = gameState.phase === GAME_PHASES.GAME_OVER
        ? '游戏结束'
        : `${currentPlayer?.name ?? '等待玩家'} 的回合`;

    return (
        <section
            aria-label="玩家行动区"
            aria-live="polite"
            data-action-dock="marrakech"
            className="marrakech-action-dock relative isolate w-full max-w-[920px] flex-none overflow-hidden rounded-3xl border border-amber-900/15 bg-[#fffaf2] shadow-[0_-12px_35px_rgba(70,35,10,0.10)] sm:rounded-2xl"
        >
            {isSpectator ? (
                <div className="flex flex-col items-center gap-3 px-3 py-3 sm:px-4">
                    <p role="status" className="text-center text-base font-bold text-stone-700">You are spectating</p>
                    {gameState.phase === GAME_PHASES.GAME_OVER && (
                        <div className="w-full max-w-60">{renderActions()}</div>
                    )}
                </div>
            ) : <>
            <div className="pointer-events-none absolute inset-0 -z-10 opacity-[0.08] mix-blend-multiply bg-[url('data:image/svg+xml,%3Csvg viewBox=%220 0 200 200%22 xmlns=%22http://www.w3.org/2000/svg%22%3E%3Cfilter id=%22n%22%3E%3CfeTurbulence type=%22fractalNoise%22 baseFrequency=%220.3%22 numOctaves=%222%22/%3E%3C/filter%3E%3Crect width=%22100%25%22 height=%22100%25 filter=%22url(%23n)%22/%3E%3C/svg%3E')]" aria-hidden="true" />
            <div className="flex min-w-0 items-center gap-3 border-b border-amber-900/10 px-3 pb-3 pt-3 sm:px-4" data-dock-row="turn">
                <span className="truncate text-sm font-black text-stone-900">{turnLabel}</span>
                <span className="text-stone-300" aria-hidden="true">|</span>
                {renderRugPreview(currentPlayer)}
                {renderAssamCompass(gameState.assam, tempAssamDir)}
            </div>
            <div className="marrakech-action-body grid items-center gap-3 px-3 py-3 sm:px-4" data-dock-row="body">
                <div className="marrakech-action-phase flex min-w-0 items-center justify-center text-center" data-dock-region="phase">
                    <div className="min-w-0">{renderPhaseText()}</div>
                </div>
                <div className="marrakech-action-die">
                    {renderDieColumn(gameState.latestDiceRoll, isRolling)}
                </div>
                <div className="marrakech-action-actions min-w-0" data-dock-region="actions">
                    {renderActions()}
                </div>
            </div>
            </>}
        </section>
    );
}
