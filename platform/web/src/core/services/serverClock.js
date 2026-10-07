import { socket, SOCKET_ACK_TIMEOUT_MS, isPreviewMode } from '@services/socket';
import { CLIENT_EVENTS } from '@shared/events';

const subscribers = new Set();
let anchor = null;
let isSynced = false;
let generation = 0;
let interval = null;

/** Notify timer components after a sample or connection status changes. */
function notify() {
    for (const callback of subscribers) callback();
}

/** Invalidate in-flight ACKs while retaining the last monotonic estimate offline. */
function disconnectClock() {
    generation++;
    isSynced = false;
    notify();
}

/** Sample three read-only ACKs and retain the estimate from the lowest RTT. */
function sampleClock() {
    if (!subscribers.size || !socket.connected || isPreviewMode() || document.hidden) return;
    const sampleGeneration = ++generation;
    let bestRtt = Infinity;
    let pending = 3;
    notify(); // Recompute immediately when the tab returns to the foreground.
    for (let i = 0; i < 3; i++) {
        const sentAt = performance.now();
        /** Ignore obsolete connections/rounds and validate the public time sample. */
        const receiveSample = (error, result) => {
            if (sampleGeneration !== generation || !subscribers.size || !socket.connected || isPreviewMode()) return;
            pending--;
            const receivedAt = performance.now();
            const rtt = receivedAt - sentAt;
            if (!error && Number.isSafeInteger(result?.serverNow) && result.serverNow >= 0 && rtt >= 0 && rtt < bestRtt) {
                bestRtt = rtt;
                anchor = { serverNow: result.serverNow + rtt / 2, monotonicAt: receivedAt };
                isSynced = true;
                notify();
            } else if (pending === 0 && bestRtt === Infinity) {
                isSynced = false;
                notify();
            }
        };
        socket.timeout(SOCKET_ACK_TIMEOUT_MS).emit(CLIENT_EVENTS.SYNC_TIME, {}, receiveSample);
    }
}

/** Resample only when visible, rather than ticking a hidden tab's wall clock. */
function visibilityChanged() {
    if (!document.hidden) sampleClock();
}

/** Share one sampling loop per connection and dispose it after the final subscriber. */
export function subscribeServerClock(callback) {
    subscribers.add(callback);
    if (subscribers.size === 1) {
        socket.on('connect', sampleClock);
        socket.on('disconnect', disconnectClock);
        document.addEventListener('visibilitychange', visibilityChanged);
        interval = setInterval(sampleClock, 60000);
        sampleClock();
    }
    /** Remove this subscription without disturbing other countdown components. */
    return function unsubscribeServerClock() {
        subscribers.delete(callback);
        if (subscribers.size) return;
        clearInterval(interval);
        interval = null;
        socket.off('connect', sampleClock);
        socket.off('disconnect', disconnectClock);
        document.removeEventListener('visibilitychange', visibilityChanged);
        disconnectClock();
    };
}

/** Estimate server epoch time using a local monotonic clock, never Date.now(). */
export function getServerClockSnapshot() {
    return { nowMs: anchor ? anchor.serverNow + performance.now() - anchor.monotonicAt : null, isSynced };
}
