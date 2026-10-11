import { useEffect } from 'react';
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

export function WinnerLeaderboard({ gameState, open, onClose, onOpen, modalOnly = false, triggerOnly = false }) {
    useEffect(() => {
        if (!open) return undefined;
        const handleKeyDown = event => event.key === 'Escape' && onClose();
        window.addEventListener('keydown', handleKeyDown);
        return () => window.removeEventListener('keydown', handleKeyDown);
    }, [open, onClose]);

    if (!gameState?.winner) return null;
    const ranking = rankPlayers(gameState.players, gameState.board, gameState.turnIndex);
    const triggerClass = 'min-h-11 whitespace-nowrap rounded-xl border-2 border-emerald-400 bg-emerald-500 px-6 py-2 text-md font-black text-white shadow-sm transition-colors hover:bg-emerald-600 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-emerald-700 focus-visible:ring-offset-2 motion-safe:active:scale-[0.98]';
    const trigger = <button type="button" onClick={onOpen} className={triggerClass}>查看排行榜</button>;
    if (modalOnly && !open) return null;
    if (triggerOnly) return open ? null : trigger;
    if (!open) return trigger;

    return (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-neutral-950/45 p-4" role="dialog" aria-modal="true" aria-labelledby="treasure-hunt-ranking-title">
            <div className="w-full max-w-lg overflow-hidden rounded-3xl border-2 border-[#d7c9b4] bg-[#fffaf0] text-[#3f3024] shadow-2xl">
                <div className="flex items-start justify-between gap-4 border-b border-[#e3d7c1] bg-[#f7e7bd] px-5 py-4 sm:px-7">
                    <div><p className="text-xs font-black uppercase tracking-[0.2em] text-[#8f6b43]">Treasure Hunt</p><h2 id="treasure-hunt-ranking-title" className="mt-1 text-2xl font-black">🏆 寻宝排行榜</h2><p className="mt-1 text-sm font-semibold text-[#795548]">按当前位置到藏宝点的最短步数排序</p></div>
                    <button type="button" onClick={onClose} aria-label="关闭排行榜" className="min-h-11 min-w-11 rounded-xl border border-[#b89d72] bg-[#fffaf0] text-xl font-black text-[#5d4037] hover:bg-white focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#5d4037]">X</button>
                </div>
                <div className="max-h-[60vh] overflow-y-auto p-4 sm:p-6"><div className="overflow-hidden rounded-2xl border border-[#e3d7c1] bg-white/70"><table className="w-full text-left text-sm"><thead className="bg-[#f4ebd8] text-xs font-black uppercase tracking-wide text-[#795548]"><tr><th scope="col" className="px-3 py-3 text-center">排名</th><th scope="col" className="px-3 py-3">玩家</th><th scope="col" className="px-3 py-3 text-right">到藏宝点步数</th></tr></thead><tbody>{ranking.map(player => { const isWinner = player.name === gameState.winner; return <tr key={player.id} className={isWinner ? 'bg-[#f7e7bd]/80 font-black' : 'border-t border-[#eee4d2]'}><th scope="row" className="px-3 py-3 text-center text-lg text-[#8f6b43]">{isWinner ? '🏆' : player.rank}</th><td className="max-w-[12rem] px-3 py-3"><span className="inline-flex max-w-full items-center gap-2"><span className="h-3 w-3 shrink-0 rounded-full" style={{ backgroundColor: player.color }} aria-hidden="true" /><span className="max-w-full overflow-x-auto whitespace-nowrap">{player.name}</span></span></td><td className="px-3 py-3 text-right tabular-nums">{player.rankSteps ?? '—'} 步</td></tr>; })}</tbody></table></div></div>
            </div>
        </div>
    );
}
