import { socket } from '@services/socket';
import { CLIENT_EVENTS } from '@shared/events';
import { getGameViewer } from '@shared/game-viewer.js';
import { Trans } from 'react-i18next';

export function PlayerAction({ t, gameState, playerId, isSetupPhase, isMyTurn, currentPlayer, inGameSelection, onConfirmInGameAction }) {
    const { role } = getGameViewer(gameState, playerId);
    if (role === 'spectator') return (
        <p className="w-full max-w-[550px] shrink-0 text-center text-base font-bold text-neutral-700 bg-white/80 px-6 py-3 rounded-xl shadow-sm border border-neutral-200/50 backdrop-blur-md" role="status">
            {t('action.spectating')}
        </p>
    );
    if (gameState.winner || role === 'pending') return null;

    const setupSelection = gameState.setupTempSelection?.[playerId];
    const myConfig = gameState.playerConfigCount?.[playerId] ?? 0;
    const myIndex = gameState.players.findIndex(player => player.id === playerId);
    const targetPlayer = myIndex === -1 ? null : gameState.players[(myIndex + 1) % gameState.players.length];
    const targetName = targetPlayer?.name ?? t('action.unknownPlayer');
    const currentName = currentPlayer?.name ?? t('action.unknownPlayer');
    const selectingObstacle = gameState.phase === 'PLACE_X';

    return (
        <div className="w-full max-w-[550px] min-h-32 shrink-0 flex flex-col items-center justify-center gap-3" aria-live="polite">
            <div className="flex min-h-14 w-full items-center justify-center">
                {isSetupPhase ? (
                    <div className="text-sm font-bold text-neutral-500 bg-white/80 px-6 py-2.5 rounded-xl shadow-sm border border-neutral-200/50 backdrop-blur-md">
                        {myConfig < 2 ? (
                            <>
                                <span aria-hidden="true">👉 </span>
                                <Trans ns="treasure-hunt" t={t} i18nKey={myConfig === 0 ? 'action.chooseTreasure' : 'action.chooseStart'}
                                    components={{ player: <span style={{ color: targetPlayer?.color }} className="text-base">{targetName}</span> }} />
                            </>
                        ) : t('action.setupWaiting', { name: targetName, letter: targetPlayer?.startName ?? '?' })}
                    </div>
                ) : isMyTurn ? (
                    <div className="text-sm font-bold text-neutral-700 bg-white/80 px-6 py-2.5 rounded-xl shadow-sm border border-neutral-200/50 backdrop-blur-md">
                        <span aria-hidden="true">👉 </span>{t(selectingObstacle ? 'action.chooseObstacle' : 'action.chooseMove', { name: currentName })}
                    </div>
                ) : (
                    <div className="text-sm font-bold text-neutral-400 bg-white/50 px-6 py-2.5 rounded-xl border border-neutral-100">
                        <span aria-hidden="true">⏳ </span>{t('action.waitForTurn', { name: currentName })}
                    </div>
                )}
            </div>

            <div className="flex min-h-10 flex-wrap items-center justify-center gap-2">
                {isSetupPhase && myConfig < 2 && setupSelection && (
                    <button
                        type="button"
                        data-treasure-confirm=""
                        onClick={() => {
                            socket.emit(CLIENT_EVENTS.GAME_ACTION, { type: 'CONFIRM_SETUP_SELECTION', payload: {} });
                        }}
                        className="min-h-11 whitespace-nowrap rounded-xl border-2 border-emerald-400 bg-emerald-500 px-6 py-2 text-md font-black text-white shadow-sm transition-colors hover:bg-emerald-600 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-emerald-700 focus-visible:ring-offset-2 motion-safe:active:scale-[0.98]"
                    >
                        {t(myConfig === 0 ? 'action.confirmTreasure' : 'action.confirmStart', {
                            letter: gameState.board?.[setupSelection.r]?.[setupSelection.c] || `[${setupSelection.r},${setupSelection.c}]`,
                        })}
                    </button>
                )}

                {isMyTurn && inGameSelection && !isSetupPhase && !gameState.winner && (
                    <>
                        <button
                            type="button"
                            data-treasure-confirm=""
                            onClick={onConfirmInGameAction}
                            className="whitespace-nowrap rounded-xl border-2 border-emerald-400 bg-emerald-500 hover:bg-emerald-600 px-6 py-2 text-md font-black text-white shadow-sm transition-colors focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-emerald-700 focus-visible:ring-offset-2 motion-safe:active:scale-[0.98]"
                        >
                            {t(selectingObstacle ? 'action.confirmObstacle' : 'action.confirmMove', {
                                row: inGameSelection.r, column: inGameSelection.c,
                            })}
                        </button>
                    </>
                )}
            </div>
        </div>
    );
}
