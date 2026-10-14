/** Require a non-negative safe millisecond value before changing state. */
function assertTime(value) {
    if (!Number.isSafeInteger(value) || value < 0) throw new RangeError('Invalid timer milliseconds');
}

/** Validate a positive duration and its resulting absolute time or budget. */
function checkedSum(base, duration) {
    assertTime(base);
    assertTime(duration);
    if (duration === 0 || !Number.isSafeInteger(base + duration)) throw new RangeError('Invalid timer duration');
    return base + duration;
}

/** Apply one validated transition and invalidate callbacks from the old revision. */
function transition(timer, status, deadlineAt, remainingMs) {
    const revision = checkedSum(timer.revision, 1);
    Object.assign(timer, { status, deadlineAt, remainingMs, revision });
    return timer;
}

/** Start a serializable countdown using authoritative epoch milliseconds. */
export function createTimer(durationMs, nowMs = Date.now()) {
    return { status: 'running', deadlineAt: checkedSum(nowMs, durationMs), remainingMs: null, revision: 0 };
}

/** Read the budget without mutating it; rendering ticks never consume time. */
export function getRemainingMs(timer, nowMs) {
    if (!timer) return 0;
    if (timer.status === 'paused') return timer.remainingMs;
    return timer.status === 'running' ? Math.max(0, timer.deadlineAt - nowMs) : 0;
}

/** Save a running budget; an exhausted timer cannot be paused to evade expiry. */
export function pauseTimer(timer, nowMs = Date.now()) {
    assertTime(nowMs);
    if (timer.status === 'paused') return timer;
    if (timer.status !== 'running' || nowMs >= timer.deadlineAt) throw new Error('Timer is not running');
    return transition(timer, 'paused', null, timer.deadlineAt - nowMs);
}

/** Resume the exact saved budget, without granting a new duration. */
export function resumeTimer(timer, nowMs = Date.now()) {
    assertTime(nowMs);
    if (timer.status === 'running') return timer;
    if (timer.status !== 'paused') throw new Error('Timer is not paused');
    assertTime(timer.remainingMs);
    const deadlineAt = nowMs + timer.remainingMs;
    assertTime(deadlineAt);
    return transition(timer, 'running', deadlineAt, null);
}

/** Explicitly replace any previous budget, including an expired/cancelled one. */
export function resetTimer(timer, durationMs, nowMs = Date.now()) {
    const deadlineAt = checkedSum(nowMs, durationMs);
    return transition(timer, 'running', deadlineAt, null);
}

/** End a timer without invoking a game-specific timeout action. */
export function cancelTimer(timer) {
    if (timer.status === 'cancelled') return timer;
    return transition(timer, 'cancelled', null, 0);
}

/** Extend a live or paused budget; expired and cancelled timers require reset. */
export function addTimerTime(timer, deltaMs, nowMs = Date.now()) {
    assertTime(nowMs);
    if (timer.status === 'paused') {
        const remainingMs = checkedSum(timer.remainingMs, deltaMs);
        return transition(timer, 'paused', null, remainingMs);
    }
    if (timer.status !== 'running' || nowMs >= timer.deadlineAt) throw new Error('Timer has ended');
    const deadlineAt = checkedSum(timer.deadlineAt, deltaMs);
    return transition(timer, 'running', deadlineAt, null);
}

/** Consume an authoritative expiry once, even if several callers check it. */
export function expireTimer(timer, nowMs = Date.now()) {
    assertTime(nowMs);
    if (timer.status !== 'running' || nowMs < timer.deadlineAt) return false;
    transition(timer, 'expired', null, 0);
    return true;
}
