import { RankingDialog } from '../../../../platform/web/src/components/game/RankingDialog.jsx';
import { isOutOfBounds } from '../../shared/validator.js';

const DIRECTIONS = [[-1, -1], [-1, 0], [-1, 1], [0, -1], [0, 1], [1, -1], [1, 0], [1, 1]];

export function stepsToTreasure(board, start, target) {
    if (!Array.isArray(board) || !start || !target) return null;
    if (start.r === target.r && start.c === target.c) return 0;
    const queue = [{ ...start, steps: 0 }];
    const visited = new Set([`${start.r},${start.c}`]);
    while (queue.length) {
        const current = queue.shift();
        for (const [dr, dc] of DIRECTIONS) {
            const r = current.r + dr;
            const c = current.c + dc;
            const key = `${r},${c}`;
            if (isOutOfBounds(r, c) || r >= board.length || c >= board[r].length || visited.has(key)) continue;
            if (board[r][c] === 'X' || board[r][c] === 'x') continue;
            if (r === target.r && c === target.c) return current.steps + 1;
            visited.add(key);
            queue.push({ r, c, steps: current.steps + 1 });
        }
    }
    return null;
}

export function rankPlayers(players = [], board, turnIndex = 0) {
    return players
        .map((player, originalIndex) => ({ ...player, rankSteps: stepsToTreasure(board, player.currentPos, player.targetPos), originalIndex }))
        .sort((a, b) => (a.rankSteps ?? Infinity) - (b.rankSteps ?? Infinity)
            || ((a.originalIndex - turnIndex + players.length) % players.length)
            - ((b.originalIndex - turnIndex + players.length) % players.length))
        .map((player, index) => ({ ...player, rank: index + 1 }));
}

export function WinnerLeaderboard({ t, gameState, open, onClose, onOpen, modalOnly = false, triggerOnly = false }) {
    if (!gameState?.winner) return null;
    const ranking = rankPlayers(gameState.players, gameState.board, gameState.turnIndex);
    const triggerClass = 'min-h-11 whitespace-nowrap rounded-xl border-2 border-emerald-400 bg-emerald-500 px-6 py-2 text-md font-black text-white shadow-sm transition-colors hover:bg-emerald-600 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-emerald-700 focus-visible:ring-offset-2 motion-safe:active:scale-[0.98]';
    const trigger = <button type="button" data-treasure-rankings onClick={onOpen} className={triggerClass}>{t('rankings.open')}</button>;
    if (modalOnly && !open) return null;
    if (triggerOnly) return open ? null : trigger;
    if (!open) return trigger;

    return (
        <RankingDialog titleId="treasure-hunt-ranking-title" returnFocusSelector="[data-treasure-rankings]" onClose={onClose}
            className="fixed inset-0 m-0 h-[100dvh] max-h-none w-screen max-w-none border-0 bg-neutral-950/45 p-4 open:flex open:items-center open:justify-center backdrop:bg-transparent">
            <div className="w-full max-w-lg overflow-hidden rounded-3xl border-2 border-[#d7c9b4] bg-[#fffaf0] text-[#3f3024] shadow-2xl">
                <div className="flex items-start justify-between gap-4 border-b border-[#e3d7c1] bg-[#f7e7bd] px-5 py-4 sm:px-7">
                    <div><h2 id="treasure-hunt-ranking-title" className="text-2xl font-black">🏆 {t('rankings.title')}</h2><p className="mt-1 text-sm font-semibold text-[#795548]">{t('rankings.description')}</p></div>
                    <button type="button" onClick={onClose} aria-label={t('rankings.close')} className="min-h-11 min-w-11 rounded-xl border border-[#b89d72] bg-[#fffaf0] text-xl font-black text-[#5d4037] hover:bg-white focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#5d4037]">X</button>
                </div>
                <div className="max-h-[60vh] overflow-y-auto p-4 sm:p-6">
                    <div className="overflow-hidden rounded-2xl border border-[#e3d7c1] bg-white/70">
                        <table className="w-full table-fixed text-left text-sm">
                            <colgroup><col className="w-[52px]" /><col /><col className="w-[92px]" /></colgroup>
                            <thead className="bg-[#f4ebd8] text-xs font-black uppercase tracking-wide text-[#795548]">
                                <tr><th scope="col" className="px-3 py-3 text-center">{t('rankings.rank')}</th><th scope="col" className="px-3 py-3">{t('rankings.player')}</th><th scope="col" className="whitespace-nowrap px-2 py-3 text-right">{t('rankings.distance')}</th></tr>
                            </thead>
                            <tbody>{ranking.map(player => {
                                const isWinner = player.name === gameState.winner;
                                return <tr key={player.id} className={isWinner ? 'bg-[#f7e7bd]/80 font-black' : 'border-t border-[#eee4d2]'}>
                                    <th scope="row" className="px-3 py-3 text-center text-lg text-[#8f6b43]">{isWinner ? '🏆' : player.rank}</th>
                                    <td className="px-3 py-3">
                                        <span className="flex min-w-0 items-center gap-2">
                                            <span className="h-3 w-3 shrink-0 rounded-full" style={{ backgroundColor: player.color }} aria-hidden="true" />
                                            <span title={player.name} tabIndex={0} aria-label={t('rankings.playerName', { name: player.name })}
                                                className="min-w-0 flex-1 overflow-x-auto whitespace-nowrap">{player.name}</span>
                                        </span>
                                    </td>
                                    <td className="whitespace-nowrap px-2 py-3 text-right tabular-nums">{player.rankSteps === null ? '—' : t('rankings.steps', { count: player.rankSteps })}</td>
                                </tr>;
                            })}</tbody>
                        </table>
                    </div>
                </div>
            </div>
        </RankingDialog>
    );
}
