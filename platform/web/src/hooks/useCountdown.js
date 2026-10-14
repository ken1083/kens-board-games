import { useEffect, useState } from 'react';
import { getRemainingMs } from '@shared/gameTimer';
import { isPreviewMode } from '@services/socket';
import { subscribeServerClock, getServerClockSnapshot } from '@services/serverClock';

/** Display a server-owned timer; only running/paused budgets subscribe, and zero dispatches no action. */
export function useCountdown(timer) {
    const enabled = timer?.status === 'running' || timer?.status === 'paused';
    const preview = isPreviewMode();
    /** Capture time outside rendering; subsequent ticks replace this snapshot. */
    const [clock, setClock] = useState(() => preview ? { nowMs: Date.now(), isSynced: true } : getServerClockSnapshot());
    /** Re-render after clock updates and once per second; clean named listeners on unmount. */
    useEffect(() => {
        if (!enabled) return undefined;
        /** Read a fresh clock snapshot without accumulating elapsed seconds. */
        const refresh = () => setClock(preview ? { nowMs: Date.now(), isSynced: true } : getServerClockSnapshot());
        const unsubscribe = preview ? null : subscribeServerClock(refresh);
        refresh();
        const interval = setInterval(refresh, 1000);
        document.addEventListener('visibilitychange', refresh);
        /** Release this component's ticking and shared-clock subscription. */
        return () => {
            clearInterval(interval);
            unsubscribe?.();
            document.removeEventListener('visibilitychange', refresh);
        };
    }, [enabled, preview]);
    /** Recompute changed budgets immediately while keeping the shared clock subscription. */
    useEffect(() => {
        /** Read time outside render after a budget or phase change. */
        const refresh = () => setClock(preview ? { nowMs: Date.now(), isSynced: true } : getServerClockSnapshot());
        refresh();
    }, [preview, timer?.revision, timer?.status, timer?.deadlineAt, timer?.remainingMs]);
    const knownTime = clock.nowMs !== null || timer?.status !== 'running';
    return {
        secondsLeft: timer && knownTime ? Math.ceil(getRemainingMs(timer, clock.nowMs) / 1000) : null,
        status: timer?.status ?? null,
        isSynced: clock.isSynced,
    };
}
