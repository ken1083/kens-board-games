// ─────────────────────────────────────────────────────────────────────────
// Balanced dice — weighted, NO-POOL model.
//
// A deck/pool of upcoming rolls would become predictable as it empties (a
// card-counter could deduce the next results). Instead we keep a running
// histogram and, on each roll, re-weight the 11 possible totals toward the
// ones that are under-represented relative to the theoretical 2d6 triangle.
//
//   weight(t) = FREQ(t) · exp( K · (expected(t) − observed(t)) )
//   expected(t) = FREQ(t)/36 · rolls
//
// Properties:
//   • Every total always has positive weight → no roll is ever forced, so the
//     sequence stays non-deterministic / non-predictable.
//   • Over time the empirical distribution drifts toward the theoretical one,
//     reducing variance over a finite game (verified by simulation).
//   • The first roll (empty history) is exactly the natural 2d6 distribution.
//
// The displayed dice faces are synthesized by picking a uniformly-random
// (d1, d2) pair that sums to the chosen total.
// ─────────────────────────────────────────────────────────────────────────

// Number of (d1, d2) combinations that produce each total, out of 36.
export const DICE_FREQ = {
    2: 1, 3: 2, 4: 3, 5: 4, 6: 5, 7: 6, 8: 5, 9: 4, 10: 3, 11: 2, 12: 1,
};

// Correction strength. Larger → pulls harder toward the theoretical curve.
// Tuned so a full game is meaningfully more balanced than pure random while
// remaining probabilistic. See balancedDice.test.js for the statistical proof.
export const BALANCE_STRENGTH = 0.5;

// Precomputed face pairs per total, e.g. PAIRS[7] = [[1,6],[2,5],...,[6,1]].
const PAIRS = {};
for (let a = 1; a <= 6; a++) {
    for (let b = 1; b <= 6; b++) {
        const t = a + b;
        (PAIRS[t] = PAIRS[t] || []).push([a, b]);
    }
}

/** Fresh balance tracker: zeroed histogram + roll count. */
export function createDiceBalance() {
    const counts = {};
    for (let t = 2; t <= 12; t++) counts[t] = 0;
    return { counts, rolls: 0 };
}

/** Per-total sampling weights given the current balance. All strictly > 0. */
export function totalWeights(balance, K = BALANCE_STRENGTH) {
    const w = {};
    for (let t = 2; t <= 12; t++) {
        const freq = DICE_FREQ[t];
        const expected = (freq / 36) * balance.rolls;
        const deficit = expected - balance.counts[t];   // > 0 ⇒ under-rolled
        w[t] = freq * Math.exp(K * deficit);
    }
    return w;
}

/** Sample a total (2–12) proportional to the current weights. */
export function rollBalancedTotal(balance, rng, K = BALANCE_STRENGTH) {
    const w = totalWeights(balance, K);
    let sum = 0;
    for (let t = 2; t <= 12; t++) sum += w[t];
    let x = rng() * sum;
    for (let t = 2; t <= 12; t++) {
        x -= w[t];
        if (x <= 0) return t;
    }
    return 12;   // float-rounding fallback
}

/** A uniformly-random (d1, d2) pair summing to `total`. */
export function facesForTotal(total, rng) {
    const pairs = PAIRS[total];
    return pairs[Math.floor(rng() * pairs.length)];
}

/**
 * Roll the balanced dice: pick a weighted total, synthesize faces, and record
 * the result in `balance` (mutated). Returns { d1, d2, total }.
 */
export function rollBalanced(balance, rng, K = BALANCE_STRENGTH) {
    const total = rollBalancedTotal(balance, rng, K);
    const [d1, d2] = facesForTotal(total, rng);
    balance.counts[total] += 1;
    balance.rolls += 1;
    return { d1, d2, total };
}
