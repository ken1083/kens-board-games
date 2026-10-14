import { it, expect, vi, beforeEach, afterEach } from 'vitest';

/** Keep one deterministic transport and monotonic clock across module imports. */
const fake = vi.hoisted(() => ({ mono: 0, preview: false, acks: [], handlers: {}, socket: {
    connected: true,
    /** Collect samples without networking; the test controls reply order. */
    timeout() { return { /** Save each ACK callback for explicit delivery. */ emit(_event, _payload, callback) { fake.acks.push(callback); } }; },
    /** Register shared lifecycle listeners. */
    on(event, callback) { fake.handlers[event] = callback; },
    /** Remove only the callback installed by the clock service. */
    off(event, callback) { if (fake.handlers[event] === callback) delete fake.handlers[event]; },
} }));
/** Substitute only the real transport; exercise the clock calculations unchanged. */
vi.mock('@services/socket', () => ({ socket: fake.socket, SOCKET_ACK_TIMEOUT_MS: 8000,
    /** Expose whether the dev scenario currently suppresses real networking. */
    isPreviewMode() { return fake.preview; },
}));
import { subscribeServerClock, getServerClockSnapshot } from './serverClock.js';
import { useCountdown } from '../../hooks/useCountdown.js';
import { createTimer, addTimerTime, pauseTimer, resumeTimer, expireTimer, cancelTimer, resetTimer } from '../../../../../shared/gameTimer.js';

/** Model effect cleanup on dependency changes without adding a DOM test dependency. */
const hooks = vi.hoisted(/** Keep hook state independent of the actual shared-clock service. */ () => ({ effects: [], index: 0, clock: undefined }));
/** Replace React's scheduler only; run the real countdown and shared-clock code. */
vi.mock('react', () => ({
    /** Persist the single clock snapshot across simulated renders. */
    useState(initial) {
        hooks.clock ??= initial();
        return [hooks.clock, /** Apply effect-driven clock updates. */ value => { hooks.clock = value; }];
    },
    /** Re-run effects exactly when a dependency changes and clean the previous one. */
    useEffect(effect, deps) {
        const index = hooks.index++;
        const previous = hooks.effects[index];
        if (previous && deps.every(/** Compare React's dependency semantics. */ (value, i) => Object.is(value, previous.deps[i]))) return;
        previous?.cleanup?.();
        hooks.effects[index] = { deps, cleanup: effect() };
    },
}));
const disposers = [];

/** Prepare an independent browser lifecycle and a wall clock deliberately eight seconds fast. */
beforeEach(() => {
    vi.useFakeTimers();
    vi.setSystemTime(18000);
    fake.mono = 0; fake.preview = false; fake.acks.length = 0; fake.socket.connected = true;
    vi.spyOn(performance, 'now').mockImplementation(/** Read the test-controlled monotonic time. */ () => fake.mono);
    vi.stubGlobal('document', { hidden: false,
        /** Capture the visibility callback without a DOM runtime. */
        addEventListener(event, callback) { fake.handlers[event] = callback; },
        /** Remove the exact visibility callback during cleanup. */
        removeEventListener(event, callback) { if (fake.handlers[event] === callback) delete fake.handlers[event]; },
    });
});

/** Release all subscriptions and browser mocks between tests. */
afterEach(() => {
    for (const effect of hooks.effects.splice(0)) effect.cleanup?.();
    hooks.clock = undefined;
    for (const dispose of disposers.splice(0)) dispose();
    vi.restoreAllMocks(); vi.unstubAllGlobals(); vi.useRealTimers();
});

/** Budget changes refresh the display immediately without restarting time synchronization. */
it('keeps the countdown subscription across add, pause, resume and fresh phases', () => {
    /** Model one render with React hook ordering reset. */
    function Countdown(timer) {
        hooks.index = 0;
        return useCountdown(timer);
    }
    /** Render again after effect-driven clock updates, as React would. */
    function render(timer) { Countdown(timer); return Countdown(timer); }
    const timer = createTimer(30000, 10000);
    render(timer);
    fake.acks[0](null, { serverNow: 10000 });
    expect(render(timer).secondsLeft).toBe(30);
    fake.mono = 900;
    addTimerTime(timer, 30000, 10900);
    expect(render(timer).secondsLeft).toBe(60);
    pauseTimer(timer, 10900);
    expect(render(timer).secondsLeft).toBe(60);
    fake.mono = 2900;
    resumeTimer(timer, 12900);
    expect(render(timer).secondsLeft).toBe(60);
    fake.mono = 3900;
    expect(render(createTimer(15000, 13900)).secondsLeft).toBe(15);
    expect(fake.acks).toHaveLength(3);
    render(null);
    expect(fake.handlers.connect).toBeUndefined();
    expect(vi.getTimerCount()).toBe(0);
});

/** Terminal timers release their last subscription and restart sampling only after reset. */
it.each(['expired', 'cancelled'])('stops ticking and syncing %s timers until reset', terminalStatus => {
    /** Model a component render with stable hook ordering. */
    function Countdown(timer) { hooks.index = 0; return useCountdown(timer); }
    /** Render twice to observe the real hook's effect-driven clock snapshot. */
    function render(timer) { Countdown(timer); return Countdown(timer); }
    const timer = createTimer(30000, 10000);
    render(timer);
    fake.acks[0](null, { serverNow: 10000 });
    expect(render(timer).secondsLeft).toBe(30);
    if (terminalStatus === 'expired') expireTimer(timer, 40000);
    else cancelTimer(timer);
    expect(render(timer).secondsLeft).toBe(0);
    expect(fake.handlers.connect).toBeUndefined();
    expect(vi.getTimerCount()).toBe(0);
    fake.mono = 60000;
    vi.advanceTimersByTime(60000);
    expect(fake.acks).toHaveLength(3);
    resetTimer(timer, 30000, 70000);
    expect(render(timer).secondsLeft).toBe(30);
    expect(fake.acks).toHaveLength(6);
    expect(fake.handlers.connect).toBeDefined();
    expect(vi.getTimerCount()).toBe(2);
});

/** Verify lowest-RTT anchoring and immunity to local wall-clock changes. */
it('uses server time plus half RTT and advances by monotonic time', () => {
    disposers.push(subscribeServerClock(vi.fn()));
    expect(fake.acks).toHaveLength(3);
    fake.mono = 20;
    fake.acks[2](null, { serverNow: 10000 });
    expect(getServerClockSnapshot()).toEqual({ nowMs: 10010, isSynced: true });
    fake.mono = 50;
    fake.acks[0](null, { serverNow: 50000 });
    vi.setSystemTime(9000000);
    expect(getServerClockSnapshot().nowMs).toBe(10040);
    vi.setSystemTime(2000); // Client wall clock is now eight seconds slow.
    expect(getServerClockSnapshot().nowMs).toBe(10040);
    fake.mono = 80;
    fake.acks[1](null, { serverNow: 90000 });
    expect(getServerClockSnapshot().nowMs).toBe(10070);
});

/** Verify one transport sampling loop serves multiple timer components. */
it('shares sampling, cleans listeners and ignores replies after unsubscribe', () => {
    const dispose = subscribeServerClock(vi.fn());
    const second = subscribeServerClock(vi.fn());
    expect(fake.acks).toHaveLength(3);
    dispose(); second();
    expect(fake.handlers.connect).toBeUndefined();
    expect(fake.handlers.visibilitychange).toBeUndefined();
    fake.acks[0](null, { serverNow: 10000 });
    expect(getServerClockSnapshot().isSynced).toBe(false);
    vi.advanceTimersByTime(60000);
    expect(fake.acks).toHaveLength(3);
});

/** Verify reconnect and visibility changes discard obsolete ACK generations. */
it('resamples after reconnect and returning to the foreground', () => {
    disposers.push(subscribeServerClock(vi.fn()));
    const old = fake.acks[0];
    fake.socket.connected = false;
    fake.handlers.disconnect();
    expect(getServerClockSnapshot().isSynced).toBe(false);
    fake.socket.connected = true;
    fake.handlers.connect();
    old(null, { serverNow: 90000 });
    expect(getServerClockSnapshot().isSynced).toBe(false);
    fake.mono = 10;
    fake.acks[3](null, { serverNow: 10000 });
    expect(getServerClockSnapshot().isSynced).toBe(true);
    document.hidden = false;
    fake.handlers.visibilitychange();
    expect(fake.acks).toHaveLength(9);
});

/** Verify unsuccessful rounds become unsynchronized and preview never samples. */
it('handles dropped ACKs and does not contact the server in preview mode', () => {
    disposers.push(subscribeServerClock(vi.fn()));
    for (const ack of fake.acks) ack(new Error('timeout'));
    expect(getServerClockSnapshot().isSynced).toBe(false);
    vi.advanceTimersByTime(60000);
    expect(fake.acks).toHaveLength(6);
    for (const dispose of disposers.splice(0)) dispose();
    fake.acks.length = 0;
    fake.preview = true;
    disposers.push(subscribeServerClock(vi.fn()));
    expect(fake.acks).toHaveLength(0);
});
