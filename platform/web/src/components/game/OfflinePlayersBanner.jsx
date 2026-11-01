import { useParams } from 'react-router';
import { WifiOff } from 'lucide-react';
import { useRoomPresence } from '@hooks/useRoomPresence';
import PersistentNotice from '../PersistentNotice';

/**
 * Game-agnostic banner that surfaces seated players who have disconnected
 * mid-game. Mounted once in GameMount, so it covers EVERY game without any
 * per-game code (catan / battle-line / marrakech / treasure-hunt all share it).
 *
 * Portals into the shared top notice viewport, ahead of transient toasts.
 * Renders nothing when everyone seated is online.
 */
export default function OfflinePlayersBanner() {
    const { roomId } = useParams();
    const offline = useRoomPresence(roomId);
    if (offline.length === 0) return null;

    const names = offline.map(p => p.name).join('、');

    return <OfflinePlayersNotice names={names} />;
}

export function OfflinePlayersNotice({ names }) {
    return (
        <PersistentNotice>
            <div role="status" className="flex items-center gap-2 px-4 py-2 rounded-full bg-amber-50/95 dark:bg-amber-950/90 border border-amber-300 dark:border-amber-800 text-amber-800 dark:text-amber-200 text-sm font-semibold shadow-lg backdrop-blur-md animate-pulse motion-reduce:animate-none">
                <WifiOff size={15} className="shrink-0" aria-hidden="true" />
                <span className="min-w-0 [overflow-wrap:anywhere]">{names} 掉线了，等待重连…</span>
            </div>
        </PersistentNotice>
    );
}
