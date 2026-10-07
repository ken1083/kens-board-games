import { it, expect } from 'vitest';
import {
    createTimer, getRemainingMs, pauseTimer, resumeTimer, resetTimer,
    cancelTimer, addTimerTime, expireTimer,
} from './gameTimer.js';

/** Verify that elapsed time, pausing and resuming preserve one budget. */
it('preserves a budget through pause and resume', () => {
    const timer = createTimer(80000, 1000);
    expect(getRemainingMs(timer, 11000)).toBe(70000);
    pauseTimer(timer, 11000);
    const revision = timer.revision;
    pauseTimer(timer, 21000);
    expect(timer.revision).toBe(revision);
    expect(getRemainingMs(timer, 31000)).toBe(70000);
    resumeTimer(timer, 31000);
    expect(timer.deadlineAt).toBe(101000);
    expect(getRemainingMs(timer, 41000)).toBe(60000);
    resumeTimer(timer, 41000);
    expect(timer.deadlineAt).toBe(101000);
});

/** Verify both forms of server-side extension and explicit restart. */
it('adds time while running or paused without changing the paused state', () => {
    const timer = createTimer(80000, 1000);
    addTimerTime(timer, 30000, 11000);
    expect(timer.deadlineAt).toBe(111000);
    expect(getRemainingMs(timer, 11000)).toBe(100000);
    pauseTimer(timer, 31000);
    addTimerTime(timer, 30000, 61000);
    expect(timer.status).toBe('paused');
    expect(timer.remainingMs).toBe(110000);
    resumeTimer(timer, 71000);
    expect(timer.deadlineAt).toBe(181000);
    cancelTimer(timer);
    expect(getRemainingMs(timer, 71000)).toBe(0);
    const revision = timer.revision;
    cancelTimer(timer);
    expect(timer.revision).toBe(revision);
    resetTimer(timer, 15000, 80000);
    expect(timer.deadlineAt).toBe(95000);
    expect(timer.status).toBe('running');
});

/** Verify that expiration cannot be undone by a late action or extension. */
it('expires once and rejects late extension, pause and resume', () => {
    const timer = createTimer(1000, 1000);
    expect(expireTimer(timer, 1999)).toBe(false);
    expect(/** Try an extension exactly at the authoritative deadline. */ () => addTimerTime(timer, 1, 2000)).toThrow();
    expect(/** Try pausing an already exhausted budget. */ () => pauseTimer(timer, 2000)).toThrow();
    expect(expireTimer(timer, 2000)).toBe(true);
    const revision = timer.revision;
    expect(expireTimer(timer, 2001)).toBe(false);
    expect(timer.revision).toBe(revision);
    expect(/** Try extending a consumed budget. */ () => addTimerTime(timer, 1000, 2001)).toThrow();
    expect(/** Try resuming an expired budget. */ () => resumeTimer(timer, 2001)).toThrow();
    cancelTimer(timer);
    expect(/** Try resuming a cancelled budget. */ () => resumeTimer(timer, 2001)).toThrow();
});

/** Verify validation happens before any state mutation, including overflow. */
it('rejects invalid durations and additions atomically', () => {
    const timer = createTimer(1000, 1000);
    for (const value of [-1, 0, '30000', NaN, Infinity, Number.MAX_SAFE_INTEGER]) {
        const before = structuredClone(timer);
        expect(/** Submit an invalid extension. */ () => addTimerTime(timer, value, 1500)).toThrow(RangeError);
        expect(timer).toEqual(before);
    }
    expect(/** Reject an unsafe initial deadline. */ () => createTimer(Number.MAX_SAFE_INTEGER, 1)).toThrow(RangeError);
    expect(/** Reject invalid server time. */ () => resetTimer(timer, 1000, -1)).toThrow(RangeError);
    expect(timer.deadlineAt).toBe(2000);
});
