import { useParams } from 'react-router';
import { useState } from 'react';
import { WifiOff, X } from 'lucide-react';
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

    // Ordinary room updates and roster reordering must not undo a dismissal.
    const rosterKey = JSON.stringify([roomId, ...offline.map(player => player.playerId).sort()]);
    return <OfflinePlayersNotice key={rosterKey} names={names} />;
}

export function OfflinePlayersNotice({ names }) {
    const [dismissed, setDismissed] = useState(false);
    if (dismissed) return null;
    return (
        <PersistentNotice>
            <div data-offline-notice className="flex items-center gap-2 px-3 py-2 rounded-2xl bg-amber-50/95 dark:bg-amber-950/90 border border-amber-300 dark:border-amber-800 text-amber-800 dark:text-amber-200 text-sm font-semibold shadow-lg backdrop-blur-md">
                <WifiOff size={20} className="shrink-0" aria-hidden="true" />
                <span role="status" className="min-w-0 flex-1 [overflow-wrap:anywhere]">{names} 掉线了，等待重连…</span>
                <button type="button" aria-label="关闭掉线提醒" onClick={() => setDismissed(true)}
                    className="flex min-h-11 min-w-11 shrink-0 items-center justify-center rounded-full hover:bg-black/5 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-amber-600">
                    <X size={16} aria-hidden="true" />
                </button>
            </div>
        </PersistentNotice>
    );
}
