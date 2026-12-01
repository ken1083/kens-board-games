import Cell from '../Cell';
import { getGameViewer } from '@shared/game-viewer.js';
import { THEME } from '../theme';

export function GridBoard({ t, locale, gameState, playerId, isSetupPhase, isMyTurn, inGameSelection, onCellClick }) {
    const isParticipant = getGameViewer(gameState, playerId).role === 'participant';
    const myIdx = gameState.players.findIndex(p => p.id === playerId);
    const playerIConfigured = myIdx !== -1 ? gameState.players[(myIdx + 1) % gameState.players.length] : null;
    const visibleTargetId = playerIConfigured?.id;
    const setupCount = gameState.playerConfigCount?.[playerId] ?? 0;
    const setupTargetPos = setupCount === 0
        ? (gameState.setupTempSelection?.[playerId] || null)
        : (playerIConfigured?.targetPos || null);

    return (
        <div className="th-board w-full max-w-[540px] aspect-square flex justify-center shrink-0 relative z-0 mt-2">
            <div className={`w-full h-full aspect-square grid grid-cols-11 gap-[2px] sm:gap-[2px] p-2 sm:p-2 overflow-hidden rounded-2xl sm:rounded-[2rem] ${THEME.boardSpace} shadow-[inset_0_4px_24px_rgba(0,0,0,0.1),0_0_0_1px_rgba(255,255,255,0.4)]`}>
                {gameState.board.map((row, r) =>
                    row.map((cellValue, c) => (
                        <Cell
                            key={`${r}-${c}`}
                            t={t}
                            locale={locale}
                            r={r}
                            c={c}
                            value={cellValue}
                            gameState={gameState}
                            isSetupPhase={isSetupPhase}
                            canSelect={isParticipant && (!isSetupPhase || setupCount < 2)}
                            isMyTurn={isMyTurn}
                            isGameOver={!!gameState.winner}
                            myTempSelection={isSetupPhase ? (gameState.setupTempSelection && gameState.setupTempSelection[playerId]) : inGameSelection}
                            visibleTargetId={visibleTargetId}
                            setupTargetPos={isSetupPhase ? setupTargetPos : null}
                            setupTargetColor={playerIConfigured?.color}
                            setupTargetName={setupCount > 0 ? playerIConfigured?.name : undefined}
                            onClick={onCellClick}
                        />
                    ))
                )}
            </div>
        </div>
    );
}
