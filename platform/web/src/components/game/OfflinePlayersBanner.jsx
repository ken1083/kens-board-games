import { useState } from 'react';
import { WifiOff, X } from 'lucide-react';
import { useRoomPresence } from '@hooks/useRoomPresence';
import { useSocketConnected } from '@hooks/useSocketConnected';
import PersistentNotice from '../PersistentNotice';
import { useLocale } from '../../core/contexts/LocaleContext.jsx';
import { formatRoomNames } from '../../i18n/roomCopy.js';
import { useCopy } from '../../i18n/useCopy.js';

/**
 * Game-agnostic banner that surfaces seated players who have disconnected
 * mid-game. Mounted once in GameMount, so it covers EVERY game without any
 * per-game code (catan / battle-line / marrakech / treasure-hunt all share it).
 *
 * Portals into the shared top notice viewport, ahead of transient toasts.
 * Renders nothing when everyone seated is online.
 */
export default function OfflinePlayersBanner({ roomId, gameId, viewerId, previewMode } = {}) {
    const offline = useRoomPresence(roomId, gameId).filter(player => player.playerId !== viewerId);
    const connected = useSocketConnected();
    const t = useCopy();
    const reconnecting = !previewMode && !connected;

    // Ordinary room updates and roster reordering must not undo a dismissal.
    const rosterKey = JSON.stringify([roomId, ...offline.map(player => player.playerId).sort()]);
    if (!reconnecting && offline.length === 0) return null;
    return (
        <>
            {reconnecting && <ConnectionNotice message={t('room:connection.reconnecting')} />}
            {offline.length > 0 &&
                <OfflinePlayersNotice key={rosterKey} names={offline.map(player => player.name)} hidden={reconnecting} />}
        </>
    );
}

export function OfflinePlayersNotice({ names, hidden }) {
    const t = useCopy();
    const { locale } = useLocale();
    const [dismissed, setDismissed] = useState(false);
    if (dismissed || hidden) return null;
    const message = t('gameFeedback.offlinePlayers', { names: formatRoomNames(names, locale), count: names.length });
    return <ConnectionNotice message={message} onDismiss={() => setDismissed(true)} dismissLabel={t('gameFeedback.dismissOffline')} />;
}

function ConnectionNotice({ message, onDismiss, dismissLabel }) {
    return (
        <PersistentNotice>
            <div data-offline-notice className="flex items-center gap-2 px-3 py-2 rounded-2xl bg-amber-50/95 dark:bg-amber-950/90 border border-amber-300 dark:border-amber-800 text-amber-800 dark:text-amber-200 text-sm font-semibold shadow-lg backdrop-blur-md">
                <WifiOff size={20} className="shrink-0" aria-hidden="true" />
                <span role="status" className="min-w-0 flex-1 [overflow-wrap:anywhere]">{message}</span>
                {onDismiss && <button type="button" aria-label={dismissLabel} onClick={onDismiss}
                    className="flex min-h-11 min-w-11 shrink-0 items-center justify-center rounded-full hover:bg-black/5 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-amber-600">
                    <X size={16} aria-hidden="true" />
                </button>}
            </div>
        </PersistentNotice>
    );
}
