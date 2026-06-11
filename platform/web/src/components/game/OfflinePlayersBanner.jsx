import { useParams } from 'react-router-dom';
import { WifiOff } from 'lucide-react';
import { useRoomPresence } from '@hooks/useRoomPresence';

/**
 * Game-agnostic banner that surfaces seated players who have disconnected
 * mid-game. Mounted once in GameMount, so it covers EVERY game without any
 * per-game code (catan / battle-line / marrakech / treasure-hunt all share it).
 *
 * Floats with position:fixed so it never participates in a game's own layout
 * (catan's zoomable board, GameLayout's 3-column grid, etc.), and is
 * pointer-events-none so it can never intercept a click meant for the board.
 * Renders nothing when everyone seated is online.
 */
export default function OfflinePlayersBanner() {
    const { roomId } = useParams();
    const offline = useRoomPresence(roomId);
    if (offline.length === 0) return null;

    const names = offline.map(p => p.name).join('、');

    return (
        <div className="fixed top-3 left-1/2 -translate-x-1/2 z-[9999] pointer-events-none">
            <div className="flex items-center gap-2 px-4 py-2 rounded-full bg-amber-50/95 dark:bg-amber-950/90 border border-amber-300 dark:border-amber-800 text-amber-800 dark:text-amber-200 text-sm font-semibold shadow-lg backdrop-blur-md animate-pulse">
                <WifiOff size={15} className="shrink-0" />
                <span>{names} 掉线了，等待重连…</span>
            </div>
        </div>
    );
}
